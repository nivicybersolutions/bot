/**
 * Cloudflare Turnstile via @marsidev/react-turnstile (Supabase-recommended pattern).
 *
 * The token is passed to Supabase Auth as `captchaToken` (e.g. signInWithOtp,
 * resetPasswordForEmail) or to `/api/auth/otp/send`. Supabase verifies it with
 * Cloudflare server-side when Attack Protection is enabled — the browser never
 * proves humanity by itself.
 */

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

export interface TurnstileCaptchaProps {
  onToken: (token: string | null) => void;
  onLoadingChange?: (loading: boolean) => void;
  onError?: (message: string) => void;
  theme?: "light" | "dark" | "auto";
  className?: string;
}

export type TurnstileCaptchaHandle = {
  /** Clears the token and asks Turnstile for a fresh challenge (e.g. after OTP resend). */
  reset: () => void;
};

export const TurnstileCaptcha = forwardRef<
  TurnstileCaptchaHandle,
  TurnstileCaptchaProps
>(function TurnstileCaptcha(
  { onToken, onLoadingChange, onError, theme = "auto", className = "" },
  ref
) {
  const turnstileRef = useRef<TurnstileInstance>(null);

  const siteKey =
    import.meta.env.VITE_TURNSTILE_SITE_KEY ||
    import.meta.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  const reset = useCallback(() => {
    onToken(null);
    turnstileRef.current?.reset();
  }, [onToken]);

  useImperativeHandle(ref, () => ({ reset }), [reset]);

  useEffect(() => {
    if (!siteKey) {
      onToken(null);
      onLoadingChange?.(false);
      return;
    }
    onLoadingChange?.(true);
  }, [siteKey, onToken, onLoadingChange]);

  const handleSuccess = useCallback(
    (token: string) => {
      onToken(token);
      onLoadingChange?.(false);
    },
    [onToken, onLoadingChange]
  );

  const handleExpire = useCallback(() => {
    onToken(null);
    onError?.("Verification expired. Complete the check again.");
  }, [onToken, onError]);

  const handleTurnstileError = useCallback(
    (code?: string) => {
      onToken(null);
      onError?.(
        code
          ? `Security check failed (${code}). Please retry.`
          : "Security check failed. Please retry."
      );
      onLoadingChange?.(false);
    },
    [onToken, onError, onLoadingChange]
  );

  if (!siteKey) {
    if (import.meta.env.DEV) {
      return (
        <p className="text-[10px] text-amber-500/90 text-center font-mono" role="status">
          Dev: add <code className="text-primary">VITE_TURNSTILE_SITE_KEY</code> to{" "}
          <code className="text-primary">.env.local</code> (public site key from Cloudflare
          Turnstile), then restart <code className="text-primary">npm run dev</code>.
        </p>
      );
    }
    return (
      <p className="text-xs text-destructive" role="alert">
        Security verification unavailable (set VITE_TURNSTILE_SITE_KEY in the build
        environment).
      </p>
    );
  }

  return (
    <div className={className}>
      <Turnstile
        ref={turnstileRef}
        siteKey={siteKey}
        options={{ theme, size: "flexible" }}
        onLoadScript={() => onLoadingChange?.(false)}
        onWidgetLoad={() => onLoadingChange?.(false)}
        onSuccess={handleSuccess}
        onExpire={handleExpire}
        onError={handleTurnstileError}
      />
    </div>
  );
});
