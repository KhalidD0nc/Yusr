import { describe, expect, it } from "vitest";
import {
  createVoiceToolSession,
  type Card,
  type VoiceFunctionToolCall,
  type VoiceSessionEvent,
} from "@/index";

const NOW = new Date("2026-12-07T10:00:00Z");
const clock = () => NOW;

function call(id: string, name: string, args: unknown = {}): VoiceFunctionToolCall {
  return { id, type: "function", function: { name, arguments: JSON.stringify(args) } };
}

describe("voice tool session", () => {
  it("registers all four model-callable tools", () => {
    const session = createVoiceToolSession({ now: clock });
    expect(session.definitions.map((tool) => tool.function.name)).toEqual([
      "list_plans",
      "resend_esim_qr",
      "get_manual_activation",
      "quote_upgrade",
    ]);
  });

  it("returns OpenAI-compatible tool messages and a separate UI card", () => {
    const session = createVoiceToolSession({ scenario: "empty", now: clock });
    const result = session.execute(call("call_plans", "list_plans"));

    expect(result.toolMessage).toMatchObject({
      role: "tool",
      tool_call_id: "call_plans",
      name: "list_plans",
    });
    expect(JSON.parse(result.toolMessage.content)).toMatchObject({ ok: true });
    expect(result.card?.type).toBe("plans");
  });

  it("never puts manual activation secrets in the model-visible tool message", () => {
    const session = createVoiceToolSession({ scenario: "ready_order", now: clock });
    const result = session.execute(call("call_manual", "get_manual_activation"));
    const card = result.card as Extract<Card, { type: "manual_activation" }>;

    expect(card.type).toBe("manual_activation");
    expect(card.smdpAddress).not.toBe("");
    expect(card.matchingId).not.toBe("");
    expect(result.toolMessage.content).not.toContain(card.smdpAddress);
    expect(result.toolMessage.content).not.toContain(card.matchingId);
    expect(result.toolMessage.content).not.toContain("LPA:");
  });

  it("persists state across calls in the same voice conversation", () => {
    const session = createVoiceToolSession({ scenario: "ready_order", now: clock });
    session.execute(call("call_resend_1", "resend_esim_qr"));
    session.execute(call("call_resend_2", "resend_esim_qr"));
    expect(session.state.resends).toHaveLength(2);
  });

  it("keeps confirmation outside the model and applies it only from the UI", () => {
    const session = createVoiceToolSession({ scenario: "active_line_8gb", now: clock });
    const quote = session.execute(
      call("call_quote", "quote_upgrade", { target_plan_id: "TEL-UM-FLEX-03" }),
    );
    expect(quote.agentResult).toMatchObject({ status: "awaiting_user_confirmation" });
    expect(session.state.line?.planId).toBe("TEL-UM-ARR-05");

    const quoteCard = quote.card as Extract<Card, { type: "upgrade_quote" }>;
    const confirmed = session.confirmUpgradeFromUi(quoteCard.quoteId);
    expect(confirmed.ok).toBe(true);
    expect(session.state.line?.planId).toBe("TEL-UM-FLEX-03");
    expect(session.definitions.some((tool) => tool.function.name.includes("confirm"))).toBe(false);
  });

  it("maps malformed JSON to INVALID_INPUT without changing state", () => {
    const session = createVoiceToolSession({ scenario: "active_line_8gb", now: clock });
    const before = session.state;
    const result = session.execute({
      id: "call_bad",
      type: "function",
      function: { name: "quote_upgrade", arguments: "{not-json" },
    });
    expect(result.agentResult).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(session.state).toEqual(before);
  });

  it("emits tool and card events for the browser bridge", () => {
    const events: VoiceSessionEvent[] = [];
    const session = createVoiceToolSession({ scenario: "ready_order", now: clock, onEvent: (event) => events.push(event) });
    session.execute(call("call_resend", "resend_esim_qr"));
    expect(events.map((event) => event.type)).toEqual(["tool_start", "tool_result", "card"]);
  });
});
