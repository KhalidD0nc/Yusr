import type { PlanId } from "@/lib/catalog";
import type { DemoState, EsimOrder, ScenarioName } from "./types";
import { randomId } from "./ids";

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEMO_SMDP_ADDRESS = "smdp.telotim-demo.example";
export const DEMO_EMAIL = "siti.aminah@example.com";

/** Scenarios the reset endpoint and the judge buttons can start. */
export const SCENARIOS: readonly ScenarioName[] = [
  "empty",
  "ready_order",
  "pending_verification",
  "expired_activation",
  "foreign_order",
  "active_line_8gb",
];

export function isScenarioName(name: string): name is ScenarioName {
  return (SCENARIOS as readonly string[]).includes(name);
}

/** Button names from docs/03-demo-flow.md mapped to the fixture they start. */
export const SCENARIO_ALIASES: Record<string, ScenarioName> = {
  resend: "ready_order",
  manual: "ready_order",
  upgrade: "active_line_8gb",
};

/** A judge-button alias or a scenario name → the scenario to build, or null. */
export function resolveScenario(name: unknown): ScenarioName | null {
  if (typeof name !== "string") return null;
  if (Object.hasOwn(SCENARIO_ALIASES, name)) return SCENARIO_ALIASES[name] ?? null;
  return isScenarioName(name) ? name : null;
}

function makeOrder(ownerSessionId: string, now: Date, overrides: Partial<EsimOrder> = {}): EsimOrder {
  const ref = randomId("ORD");
  return {
    ref,
    ownerSessionId,
    planId: "TEL-UM-ARR-05",
    verification: "verified",
    email: DEMO_EMAIL,
    activation: {
      smdpAddress: DEMO_SMDP_ADDRESS,
      matchingId: randomId("DEMO", 12).replace("_", "-"),
      expiresAt: new Date(now.getTime() + 7 * DAY_MS).toISOString(),
    },
    ...overrides,
  };
}

/**
 * Builds a fresh state for a scenario. A new sessionId is minted every time so that
 * quotes and confirmations from an earlier run can never be replayed into the new one.
 */
export function buildScenario(
  name: ScenarioName,
  now: Date = new Date(),
  opts: { planId?: PlanId } = {},
): DemoState {
  const sessionId = randomId("SES");
  const base: DemoState = {
    v: 1,
    sessionId,
    scenario: name,
    orderRef: null,
    orders: {},
    line: null,
    quotes: {},
    confirmations: {},
    resends: [],
  };

  const withOrder = (order: EsimOrder): DemoState => ({
    ...base,
    orderRef: order.ref,
    orders: { [order.ref]: order },
  });

  switch (name) {
    case "empty":
      return base;
    case "ready_order":
      // planId: the plan the visitor just "bought" on the plans page.
      return withOrder(makeOrder(sessionId, now, opts.planId ? { planId: opts.planId } : {}));
    case "pending_verification":
      return withOrder(makeOrder(sessionId, now, { verification: "pending" }));
    case "expired_activation": {
      const order = makeOrder(sessionId, now);
      order.activation.expiresAt = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
      return withOrder(order);
    }
    case "foreign_order":
      // The session points at a real, valid order that belongs to another session.
      return withOrder(makeOrder(randomId("SES"), now));
    case "active_line_8gb":
      return {
        ...base,
        line: {
          id: randomId("LIN"),
          msisdnMasked: "+966 5X XXX 4821",
          status: "active",
          planId: "TEL-UM-ARR-05",
          expiresAt: new Date(now.getTime() + 6 * DAY_MS).toISOString(),
        },
      };
  }
}
