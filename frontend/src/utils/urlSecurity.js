/**
 * URL Security Helpers
 * Prevents open-redirect attacks, javascript:/data: XSS URIs, and unsafe external URLs.
 */

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Validates that a redirect path is a safe internal relative path (starts with a single '/').
 * Rejects protocol-relative URLs (//evil.com), backslashes, and dangerous schemes.
 */
export function isSafeRedirectPath(path) {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  if (/[\r\n]/.test(trimmed)) return false;
  return true;
}

/**
 * Returns a safe internal redirect path or the fallback path if invalid.
 */
export function getSafeRedirectPath(path, fallback = '/') {
  return isSafeRedirectPath(path) ? path.trim() : fallback;
}

/**
 * Sanitizes a URL before rendering it in href/src or opening externally.
 * Returns empty string if the URL uses a disallowed protocol.
 */
export function sanitizeUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // Allow safe internal relative paths
  if (isSafeRedirectPath(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    if (SAFE_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Safely opens an external URL with noopener,noreferrer.
 */
export function safeOpenUrl(url, target = '_blank') {
  const safe = sanitizeUrl(url);
  if (!safe || typeof window === 'undefined') return false;
  window.open(safe, target, 'noopener,noreferrer');
  return true;
}

export default {
  isSafeRedirectPath,
  getSafeRedirectPath,
  sanitizeUrl,
  safeOpenUrl,
};
