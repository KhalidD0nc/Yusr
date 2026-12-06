/**
 * One error vocabulary shared by tools, cards, the confirm endpoint and the agent prompt.
 * The agent sees only the code; the UI maps the code to a localized message.
 */
export const ERROR_CODES = {
  // Order / eSIM install (resend_esim_qr, get_manual_activation)
  ORDER_NOT_FOUND: "No eSIM order is loaded in this demo session.",
  ORDER_NOT_IN_SESSION: "The order is not linked to this session.",
  VERIFICATION_PENDING: "Identity verification for the order is still pending.",
  ACTIVATION_EXPIRED: "The eSIM installation data has expired.",
  // Line / upgrade (quote_upgrade)
  LINE_NOT_ACTIVE: "There is no active line in this demo session.",
  PLAN_NOT_FOUND: "The requested plan is not in the catalog.",
  PLAN_NOT_HIGHER: "The requested plan is not higher than the current plan.",
  // Confirm (POST /api/upgrade/confirm)
  QUOTE_NOT_FOUND: "The upgrade offer does not exist in this session.",
  QUOTE_STALE: "The line's plan changed since the offer was made.",
  // Generic
  INVALID_INPUT: "The request is missing a required field or has an invalid value.",
  UNKNOWN_TOOL: "The requested tool does not exist.",
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export type Result<T> = { ok: true; value: T } | { ok: false; code: ErrorCode };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = <T = never>(code: ErrorCode): Result<T> => ({ ok: false, code });
