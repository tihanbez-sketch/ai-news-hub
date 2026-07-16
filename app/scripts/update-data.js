// Fetches all sources and writes public/data/news.json.
// Used by the local server at refresh time and by the GitHub Actions
// workflow that keeps the online (GitHub Pages) version updated.

const fs = require("fs");
const path = require("path");
const { fetchAll } = require("../lib/fetcher");

async function main() {
  console.log("Fetching all sources...");
  const data = await fetchAll();
  const okCount = data.sources.filter(s => s.ok).length;
  for (const s of data.sources) {
    console.log(s.ok ? `  ok   ${s.name} (${s.count} items)` : `  FAIL ${s.name}: ${s.error}`);
  }
  console.log(`${data.items.length} items from ${okCount}/${data.sources.length} sources`);
  if (okCount === 0) {
    console.error("Every source failed — keeping the previous data file.");
    process.exit(1);
  }
  const out = path.join(__dirname, "..", "public", "data", "news.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(data));
  console.log(`Wrote ${out}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
