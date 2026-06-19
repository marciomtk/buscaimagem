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
  res.status(404).type("html").send(`
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Image Search API</title>
        <style>
          body { font-family: system-ui, sans-serif; margin: 0; padding: 2rem; background: #f7f9fc; color: #111827; }
          .container { max-width: 680px; margin: 0 auto; background: #ffffff; border-radius: 16px; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.08); padding: 2rem; }
          h1 { margin-top: 0; color: #0f172a; }
          p { line-height: 1.7; }
          code { background: #e2e8f0; padding: 0.2rem 0.4rem; border-radius: 6px; }
          .routes { margin-top: 1.5rem; padding: 1rem; background: #f8fafc; border-radius: 12px; }
          .route { margin-bottom: 0.75rem; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>Bem-vindo à Image Search API</h1>
          <p>Esta rota não existe, mas não se preocupe! Você pode usar os seguintes endpoints disponíveis.</p>
          <div class="routes">
            <div class="route"><strong>GET /search</strong><br />Use query params <code>name</code> e/ou <code>barcode</code> para buscar imagens.</div>
            <div class="route"><strong>GET /health</strong><br />Verifica se a API está funcionando.</div>
          </div>
          <p>Exemplo de uso:</p>
          <pre><code>/search?name=Coca%20Cola%20Lata%20350ml</code></pre>
          <p>Se precisar, envie <code>name</code> ou <code>barcode</code> e a API retornará as imagens encontradas.</p>
        </div>
      </body>
    </html>
  `);
});

app.listen(PORT, () => {
  console.log(`Image Search API rodando em http://localhost:${PORT}`);
  console.log();
  console.log("Rotas disponíveis:");
  console.log(`  GET /search?name=<nome>&barcode=<codigo>`);
  console.log(`  GET /health`);
});
