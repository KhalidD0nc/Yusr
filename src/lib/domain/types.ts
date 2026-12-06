import type { PlanId } from "@/lib/catalog";

export type VerificationStatus = "verified" | "pending";

export interface EsimActivation {
  smdpAddress: string;
  matchingId: string;
  /** ISO timestamp. */
  expiresAt: string;
}

export interface EsimOrder {
  ref: string;
  /** Session that owns the order. Must equal DemoState.sessionId for any order action. */
  ownerSessionId: string;
  planId: PlanId;
  verification: VerificationStatus;
  email: string;
  activation: EsimActivation;
}

export interface Line {
  id: string;
  msisdnMasked: string;
  status: "active" | "suspended";
  planId: PlanId;
  /** ISO timestamp. An upgrade keeps the original expiry. */
  expiresAt: string;
}

export interface UpgradeQuote {
  id: string;
  sessionId: string;
  lineId: string;
  fromPlanId: PlanId;
  toPlanId: PlanId;
  /** null when the target is unlimited. */
  extraGb: number | null;
  toUnlimited: boolean;
  amountSar: number;
  createdAt: string;
}

export interface UpgradeConfirmation {
  quoteId: string;
  lineId: string;
  previousPlanId: PlanId;
  planId: PlanId;
  amountSar: number;
  confirmedAt: string;
}

export interface ResendRecord {
  orderRef: string;
  to: string;
  at: string;
}

export type ScenarioName =
  | "empty"
  | "ready_order"
  | "pending_verification"
  | "expired_activation"
  | "foreign_order"
  | "active_line_8gb";

/** Everything the mock operator knows about one demo session. Lives in a sealed cookie. */
export interface DemoState {
  v: 1;
  sessionId: string;
  scenario: ScenarioName;
  /** The order this session points at. In `foreign_order` it belongs to someone else. */
  orderRef: string | null;
  orders: Record<string, EsimOrder>;
  line: Line | null;
  quotes: Record<string, UpgradeQuote>;
  confirmations: Record<string, UpgradeConfirmation>;
  resends: ResendRecord[];
}
