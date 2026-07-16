// Pulls every source in lib/feeds.js, normalizes items, categorizes them,
// and attaches an extractive summary + key takeaways to each one.

const Parser = require("rss-parser");
const { SOURCES, AI_RELATED, categorize } = require("./feeds");
const { summarizeText, stripHtml } = require("./summarize");

const parser = new Parser({
  timeout: 20000,
  // A browser-like UA: some publishers (e.g. The Verge) drop unknown clients.
  headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" },
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail"],
      ["media:group", "mediaGroup"],
      ["content:encoded", "contentEncoded"]
    ]
  }
});

const DEFAULT_LIMIT = 15;
const DEFAULT_MAX_AGE_DAYS = 14;

function hashId(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function extractImage(item) {
  try {
    if (item.mediaThumbnail && item.mediaThumbnail.$ && item.mediaThumbnail.$.url) return item.mediaThumbnail.$.url;
    const mg = item.mediaGroup;
    if (mg && mg["media:thumbnail"] && mg["media:thumbnail"][0] && mg["media:thumbnail"][0].$) {
      return mg["media:thumbnail"][0].$.url;
    }
    if (Array.isArray(item.mediaContent)) {
      for (const m of item.mediaContent) {
        const u = m && m.$ && m.$.url;
        if (!u) continue;
        if ((m.$.medium === "image") || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u)) return u;
      }
    }
    if (item.enclosure && item.enclosure.url && /image/i.test(item.enclosure.type || "")) return item.enclosure.url;
    const html = item.contentEncoded || item.content || "";
    const m = String(html).match(/<img[^>]+src=["']([^"']+)["']/i);
    if (m) return m[1];
  } catch { /* image is optional */ }
  return null;
}

function ytDescription(item) {
  const mg = item.mediaGroup;
  if (mg && mg["media:description"] && mg["media:description"][0]) return String(mg["media:description"][0]);
  return item.contentSnippet || item.content || "";
}

function withinAge(dateMs, maxAgeDays) {
  return Date.now() - dateMs <= maxAgeDays * 24 * 3600 * 1000;
}

async function fetchRssSource(src) {
  const feed = await parser.parseURL(src.url);
  const maxAge = src.maxAgeDays || (src.type === "video" ? 45 : DEFAULT_MAX_AGE_DAYS);
  const items = [];
  for (const it of feed.items || []) {
    const title = stripHtml(it.title || "");
    if (!title) continue;
    const link = it.link || (it.guid && String(it.guid).startsWith("http") ? it.guid : null);
    if (!link) continue;
    const published = new Date(it.isoDate || it.pubDate || Date.now()).getTime();
    if (!withinAge(published, maxAge)) continue;
    const rawContent = src.type === "video" ? ytDescription(it) : (it.contentEncoded || it.content || it.contentSnippet || it.summary || "");
    if (src.filterAI && !AI_RELATED.test(title + " " + stripHtml(rawContent).slice(0, 300))) continue;
    items.push({ title, url: link, published, content: rawContent, image: extractImage(it) });
    if (items.length >= (src.limit || DEFAULT_LIMIT)) break;
  }
  return items;
}

async function fetchHN() {
  const endpoints = [
    "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=60",
    "https://hn.algolia.com/api/v1/search_by_date?query=LLM&tags=story&numericFilters=points%3E40&hitsPerPage=25",
    "https://hn.algolia.com/api/v1/search_by_date?query=%22AI+agent%22&tags=story&numericFilters=points%3E20&hitsPerPage=15"
  ];
  const seen = new Set();
  const items = [];
  for (const [idx, ep] of endpoints.entries()) {
    const res = await fetch(ep, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) continue;
    const data = await res.json();
    for (const hit of data.hits || []) {
      const title = hit.title || "";
      if (!title || seen.has(hit.objectID)) continue;
      // The front-page firehose includes non-AI stories — keep only AI-related ones.
      if (idx === 0 && !AI_RELATED.test(title)) continue;
      const published = new Date(hit.created_at).getTime();
      if (!withinAge(published, 4)) continue;
      seen.add(hit.objectID);
      items.push({
        title,
        url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
        published,
        content: hit.story_text || "",
        image: null,
        meta: { points: hit.points, comments: hit.num_comments, commentsUrl: `https://news.ycombinator.com/item?id=${hit.objectID}` }
      });
    }
  }
  items.sort((a, b) => (b.meta.points || 0) - (a.meta.points || 0));
  return items.slice(0, 25);
}

async function fetchReddit(src) {
  const res = await fetch(src.url, {
    headers: { "user-agent": "ai-news-hub/1.0 (personal news reader)" },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`Reddit HTTP ${res.status}`);
  const data = await res.json();
  const items = [];
  for (const child of (data.data && data.data.children) || []) {
    const p = child.data;
    if (!p || p.stickied) continue;
    let image = null;
    try {
      const img = p.preview && p.preview.images && p.preview.images[0];
      if (img && img.source && img.source.url) image = img.source.url.replace(/&amp;/g, "&");
    } catch { /* optional */ }
    items.push({
      title: stripHtml(p.title),
      url: `https://www.reddit.com${p.permalink}`,
      published: (p.created_utc || 0) * 1000,
      content: p.selftext || "",
      image,
      meta: { points: p.ups, comments: p.num_comments }
    });
    if (items.length >= (src.limit || DEFAULT_LIMIT)) break;
  }
  return items;
}

async function fetchSource(src) {
  if (src.kind === "hn") return fetchHN();
  if (src.kind === "reddit") return fetchReddit(src);
  return fetchRssSource(src);
}

function dedupe(items) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const urlKey = it.url.replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
    const titleKey = it.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (seen.has(urlKey) || seen.has(titleKey)) continue;
    seen.add(urlKey);
    seen.add(titleKey);
    out.push(it);
  }
  return out;
}

async function fetchAll() {
  const results = await Promise.allSettled(SOURCES.map(s => fetchSource(s)));
  const sources = [];
  let all = [];
  results.forEach((r, i) => {
    const src = SOURCES[i];
    if (r.status === "fulfilled") {
      sources.push({ id: src.id, name: src.name, type: src.type, ok: true, count: r.value.length });
      for (const item of r.value) {
        const cats = categorize(`${item.title} ${stripHtml(item.content).slice(0, 500)}`, src.hint);
        const { summary, takeaways } = summarizeText(item.title, item.content);
        all.push({
          id: hashId(item.url),
          type: src.type,
          source: src.name,
          sourceId: src.id,
          title: item.title,
          url: item.url,
          published: item.published,
          categories: cats,
          summary,
          takeaways,
          image: item.image || null,
          meta: item.meta || null,
          content: stripHtml(item.content).slice(0, 4000) // kept for on-demand LLM enhancement
        });
      }
    } else {
      sources.push({ id: src.id, name: src.name, type: src.type, ok: false, error: String(r.reason && r.reason.message || r.reason).slice(0, 200) });
    }
  });
  all = dedupe(all);
  all.sort((a, b) => b.published - a.published);
  if (all.length > 400) all = all.slice(0, 400);
  return { updated: Date.now(), sources, items: all };
}

module.exports = { fetchAll };
