const SENSITIVE_AUTH_MESSAGE =
  /hardware|fingerprint|mac[_\s-]?addr|device[_\s-]?id|node[_\s-]?id|WEB_NODE_|WEB_HW_|registered[_\s-]?node|current[_\s-]?node/i;

/**
 * Replace auth-related errors that may contain device identifiers with safe copy.
 */
export function sanitizeAuthErrorForUser(message: string | undefined | null): string {
  const raw = String(message || "").trim();
  if (!raw) return "Something went wrong. Please try again.";
  if (SENSITIVE_AUTH_MESSAGE.test(raw)) {
    return "This device could not be verified for your account. Try again or contact support.";
  }
  return raw;
}
