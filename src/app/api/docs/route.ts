import { BRAND } from "@/lib/brand";

// Swagger UI for the ecommerce-svc API (spec at /api/docs/openapi.json). Set API_DOCS=off to hide it.
export const dynamic = "force-dynamic";

const SWAGGER_UI = "https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14";

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>${BRAND.name} API</title>
  <link rel="stylesheet" href="${SWAGGER_UI}/swagger-ui.css" crossorigin="anonymous" />
  <style>
    body { margin: 0; background: #f7f4ee; }
    .topbar { display: none; }
    .swagger-ui .info { margin: 32px 0 16px; }
    .swagger-ui .scheme-container { background: transparent; box-shadow: none; padding: 8px 0; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${SWAGGER_UI}/swagger-ui-bundle.js" crossorigin="anonymous"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: "/api/docs/openapi.json",
      dom_id: "#swagger-ui",
      deepLinking: true,
      docExpansion: "none",
      filter: true,
      displayRequestDuration: true,
      persistAuthorization: false,
      tryItOutEnabled: false,
      defaultModelsExpandDepth: 0,
    });
  </script>
</body>
</html>`;

export function GET() {
  if (process.env.API_DOCS?.trim().toLowerCase() === "off") return new Response("Not found.", { status: 404 });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
