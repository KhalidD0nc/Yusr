/**
 * Cross-cutting rules: install data never reaches the model, the model can't confirm upgrades,
 * scenarios always start fresh, and the runner handles bad calls.
 */
import { describe, expect, it } from "vitest";
import {
  buildScenario,
  isScenarioName,
  runTool,
  SCENARIO_ALIASES,
  SCENARIOS,
  toolDefinitions,
  TOOLS,
} from "@/index";

const NOW = new Date("2026-12-07T10:00:00Z");

describe("install data stays out of the agent result", () => {
  for (const scenario of SCENARIOS) {
    for (const tool of TOOLS) {
      it(`${tool.name} in ${scenario}`, () => {
        const state = buildScenario(scenario, NOW);
        const r = runTool(tool.name, { target_plan_id: "TEL-UM-FLEX-03" }, state, NOW);
        const seen = JSON.stringify(r.agentResult);

        for (const order of Object.values(state.orders)) {
          expect(seen).not.toContain(order.activation.matchingId);
          expect(seen).not.toContain(order.activation.smdpAddress);
          expect(seen).not.toContain(order.email);
        }
        expect(seen).not.toMatch(/LPA:/);
      });
    }
  }
});

describe("the model cannot confirm an upgrade", () => {
  it("quote_upgrade's agent result has no quote id", () => {
    const r = runTool("quote_upgrade", { target_plan_id: "TEL-UM-FLEX-03" }, buildScenario("active_line_8gb", NOW), NOW);
    const quoteId = r.card?.type === "upgrade_quote" ? r.card.quoteId : "";
    expect(quoteId).not.toBe("");
    expect(JSON.stringify(r.agentResult)).not.toContain(quoteId);
  });

  it("no tool exposed to the model confirms or changes a plan", () => {
    const names = toolDefinitions().map((t) => t.function.name);
    expect(names).toEqual(["list_plans", "resend_esim_qr", "get_manual_activation", "quote_upgrade"]);
  });
});

describe("scenarios", () => {
  it("every build mints a new session, order and line", () => {
    const a = buildScenario("ready_order", NOW);
    const b = buildScenario("ready_order", NOW);
    expect(a.sessionId).not.toBe(b.sessionId);
    expect(a.orderRef).not.toBe(b.orderRef);
    expect(buildScenario("active_line_8gb", NOW).line!.id).not.toBe(buildScenario("active_line_8gb", NOW).line!.id);
  });

  it("judge-button aliases map to the right fixtures", () => {
    expect(SCENARIO_ALIASES).toEqual({ resend: "ready_order", manual: "ready_order", upgrade: "active_line_8gb" });
    expect(isScenarioName("ready_order")).toBe(true);
    expect(isScenarioName("resend")).toBe(false);
  });

  it("foreign_order points at a valid order owned by another session", () => {
    const s = buildScenario("foreign_order", NOW);
    const order = s.orders[s.orderRef!]!;
    expect(order.ownerSessionId).not.toBe(s.sessionId);
    expect(order.verification).toBe("verified");
    expect(Date.parse(order.activation.expiresAt)).toBeGreaterThan(NOW.getTime());
  });

  it("state stays small enough for a cookie (< 3 KB after a busy session)", () => {
    let s = buildScenario("active_line_8gb", NOW);
    for (let i = 0; i < 20; i++) s = runTool("quote_upgrade", { target_plan_id: "TEL-UM-OPEN-05" }, s, NOW).state;
    expect(Object.keys(s.quotes)).toHaveLength(5);
    expect(JSON.stringify(s).length).toBeLessThan(3000);
  });
});

describe("runner", () => {
  const state = buildScenario("ready_order", NOW);

  it("unknown tool", () => {
    expect(runTool("delete_everything", {}, state, NOW)).toEqual({
      agentResult: { ok: false, error: "UNKNOWN_TOOL" },
      card: null,
      state,
    });
  });

  it("null / missing input is treated as empty object", () => {
    expect(runTool("list_plans", null, state, NOW).agentResult.ok).toBe(true);
    expect(runTool("resend_esim_qr", undefined, state, NOW).agentResult.ok).toBe(true);
  });

  it("never mutates the state it was given", () => {
    const before = JSON.stringify(state);
    for (const t of TOOLS) runTool(t.name, { target_plan_id: "TEL-UM-FLEX-03" }, state, NOW);
    expect(JSON.stringify(state)).toBe(before);
  });

  it("tool definitions are valid OpenAI-style function specs", () => {
    for (const d of toolDefinitions()) {
      expect(d.type).toBe("function");
      expect(d.function.description.length).toBeGreaterThan(20);
      expect(d.function.parameters).toMatchObject({ type: "object", additionalProperties: false });
    }
  });
});
