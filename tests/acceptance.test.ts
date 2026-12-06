/**
 * The five acceptance cases from docs/04-build-plan.md, run against the tools directly
 * (text only, no LLM, no HTTP).
 */
import { describe, expect, it } from "vitest";
import { buildScenario, confirmUpgrade, runTool, type Card, type DemoState } from "@/index";

const NOW = new Date("2026-12-07T10:00:00Z");

function card<T extends Card["type"]>(c: Card | null, type: T): Extract<Card, { type: T }> {
  expect(c?.type).toBe(type);
  return c as Extract<Card, { type: T }>;
}

function quote(state: DemoState, target: string) {
  const r = runTool("quote_upgrade", { target_plan_id: target }, state, NOW);
  return { ...r, quoteCard: r.card?.type === "upgrade_quote" ? r.card : null };
}

describe("1. Open the catalog", () => {
  it("shows exactly three plans with demo-catalog prices", () => {
    const r = runTool("list_plans", {}, buildScenario("empty", NOW), NOW);
    const plans = card(r.card, "plans").plans;

    expect(plans.map((p) => [p.id, p.priceSar, p.dataGb, p.validityDays])).toEqual([
      ["TEL-UM-ARR-05", 39, 8, 7],
      ["TEL-UM-FLEX-03", 54, 15, 7],
      ["TEL-UM-OPEN-05", 89, null, 7],
    ]);
    expect(plans[2]!.unlimited).toBe(true);
    expect(r.agentResult).toMatchObject({ ok: true });
    expect((r.agentResult as unknown as { plans: unknown[] }).plans).toHaveLength(3);
  });
});

describe("2. Verified order with valid install data", () => {
  it("resend succeeds with a masked email and logs the simulated send", () => {
    const s0 = buildScenario("ready_order", NOW);
    const r = runTool("resend_esim_qr", {}, s0, NOW);

    expect(r.agentResult).toEqual({ ok: true, status: "resent", masked_email: "s***h@example.com" });
    expect(card(r.card, "esim_qr_resent").maskedEmail).toBe("s***h@example.com");
    expect(r.state.resends).toHaveLength(1);
    expect(s0.resends).toHaveLength(0); // input not mutated
  });

  it("manual install card shows the same eSIM data as the order", () => {
    const s0 = buildScenario("ready_order", NOW);
    const order = s0.orders[s0.orderRef!]!;
    const r = runTool("get_manual_activation", {}, s0, NOW);
    const c = card(r.card, "manual_activation");

    expect(c.smdpAddress).toBe(order.activation.smdpAddress);
    expect(c.matchingId).toBe(order.activation.matchingId);
    expect(c.lpaString).toBe(`LPA:1$${order.activation.smdpAddress}$${order.activation.matchingId}`);
    expect(r.agentResult).toEqual({ ok: true, status: "shown_in_card" });
  });

  it("resend and manual install refer to the same order", () => {
    const s0 = buildScenario("ready_order", NOW);
    const a = card(runTool("resend_esim_qr", {}, s0, NOW).card, "esim_qr_resent");
    const b = card(runTool("get_manual_activation", {}, s0, NOW).card, "manual_activation");
    expect(a.orderRef).toBe(b.orderRef);
  });
});

describe("3. Pending verification / expired install data / order not in session", () => {
  const cases = [
    ["pending_verification", "VERIFICATION_PENDING"],
    ["expired_activation", "ACTIVATION_EXPIRED"],
    ["foreign_order", "ORDER_NOT_IN_SESSION"],
    ["empty", "ORDER_NOT_FOUND"],
    ["active_line_8gb", "ORDER_NOT_FOUND"],
  ] as const;

  for (const [scenario, code] of cases) {
    for (const tool of ["resend_esim_qr", "get_manual_activation"] as const) {
      it(`${tool} is blocked in ${scenario} with ${code}`, () => {
        const r = runTool(tool, {}, buildScenario(scenario, NOW), NOW);
        expect(r.agentResult).toEqual({ ok: false, error: code });
        expect(r.card).toEqual({ type: "action_blocked", action: tool, code });
        expect(r.state.resends).toHaveLength(0);
      });
    }
  }

  it("install data expires exactly at expiresAt", () => {
    const s0 = buildScenario("ready_order", NOW);
    const expiresAt = new Date(s0.orders[s0.orderRef!]!.activation.expiresAt);
    const justBefore = new Date(expiresAt.getTime() - 1);
    expect(runTool("get_manual_activation", {}, s0, justBefore).agentResult.ok).toBe(true);
    expect(runTool("get_manual_activation", {}, s0, expiresAt).agentResult).toEqual({
      ok: false,
      error: "ACTIVATION_EXPIRED",
    });
  });
});

describe("4. Upgrade requested with an offer shown", () => {
  it("8 → 15 GB offer: +7 GB for 15 SAR, line plan unchanged until confirm", () => {
    const s0 = buildScenario("active_line_8gb", NOW);
    const r = quote(s0, "TEL-UM-FLEX-03");

    expect(r.agentResult).toMatchObject({
      ok: true,
      status: "awaiting_user_confirmation",
      extra_gb: 7,
      unlimited: false,
      amount_sar: 15,
    });
    expect(r.quoteCard).toMatchObject({ extraGb: 7, amountSar: 15, toUnlimited: false });
    expect(r.quoteCard!.from.id).toBe("TEL-UM-ARR-05");
    expect(r.quoteCard!.to.id).toBe("TEL-UM-FLEX-03");
    expect(r.state.line!.planId).toBe("TEL-UM-ARR-05");
  });

  it("8 GB → unlimited: extra_gb is null, unlimited true, 50 SAR", () => {
    const r = quote(buildScenario("active_line_8gb", NOW), "TEL-UM-OPEN-05");
    expect(r.agentResult).toMatchObject({ ok: true, extra_gb: null, unlimited: true, amount_sar: 50 });
  });

  it("rejects same or lower plan, unknown plan, missing line and bad input", () => {
    const line = buildScenario("active_line_8gb", NOW);
    expect(quote(line, "TEL-UM-ARR-05").agentResult).toEqual({ ok: false, error: "PLAN_NOT_HIGHER" });
    expect(quote(line, "TEL-UM-NOPE").agentResult).toEqual({ ok: false, error: "PLAN_NOT_FOUND" });
    expect(quote(buildScenario("ready_order", NOW), "TEL-UM-FLEX-03").agentResult).toEqual({
      ok: false,
      error: "LINE_NOT_ACTIVE",
    });
    expect(runTool("quote_upgrade", {}, line, NOW).agentResult).toEqual({ ok: false, error: "INVALID_INPUT" });

    const suspended = structuredClone(line);
    suspended.line!.status = "suspended";
    expect(quote(suspended, "TEL-UM-FLEX-03").agentResult).toEqual({ ok: false, error: "LINE_NOT_ACTIVE" });
  });

  it("after upgrading to FLEX, only OPEN is higher", () => {
    let s = buildScenario("active_line_8gb", NOW);
    const q = quote(s, "TEL-UM-FLEX-03");
    s = confirmUpgrade(q.state, q.quoteCard!.quoteId, NOW).state;

    expect(quote(s, "TEL-UM-FLEX-03").agentResult).toEqual({ ok: false, error: "PLAN_NOT_HIGHER" });
    expect(quote(s, "TEL-UM-OPEN-05").agentResult).toMatchObject({ ok: true, amount_sar: 35 });
  });
});

describe("5. Confirm the 8 → 15 GB upgrade", () => {
  it("updates the same line to the new plan and keeps the expiry", () => {
    const s0 = buildScenario("active_line_8gb", NOW);
    const q = quote(s0, "TEL-UM-FLEX-03");
    const r = confirmUpgrade(q.state, q.quoteCard!.quoteId, NOW);

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.card).toMatchObject({
      type: "upgrade_confirmed",
      lineId: s0.line!.id,
      previousPlan: { id: "TEL-UM-ARR-05", dataGb: 8 },
      plan: { id: "TEL-UM-FLEX-03", dataGb: 15 },
      amountSar: 15,
      replayed: false,
    });
    expect(r.state.line!.id).toBe(s0.line!.id);
    expect(r.state.line!.planId).toBe("TEL-UM-FLEX-03");
    expect(r.state.line!.expiresAt).toBe(s0.line!.expiresAt);
    expect(q.state.line!.planId).toBe("TEL-UM-ARR-05"); // input not mutated
  });

  it("a repeat confirm returns the same recorded result without changing state", () => {
    const q = quote(buildScenario("active_line_8gb", NOW), "TEL-UM-FLEX-03");
    const first = confirmUpgrade(q.state, q.quoteCard!.quoteId, NOW);
    const later = new Date(NOW.getTime() + 60_000);
    const again = confirmUpgrade(first.state, q.quoteCard!.quoteId, later);

    expect(again.ok).toBe(true);
    expect(again.state).toBe(first.state);
    expect(again.card).toEqual({ ...first.card, replayed: true });
  });

  it("a second open quote goes stale once the plan changes", () => {
    let s = buildScenario("active_line_8gb", NOW);
    const toFlex = quote(s, "TEL-UM-FLEX-03");
    const toOpen = quote(toFlex.state, "TEL-UM-OPEN-05");
    s = confirmUpgrade(toOpen.state, toFlex.quoteCard!.quoteId, NOW).state;

    const r = confirmUpgrade(s, toOpen.quoteCard!.quoteId, NOW);
    expect(r).toMatchObject({ ok: false, code: "QUOTE_STALE" });
    expect(r.state.line!.planId).toBe("TEL-UM-FLEX-03");
  });

  it("rejects quotes from another session, unknown quotes and bad input", () => {
    const other = quote(buildScenario("active_line_8gb", NOW), "TEL-UM-FLEX-03");
    const mine = buildScenario("active_line_8gb", NOW);

    expect(confirmUpgrade(mine, other.quoteCard!.quoteId, NOW)).toMatchObject({
      ok: false,
      code: "QUOTE_NOT_FOUND",
    });

    // Even if a foreign quote is injected into this state, the session check blocks it.
    const injected = structuredClone(mine);
    const foreign = other.state.quotes[other.quoteCard!.quoteId]!;
    injected.quotes[foreign.id] = foreign;
    expect(confirmUpgrade(injected, foreign.id, NOW)).toMatchObject({ ok: false, code: "QUOTE_NOT_FOUND" });

    expect(confirmUpgrade(mine, "QUO_MISSING", NOW)).toMatchObject({ ok: false, code: "QUOTE_NOT_FOUND" });
    expect(confirmUpgrade(mine, undefined, NOW)).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });
});
