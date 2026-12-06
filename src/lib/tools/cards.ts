import type { Plan, PlanId } from "@/lib/catalog";
import type { ErrorCode } from "@/lib/domain/errors";

/**
 * Cards go to the UI only. They are never passed back to the model,
 * so this is the only place install data (SM-DP+ / matching ID) may appear.
 */
export interface PlanSummary {
  id: PlanId;
  name: string;
  dataGb: number | null;
  unlimited: boolean;
  validityDays: number;
  priceSar: number;
}

export type Card =
  | { type: "plans"; plans: Plan[] }
  | { type: "esim_qr_resent"; orderRef: string; maskedEmail: string; sentAt: string }
  | {
      type: "manual_activation";
      orderRef: string;
      smdpAddress: string;
      matchingId: string;
      /** Full LPA string for devices that accept a single activation code. */
      lpaString: string;
      expiresAt: string;
    }
  | {
      type: "upgrade_quote";
      quoteId: string;
      lineId: string;
      msisdnMasked: string;
      from: PlanSummary;
      to: PlanSummary;
      extraGb: number | null;
      toUnlimited: boolean;
      amountSar: number;
    }
  | {
      type: "upgrade_confirmed";
      quoteId: string;
      lineId: string;
      previousPlan: PlanSummary;
      plan: PlanSummary;
      amountSar: number;
      confirmedAt: string;
      /** true when this is a repeat of an already-applied confirmation. */
      replayed: boolean;
    }
  | { type: "action_blocked"; action: BlockableAction; code: ErrorCode };

export type BlockableAction =
  | "resend_esim_qr"
  | "get_manual_activation"
  | "quote_upgrade"
  | "confirm_upgrade";

export function summarizePlan(plan: Plan): PlanSummary {
  return {
    id: plan.id,
    name: plan.displayName,
    dataGb: plan.dataGb,
    unlimited: plan.unlimited,
    validityDays: plan.validityDays,
    priceSar: plan.priceSar,
  };
}
