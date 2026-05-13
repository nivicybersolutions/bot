/**
 * Hardware identity for login binding.
 * Electron: real MAC via IPC. Web: stable per-browser profile hash (not per-tab session).
 */

declare global {
  interface Window {
    electronAPI: {
      getHardwareId: () => Promise<string>;
      clearProxySession: () => Promise<boolean>;
    };
  }
}

const STABLE_WEB_KEY = 'cc_stable_hw_id_v2';
const LEGACY_WEB_KEY = 'intel_web_node_id';

async function createStableWebHardwareId(): Promise<string> {
  const raw = [
    navigator.userAgent,
    navigator.language,
    String(screen.width),
    String(screen.height),
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    String(navigator.hardwareConcurrency ?? ''),
    // canvas-free stable-ish surface (avoids random per-tab IDs)
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? '',
  ].join('|');
  const buf = new TextEncoder().encode(raw);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  const hex = Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `WEB_HW_${hex.slice(0, 48)}`;
}

/**
 * Retrieves the Hardware Signature.
 * Strictly via Electron IPC if available; otherwise a stable web identity (shared across tabs).
 */
export const getHardwareId = async (): Promise<string> => {
  if (typeof window !== 'undefined' && window.electronAPI) {
    try {
      return await window.electronAPI.getHardwareId();
    } catch (e) {
      console.error('[DEVICE] Failed to read hardware MAC:', e);
      return 'HW-SAFE-MODE-NODE';
    }
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    let existing = localStorage.getItem(STABLE_WEB_KEY);
    if (!existing) {
      const legacy = localStorage.getItem(LEGACY_WEB_KEY);
      if (legacy) {
        existing = legacy;
        localStorage.setItem(STABLE_WEB_KEY, legacy);
        localStorage.removeItem(LEGACY_WEB_KEY);
      }
    }
    if (!existing && crypto?.subtle) {
      try {
        existing = await createStableWebHardwareId();
        localStorage.setItem(STABLE_WEB_KEY, existing);
      } catch (e) {
        console.warn('[DEVICE] Stable web hardware id generation failed, using entropy fallback:', e);
      }
    }
    if (!existing) {
      const entropy = Math.random().toString(36).substring(2, 15);
      existing = `WEB_NODE_${Date.now().toString(36)}_${entropy}`;
      localStorage.setItem(STABLE_WEB_KEY, existing);
    }
    return existing;
  }

  return 'SERVER_NODE';
};

export const clearHardwareId = (): void => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.removeItem(STABLE_WEB_KEY);
    localStorage.removeItem(LEGACY_WEB_KEY);
  } catch {
    /* storage disabled or quota */
  }
};
