import { NextResponse } from "next/server";
import { checkTraffic } from "@/lib/server/viabilita";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Controllo viabilità zona sede (Arenzano), senza chiavi né segreti:
// la logica vive in lib/server/viabilita.ts ed è riusata dal cron.
export async function GET() {
  return NextResponse.json(await checkTraffic(), {
    headers: { "cache-control": "no-store" },
  });
}
