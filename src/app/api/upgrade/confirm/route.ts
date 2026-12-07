import { NextResponse } from "next/server";
import type { ErrorCode } from "@/lib/domain/errors";
import { getDemoSession } from "@/lib/session";
import { confirmUpgrade } from "@/lib/upgrade/confirm";
import { buildView } from "@/lib/view";

export const runtime = "nodejs";

const STATUS: Partial<Record<ErrorCode, number>> = {
  INVALID_INPUT: 400,
  QUOTE_NOT_FOUND: 404,
  LINE_NOT_ACTIVE: 409,
  QUOTE_STALE: 409,
};

/**
 * The user's "Confirm upgrade" button. The only path that changes a line's plan.
 * Request: JSON { quoteId }
 * Response: { card, replayed, view } | { error, card, view }
 * Idempotent: a repeat returns the recorded result with replayed: true.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { quoteId?: unknown } | null;
  const session = await getDemoSession();

  const result = confirmUpgrade(session.state, body?.quoteId);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.code, card: result.card, view: buildView(session.state) },
      { status: STATUS[result.code] ?? 400 },
    );
  }

  if (!result.card.replayed) await session.save(result.state);
  return NextResponse.json({ card: result.card, replayed: result.card.replayed, view: buildView(result.state) });
}
