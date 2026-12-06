import type { ErrorCode, Result } from "@/lib/domain/errors";
import type { DemoState } from "@/lib/domain/types";
import type { Card } from "./cards";

/** What the model is allowed to see. Must never contain install data. */
export type AgentResult = { ok: true; [key: string]: unknown } | { ok: false; error: ErrorCode };

export interface ToolContext {
  /** Working copy. Tools may mutate it; the runner hands it back as the new state. */
  state: DemoState;
  now: Date;
}

export interface ToolOutput {
  agentResult: AgentResult;
  card: Card | null;
}

export interface ToolDef<I = unknown> {
  name: string;
  description: string;
  /** JSON Schema for the model's arguments. */
  parameters: Record<string, unknown>;
  parse(input: unknown): Result<I>;
  execute(ctx: ToolContext, input: I): ToolOutput;
}
