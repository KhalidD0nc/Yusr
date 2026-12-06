/**
 * Agent loop against a fake OpenRouter: no network, no keys.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentError, runAgent } from "@/lib/agent/agent";
import { buildSystemPrompt } from "@/lib/agent/prompt";
import { buildScenario } from "@/lib/domain/fixtures";
import { langName, normalizeLang } from "@/lib/voice/lang";

type Reply = { content?: string | null; tool_calls?: unknown[]; reasoning_details?: unknown[] };

function fakeOpenRouter(replies: Reply[]) {
  const bodies: any[] = [];
  const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(init.body as string));
    const next = replies.shift();
    if (!next) throw new Error("no more fake replies");
    const message = { role: "assistant", content: null, ...next };
    return new Response(
      JSON.stringify({ choices: [{ message, finish_reason: next.tool_calls ? "tool_calls" : "stop" }] }),
      { status: 200 },
    );
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, bodies };
}

const call = (id: string, name: string, args: unknown) => ({
  id,
  type: "function",
  function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) },
});

beforeEach(() => {
  vi.stubEnv("OPENROUTER_API_KEY", "test-key");
  vi.stubEnv("AGENT_MODEL", "");
  vi.stubEnv("AGENT_FALLBACK_MODEL", "");
  vi.stubEnv("AGENT_EFFORT", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("runAgent", () => {
  it("runs a tool round, sends reasoning back unchanged, returns reply + cards + new state", async () => {
    const reasoning = [{ type: "reasoning.encrypted", id: "r1", index: 0, data: "opaque" }];
    const { fetchImpl, bodies } = fakeOpenRouter([
      { tool_calls: [call("c1", "quote_upgrade", { target_plan_id: "TEL-UM-FLEX-03" })], reasoning_details: reasoning },
      { content: "Bisa, tambah 7 GB seharga 15 riyal. Tekan tombol konfirmasi." },
    ]);
    const state = buildScenario("active_line_8gb");

    const turn = await runAgent({ userText: "Saya perlu data lebih", lang: "id", history: [], state }, fetchImpl);

    expect(turn.reply).toContain("7 GB");
    expect(turn.toolCalls).toEqual(["quote_upgrade"]);
    expect(turn.cards.map((c) => c.type)).toEqual(["upgrade_quote"]);
    expect(Object.keys(turn.state.quotes)).toHaveLength(1);
    expect(turn.state.line!.planId).toBe("TEL-UM-ARR-05"); // quote only, no change

    // Request shape
    const first = bodies[0];
    expect(first.models).toEqual(["openai/gpt-6.1-terra", "anthropic/claude-haiku-5.5"]);
    expect(first).not.toHaveProperty("model");
    expect(first.reasoning).toEqual({ effort: "low" });
    expect(first.tool_choice).toBe("auto");
    expect(first).not.toHaveProperty("temperature");
    expect(first.tools.map((t: any) => t.function.name)).toEqual([
      "list_plans",
      "resend_esim_qr",
      "get_manual_activation",
      "quote_upgrade",
    ]);

    // Second request: assistant message replayed as-is, then the tool result
    const [, , assistant, tool] = bodies[1].messages;
    expect(assistant.reasoning_details).toEqual(reasoning);
    expect(assistant.tool_calls[0].id).toBe("c1");
    expect(tool).toMatchObject({ role: "tool", tool_call_id: "c1" });
    const quoteId = (turn.cards[0] as { quoteId: string }).quoteId;
    expect(tool.content).not.toContain(quoteId);
    expect(JSON.parse(tool.content)).toMatchObject({ ok: true, amount_sar: 15, extra_gb: 7 });
  });

  it("manual install: card carries the code, the model never sees it", async () => {
    const { fetchImpl, bodies } = fakeOpenRouter([
      { tool_calls: [call("c1", "get_manual_activation", {})] },
      { content: "Details are on your screen." },
    ]);
    const state = buildScenario("ready_order");
    const matchingId = state.orders[state.orderRef!]!.activation.matchingId;

    const turn = await runAgent({ userText: "QR won't scan", lang: "en", history: [], state }, fetchImpl);

    expect(turn.cards[0]).toMatchObject({ type: "manual_activation", matchingId });
    expect(JSON.stringify(bodies)).not.toContain(matchingId);
  });

  it("handles several tool calls in one round", async () => {
    const { fetchImpl, bodies } = fakeOpenRouter([
      {
        tool_calls: [
          call("a", "list_plans", {}),
          call("b", "quote_upgrade", { target_plan_id: "TEL-UM-OPEN-05" }),
        ],
      },
      { content: "ok" },
    ]);
    const turn = await runAgent(
      { userText: "x", lang: null, history: [], state: buildScenario("active_line_8gb") },
      fetchImpl,
    );
    expect(turn.cards.map((c) => c.type)).toEqual(["plans", "upgrade_quote"]);
    expect(bodies[1].messages.filter((m: any) => m.role === "tool").map((m: any) => m.tool_call_id)).toEqual(["a", "b"]);
  });

  it("malformed tool arguments become INVALID_INPUT and the loop continues", async () => {
    const { fetchImpl, bodies } = fakeOpenRouter([
      { tool_calls: [call("c1", "quote_upgrade", "{not json")] },
      { content: "Sorry, which plan?" },
    ]);
    const turn = await runAgent(
      { userText: "upgrade", lang: "en", history: [], state: buildScenario("active_line_8gb") },
      fetchImpl,
    );
    expect(turn.reply).toBe("Sorry, which plan?");
    expect(JSON.parse(bodies[1].messages.at(-1).content)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });

  it("history is passed through before the new user message", async () => {
    const { fetchImpl, bodies } = fakeOpenRouter([{ content: "hi" }]);
    await runAgent(
      {
        userText: "and now?",
        lang: "en",
        history: [
          { role: "user", content: "hello" },
          { role: "assistant", content: "hi there" },
        ],
        state: buildScenario("empty"),
      },
      fetchImpl,
    );
    expect(bodies[0].messages.slice(1)).toEqual([
      { role: "user", content: "hello" },
      { role: "assistant", content: "hi there" },
      { role: "user", content: "and now?" },
    ]);
  });

  it("AGENT_MODEL / AGENT_FALLBACK_MODEL override the defaults", async () => {
    vi.stubEnv("AGENT_MODEL", "sonnet");
    vi.stubEnv("AGENT_FALLBACK_MODEL", "openai/gpt-6-luna");
    const { fetchImpl, bodies } = fakeOpenRouter([{ content: "ok" }]);
    await runAgent({ userText: "x", lang: null, history: [], state: buildScenario("empty") }, fetchImpl);
    expect(bodies[0].models).toEqual(["anthropic/claude-sonnet-5.5", "openai/gpt-6-luna"]);
  });

  it("fails after too many tool rounds", async () => {
    const loop = Array.from({ length: 4 }, (_, i) => ({ tool_calls: [call(`c${i}`, "list_plans", {})] }));
    const { fetchImpl } = fakeOpenRouter(loop);
    await expect(
      runAgent({ userText: "x", lang: null, history: [], state: buildScenario("empty") }, fetchImpl),
    ).rejects.toThrow(AgentError);
  });

  it("surfaces OpenRouter errors and empty replies as AgentError", async () => {
    const errFetch = (async () =>
      new Response(JSON.stringify({ error: { message: "rate limited", code: 429 } }), { status: 429 })) as unknown as typeof fetch;
    await expect(
      runAgent({ userText: "x", lang: null, history: [], state: buildScenario("empty") }, errFetch),
    ).rejects.toThrow(/429/);

    const { fetchImpl } = fakeOpenRouter([{ content: "  " }]);
    await expect(
      runAgent({ userText: "x", lang: null, history: [], state: buildScenario("empty") }, fetchImpl),
    ).rejects.toThrow(AgentError);
  });
});

describe("system prompt", () => {
  it("names the reply language and summarizes state without install data", () => {
    const state = buildScenario("ready_order");
    const prompt = buildSystemPrompt(state, "id");
    expect(prompt).toContain("Reply in Indonesian.");
    expect(prompt).toContain("eSIM order: present");
    expect(prompt).toContain("Line: none.");
    const order = state.orders[state.orderRef!]!;
    expect(prompt).not.toContain(order.activation.matchingId);
    expect(prompt).not.toContain(order.email);
  });

  it("falls back to 'the language the user is speaking' when unknown", () => {
    expect(buildSystemPrompt(buildScenario("empty"), null)).toContain("Reply in the language the user is speaking.");
  });

  it("shows the line plan, and a confirmed upgrade", () => {
    const state = buildScenario("active_line_8gb");
    expect(buildSystemPrompt(state, "en")).toContain("plan عمرة وصول (8 GB, 39 SAR)");
  });
});

describe("language codes", () => {
  it("normalizes Scribe's 639-1 / 639-3 codes", () => {
    expect(["ind", "id", "ara", "eng", "urd", "msa"].map(normalizeLang)).toEqual(["id", "id", "ar", "en", "ur", "ms"]);
    expect(normalizeLang("")).toBeNull();
    expect(normalizeLang(undefined)).toBeNull();
    expect(normalizeLang("xx")).toBeNull();
    expect(normalizeLang("not a code!")).toBeNull();
    expect(langName("id")).toBe("Indonesian");
  });
});
