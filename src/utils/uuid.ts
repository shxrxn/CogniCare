/**
 * UUID generation utility for CogniCare
 * Provides unique identifiers for tasks, sessions, and trials
 */

/**
 * Generate a UUID v4 string
 * Uses crypto.randomUUID if available, otherwise falls back to Math.random
 */
export function generateUUID(): string {
  // Check if crypto.randomUUID is available (modern browsers/Node.js)
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  // Fallback implementation using Math.random
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Generate a short UUID (8 characters) for display purposes
 */
export function generateShortUUID(): string {
  return generateUUID().substring(0, 8);
}

/**
 * Validate UUID format
 */
export function isValidUUID(uuid: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}