import { checkOrderForInstall, maskEmail } from "@/lib/domain/checks";
import { ok } from "@/lib/domain/errors";
import type { ToolDef } from "./types";

const MAX_RESEND_LOG = 10;

export const resendEsimQr: ToolDef<Record<string, never>> = {
  name: "resend_esim_qr",
  description:
    "Re-send the existing eSIM QR code for the user's order to their registered email. " +
    "The order is taken from the session; do not ask the user for an order number.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  parse: () => ok({}),
  execute({ state, now }) {
    const check = checkOrderForInstall(state, now);
    if (!check.ok) {
      return {
        agentResult: { ok: false, error: check.code },
        card: { type: "action_blocked", action: "resend_esim_qr", code: check.code },
      };
    }
    const order = check.value;
    const sentAt = now.toISOString();
    const maskedEmail = maskEmail(order.email);

    state.resends = [...state.resends, { orderRef: order.ref, to: order.email, at: sentAt }].slice(
      -MAX_RESEND_LOG,
    );

    return {
      agentResult: { ok: true, status: "resent", masked_email: maskedEmail },
      card: { type: "esim_qr_resent", orderRef: order.ref, maskedEmail, sentAt },
    };
  },
};
