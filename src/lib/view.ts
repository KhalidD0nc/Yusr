import { getPlan } from "@/lib/catalog";
import { checkOrderForInstall, maskEmail } from "@/lib/domain/checks";
import type { ErrorCode } from "@/lib/domain/errors";
import type { DemoState, Line, ScenarioName, VerificationStatus } from "@/lib/domain/types";
import { summarizePlan, type PlanSummary } from "@/lib/tools/cards";

/**
 * Order as the UI may show it. An order that belongs to another session reveals nothing
 * (ownership is checked before any detail, as in checkOrderForInstall).
 */
export type OrderView =
  | { owned: false }
  | {
      owned: true;
      ref: string;
      plan: PlanSummary;
      verification: VerificationStatus;
      maskedEmail: string;
      /** null when resend and manual install would work right now. */
      installBlockedBy: ErrorCode | null;
    };

export interface LineView {
  msisdnMasked: string;
  status: Line["status"];
  plan: PlanSummary;
  expiresAt: string;
}

/**
 * What the UI shows outside the chat: the current plan card and the
 * "Yusr already knows" strip. Never contains install data or the full email.
 */
export interface DemoView {
  scenario: ScenarioName;
  order: OrderView | null;
  line: LineView | null;
}

function plan(id: string): PlanSummary {
  const p = getPlan(id);
  if (!p) throw new Error(`Unknown plan in state: ${id}`);
  return summarizePlan(p);
}

export function buildView(state: DemoState, now: Date = new Date()): DemoView {
  const order = state.orderRef ? state.orders[state.orderRef] : undefined;
  let orderView: OrderView | null = null;
  if (order) {
    if (order.ownerSessionId !== state.sessionId) {
      orderView = { owned: false };
    } else {
      const check = checkOrderForInstall(state, now);
      orderView = {
        owned: true,
        ref: order.ref,
        plan: plan(order.planId),
        verification: order.verification,
        maskedEmail: maskEmail(order.email),
        installBlockedBy: check.ok ? null : check.code,
      };
    }
  }

  const line = state.line;
  return {
    scenario: state.scenario,
    order: orderView,
    line: line
      ? { msisdnMasked: line.msisdnMasked, status: line.status, plan: plan(line.planId), expiresAt: line.expiresAt }
      : null,
  };
}
