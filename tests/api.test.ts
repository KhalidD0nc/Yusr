/**
 * HTTP routes against an in-memory session: no cookies, no network, no keys.
 * STT, TTS and the agent are mocked; the tools, confirm logic and view are real.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DemoState } from "@/lib/domain/types";

const store = vi.hoisted(() => ({ state: undefined as DemoState | undefined, saves: 0 }));

vi.mock("@/lib/session", async () => {
  const { buildScenario } = await import("@/lib/domain/fixtures");
  return {
    getDemoSession: async () => ({
      state: store.state ?? buildScenario("empty"),
      save: async (s: DemoState) => {
        store.state = s;
        store.saves++;
      },
    }),
  };
});
vi.mock("@/lib/voice/stt", () => ({ transcribe: vi.fn() }));
vi.mock("@/lib/voice/tts", () => ({ speak: vi.fn() }));
vi.mock("@/lib/agent/agent", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agent/agent")>()),
  runAgent: vi.fn(),
}));

const { transcribe } = await import("@/lib/voice/stt");
const { speak } = await import("@/lib/voice/tts");
const { AgentError, runAgent } = await import("@/lib/agent/agent");
const { buildScenario, resolveScenario, SCENARIOS } = await import("@/lib/domain/fixtures");
const { runTool } = await import("@/lib/tools/runner");
const { buildView } = await import("@/lib/view");
const { guessLangFromText } = await import("@/lib/voice/lang");
const turnRoute = await import("@/app/api/turn/route");
const confirmRoute = await import("@/app/api/upgrade/confirm/route");
const scenarioRoute = await import("@/app/api/scenario/route");
const stateRoute = await import("@/app/api/state/route");

const json = (url: string, body: unknown) =>
  new Request(`http://test${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const form = (fields: Record<string, string | Blob>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return new Request("http://test/api/turn", { method: "POST", body: fd });
};

beforeEach(() => {
  store.state = undefined;
  store.saves = 0;
  vi.mocked(transcribe).mockReset();
  vi.mocked(speak).mockReset().mockResolvedValue(Buffer.from("mp3"));
  vi.mocked(runAgent)
    .mockReset()
    .mockImplementation(async ({ state }) => ({ reply: "ok", cards: [], state, toolCalls: [] }));
});

describe("POST /api/scenario", () => {
  it("judge aliases start the right fixture with a fresh session", async () => {
    const res = await scenarioRoute.POST(json("/api/scenario", { name: "upgrade" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.scenario).toBe("active_line_8gb");
    expect(body.view.line.plan.dataGb).toBe(8);
    expect(store.state?.scenario).toBe("active_line_8gb");

    const first = store.state!.sessionId;
    await scenarioRoute.POST(json("/api/scenario", { name: "upgrade" }));
    expect(store.state!.sessionId).not.toBe(first);
  });

  it("accepts plain scenario names", async () => {
    const body = await (await scenarioRoute.POST(json("/api/scenario", { name: "pending_verification" }))).json();
    expect(body.view.order.installBlockedBy).toBe("VERIFICATION_PENDING");
  });

  it.each([["nope"], ["toString"], [42], [undefined]])("rejects %s", async (name) => {
    const res = await scenarioRoute.POST(json("/api/scenario", { name }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("INVALID_INPUT");
    expect(store.saves).toBe(0);
  });

  it("ready_order can start with the plan the visitor picked", async () => {
    const body = await (await scenarioRoute.POST(json("/api/scenario", { name: "ready_order", planId: "TEL-UM-FLEX-03" }))).json();
    expect(body.view.order.plan.id).toBe("TEL-UM-FLEX-03");
    expect(body.view.order.installBlockedBy).toBeNull();
  });

  it.each([
    [{ name: "ready_order", planId: "NOPE" }],
    [{ name: "ready_order", planId: 3 }],
    [{ name: "upgrade", planId: "TEL-UM-FLEX-03" }],
  ])("rejects a bad planId %j", async (body) => {
    const res = await scenarioRoute.POST(json("/api/scenario", body));
    expect(res.status).toBe(400);
    expect(store.saves).toBe(0);
  });

  it("resolveScenario maps every alias and name", () => {
    expect(resolveScenario("resend")).toBe("ready_order");
    expect(resolveScenario("manual")).toBe("ready_order");
    for (const s of SCENARIOS) expect(resolveScenario(s)).toBe(s);
  });
});

describe("GET /api/state", () => {
  it("returns the view of the current session without saving", async () => {
    store.state = buildScenario("ready_order");
    const res = await stateRoute.GET();
    const body = await res.json();
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(body.view.order.owned).toBe(true);
    expect(body.view.order.installBlockedBy).toBeNull();
    expect(store.saves).toBe(0);
  });
});

describe("the public view", () => {
  for (const scenario of SCENARIOS) {
    it(`never contains install data or the full email (${scenario})`, () => {
      const state = buildScenario(scenario);
      const seen = JSON.stringify(buildView(state));
      for (const order of Object.values(state.orders)) {
        expect(seen).not.toContain(order.activation.matchingId);
        expect(seen).not.toContain(order.activation.smdpAddress);
        expect(seen).not.toContain(order.email);
      }
      expect(seen).not.toMatch(/LPA:/);
    });
  }

  it("reveals nothing about an order owned by another session", () => {
    expect(buildView(buildScenario("foreign_order")).order).toEqual({ owned: false });
  });

  it("shows expired install data as blocked", () => {
    const view = buildView(buildScenario("expired_activation"));
    expect(view.order).toMatchObject({ owned: true, installBlockedBy: "ACTIVATION_EXPIRED" });
  });
});

describe("POST /api/upgrade/confirm", () => {
  function quoted() {
    const state = buildScenario("active_line_8gb");
    const r = runTool("quote_upgrade", { target_plan_id: "TEL-UM-FLEX-03" }, state);
    if (r.card?.type !== "upgrade_quote") throw new Error("no quote");
    store.state = r.state;
    return r.card.quoteId;
  }

  it("applies the upgrade, saves, and returns the new plan", async () => {
    const quoteId = quoted();
    const res = await confirmRoute.POST(json("/api/upgrade/confirm", { quoteId }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.card).toMatchObject({ type: "upgrade_confirmed", amountSar: 15, replayed: false });
    expect(body.view.line.plan.dataGb).toBe(15);
    expect(store.state!.line!.planId).toBe("TEL-UM-FLEX-03");
    expect(store.saves).toBe(1);
  });

  it("a repeat returns the same result with replayed: true and does not save", async () => {
    const quoteId = quoted();
    const first = await (await confirmRoute.POST(json("/api/upgrade/confirm", { quoteId }))).json();
    const res = await confirmRoute.POST(json("/api/upgrade/confirm", { quoteId }));
    const again = await res.json();
    expect(res.status).toBe(200);
    expect(again.replayed).toBe(true);
    expect(again.card.confirmedAt).toBe(first.card.confirmedAt);
    expect(store.saves).toBe(1);
  });

  it("an unknown quote is 404 with a blocked card", async () => {
    quoted();
    const res = await confirmRoute.POST(json("/api/upgrade/confirm", { quoteId: "QUO_FAKE" }));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("QUOTE_NOT_FOUND");
    expect(body.card).toEqual({ type: "action_blocked", action: "confirm_upgrade", code: "QUOTE_NOT_FOUND" });
    expect(body.view.line.plan.dataGb).toBe(8);
    expect(store.saves).toBe(0);
  });

  it.each([[{}], [{ quoteId: "" }], [null]])("a missing quoteId is 400 (%j)", async (body) => {
    const res = await confirmRoute.POST(json("/api/upgrade/confirm", body));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("INVALID_INPUT");
  });

  it("a quote from an earlier scenario run cannot be replayed", async () => {
    const quoteId = quoted();
    await scenarioRoute.POST(json("/api/scenario", { name: "upgrade" }));
    const res = await confirmRoute.POST(json("/api/upgrade/confirm", { quoteId }));
    expect(res.status).toBe(404);
    expect(store.state!.line!.planId).toBe("TEL-UM-ARR-05");
  });
});

describe("POST /api/turn", () => {
  it("typed text skips STT and goes to the agent", async () => {
    const res = await turnRoute.POST(form({ text: "  I need more data  " }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(transcribe).not.toHaveBeenCalled();
    expect(vi.mocked(runAgent).mock.calls[0]![0]).toMatchObject({ userText: "I need more data", lang: null });
    expect(body).toMatchObject({ transcript: "I need more data", reply: "ok", lang: null, audio: "bXAz" });
    expect(body.view.scenario).toBe("empty");
    expect(store.saves).toBe(1);
  });

  it("typed text guesses the language from the script", async () => {
    const body = await (await turnRoute.POST(form({ text: "أبي بيانات أكثر" }))).json();
    expect(body.lang).toBe("ar");
    expect(speak).toHaveBeenCalledWith("ok", "ar");
  });

  it("a pinned language wins over the guess", async () => {
    const body = await (await turnRoute.POST(form({ text: "我需要更多流量", lang: "TR" }))).json();
    expect(body.lang).toBe("tr");
  });

  it("audio goes through STT with the pinned language as a hint", async () => {
    vi.mocked(transcribe).mockResolvedValue({ text: "Saya butuh kuota lebih", lang: "ms", langProbability: 0.5 });
    const audio = new Blob(["x"], { type: "audio/webm" });
    const body = await (await turnRoute.POST(form({ audio, lang: "id" }))).json();
    expect(vi.mocked(transcribe).mock.calls[0]![1]).toBe("id");
    expect(body).toMatchObject({ transcript: "Saya butuh kuota lebih", lang: "id" });
  });

  it("audio without a pin uses Scribe's language", async () => {
    vi.mocked(transcribe).mockResolvedValue({ text: "hello", lang: "en", langProbability: 0.9 });
    const body = await (await turnRoute.POST(form({ audio: new Blob(["x"]) }))).json();
    expect(vi.mocked(transcribe).mock.calls[0]![1]).toBeNull();
    expect(body.lang).toBe("en");
  });

  it.each([
    [{}, 400, "NO_AUDIO"],
    [{ text: "   " }, 400, "NO_AUDIO"],
    [{ text: "a".repeat(1001) }, 413, "TEXT_TOO_LONG"],
  ])("rejects %j", async (fields, status, code) => {
    const res = await turnRoute.POST(form(fields as Record<string, string>));
    expect(res.status).toBe(status);
    expect((await res.json()).error).toBe(code);
  });

  it("audio over 4 MB is 413 before STT runs", async () => {
    const big = new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: "audio/webm" });
    const res = await turnRoute.POST(form({ audio: big }));
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe("AUDIO_TOO_LARGE");
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("empty speech is 422", async () => {
    vi.mocked(transcribe).mockResolvedValue({ text: "", lang: null, langProbability: 0 });
    const res = await turnRoute.POST(form({ audio: new Blob(["x"]) }));
    expect(res.status).toBe(422);
  });

  it("an agent failure is 502 and the state is not saved", async () => {
    vi.mocked(runAgent).mockRejectedValue(new AgentError("boom"));
    const res = await turnRoute.POST(form({ text: "hi" }));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("AGENT_FAILED");
    expect(store.saves).toBe(0);
  });

  it("a TTS failure still returns the reply with audio: null", async () => {
    vi.mocked(speak).mockRejectedValue(new Error("tts down"));
    const body = await (await turnRoute.POST(form({ text: "hi" }))).json();
    expect(body).toMatchObject({ reply: "ok", audio: null });
  });
});

describe("guessLangFromText", () => {
  it.each([
    ["ضاع مني رمز الشريحة", "ar"],
    ["我的eSIM二维码丢了", "zh"],
    ["Daha fazla internete ihtiyacım var", "tr"],
    ["Saya butuh kuota lebih", null],
    ["I need more data", null],
  ])("%s → %s", (text, lang) => expect(guessLangFromText(text)).toBe(lang));
});
