// Summaries and key takeaways.
// Baseline: fast extractive summarizer (works everywhere, including GitHub Actions).
// Optional: deeper summaries via a local Ollama model when one is running.

const STOPWORDS = new Set(("a,an,the,and,or,but,if,then,else,when,while,of,to,in,on,at,by,for,with,about,against,into,through,during,before,after,above,below,from,up,down,out,off,over,under,again,further,once,here,there,all,any,both,each,few,more,most,other,some,such,no,nor,not,only,own,same,so,than,too,very,can,will,just,is,are,was,were,be,been,being,have,has,had,having,do,does,did,doing,it,its,this,that,these,those,i,you,he,she,we,they,them,his,her,their,our,your,my,as,also,what,which,who,whom,how,why,where,would,could,should,may,might,must,shall,new,one,two,says,said,like,get,got,make,made").split(","));

function stripHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map(s => s.trim())
    .filter(s => s.length >= 25 && s.length <= 400);
}

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z][a-z0-9'-]{1,}/g) || []).filter(w => !STOPWORDS.has(w));
}

// Extractive summary: score sentences by keyword frequency, title overlap and position.
function summarizeText(title, rawHtml, maxSummarySentences = 2, maxTakeaways = 3) {
  const text = stripHtml(rawHtml);
  const sentences = splitSentences(text);
  if (sentences.length === 0) {
    return { summary: text.slice(0, 280), takeaways: [] };
  }

  const freq = {};
  for (const w of tokenize(text)) freq[w] = (freq[w] || 0) + 1;
  const titleWords = new Set(tokenize(title || ""));

  const scored = sentences.map((s, i) => {
    const words = tokenize(s);
    if (words.length === 0) return { s, i, score: 0 };
    let score = 0;
    for (const w of words) {
      score += (freq[w] || 0);
      if (titleWords.has(w)) score += 2;
    }
    score = score / Math.sqrt(words.length);      // length normalization
    score += Math.max(0, 3 - i) * 0.75;           // early sentences matter in news
    return { s, i, score };
  });

  const ranked = [...scored].sort((a, b) => b.score - a.score);
  const summaryPicks = ranked.slice(0, maxSummarySentences).sort((a, b) => a.i - b.i);
  const summary = summaryPicks.map(p => p.s).join(" ").slice(0, 420);

  const used = new Set(summaryPicks.map(p => p.i));
  const takeaways = [];
  for (const p of ranked) {
    if (takeaways.length >= maxTakeaways) break;
    if (used.has(p.i)) continue;
    const t = p.s.length > 180 ? p.s.slice(0, 177).replace(/\s+\S*$/, "") + "…" : p.s;
    if (takeaways.some(x => similar(x, t))) continue;
    takeaways.push(t);
    used.add(p.i);
  }
  return { summary, takeaways };
}

function similar(a, b) {
  const A = new Set(tokenize(a)), B = new Set(tokenize(b));
  if (A.size === 0 || B.size === 0) return false;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size) > 0.6;
}

// ---------- Optional local Ollama enhancement ----------

const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";

async function ollamaStatus() {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { available: false };
    const data = await res.json();
    const models = (data.models || []).map(m => m.name);
    const model = process.env.OLLAMA_MODEL || models[0] || null;
    return { available: models.length > 0, model, models };
  } catch {
    return { available: false };
  }
}

async function ollamaEnhance(item) {
  const status = await ollamaStatus();
  if (!status.available) throw new Error("Ollama is not running or has no models");
  const context = stripHtml(item.content || item.summary || "").slice(0, 4000);
  const prompt = [
    "You summarize AI industry news for a developer-focused portal.",
    "Given this article, respond with ONLY valid JSON of the shape:",
    '{"summary": "2-3 sentence plain-English summary", "takeaways": ["key point 1", "key point 2", "key point 3"]}',
    "",
    `Title: ${item.title}`,
    `Source: ${item.source}`,
    `Content: ${context || "(no body text — summarize what the title implies, cautiously)"}`
  ].join("\n");

  const res = await fetch(`${OLLAMA_HOST}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: status.model, prompt, stream: false, format: "json", options: { temperature: 0.3 } }),
    signal: AbortSignal.timeout(90000)
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const data = await res.json();
  const parsed = JSON.parse(data.response);
  return {
    summary: String(parsed.summary || "").slice(0, 600),
    takeaways: (Array.isArray(parsed.takeaways) ? parsed.takeaways : []).slice(0, 4).map(t => String(t).slice(0, 220)),
    model: status.model
  };
}

module.exports = { summarizeText, stripHtml, ollamaStatus, ollamaEnhance };
