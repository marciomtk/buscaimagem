import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface ImageResult {
  id: string;
  thumbnail: string;
  title: string;
  source: string;
  url: string;
}

// DuckDuckGo Image Search (no API key needed, requires VQD token)
async function fetchDuckDuckGoImages(query: string): Promise<ImageResult[]> {
  // Step 1: Get VQD token from DDG search page
  const pageRes = await fetch(
    `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`,
    {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
      },
    }
  );

  if (!pageRes.ok) {
    throw new Error(`DDG page failed: ${pageRes.status}`);
  }

  const pageHtml = await pageRes.text();

  // Extract VQD token
  const vqdMatch =
    pageHtml.match(/vqd=["']([^"']+)["']/) ||
    pageHtml.match(/vqd\\?=\\?"([^"\\]+)/) ||
    pageHtml.match(/data-vqd="([^"]+)"/) ||
    pageHtml.match(/"vqd":"([^"]+)"/) ||
    pageHtml.match(/vqd:(["'])([^"']+)\1/);

  if (!vqdMatch) {
    throw new Error("Could not extract VQD token from DDG");
  }

  const vqd = vqdMatch[vqdMatch.length - 1];

  // Step 2: Fetch images JSON
  const imgRes = await fetch(
    `https://duckduckgo.com/i.js?q=${encodeURIComponent(query)}&vqd=${encodeURIComponent(vqd)}&o=json&p=1&f=,,,,,`,
    {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
        "Accept": "application/json, */*",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
        "Referer": "https://duckduckgo.com/",
      },
    }
  );

  if (!imgRes.ok) {
    throw new Error(`DDG images failed: ${imgRes.status}`);
  }

  const data = await imgRes.json();

  if (!data.results || data.results.length === 0) {
    throw new Error("No results from DDG");
  }

  return data.results.slice(0, 8).map((r: Record<string, string>, i: number) => ({
    id: `ddg-${i}`,
    thumbnail: r.thumbnail || r.image,
    title: r.title || `${query} - Imagem ${i + 1}`,
    source: "DuckDuckGo",
    url: r.image || r.thumbnail,
  }));
}

// Wikimedia Commons API (fully free, no key needed, proper REST API)
async function fetchWikimediaImages(query: string): Promise<ImageResult[]> {
  const apiUrl = new URL("https://commons.wikimedia.org/w/api.php");
  apiUrl.searchParams.set("action", "query");
  apiUrl.searchParams.set("generator", "search");
  apiUrl.searchParams.set("gsrsearch", query);
  apiUrl.searchParams.set("gsrnamespace", "6");
  apiUrl.searchParams.set("gsrlimit", "20");
  apiUrl.searchParams.set("prop", "imageinfo");
  apiUrl.searchParams.set("iiprop", "url|thumburl|extmetadata");
  apiUrl.searchParams.set("iiurlwidth", "400");
  apiUrl.searchParams.set("format", "json");
  apiUrl.searchParams.set("origin", "*");

  const res = await fetch(apiUrl.toString(), {
    headers: {
      "User-Agent": "ImageSearchBot/1.0",
      "Accept": "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Wikimedia failed: ${res.status}`);
  }

  const data = await res.json();

  if (!data.query?.pages) {
    throw new Error("No pages in Wikimedia response");
  }

  const pages = Object.values(data.query.pages) as Array<Record<string, unknown>>;

  const images: ImageResult[] = [];

  for (const page of pages) {
    if (images.length >= 8) break;

    const info = (page.imageinfo as Array<Record<string, unknown>>)?.[0];
    if (!info) continue;

    const thumbUrl = info.thumburl as string || info.url as string;
    const url = info.url as string;

    if (!thumbUrl || !url) continue;

    // Skip non-image files
    const ext = url.toLowerCase().split("?")[0].split(".").pop() || "";
    if (!["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) continue;

    const meta = info.extmetadata as Record<string, { value: string }> | undefined;
    const title = (meta?.ObjectName?.value || page.title as string || `${query} - Imagem ${images.length + 1}`)
      .replace("File:", "")
      .replace(/\.(jpg|jpeg|png|webp|gif)$/i, "");

    images.push({
      id: `wiki-${images.length}`,
      thumbnail: thumbUrl,
      title: title,
      source: "Wikimedia Commons",
      url: url,
    });
  }

  if (images.length === 0) {
    throw new Error("No usable images from Wikimedia");
  }

  return images;
}

// Google Images scraping (server-side only)
async function fetchGoogleImages(query: string): Promise<ImageResult[]> {
  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=isch&num=10&hl=pt-BR`;

  const res = await fetch(searchUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
    },
  });

  if (!res.ok) {
    throw new Error(`Google failed: ${res.status}`);
  }

  const html = await res.text();

  // Extract image data from Google's JSON data embedded in the page
  const images: ImageResult[] = [];

  // Method: extract from AF_initDataCallback
  const jsonBlocks: string[] = [];
  const afPattern = /AF_initDataCallback\(\{[^}]*data:([\s\S]*?)\}\s*\);/g;
  let afMatch;
  while ((afMatch = afPattern.exec(html)) !== null) {
    jsonBlocks.push(afMatch[1]);
  }

  // Try to find image URLs in the raw HTML
  // Google embeds them as data URIs or https URLs in script blocks
  const urlPattern = /"(https:\/\/[^"\\]+\.(?:jpg|jpeg|png|webp)(?:\?[^"\\]*)?)",(\d+),(\d+)/g;
  let urlMatch;
  const seen = new Set<string>();

  while ((urlMatch = urlPattern.exec(html)) !== null && images.length < 8) {
    const imgUrl = urlMatch[1];
    const w = parseInt(urlMatch[2], 10);
    const h = parseInt(urlMatch[3], 10);

    // Filter thumbnails by size (skip small icons)
    if (w > 100 && h > 100 && !seen.has(imgUrl)) {
      seen.add(imgUrl);
      images.push({
        id: `google-${images.length}`,
        thumbnail: imgUrl,
        title: `${query} - Imagem ${images.length + 1}`,
        source: "Google Images",
        url: imgUrl,
      });
    }
  }

  if (images.length === 0) {
    throw new Error("No images extracted from Google");
  }

  return images;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const url = new URL(req.url);
  const query = url.searchParams.get("q");

  if (!query) {
    return new Response(
      JSON.stringify({ error: "Query parameter 'q' is required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const errors: string[] = [];
  let images: ImageResult[] = [];

  // 1. Try DuckDuckGo
  try {
    images = await fetchDuckDuckGoImages(query);
    console.log(`DDG: found ${images.length} images`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("DDG failed:", msg);
    errors.push(`DDG: ${msg}`);
  }

  // 2. Try Google Images
  if (images.length === 0) {
    try {
      images = await fetchGoogleImages(query);
      console.log(`Google: found ${images.length} images`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("Google failed:", msg);
      errors.push(`Google: ${msg}`);
    }
  }

  // 3. Try Wikimedia Commons
  if (images.length === 0) {
    try {
      images = await fetchWikimediaImages(query);
      console.log(`Wikimedia: found ${images.length} images`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("Wikimedia failed:", msg);
      errors.push(`Wikimedia: ${msg}`);
    }
  }

  return new Response(
    JSON.stringify({ images, debug: errors }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
