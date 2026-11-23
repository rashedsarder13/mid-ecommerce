import { NextResponse } from "next/server";
import { buildOpenApi } from "@/server/openapi/spec";

// The OpenAPI 3.1 document of /api/v1/ecommerce-svc, generated from the live route table.
// Set API_DOCS=off to hide it (and the Swagger UI at /api/docs) in production.
export const dynamic = "force-dynamic";

export function GET() {
  if (process.env.API_DOCS?.trim().toLowerCase() === "off") return NextResponse.json({ message: "Not found." }, { status: 404 });
  return NextResponse.json(buildOpenApi(), { headers: { "Cache-Control": "public, max-age=300" } });
}
