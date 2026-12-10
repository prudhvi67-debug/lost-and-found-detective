/**
 * Redacts obvious PII / private identifiers before saving AI-generated text into public ITEMS documents.
 */
export function redactSensitiveText(input: string): string {
  return input
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted-email]")
    .replace(/\b(?:\+?\d[\d\s-]{7,}\d)\b/g, "[redacted-number]")
    .replace(/\b[A-Z]{1,4}\d{5,}\b/gi, "[redacted-id]")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function normalizeStringArray(values: string[], maxItems = 6): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const cleaned = redactSensitiveText(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function buildDeterministicMatchId(lostItemId: string, foundItemId: string): string {
  return `${lostItemId}__${foundItemId}`;
}

export function buildNotificationDedupeId(userId: string, refId: string, type: string): string {
  const safeRef = refId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeType = type.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${userId}__${safeRef}__${safeType}`;
}

export function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}
