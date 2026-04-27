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
 * Retrieves the Hardware Signature. 
 * Strictly via Electron IPC if available, otherwise generates a persistent Web Identity.
 */
export const getHardwareId = async (): Promise<string> => {
  // 1. Check for Electron IPC (Primary Hardened Mode)
  if (typeof window !== 'undefined' && window.electronAPI) {
    try {
      return await window.electronAPI.getHardwareId();
    } catch (e) {
      console.error("[DEVICE] Failed to read hardware MAC:", e);
      return "HW-SAFE-MODE-NODE";
    }
  }

  // 2. Browser/Web Fallback (Vercel Mode)
  if (typeof window !== 'undefined' && window.localStorage) {
    let webId = localStorage.getItem('intel_web_node_id');
    if (!webId) {
      // Generate a stable Web ID for this browser session/local storage
      const entropy = Math.random().toString(36).substring(2, 15);
      const timestamp = Date.now().toString(36);
      webId = `WEB_NODE_${timestamp}_${entropy}`;
      localStorage.setItem('intel_web_node_id', webId);
    }
    return webId;
  }

  return 'SERVER_NODE';
};

// Clears the Web Identity if needed
export const clearHardwareId = (): void => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('intel_web_node_id');
  }
};
