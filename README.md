# ⚡ AI News Hub

A **visual, interactive, auto-updating portal** for staying current with AI — with an
**AI-generated summary and key takeaways for every headline**, while always linking to
the original source.

- 📰 **News** from 15+ curated sources: TechCrunch AI, VentureBeat, The Verge, Ars Technica,
  MIT Tech Review, MarkTechPost, Hugging Face, Google AI, OpenAI, Simon Willison, GitHub Blog,
  Hacker News, r/LocalLLaMA, arXiv (cs.AI / cs.CL)
- 🎬 **Videos** from top AI YouTube channels (Two Minute Papers, Yannic Kilcher, AI Explained,
  Karpathy, 3Blue1Brown, Fireship, IBM Technology)
- 🎓 **Free courses** — a curated learning path (Hugging Face, DeepLearning.AI, Karpathy,
  fast.ai, Microsoft, Stanford, MIT, Anthropic Academy, and more)
- 🗂️ **Categories**: AI Agents · Coding & Dev · LLMs & Models · Research · Generative Media ·
  Open Source · Hardware & Compute · Business & Policy
- ⚡ **AI summaries + key takeaways** on every card (fast extractive engine), with optional
  **deeper summaries via your local Ollama model** (✨ button) when Ollama is running
- ⭐ Save-for-later, read tracking, search (`/`), popularity sort, per-category counts
- 🔄 **Self-updating**: every 30 minutes locally, every 6 hours online

## How to use (Pinokio)

1. **Install** — installs dependencies and pre-fetches the news
2. **Start** — launches the portal and opens **Open Web UI**
3. The server auto-refreshes feeds every 30 minutes; the ⟳ button forces a refresh
4. **Local Sharing** is enabled: other devices on your network can open the shown proxy URL

Optional: if [Ollama](https://ollama.com) is running with any model, every card gets a ✨
button that rewrites the summary + takeaways with your local LLM. Set `OLLAMA_MODEL` to pick
a specific model.

## Put it online (free, stays updated while your PC is off)

The same app doubles as a static site, refreshed by GitHub Actions:

1. Push this folder to a **public GitHub repository**
2. In the repo: **Settings → Pages → Source: GitHub Actions**
3. Done. The bundled workflow (`.github/workflows/update-news.yml`) re-fetches all sources
   **every 6 hours** and redeploys to `https://<user>.github.io/<repo>/`

The static version reads `data/news.json` and adds a live Hacker News layer client-side.
(Ollama enhancement is a local-only feature.)

## Customizing

- **Sources**: edit `app/lib/feeds.js` — add any RSS feed or YouTube channel
  (`https://www.youtube.com/feeds/videos.xml?channel_id=...`)
- **Courses**: edit `app/public/data/courses.json`
- **Categories/keywords**: edit `CATEGORIES` in `app/lib/feeds.js`

## API

The local server exposes a small JSON API (replace `8790` with the port Pinokio assigned —
it's shown in the terminal and in the Open Web UI link).

| Endpoint | Method | Description |
|---|---|---|
| `/api/news` | GET | All items with summaries, takeaways, categories, source health |
| `/api/status` | GET | Mode, last update time, source health, Ollama availability |
| `/api/refresh` | POST | Force a re-fetch of every source |
| `/api/enhance` | POST `{"id": "<itemId>"}` | Regenerate one item's summary via local Ollama |

### JavaScript

```javascript
const res = await fetch("http://127.0.0.1:8790/api/news");
const { items } = await res.json();
const agents = items.filter(i => i.categories.includes("agents"));
console.log(agents.map(i => `${i.title} — ${i.summary}`));

// Deeper summary for one item via local Ollama
await fetch("http://127.0.0.1:8790/api/enhance", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ id: agents[0].id })
});
```

### Python

```python
import requests

news = requests.get("http://127.0.0.1:8790/api/news").json()
for item in news["items"][:10]:
    print(item["title"], "->", item["url"])
    print("  summary:", item["summary"])
    print("  takeaways:", item["takeaways"])

requests.post("http://127.0.0.1:8790/api/refresh")  # force refresh
```

### Curl

```bash
curl http://127.0.0.1:8790/api/news
curl http://127.0.0.1:8790/api/status
curl -X POST http://127.0.0.1:8790/api/refresh
curl -X POST http://127.0.0.1:8790/api/enhance \
  -H "content-type: application/json" -d '{"id":"<itemId>"}'
```

## Item shape

```json
{
  "id": "abc123",
  "type": "news | video",
  "source": "TechCrunch AI",
  "title": "…",
  "url": "https://original-source…",
  "published": 1770000000000,
  "categories": ["agents", "llms"],
  "summary": "AI-generated summary…",
  "takeaways": ["point 1", "point 2", "point 3"],
  "image": "https://…",
  "meta": { "points": 120, "comments": 45 }
}
```

## Notes

- Summaries and takeaways are AI-generated — always verify at the original source (every
  card links to it).
- Feeds that fail are skipped gracefully and shown hollow (○) in the footer health strip.
- Troubleshooting: check the `logs/` folder (`logs/api/start.js/latest` etc.).
