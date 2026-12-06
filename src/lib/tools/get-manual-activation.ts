import { checkOrderForInstall } from "@/lib/domain/checks";
import { ok } from "@/lib/domain/errors";
import type { ToolDef } from "./types";

export const getManualActivation: ToolDef<Record<string, never>> = {
  name: "get_manual_activation",
  description:
    "Show the eSIM manual installation details (SM-DP+ address and activation code) on the user's screen, " +
    "for when the QR code cannot be scanned. The details appear in a card only; you will not receive them. " +
    "Explain where to enter them in the phone settings, but never read or invent codes.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  parse: () => ok({}),
  execute({ state, now }) {
    const check = checkOrderForInstall(state, now);
    if (!check.ok) {
      return {
        agentResult: { ok: false, error: check.code },
        card: { type: "action_blocked", action: "get_manual_activation", code: check.code },
      };
    }
    const { ref, activation } = check.value;
    return {
      agentResult: { ok: true, status: "shown_in_card" },
      card: {
        type: "manual_activation",
        orderRef: ref,
        smdpAddress: activation.smdpAddress,
        matchingId: activation.matchingId,
        lpaString: `LPA:1$${activation.smdpAddress}$${activation.matchingId}`,
        expiresAt: activation.expiresAt,
      },
    };
  },
};
