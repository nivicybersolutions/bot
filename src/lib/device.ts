/**
 * INVISIBLE HARDWARE FINGERPRINTING UTILITY - ELECTRON IPC VERSION
 * 
 * Generates a unique, stable hardware signature using MAC address via Electron main process.
 */

declare global {
  interface Window {
    electronAPI: {
      getHardwareId: () => Promise<string>;
      clearProxySession: () => Promise<boolean>;
    };
  }
}

/**
 * Retrieves the Hardware Signature (MAC address) strictly via Electron IPC.
 */
export const getHardwareId = async (): Promise<string> => {
  if (typeof window !== 'undefined' && window.electronAPI) {
    try {
      return await window.electronAPI.getHardwareId();
    } catch (e) {
      console.error("[DEVICE] Failed to read hardware MAC:", e);
      return "HW-SAFE-MODE-NODE";
    }
  }
  return 'SERVER_NODE';
};

// No-op for cleaning
export const clearHardwareId = (): void => {};
