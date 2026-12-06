import { getPlan } from "@/lib/catalog";
import { checkActiveLine } from "@/lib/domain/checks";
import type { ErrorCode } from "@/lib/domain/errors";
import type { DemoState, UpgradeConfirmation } from "@/lib/domain/types";
import { summarizePlan, type Card } from "@/lib/tools/cards";

const MAX_CONFIRMATIONS = 10;

export type ConfirmResult =
  | { ok: true; card: Extract<Card, { type: "upgrade_confirmed" }>; state: DemoState }
  | { ok: false; code: ErrorCode; card: Extract<Card, { type: "action_blocked" }> | null; state: DemoState };

function confirmedCard(c: UpgradeConfirmation, replayed: boolean) {
  const previous = getPlan(c.previousPlanId)!;
  const plan = getPlan(c.planId)!;
  return {
    type: "upgrade_confirmed" as const,
    quoteId: c.quoteId,
    lineId: c.lineId,
    previousPlan: summarizePlan(previous),
    plan: summarizePlan(plan),
    amountSar: c.amountSar,
    confirmedAt: c.confirmedAt,
    replayed,
  };
}

/**
 * Logic behind POST /api/upgrade/confirm. Called only from the user's "confirm upgrade" button,
 * never by the model. Idempotent per quote: a repeat returns the recorded result unchanged.
 * The input state is never mutated; persist the returned `state`.
 */
export function confirmUpgrade(state: DemoState, quoteId: unknown, now: Date = new Date()): ConfirmResult {
  if (typeof quoteId !== "string" || quoteId === "") {
    return { ok: false, code: "INVALID_INPUT", card: null, state };
  }

  const blocked = (code: ErrorCode): ConfirmResult => ({
    ok: false,
    code,
    card: { type: "action_blocked", action: "confirm_upgrade", code },
    state,
  });

  const existing = state.confirmations[quoteId];
  if (existing) return { ok: true, card: confirmedCard(existing, true), state };

  const quote = state.quotes[quoteId];
  if (!quote || quote.sessionId !== state.sessionId) return blocked("QUOTE_NOT_FOUND");

  const lineCheck = checkActiveLine(state);
  if (!lineCheck.ok || lineCheck.value.id !== quote.lineId) return blocked("LINE_NOT_ACTIVE");
  if (lineCheck.value.planId !== quote.fromPlanId) return blocked("QUOTE_STALE");

  const next = structuredClone(state);
  const confirmation: UpgradeConfirmation = {
    quoteId,
    lineId: quote.lineId,
    previousPlanId: quote.fromPlanId,
    planId: quote.toPlanId,
    amountSar: quote.amountSar,
    confirmedAt: now.toISOString(),
  };
  // Expiry is deliberately unchanged: an upgrade does not extend validity.
  next.line!.planId = quote.toPlanId;
  delete next.quotes[quoteId];
  const kept = Object.values(next.confirmations)
    .sort((a, b) => a.confirmedAt.localeCompare(b.confirmedAt))
    .slice(-(MAX_CONFIRMATIONS - 1));
  next.confirmations = Object.fromEntries([...kept, confirmation].map((c) => [c.quoteId, c]));

  return { ok: true, card: confirmedCard(confirmation, false), state: next };
}
