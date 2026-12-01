// The mechanical model uses the same four immutable survey files on desktop and web.
const data = new Map();
await Promise.all(["test-world.json", "water-sections.json", "terrain/chunks.json", "bund-rise.bin"].map(async name => {
  const url = new URL("../assets/" + name, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error("Unable to load " + name);
  data.set(url.href, name.endsWith(".json") ? await response.text() : new Uint8Array(await response.arrayBuffer()));
}));
export function readFileSync(url) {
  if (!data.has(url.href)) throw new Error("Missing world data: " + url.href);
  return data.get(url.href);
}
