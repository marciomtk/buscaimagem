import express from "express";
import { searchImages } from "./src/imageSearch.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// ---------------------------------------------------------------------------
// GET /search
// Query params:
//   name     - product name (e.g. "Coca Cola Lata 350ml")
//   barcode  - barcode (optional, e.g. "7891234567890")
//
// Response:
//   200 { source, results: [{ name, url, extension }] }
//   400 { error }
//   404 { error, source, errors }
// ---------------------------------------------------------------------------
app.get("/search", async (req, res) => {
  const { name, barcode } = req.query;

  const parts = [name, barcode].filter(Boolean).map((s) => s.trim());

  if (!parts.length) {
    return res.status(400).json({
      error: "Forneça ao menos um dos parâmetros: name, barcode",
    });
  }

  const query = parts.join(" ");

  console.log(`[search] query="${query}"`);

  const { results, source, errors } = await searchImages(query);

  if (!results.length) {
    return res.status(404).json({
      error: "Nenhuma imagem encontrada",
      source,
      errors,
    });
  }

  return res.json({ source, total: results.length, results });
});

// ---------------------------------------------------------------------------
// GET /health
// ---------------------------------------------------------------------------
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// 404 catch-all
// ---------------------------------------------------------------------------
app.use((_req, res) => {
  res.status(404).json({ error: "Rota não encontrada" });
});

app.listen(PORT, () => {
  console.log(`Image Search API rodando em http://localhost:${PORT}`);
  console.log();
  console.log("Rotas disponíveis:");
  console.log(`  GET /search?name=<nome>&barcode=<codigo>`);
  console.log(`  GET /health`);
});
