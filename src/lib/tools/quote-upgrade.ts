import { getPlan, PLANS } from "@/lib/catalog";
import { checkActiveLine } from "@/lib/domain/checks";
import { fail, ok } from "@/lib/domain/errors";
import { randomId } from "@/lib/domain/ids";
import type { UpgradeQuote } from "@/lib/domain/types";
import { summarizePlan } from "./cards";
import type { ToolDef } from "./types";

const MAX_OPEN_QUOTES = 5;

export const quoteUpgrade: ToolDef<{ target_plan_id: string }> = {
  name: "quote_upgrade",
  description:
    "Get an upgrade offer from the line's current plan to a higher plan. This does NOT change the plan: " +
    "the user must press the confirm button on the offer card. Never say the upgrade is done.",
  parameters: {
    type: "object",
    properties: {
      target_plan_id: {
        type: "string",
        enum: PLANS.map((p) => p.id),
        description: "plan_id of the plan to upgrade to, as returned by list_plans.",
      },
    },
    required: ["target_plan_id"],
    additionalProperties: false,
  },
  parse(input) {
    const id = (input as { target_plan_id?: unknown } | null)?.target_plan_id;
    if (typeof id !== "string" || id.trim() === "") return fail("INVALID_INPUT");
    return ok({ target_plan_id: id.trim() });
  },
  execute({ state, now }, { target_plan_id }) {
    const blocked = (code: Parameters<typeof fail>[0]) => ({
      agentResult: { ok: false as const, error: code },
      card: { type: "action_blocked" as const, action: "quote_upgrade" as const, code },
    });

    const lineCheck = checkActiveLine(state);
    if (!lineCheck.ok) return blocked(lineCheck.code);
    const line = lineCheck.value;

    const from = getPlan(line.planId);
    const to = getPlan(target_plan_id);
    if (!from || !to) return blocked("PLAN_NOT_FOUND");
    if (to.tier <= from.tier) return blocked("PLAN_NOT_HIGHER");

    const extraGb = to.unlimited || to.dataGb === null ? null : to.dataGb - (from.dataGb ?? 0);
    const quote: UpgradeQuote = {
      id: randomId("QUO"),
      sessionId: state.sessionId,
      lineId: line.id,
      fromPlanId: from.id,
      toPlanId: to.id,
      extraGb,
      toUnlimited: to.unlimited,
      amountSar: to.priceSar - from.priceSar,
      createdAt: now.toISOString(),
    };

    const kept = Object.values(state.quotes)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-(MAX_OPEN_QUOTES - 1));
    state.quotes = Object.fromEntries([...kept, quote].map((q) => [q.id, q]));

    return {
      // No quote_id: the model cannot confirm; only the user's button can.
      agentResult: {
        ok: true,
        status: "awaiting_user_confirmation",
        current_plan: from.displayName,
        offered_plan: to.displayName,
        extra_gb: extraGb,
        unlimited: to.unlimited,
        amount_sar: quote.amountSar,
      },
      card: {
        type: "upgrade_quote",
        quoteId: quote.id,
        lineId: line.id,
        msisdnMasked: line.msisdnMasked,
        from: summarizePlan(from),
        to: summarizePlan(to),
        extraGb,
        toUnlimited: to.unlimited,
        amountSar: quote.amountSar,
      },
    };
  },
};
