/**
 * Centralized API errors — generic messages to clients, detail in server logs.
 * Mitigates user enumeration and information leakage.
 */

export class ApiError extends Error {
  constructor(status, publicMessage, code = 'API_ERROR', internalDetail = null) {
    super(publicMessage);
    this.status = status;
    this.publicMessage = publicMessage;
    this.code = code;
    this.internalDetail = internalDetail;
  }
}

export function sendApiError(res, err, logPrefix = '[API]') {
  if (err instanceof ApiError) {
    if (err.internalDetail) {
      console.error(logPrefix, err.internalDetail);
    }
    return res.status(err.status).json({ error: err.publicMessage, code: err.code });
  }
  console.error(logPrefix, err?.message || err);
  return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
}

/** Uniform auth failure — do not reveal whether email exists. */
export const AUTH_GENERIC_FAILURE = 'Authentication failed. Check your credentials and try again.';
