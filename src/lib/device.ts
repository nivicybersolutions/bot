import FingerprintJS from '@fingerprintjs/fingerprintjs';

let fpPromise: Promise<any> | null = null;

function getFingerprint() {
  if (!fpPromise && typeof window !== 'undefined') {
    fpPromise = FingerprintJS.load();
  }
  return fpPromise;
}

/**
 * Retrieves the FingerprintJS secure visitor ID.
 * Falls back to a local storage UUID if FingerprintJS fails or is blocked.
 */
export const getHardwareId = async (): Promise<string> => {
  try {
    const fp = await getFingerprint();
    if (fp) {
      const result = await fp.get();
      return result.visitorId;
    }
    throw new Error('FingerprintJS load returned null');
  } catch (error) {
    console.error('[DEVICE] FingerprintJS load failed, using local stable web fallback:', error);
    
    if (typeof window !== 'undefined' && window.localStorage) {
      const STABLE_WEB_KEY = 'cc_stable_hw_id_v2';
      let existing = localStorage.getItem(STABLE_WEB_KEY);
      if (!existing) {
        existing = `WEB_FALLBACK_${Math.random().toString(36).substring(2, 15)}_${Date.now()}`;
        localStorage.setItem(STABLE_WEB_KEY, existing);
      }
      return existing;
    }
    return 'SERVER_NODE';
  }
};

export const clearHardwareId = (): void => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.removeItem('cc_stable_hw_id_v2');
  } catch {
    /* storage disabled or quota */
  }
};
