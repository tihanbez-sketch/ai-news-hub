// AI News Hub — local server.
// Serves the portal UI, keeps the news data fresh in the background,
// and exposes a small JSON API (documented in README.md).

const express = require("express");
const fs = require("fs");
const path = require("path");
const { fetchAll } = require("./lib/fetcher");
const { ollamaStatus, ollamaEnhance } = require("./lib/summarize");

const PORT = parseInt(process.env.PORT || "8790", 10);
const HOST = "127.0.0.1";
const REFRESH_MS = 30 * 60 * 1000;

const DATA_FILE = path.join(__dirname, "public", "data", "news.json");
const ENHANCED_FILE = path.join(__dirname, "public", "data", "enhanced.json");

const app = express();
app.use(express.json());

let news = { updated: 0, sources: [], items: [] };
let enhanced = {};
let refreshing = false;

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

function applyEnhancements(data) {
  const items = data.items.map(it => enhanced[it.id]
    ? { ...it, summary: enhanced[it.id].summary, takeaways: enhanced[it.id].takeaways, enhanced: true, enhancedBy: enhanced[it.id].model }
    : it);
  return { ...data, items };
}

async function refresh(reason) {
  if (refreshing) return false;
  refreshing = true;
  try {
    console.log(`[refresh] ${reason}`);
    const data = await fetchAll();
    news = data;
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(data));
    const ok = data.sources.filter(s => s.ok).length;
    console.log(`[refresh] done: ${data.items.length} items from ${ok}/${data.sources.length} sources`);
    return true;
  } catch (err) {
    console.error("[refresh] failed:", err.message);
    return false;
  } finally {
    refreshing = false;
  }
}

// ---------- API ----------

app.get("/api/news", (req, res) => {
  res.json(applyEnhancements(news));
});

app.post("/api/refresh", async (req, res) => {
  const ok = await refresh("manual refresh via API");
  res.json({ ok, updated: news.updated, count: news.items.length });
});

app.get("/api/status", async (req, res) => {
  const ollama = await ollamaStatus();
  res.json({
    mode: "server",
    updated: news.updated,
    count: news.items.length,
    refreshing,
    refreshEveryMs: REFRESH_MS,
    sources: news.sources,
    ollama
  });
});

// Deeper AI summary for one item via local Ollama (optional feature).
app.post("/api/enhance", async (req, res) => {
  const { id } = req.body || {};
  const item = news.items.find(it => it.id === id);
  if (!item) return res.status(404).json({ error: "unknown item id" });
  if (enhanced[id]) return res.json({ ok: true, ...enhanced[id], cached: true });
  try {
    const result = await ollamaEnhance(item);
    enhanced[id] = result;
    fs.writeFileSync(ENHANCED_FILE, JSON.stringify(enhanced));
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

app.use(express.static(path.join(__dirname, "public")));

// ---------- Boot ----------

news = loadJson(DATA_FILE, news);
enhanced = loadJson(ENHANCED_FILE, {});

app.listen(PORT, HOST, () => {
  console.log(`AI News Hub running at http://${HOST}:${PORT}`);
  const stale = Date.now() - (news.updated || 0) > REFRESH_MS;
  if (stale) refresh("startup (data missing or stale)");
  setInterval(() => refresh("scheduled 30-minute refresh"), REFRESH_MS);
});
