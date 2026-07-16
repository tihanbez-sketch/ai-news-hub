// Source registry + category definitions + keyword categorizer.
// Add or remove sources here — everything else adapts automatically.

const CATEGORIES = [
  {
    id: "agents",
    label: "AI Agents",
    match: /\b(agents?|agentic|mcp|model context protocol|tool[- ]?(use|call\w*)|multi[- ]agent|autonomous|browser[- ]use|computer[- ]use|orchestrat\w*|swarm)\b/i
  },
  {
    id: "coding",
    label: "Coding & Dev",
    match: /\b(cod(e|ing|egen)|programm\w*|developer|dev ?tools?|copilot|cursor|windsurf|ide|github|vs ?code|sdk|cli|software engineer\w*|pull request|refactor\w*|vibe[- ]cod\w*|claude code|codex)\b/i
  },
  {
    id: "llms",
    label: "LLMs & Models",
    match: /\b(llms?|large language|gpt[-\d.o]*|chatgpt|claude|gemini|llama|mistral|qwen|deepseek|grok|kimi|foundation model|frontier model|fine[- ]?tun\w*|rag|retrieval|context window|tokens?|inference|reasoning|benchmarks?|transformers?|prompt\w*|embedding\w*)\b/i
  },
  {
    id: "research",
    label: "Research",
    match: /\b(arxiv|papers?|research\w*|study|dataset|breakthrough|state[- ]of[- ]the[- ]art|sota|neural network\w*)\b/i
  },
  {
    id: "media",
    label: "Generative Media",
    match: /\b(image gen\w*|text[- ]to[- ](image|video|speech|3d)|diffusion|video model|sora|veo|midjourney|flux|stable diffusion|tts|voice|speech|music gen\w*|audio model|multimodal|comfyui|avatar)\b/i
  },
  {
    id: "opensource",
    label: "Open Source",
    match: /\b(open[- ]?sourc\w*|open[- ]?weights?|hugging ?face|apache[- ]2|mit licen\w*|self[- ]host\w*|local(ly)?[- ]run\w*|ollama|llama\.cpp|vllm|lm studio)\b/i
  },
  {
    id: "hardware",
    label: "Hardware & Compute",
    match: /\b(gpus?|nvidia|amd|tpus?|chips?|semiconductor\w*|data ?cent\w*|compute|cuda|blackwell|h100|b200|vram|silicon)\b/i
  },
  {
    id: "industry",
    label: "Business & Policy",
    match: /\b(funding|raises?d?|series [a-e]\b|acquisition|acquir\w*|lawsuit|regulat\w*|policy|copyright|valuation|ipo|partnership|revenue|enterprise|layoffs?|antitrust|safety)\b/i
  },
  {
    id: "other",
    label: "More AI",
    match: null // fallback bucket
  }
];

// Broad "is this AI-related?" filter used for general-audience firehoses like Hacker News.
const AI_RELATED = /\b(ai|a\.i\.|llms?|gpt[-\d.o]*|chatgpt|claude|gemini|llama|mistral|deepseek|qwen|grok|openai|anthropic|agents?|agentic|neural|machine learning|deep learning|diffusion|transformers?|chatbot|copilot|cursor|rag|embeddings?|inference|fine-?tun\w*|multimodal|ollama|hugging ?face|stable diffusion|midjourney|whisper|tts|text-to-\w+|genai|generative)\b/i;

const SOURCES = [
  // ---------- News ----------
  { id: "techcrunch",  name: "TechCrunch AI",     type: "news",  kind: "rss", url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { id: "venturebeat", name: "VentureBeat AI",    type: "news",  kind: "rss", url: "https://venturebeat.com/category/ai/feed/" },
  { id: "verge",       name: "The Verge AI",      type: "news",  kind: "rss", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
  { id: "arstechnica", name: "Ars Technica AI",   type: "news",  kind: "rss", url: "https://arstechnica.com/ai/feed/" },
  { id: "mittr",       name: "MIT Tech Review",   type: "news",  kind: "rss", url: "https://www.technologyreview.com/topic/artificial-intelligence/feed" },
  { id: "marktechpost",name: "MarkTechPost",      type: "news",  kind: "rss", url: "https://www.marktechpost.com/feed/" },
  { id: "hfblog",      name: "Hugging Face Blog", type: "news",  kind: "rss", url: "https://huggingface.co/blog/feed.xml", hint: ["opensource"] },
  { id: "googleai",    name: "Google AI Blog",    type: "news",  kind: "rss", url: "https://blog.google/technology/ai/rss/" },
  { id: "openai",      name: "OpenAI News",       type: "news",  kind: "rss", url: "https://openai.com/news/rss.xml", hint: ["llms"] },
  { id: "simonw",      name: "Simon Willison",    type: "news",  kind: "rss", url: "https://simonwillison.net/atom/everything/", hint: ["coding"] },
  { id: "githubblog",  name: "GitHub Blog AI",    type: "news",  kind: "rss", url: "https://github.blog/ai-and-ml/feed/", hint: ["coding"] },
  { id: "hn",          name: "Hacker News",       type: "news",  kind: "hn" },
  // Reddit's JSON API 403s scripted clients; the RSS endpoint stays open.
  { id: "localllama",  name: "r/LocalLLaMA",      type: "news",  kind: "rss", url: "https://www.reddit.com/r/LocalLLaMA/top/.rss?t=day", hint: ["opensource"], limit: 12, maxAgeDays: 3 },
  { id: "arxiv-ai",    name: "arXiv cs.AI",       type: "news",  kind: "rss", url: "https://rss.arxiv.org/rss/cs.AI", hint: ["research"], limit: 8, maxAgeDays: 4 },
  { id: "arxiv-cl",    name: "arXiv cs.CL",       type: "news",  kind: "rss", url: "https://rss.arxiv.org/rss/cs.CL", hint: ["research"], limit: 8, maxAgeDays: 4 },

  // ---------- Videos (YouTube channel RSS) ----------
  { id: "yt-2minpapers", name: "Two Minute Papers", type: "video", kind: "rss", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCbfYPyITQ-7l4upoX8nvctg", maxAgeDays: 45 },
  { id: "yt-yannic",     name: "Yannic Kilcher",    type: "video", kind: "rss", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCZHmQk67mSJgfCCTn7xBfew", maxAgeDays: 180 },
  { id: "yt-aiexplained",name: "AI Explained",      type: "video", kind: "rss", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCNJ1Ymd5yFuUPtn21xtRbbw", maxAgeDays: 60 },
  // Karpathy uploads rarely but his lectures are evergreen — keep a wide window.
  { id: "yt-karpathy",   name: "Andrej Karpathy",   type: "video", kind: "rss", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCXUPKJO5MZQN11PqgIvyuvQ", maxAgeDays: 730 },
  { id: "yt-3b1b",       name: "3Blue1Brown",       type: "video", kind: "rss", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCYO_jab_esuFRV4b17AJtAw", maxAgeDays: 120 },
  { id: "yt-fireship",   name: "Fireship",          type: "video", kind: "rss", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA", maxAgeDays: 45, filterAI: true },
  { id: "yt-ibm",        name: "IBM Technology",    type: "video", kind: "rss", url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCKWaEZ-_VweaEx1j62do_vQ", maxAgeDays: 30, filterAI: true }
];

function categorize(text, hint) {
  const cats = [];
  for (const c of CATEGORIES) {
    if (c.match && c.match.test(text)) cats.push(c.id);
  }
  if (hint) for (const h of hint) if (!cats.includes(h)) cats.unshift(h);
  if (cats.length === 0) cats.push("other");
  return cats;
}

module.exports = { SOURCES, CATEGORIES, AI_RELATED, categorize };
