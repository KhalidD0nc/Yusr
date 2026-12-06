import type { DemoState } from "@/lib/domain/types";
import { getManualActivation } from "./get-manual-activation";
import { listPlans } from "./list-plans";
import { quoteUpgrade } from "./quote-upgrade";
import { resendEsimQr } from "./resend-esim-qr";
import type { ToolDef, ToolOutput } from "./types";

export const TOOLS: readonly ToolDef<any>[] = [listPlans, resendEsimQr, getManualActivation, quoteUpgrade];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

/** Tool list in the OpenAI-compatible format OpenRouter accepts. */
export function toolDefinitions() {
  return TOOLS.map((t) => ({
    type: "function" as const,
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
}

export interface RunToolResult extends ToolOutput {
  /** New state to persist. The input state is never mutated. */
  state: DemoState;
}

/**
 * Single entry point for every tool call coming from the model.
 * `agentResult` goes back to the model; `card` goes to the UI only.
 */
export function runTool(
  name: string,
  rawInput: unknown,
  state: DemoState,
  now: Date = new Date(),
): RunToolResult {
  const tool = BY_NAME.get(name);
  if (!tool) return { agentResult: { ok: false, error: "UNKNOWN_TOOL" }, card: null, state };

  const parsed = tool.parse(rawInput ?? {});
  if (!parsed.ok) return { agentResult: { ok: false, error: parsed.code }, card: null, state };

  const working = structuredClone(state);
  const out = tool.execute({ state: working, now }, parsed.value);
  return { ...out, state: working };
}
