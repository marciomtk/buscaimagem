/**
 * Extracts file extension from a URL.
 * @param {string} url
 * @returns {string}
 */
function getExtension(url) {
  try {
    const pathname = new URL(url).pathname;
    const ext = pathname.split(".").pop().toLowerCase().split("?")[0];
    return ["jpg", "jpeg", "png", "webp", "gif", "bmp", "svg"].includes(ext)
      ? ext
      : "jpg";
  } catch {
    return "jpg";
  }
}

/**
 * Normalizes raw results into the standard output shape.
 * @param {Array<{title:string, thumbnail:string, url:string}>} raw
 * @returns {Array<{name:string, url:string, extension:string}>}
 */
function normalize(raw) {
  return raw.map((r) => ({
    name: r.title,
    url: r.url,
    extension: getExtension(r.url),
  }));
}

// ---------------------------------------------------------------------------
// Source: DuckDuckGo (requires VQD token handshake)
// ---------------------------------------------------------------------------
async function fetchDuckDuckGo(query) {
  const UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36";

  const pageRes = await fetch(
    `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`,
    {
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
      },
    }
  );

  if (!pageRes.ok) throw new Error(`DDG page: ${pageRes.status}`);

  const html = await pageRes.text();

  const vqdMatch =
    html.match(/vqd=["']([^"']+)["']/) ||
    html.match(/data-vqd="([^"]+)"/) ||
    html.match(/"vqd":"([^"]+)"/) ||
    html.match(/vqd:['"]([^'"]+)['"]/);

  if (!vqdMatch) throw new Error("VQD token not found");

  const vqd = vqdMatch[1];

  const imgRes = await fetch(
    `https://duckduckgo.com/i.js?q=${encodeURIComponent(query)}&vqd=${encodeURIComponent(vqd)}&o=json&p=1&f=,,,,,`,
    {
      headers: {
        "User-Agent": UA,
        Accept: "application/json, */*",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
        Referer: "https://duckduckgo.com/",
      },
    }
  );

  if (!imgRes.ok) throw new Error(`DDG images: ${imgRes.status}`);

  const data = await imgRes.json();

  if (!data.results?.length) throw new Error("DDG: no results");

  return data.results.slice(0, 8).map((r, i) => ({
    title: r.title || `${query} - ${i + 1}`,
    thumbnail: r.thumbnail || r.image,
    url: r.image || r.thumbnail,
  }));
}

// ---------------------------------------------------------------------------
// Source: Google Images (HTML scraping)
// ---------------------------------------------------------------------------
async function fetchGoogle(query) {
  const res = await fetch(
    `https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=isch&num=10&hl=pt-BR`,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
      },
    }
  );

  if (!res.ok) throw new Error(`Google: ${res.status}`);

  const html = await res.text();

  const seen = new Set();
  const results = [];

  const urlPattern =
    /"(https:\/\/[^"\\]+\.(?:jpg|jpeg|png|webp)(?:\?[^"\\]*)?)",(\d+),(\d+)/g;

  let m;
  while ((m = urlPattern.exec(html)) !== null && results.length < 8) {
    const url = m[1];
    const w = parseInt(m[2], 10);
    const h = parseInt(m[3], 10);
    if (w > 100 && h > 100 && !seen.has(url)) {
      seen.add(url);
      results.push({ title: `${query} - ${results.length + 1}`, thumbnail: url, url });
    }
  }

  if (!results.length) throw new Error("Google: no images extracted");
  return results;
}

// ---------------------------------------------------------------------------
// Source: Wikimedia Commons (official REST API, no key)
// ---------------------------------------------------------------------------
async function fetchWikimedia(query) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", query);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", "20");
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|thumburl|extmetadata");
  url.searchParams.set("iiurlwidth", "400");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": "ImageSearchAPI/1.0", Accept: "application/json" },
  });

  if (!res.ok) throw new Error(`Wikimedia: ${res.status}`);

  const data = await res.json();
  if (!data.query?.pages) throw new Error("Wikimedia: no pages");

  const results = [];
  const imageExts = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

  for (const page of Object.values(data.query.pages)) {
    if (results.length >= 8) break;
    const info = page.imageinfo?.[0];
    if (!info?.url) continue;

    const ext = info.url.toLowerCase().split("?")[0].split(".").pop() || "";
    if (!imageExts.has(ext)) continue;

    const meta = info.extmetadata;
    const title = (meta?.ObjectName?.value || page.title || `${query} - ${results.length + 1}`)
      .replace(/^File:/i, "")
      .replace(/\.[a-z]+$/i, "");

    results.push({ title, thumbnail: info.thumburl || info.url, url: info.url });
  }

  if (!results.length) throw new Error("Wikimedia: no usable images");
  return results;
}

// ---------------------------------------------------------------------------
// Main entry: tries sources in priority order
// ---------------------------------------------------------------------------
/**
 * Searches images from multiple sources in cascade.
 * @param {string} query
 * @returns {Promise<{results: Array<{name:string, url:string, extension:string}>, source: string, errors: string[]}>}
 */
export async function searchImages(query) {
  const errors = [];

  const sources = [
    { name: "DuckDuckGo", fn: fetchDuckDuckGo },
    { name: "Google", fn: fetchGoogle },
    { name: "Wikimedia", fn: fetchWikimedia },
  ];

  for (const { name, fn } of sources) {
    try {
      const raw = await fn(query);
      return { results: normalize(raw), source: name, errors };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[${name}] ${msg}`);
      errors.push(`${name}: ${msg}`);
    }
  }

  return { results: [], source: null, errors };
}
