import { NextResponse } from "next/server";
import { isPlanId } from "@/lib/catalog";
import { buildScenario, resolveScenario } from "@/lib/domain/fixtures";
import { getDemoSession } from "@/lib/session";
import { buildView } from "@/lib/view";

export const runtime = "nodejs";

/**
 * Judge buttons and reset. Starts a fresh scenario with a new session id,
 * so nothing from an earlier run (quotes, confirmations) carries over.
 * Request: JSON { name: "resend" | "manual" | "upgrade" | ScenarioName, planId?: PlanId }
 * planId sets the order's plan in ready_order (the plans page's "Get this eSIM" button).
 * Response: { scenario, view }
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { name?: unknown; planId?: unknown } | null;
  const scenario = resolveScenario(body?.name);
  const planId = body?.planId;
  if (!scenario) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  if (planId !== undefined && (typeof planId !== "string" || !isPlanId(planId) || scenario !== "ready_order")) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }

  const state = buildScenario(scenario, new Date(), planId === undefined ? {} : { planId });
  const session = await getDemoSession();
  await session.save(state);
  return NextResponse.json({ scenario, view: buildView(state) });
}
