import type { DemoState } from "@/lib/domain/types";
import type { Card } from "@/lib/tools/cards";
import { runTool, toolDefinitions } from "@/lib/tools/runner";
import { buildSystemPrompt } from "./prompt";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODELS = {
  terra: "openai/gpt-6.1-terra",
  sonnet: "anthropic/claude-sonnet-5.5",
  haiku: "anthropic/claude-haiku-5.5",
} as const;
const MAX_ROUNDS = 4;
const TIMEOUT_MS = 20_000;

function resolveModel(v: string): string {
  return v in MODELS ? MODELS[v as keyof typeof MODELS] : v;
}

/** AGENT_MODEL=terra (default) | sonnet | haiku | a full OpenRouter slug. */
export function agentModel(): string {
  return resolveModel(process.env.AGENT_MODEL || "terra");
}

/** Used by OpenRouter only when the primary model errors or is unavailable. */
export function agentFallbackModel(): string {
  return resolveModel(process.env.AGENT_FALLBACK_MODEL || "haiku");
}

/** Thinking can't be turned off on these models; keep it low for voice latency. */
function agentEffort(): string {
  return process.env.AGENT_EFFORT || "low";
}

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

/** Assistant messages are sent back exactly as received (incl. reasoning_details). */
type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[]; [extra: string]: unknown }
  | { role: "tool"; tool_call_id: string; content: string };

interface ChatResponse {
  choices?: { message: Extract<ChatMessage, { role: "assistant" }>; finish_reason: string | null }[];
  error?: { message?: string; code?: number | string };
}

export interface AgentTurn {
  reply: string;
  cards: Card[];
  state: DemoState;
  toolCalls: string[];
}

export class AgentError extends Error {}

async function complete(messages: ChatMessage[], fetchImpl: typeof fetch): Promise<ChatResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new AgentError("OPENROUTER_API_KEY is not set");

  const res = await fetchImpl(OPENROUTER_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      // OpenRouter tries these in order; the second only runs if the first fails.
      models: [agentModel(), agentFallbackModel()],
      messages,
      tools: toolDefinitions(),
      tool_choice: "auto",
      reasoning: { effort: agentEffort() },
      max_tokens: 4000,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const body = (await res.json().catch(() => ({}))) as ChatResponse;
  if (!res.ok || body.error) {
    throw new AgentError(`OpenRouter ${res.status}: ${body.error?.message ?? "request failed"}`);
  }
  return body;
}

function parseArgs(raw: string): unknown {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return undefined; // runTool turns this into INVALID_INPUT for tools that need input
  }
}

/**
 * One user turn: model ⇄ tools until the model answers in text.
 * Tool `agentResult`s go back to the model; `card`s are collected for the UI only.
 */
export async function runAgent(
  input: { userText: string; lang: string | null; history: HistoryMessage[]; state: DemoState },
  fetchImpl: typeof fetch = fetch,
): Promise<AgentTurn> {
  let state = input.state;
  const cards: Card[] = [];
  const toolCalls: string[] = [];

  const messages: ChatMessage[] = [
    { role: "system", content: buildSystemPrompt(state, input.lang) },
    ...input.history.map((m): ChatMessage =>
      m.role === "user" ? { role: "user", content: m.content } : { role: "assistant", content: m.content },
    ),
    { role: "user", content: input.userText },
  ];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await complete(messages, fetchImpl);
    const choice = res.choices?.[0];
    if (!choice) throw new AgentError("OpenRouter returned no choices");

    const msg = choice.message;
    const calls = msg.tool_calls ?? [];

    if (calls.length === 0) {
      const reply = (msg.content ?? "").trim();
      if (!reply) throw new AgentError(`Empty reply (finish_reason: ${choice.finish_reason})`);
      return { reply, cards, state, toolCalls };
    }

    messages.push(msg);
    for (const call of calls) {
      const args = parseArgs(call.function.arguments);
      const out =
        args === undefined
          ? { agentResult: { ok: false, error: "INVALID_INPUT" } as const, card: null, state }
          : runTool(call.function.name, args, state);
      state = out.state;
      if (out.card) cards.push(out.card);
      toolCalls.push(call.function.name);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(out.agentResult) });
    }
  }

  throw new AgentError(`No reply after ${MAX_ROUNDS} tool rounds`);
}
