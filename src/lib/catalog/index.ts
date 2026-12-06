import raw from "./plans.json";

export type PlanId = "TEL-UM-ARR-05" | "TEL-UM-FLEX-03" | "TEL-UM-OPEN-05";

export interface Plan {
  id: PlanId;
  /** Short name shown on cards (matches docs/02-mock-tools.md). */
  displayName: string;
  /** Name as it appears in Telotim-Dummy-Plan-Details.xlsx. */
  fullName: string;
  /** Upgrade ordering: a plan is "higher" when its tier is greater. */
  tier: number;
  /** null when unlimited. */
  dataGb: number | null;
  unlimited: boolean;
  localMinutes: number;
  flexMinutes: number;
  sms: number;
  socialGb: number;
  validityDays: number;
  /** Demo price, VAT included. */
  priceSar: number;
  simFormat: "eSIM";
  flexCountries: string[];
}

export const PLANS: readonly Plan[] = Object.freeze(raw as Plan[]);

export function getPlan(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

export function isPlanId(id: string): id is PlanId {
  return getPlan(id) !== undefined;
}
