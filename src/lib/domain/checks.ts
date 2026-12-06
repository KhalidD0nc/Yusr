import { fail, ok, type Result } from "./errors";
import type { DemoState, EsimOrder, Line } from "./types";

/**
 * Gate shared by resend_esim_qr and get_manual_activation.
 * Order of checks matters: ownership before anything that reveals order details.
 */
export function checkOrderForInstall(state: DemoState, now: Date): Result<EsimOrder> {
  const order = state.orderRef ? state.orders[state.orderRef] : undefined;
  if (!order) return fail("ORDER_NOT_FOUND");
  if (order.ownerSessionId !== state.sessionId) return fail("ORDER_NOT_IN_SESSION");
  if (order.verification !== "verified") return fail("VERIFICATION_PENDING");
  if (now.getTime() >= Date.parse(order.activation.expiresAt)) return fail("ACTIVATION_EXPIRED");
  return ok(order);
}

export function checkActiveLine(state: DemoState): Result<Line> {
  const line = state.line;
  if (!line || line.status !== "active") return fail("LINE_NOT_ACTIVE");
  return ok(line);
}

/** "siti.aminah@example.com" -> "s***h@example.com" */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.length <= 2) return `${local[0]}***${domain}`;
  return `${local[0]}***${local[local.length - 1]}${domain}`;
}
