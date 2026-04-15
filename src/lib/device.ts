/**
 * INVISIBLE HARDWARE FINGERPRINTING UTILITY
 * 
 * Generates a unique, stable hardware signature without using any client-side storage
 * (localStorage, cookies, etc.). This makes the "Hardware ID" invisible and 
 * non-editable in F12 developer tools.
 */

async function hashString(str: string) {
  const msgUint8 = new TextEncoder().encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16).toUpperCase();
}

/**
 * Generates a Hardware Signature based on immutable browser/hardware traits.
 */
export const getHardwareId = async (): Promise<string> => {
  if (typeof window === 'undefined') return 'SERVER_NODE';

  try {
    // 1. Gather hardware/environment data (Invisible to user storage)
    const traits = [
      navigator.userAgent,
      navigator.language,
      screen.colorDepth,
      screen.width + 'x' + screen.height,
      new Date().getTimezoneOffset(),
      navigator.hardwareConcurrency || 4,
      (navigator as any).deviceMemory || 8,
    ];

    // High Entropy: WebGL Graphics Card Fingerprint
    const gl = document.createElement('canvas').getContext('webgl');
    if (gl) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        traits.push(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL));
        traits.push(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL));
      }
    }

    // 2. Canvas Fingerprinting (Hardware-specific rendering)
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      canvas.width = 200;
      canvas.height = 50;
      ctx.textBaseline = "top";
      ctx.font = "14px 'Arial'";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#f60";
      ctx.fillRect(125, 1, 62, 20);
      ctx.fillStyle = "#069";
      ctx.fillText("Chitragupta-Vector-Matrix", 2, 15);
      ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
      ctx.fillText("Chitragupta-Vector-Matrix", 4, 17);
      traits.push(canvas.toDataURL());
    }

    // 3. Hash the collective traits into a unique "MAC Surrogate"
    const rawSignature = traits.join('|');
    const hash = await hashString(rawSignature);
    
    return `HW-${hash.substring(0, 4)}-${hash.substring(4, 8)}-${hash.substring(8, 12)}`;
  } catch (e) {
    // Failsafe for restrictive browsers
    return "HW-SAFE-MODE-NODE";
  }
};

// No-op for cleaning because we don't store anything anymore!
export const clearHardwareId = (): void => {};
