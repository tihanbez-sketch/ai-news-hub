/* AI News Hub — portal logic.
   Works in two modes:
   - server mode: talks to the local Node API (live refresh, Ollama summaries)
   - static mode: pure static hosting (GitHub Pages) reading data/news.json,
     plus a live Hacker News layer fetched client-side. */

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "agents", label: "🤖 AI Agents" },
  { id: "coding", label: "💻 Coding & Dev" },
  { id: "llms", label: "🧠 LLMs & Models" },
  { id: "research", label: "🔬 Research" },
  { id: "media", label: "🎨 Generative Media" },
  { id: "opensource", label: "📦 Open Source" },
  { id: "hardware", label: "⚙️ Hardware" },
  { id: "industry", label: "🏛️ Business & Policy" },
  { id: "other", label: "✨ More AI" }
];

const state = {
  mode: "detecting",          // server | static
  data: { updated: 0, sources: [], items: [] },
  courses: { topics: [], courses: [] },
  tab: "news",
  category: "all",
  courseTopic: "all",
  query: "",
  sort: "new",
  ollama: { available: false },
  saved: new Set(JSON.parse(localStorage.getItem("hub.saved") || "[]")),
  read: new Set(JSON.parse(localStorage.getItem("hub.read") || "[]"))
};

const $ = s => document.querySelector(s);
const grid = $("#grid"), chipsEl = $("#chips"), highlightsEl = $("#highlights");

/* ---------- Data loading ---------- */

async function detectAndLoad() {
  try {
    const res = await fetch("api/status", { cache: "no-store" });
    if (!res.ok) throw new Error();
    const status = await res.json();
    state.mode = "server";
    state.ollama = status.ollama || { available: false };
    await loadServerNews();
  } catch {
    state.mode = "static";
    await loadStaticNews();
  }
  await loadCourses();
  renderAll();
  setStatus();
  // keep it fresh
  setInterval(async () => {
    if (state.mode === "server") await loadServerNews(); else await loadStaticNews();
    renderAll(); setStatus();
  }, state.mode === "server" ? 10 * 60 * 1000 : 30 * 60 * 1000);
}

async function loadServerNews() {
  const res = await fetch("api/news", { cache: "no-store" });
  state.data = await res.json();
}

async function loadStaticNews() {
  try {
    const res = await fetch("data/news.json", { cache: "no-store" });
    state.data = await res.json();
  } catch { /* keep whatever we have */ }
  await mergeLiveHN();
}

// Static hosting still gets a live layer: Hacker News via its CORS-open API.
async function mergeLiveHN() {
  try {
    const res = await fetch("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40");
    const data = await res.json();
    const aiRe = /\b(ai|llm|gpt|claude|gemini|llama|mistral|deepseek|qwen|openai|anthropic|agent|neural|machine learning|deep learning|diffusion|transformer|copilot|cursor|rag|inference|multimodal|ollama|hugging ?face)\b/i;
    const existing = new Set(state.data.items.map(i => i.url.replace(/[?#].*$/, "")));
    for (const hit of data.hits || []) {
      if (!hit.title || !aiRe.test(hit.title)) continue;
      const url = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      if (existing.has(url.replace(/[?#].*$/, ""))) continue;
      state.data.items.push({
        id: "hn-live-" + hit.objectID, type: "news", source: "Hacker News", sourceId: "hn",
        title: hit.title, url, published: new Date(hit.created_at).getTime(),
        categories: ["other"], summary: "", takeaways: [],
        image: null, meta: { points: hit.points, comments: hit.num_comments, commentsUrl: `https://news.ycombinator.com/item?id=${hit.objectID}` }
      });
    }
    state.data.items.sort((a, b) => b.published - a.published);
  } catch { /* live layer is best-effort */ }
}

async function loadCourses() {
  try {
    const res = await fetch("data/courses.json", { cache: "no-store" });
    state.courses = await res.json();
  } catch { /* courses tab will show empty state */ }
}

/* ---------- Rendering ---------- */

function renderAll() { renderChips(); renderHighlights(); renderGrid(); renderFooter(); renderSavedCount(); }

function visibleItems() {
  let items = state.data.items;
  if (state.tab === "saved") items = items.filter(i => state.saved.has(i.id));
  else items = items.filter(i => i.type === state.tab);
  if (state.category !== "all") items = items.filter(i => i.categories.includes(state.category));
  if (state.query) {
    const q = state.query.toLowerCase();
    items = items.filter(i => (i.title + " " + i.summary + " " + i.source).toLowerCase().includes(q));
  }
  if (state.sort === "top") {
    items = [...items].sort((a, b) => ((b.meta && b.meta.points) || 0) - ((a.meta && a.meta.points) || 0) || b.published - a.published);
  }
  return items;
}

function renderChips() {
  if (state.tab === "course") {
    const topics = [{ id: "all", label: "All" }, ...state.courses.topics];
    chipsEl.innerHTML = topics.map(t => {
      const n = t.id === "all" ? state.courses.courses.length : state.courses.courses.filter(c => c.topics.includes(t.id)).length;
      return `<button class="chip ${state.courseTopic === t.id ? "active" : ""}" data-topic="${t.id}">${t.label}<span class="n">${n}</span></button>`;
    }).join("");
    return;
  }
  const pool = state.tab === "saved" ? state.data.items.filter(i => state.saved.has(i.id)) : state.data.items.filter(i => i.type === state.tab);
  chipsEl.innerHTML = CATEGORIES.map(c => {
    const n = c.id === "all" ? pool.length : pool.filter(i => i.categories.includes(c.id)).length;
    if (c.id !== "all" && n === 0) return "";
    return `<button class="chip ${state.category === c.id ? "active" : ""}" data-cat="${c.id}">${c.label}<span class="n">${n}</span></button>`;
  }).join("");
}

function renderHighlights() {
  if (state.tab !== "news" || state.query || state.category !== "all") { highlightsEl.innerHTML = ""; return; }
  const picks = state.data.items.filter(i => i.type === "news" && i.image).slice(0, 8);
  highlightsEl.innerHTML = picks.map(i => `
    <a class="hl-card" href="${esc(i.url)}" target="_blank" rel="noopener">
      <img src="${esc(i.image)}" alt="" loading="lazy" onerror="this.remove()">
      <div class="hl-body">
        <div class="hl-src">${esc(i.source)}</div>
        <div class="hl-title">${esc(i.title)}</div>
      </div>
    </a>`).join("");
}

function renderGrid() {
  if (state.tab === "course") return renderCourses();
  const items = visibleItems();
  if (state.data.items.length === 0) return; // still loading
  if (items.length === 0) {
    grid.innerHTML = `<div class="empty"><div class="big">${state.tab === "saved" ? "⭐" : "🔍"}</div>
      <p>${state.tab === "saved" ? "Nothing saved yet — hit the ⭐ on any card." : "No matches. Try another category or search."}</p></div>`;
    return;
  }
  grid.innerHTML = items.slice(0, 120).map(cardHtml).join("");
}

function cardHtml(i) {
  const domain = safeDomain(i.url);
  const fav = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
  const media = i.type === "video"
    ? `<div class="card-media">${i.image ? `<img src="${esc(i.image)}" alt="" loading="lazy" onerror="this.remove()">` : `<div class="mono">▶</div>`}<div class="play-badge">▶️</div></div>`
    : (i.image ? `<div class="card-media"><img src="${esc(i.image)}" alt="" loading="lazy" onerror="this.parentElement.remove()"></div>` : "");
  const meta = i.meta && i.meta.points != null
    ? `<span class="meta-note">▲ ${i.meta.points}${i.meta.comments != null ? ` · 💬 <a href="${esc(i.meta.commentsUrl || i.url)}" target="_blank" rel="noopener">${i.meta.comments}</a>` : ""}</span>` : "";
  const summaryBlock = i.summary
    ? `<p class="summary"><span class="ai-label">${i.enhanced ? `✨ AI summary · ${esc(i.enhancedBy || "local model")}` : "⚡ AI summary"}</span>${esc(i.summary)}</p>` : "";
  const takeaways = (i.takeaways && i.takeaways.length)
    ? `<details class="takeaways"><summary>Key takeaways</summary><ul>${i.takeaways.map(t => `<li>${esc(t)}</li>`).join("")}</ul></details>` : "";
  const enhanceBtn = (state.mode === "server" && state.ollama.available && !i.enhanced && !String(i.id).startsWith("hn-live"))
    ? `<button class="icon-btn" data-enhance="${i.id}" title="Deeper summary with your local Ollama model">✨</button>` : "";
  return `
  <article class="card ${state.read.has(i.id) ? "read" : ""}" data-id="${i.id}">
    ${media}
    <div class="card-body">
      <div class="card-top">
        <img class="fav" src="${fav}" alt="" loading="lazy" onerror="this.remove()">
        <span class="src">${esc(i.source)}</span>
        <span class="time" title="${new Date(i.published).toLocaleString()}">${timeAgo(i.published)}</span>
      </div>
      <h3><a href="${esc(i.url)}" target="_blank" rel="noopener" data-read="${i.id}">${esc(i.title)}</a></h3>
      ${summaryBlock}
      ${takeaways}
      <div class="cats">${i.categories.map(c => `<span class="cat" data-cat="${c}">${catLabel(c)}</span>`).join("")}</div>
      <div class="card-actions">
        <button class="icon-btn ${state.saved.has(i.id) ? "saved" : ""}" data-save="${i.id}" title="Save for later">${state.saved.has(i.id) ? "⭐" : "☆"}</button>
        <button class="icon-btn" data-copy="${esc(i.url)}" title="Copy link">🔗</button>
        ${enhanceBtn}
        ${meta}
        ${!meta ? `<a class="open-link" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(domain)} ↗</a>` : ""}
      </div>
    </div>
  </article>`;
}

function renderCourses() {
  let list = state.courses.courses;
  if (state.courseTopic !== "all") list = list.filter(c => c.topics.includes(state.courseTopic));
  if (state.query) {
    const q = state.query.toLowerCase();
    list = list.filter(c => (c.title + c.provider + c.blurb).toLowerCase().includes(q));
  }
  if (list.length === 0) {
    grid.innerHTML = `<div class="empty"><div class="big">🎓</div><p>No courses match.</p></div>`;
    return;
  }
  grid.innerHTML = list.map(c => `
  <article class="card">
    <div class="card-body">
      <div class="card-top">
        <span class="course-provider">${esc(c.provider)}</span>
        <span class="time">${esc(c.format)}</span>
      </div>
      <h3><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a></h3>
      <p class="summary">${esc(c.blurb)}</p>
      <div class="cats">${c.topics.map(t => `<span class="cat">${esc(topicLabel(t))}</span>`).join("")}
        <span class="cat course-level">${esc(c.level)}</span></div>
      <div class="card-actions">
        <span class="meta-note">100% free</span>
        <a class="open-link" href="${esc(c.url)}" target="_blank" rel="noopener">Start learning ↗</a>
      </div>
    </div>
  </article>`).join("");
}

function renderFooter() {
  const el = $("#sourceHealth");
  if (!state.data.sources || state.data.sources.length === 0) { el.innerHTML = ""; return; }
  el.innerHTML = state.data.sources.map(s =>
    `<span class="src-pill ${s.ok ? "" : "fail"}" title="${s.ok ? s.count + " items" : esc(s.error || "failed")}">${s.ok ? "●" : "○"} ${esc(s.name)}</span>`).join("");
}

function renderSavedCount() {
  $("#savedCount").textContent = state.saved.size || "";
}

function setStatus(msg) {
  const dot = $("#statusDot"), text = $("#statusText");
  if (msg) { text.textContent = msg; return; }
  if (!state.data.updated) { dot.className = "dot"; text.textContent = "waiting for first fetch…"; return; }
  dot.className = "dot ok";
  const mode = state.mode === "server"
    ? (state.ollama.available ? `local · ✨ ${state.ollama.model}` : "local · auto-refresh 30m")
    : "online · updates every 6h";
  text.textContent = `updated ${timeAgo(state.data.updated)} · ${mode}`;
}

/* ---------- Helpers ---------- */

function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function safeDomain(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }
function catLabel(id) { const c = CATEGORIES.find(x => x.id === id); return c ? c.label.replace(/^\S+\s/, "") : id; }
function topicLabel(id) { const t = state.courses.topics.find(x => x.id === id); return t ? t.label : id; }

function timeAgo(ts) {
  const s = Math.max(1, (Date.now() - ts) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`;
  return new Date(ts).toLocaleDateString();
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 2200);
}

function persist() {
  localStorage.setItem("hub.saved", JSON.stringify([...state.saved]));
  localStorage.setItem("hub.read", JSON.stringify([...state.read].slice(-500)));
}

/* ---------- Events ---------- */

$("#tabs").addEventListener("click", e => {
  const btn = e.target.closest(".tab");
  if (!btn) return;
  state.tab = btn.dataset.tab;
  state.category = "all";
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === btn));
  renderAll();
});

chipsEl.addEventListener("click", e => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  if (chip.dataset.topic) state.courseTopic = chip.dataset.topic;
  else state.category = chip.dataset.cat;
  renderChips(); renderGrid(); renderHighlights();
});

$("#search").addEventListener("input", e => { state.query = e.target.value.trim(); renderGrid(); renderHighlights(); });
$("#sort").addEventListener("change", e => { state.sort = e.target.value; renderGrid(); });

document.addEventListener("keydown", e => {
  if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); $("#search").focus(); }
});

$("#refreshBtn").addEventListener("click", async () => {
  const btn = $("#refreshBtn");
  btn.disabled = true; setStatus("refreshing…");
  try {
    if (state.mode === "server") {
      await fetch("api/refresh", { method: "POST" });
      await loadServerNews();
    } else {
      await loadStaticNews();
    }
    renderAll(); toast("Feeds refreshed");
  } catch { toast("Refresh failed — check your connection"); }
  btn.disabled = false; setStatus();
});

grid.addEventListener("click", async e => {
  const save = e.target.closest("[data-save]");
  if (save) {
    const id = save.dataset.save;
    state.saved.has(id) ? state.saved.delete(id) : state.saved.add(id);
    persist(); renderSavedCount();
    save.classList.toggle("saved"); save.textContent = state.saved.has(id) ? "⭐" : "☆";
    return;
  }
  const copy = e.target.closest("[data-copy]");
  if (copy) {
    try { await navigator.clipboard.writeText(copy.dataset.copy); toast("Link copied"); } catch { toast("Couldn't copy"); }
    return;
  }
  const read = e.target.closest("[data-read]");
  if (read) {
    state.read.add(read.dataset.read); persist();
    read.closest(".card").classList.add("read");
    return; // let the link open
  }
  const enhance = e.target.closest("[data-enhance]");
  if (enhance) {
    const id = enhance.dataset.enhance;
    enhance.disabled = true; enhance.textContent = "…";
    try {
      const res = await fetch("api/enhance", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
      if (!res.ok) throw new Error((await res.json()).error);
      const result = await res.json();
      const item = state.data.items.find(x => x.id === id);
      if (item) { item.summary = result.summary; item.takeaways = result.takeaways; item.enhanced = true; item.enhancedBy = result.model; }
      renderGrid(); toast("✨ Summary upgraded by " + (result.model || "local model"));
    } catch (err) { toast("Ollama: " + err.message); enhance.disabled = false; enhance.textContent = "✨"; }
    return;
  }
  const cat = e.target.closest(".cat[data-cat]");
  if (cat && state.tab !== "course") {
    state.category = cat.dataset.cat;
    renderChips(); renderGrid(); renderHighlights();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

/* Poll while the very first fetch is happening server-side */
async function waitForFirstData() {
  if (state.mode !== "server" || state.data.items.length > 0) return;
  for (let i = 0; i < 24; i++) {
    await new Promise(r => setTimeout(r, 5000));
    await loadServerNews();
    if (state.data.items.length > 0) { renderAll(); setStatus(); return; }
  }
}

detectAndLoad().then(waitForFirstData);
