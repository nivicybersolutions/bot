import { z } from 'zod';

export const emailSchema = z.string().email().max(320).transform((s) => s.trim().toLowerCase());

export const otpSendSchema = z.object({
  email: emailSchema,
  captchaToken: z.string().min(10).max(4096).optional(),
});

export const otpVerifyCompleteSchema = z.object({
  // No user identity fields — JWT only
});

export const otpFailureSchema = z.object({
  reason: z.enum(['invalid', 'expired', 'rate_limited']).optional(),
});

export const executeSchema = z.object({
  nodeId: z.string().uuid(),
  input: z.string().min(1).max(512),
  caseId: z.string().max(128).optional(),
  deviceId: z.string().max(256).optional(),
  // userId intentionally omitted from trusted fields
});

export const preLoginSchema = z.object({
  email: emailSchema,
  deviceId: z.string().min(8).max(256),
});

export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid request payload',
        code: 'VALIDATION_ERROR',
        details: parsed.error.flatten().fieldErrors,
      });
    }
    req.validated = parsed.data;
    next();
  };
}
