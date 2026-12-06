import { PLANS } from "@/lib/catalog";
import { ok } from "@/lib/domain/errors";
import type { ToolDef } from "./types";

export const listPlans: ToolDef<Record<string, never>> = {
  name: "list_plans",
  description:
    "List the eSIM plans available in the demo, with prices in SAR (VAT included). " +
    "Always use these values when talking about plans or prices.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  parse: () => ok({}),
  execute() {
    return {
      agentResult: {
        ok: true,
        plans: PLANS.map((p) => ({
          plan_id: p.id,
          name: p.displayName,
          data_gb: p.dataGb,
          unlimited: p.unlimited,
          validity_days: p.validityDays,
          price_sar: p.priceSar,
        })),
      },
      card: { type: "plans", plans: [...PLANS] },
    };
  },
};
