import type { ScenarioName, DemoState } from "@/lib/domain/types";
import { buildScenario, isScenarioName } from "@/lib/domain/fixtures";
import { confirmUpgrade, type ConfirmResult } from "@/lib/upgrade/confirm";
import type { Card } from "@/lib/tools/cards";
import { runTool, toolDefinitions } from "@/lib/tools/runner";
import type { AgentResult } from "@/lib/tools/types";

/** OpenAI/OpenRouter-compatible function call received from the voice model. */
export interface VoiceFunctionToolCall {
  id: string;
  type?: "function";
  function: {
    name: string;
    /** Providers send JSON text, but accepting an object makes local adapters easier. */
    arguments: string | Record<string, unknown> | null;
  };
}

export interface VoiceToolMessage {
  role: "tool";
  tool_call_id: string;
  name: string;
  /** Safe model-visible result. Never contains eSIM install data. */
  content: string;
}

export interface VoiceToolExecution {
  toolMessage: VoiceToolMessage;
  agentResult: AgentResult;
  /** UI-only card. Do not append this value to model messages or speech text. */
  card: Card | null;
  state: DemoState;
}

export type VoiceSessionEvent =
  | { type: "session_reset"; scenario: ScenarioName; state: DemoState }
  | { type: "tool_start"; toolCallId: string; name: string }
  | { type: "tool_result"; toolCallId: string; name: string; result: AgentResult }
  | { type: "card"; source: "tool" | "confirmation"; card: Card }
  | { type: "upgrade_confirmation"; result: ConfirmResult };

export interface VoiceToolSessionOptions {
  scenario?: ScenarioName;
  state?: DemoState;
  now?: () => Date;
  onEvent?: (event: VoiceSessionEvent) => void;
}

function parseArguments(value: VoiceFunctionToolCall["function"]["arguments"]): unknown {
  if (value === null || value === "") return {};
  if (typeof value !== "string") return value;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed ?? {};
  } catch {
    return Symbol.for("invalid-json-tool-arguments");
  }
}

function invalidInput(): AgentResult {
  return { ok: false, error: "INVALID_INPUT" };
}

/**
 * One stateful tool adapter per live voice conversation.
 *
 * Pass `definitions` to the model when the voice session starts. Feed every returned
 * function call to `execute`. Append only `toolMessage` to model history, while sending
 * `card` to the browser UI through a separate channel.
 */
export class VoiceToolSession {
  private currentState: DemoState;
  private readonly clock: () => Date;
  private readonly notify?: (event: VoiceSessionEvent) => void;

  readonly definitions = toolDefinitions();

  constructor(options: VoiceToolSessionOptions = {}) {
    if (options.state && options.scenario) {
      throw new Error("Pass either state or scenario, not both.");
    }
    this.clock = options.now ?? (() => new Date());
    this.notify = options.onEvent;
    this.currentState = options.state
      ? structuredClone(options.state)
      : buildScenario(options.scenario ?? "empty", this.clock());
  }

  get state(): DemoState {
    return structuredClone(this.currentState);
  }

  execute(call: VoiceFunctionToolCall): VoiceToolExecution {
    const name = call.function?.name ?? "";
    this.notify?.({ type: "tool_start", toolCallId: call.id, name });

    const args = parseArguments(call.function?.arguments ?? null);
    const invalid = typeof args === "symbol";
    const run = invalid
      ? { agentResult: invalidInput(), card: null, state: this.currentState }
      : runTool(name, args, this.currentState, this.clock());

    this.currentState = run.state;
    const toolMessage: VoiceToolMessage = {
      role: "tool",
      tool_call_id: call.id,
      name,
      content: JSON.stringify(run.agentResult),
    };

    this.notify?.({ type: "tool_result", toolCallId: call.id, name, result: run.agentResult });
    if (run.card) this.notify?.({ type: "card", source: "tool", card: run.card });
    return { toolMessage, agentResult: run.agentResult, card: run.card, state: this.state };
  }

  executeAll(calls: readonly VoiceFunctionToolCall[]): VoiceToolExecution[] {
    return calls.map((call) => this.execute(call));
  }

  /** UI-only action. Deliberately absent from `definitions`, so the model cannot call it. */
  confirmUpgradeFromUi(quoteId: unknown): ConfirmResult {
    const result = confirmUpgrade(this.currentState, quoteId, this.clock());
    this.currentState = result.state;
    this.notify?.({ type: "upgrade_confirmation", result });
    if (result.card) this.notify?.({ type: "card", source: "confirmation", card: result.card });
    return result;
  }

  reset(scenario: ScenarioName): DemoState {
    if (!isScenarioName(scenario)) throw new Error(`Unknown demo scenario: ${scenario}`);
    this.currentState = buildScenario(scenario, this.clock());
    const state = this.state;
    this.notify?.({ type: "session_reset", scenario, state });
    return state;
  }
}

export function createVoiceToolSession(options: VoiceToolSessionOptions = {}): VoiceToolSession {
  return new VoiceToolSession(options);
}
