import { NextResponse } from "next/server";
import { getDemoSession } from "@/lib/session";
import { buildView } from "@/lib/view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Current demo state as the UI may see it. Response: { view } */
export async function GET() {
  const session = await getDemoSession();
  return NextResponse.json({ view: buildView(session.state) }, { headers: { "Cache-Control": "no-store" } });
}
