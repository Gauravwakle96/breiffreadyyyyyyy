export type PiiCategory =
  | 'EMAIL'
  | 'PHONE'
  | 'UPI'
  | 'AADHAAR'
  | 'PAN'
  | 'GSTIN'
  | 'PIN'
  | 'ADDRESS'
  | 'PERSON';

export interface PiiRedactionSummary {
  token: string;
  category: PiiCategory;
  length: number;
  preview: string;
}

export interface PiiMaskMap {
  tokenToOriginal: Record<string, string>;
  originalToToken: Record<string, string>;
  counters: Record<PiiCategory, number>;
  summaries: PiiRedactionSummary[];
}

export function createEmptyPiiMap(): PiiMaskMap {
  return {
    tokenToOriginal: {},
    originalToToken: {},
    counters: {
      EMAIL: 0,
      PHONE: 0,
      UPI: 0,
      AADHAAR: 0,
      PAN: 0,
      GSTIN: 0,
      PIN: 0,
      ADDRESS: 0,
      PERSON: 0,
    },
    summaries: [],
  };
}

function previewHint(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 4) return '***';
  return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
}

function assignToken(map: PiiMaskMap, category: PiiCategory, original: string): string {
  const existing = map.originalToToken[original];
  if (existing) return existing;
  map.counters[category] += 1;
  const token = `[${category}_${map.counters[category]}]`;
  map.originalToToken[original] = token;
  map.tokenToOriginal[token] = original;
  map.summaries.push({
    token,
    category,
    length: original.length,
    preview: previewHint(original),
  });
  return token;
}

function hasCurrencyPrefix(source: string, index: number): boolean {
  const lookback = source.slice(Math.max(0, index - 6), index);
  return /(?:₹|\$|€|£|rs\.?|inr|usd)\s*$/i.test(lookback);
}

function hasMetricSuffix(source: string, endIndex: number): boolean {
  const lookahead = source.slice(endIndex, Math.min(source.length, endIndex + 16));
  return /^\s*(?:users?|reqs?|requests?|ms|sec|seconds?|minutes?|days?|items?|pets?|trucks?|k|lakh|lac|crore)\b/i.test(
    lookahead
  );
}

/**
 * Browser-only PII masking prior to sending prompt/context payloads to external AI endpoints.
 * The returned PiiMaskMap stays strictly in local browser memory and must NEVER be sent to Gemini or saved to shared storage.
 */
export function scrubPiiForAi(
  text: string,
  existingMap?: PiiMaskMap
): {
  maskedText: string;
  map: PiiMaskMap;
  redactions: PiiRedactionSummary[];
} {
  const map: PiiMaskMap = existingMap
    ? {
        tokenToOriginal: { ...existingMap.tokenToOriginal },
        originalToToken: { ...existingMap.originalToToken },
        counters: { ...existingMap.counters },
        summaries: [...existingMap.summaries],
      }
    : createEmptyPiiMap();

  if (!text) {
    return { maskedText: text, map, redactions: map.summaries };
  }

  let out = text;

  // 1. UPI IDs first (specific banking/PSP handles before generic email regex)
  out = out.replace(
    /\b[a-zA-Z0-9._-]{2,}@(?:okaxis|okicici|oksbi|okhdfcbank|ybl|ibl|axl|paytm|upi|icici|hdfcbank|sbi|kotak|fbl|jupiteraxis)\b/gi,
    (match) => assignToken(map, 'UPI', match)
  );

  // 2. Emails
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, (match) =>
    assignToken(map, 'EMAIL', match)
  );

  // 3. Indian GSTIN (15 chars) & PAN (10 chars)
  out = out.replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g, (match) =>
    assignToken(map, 'GSTIN', match)
  );
  out = out.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, (match) => assignToken(map, 'PAN', match));

  // 4. Aadhaar numbers (12 digits with separators, or unspaced 12 digits not preceded by currency/metrics)
  out = out.replace(/\b[2-9]\d{3}[\s-]\d{4}[\s-]\d{4}\b/g, (match, offset, full) => {
    if (hasCurrencyPrefix(full, offset) || hasMetricSuffix(full, offset + match.length)) {
      return match;
    }
    return assignToken(map, 'AADHAAR', match);
  });
  out = out.replace(/\b[2-9]\d{11}\b/g, (match, offset, full) => {
    if (hasCurrencyPrefix(full, offset) || hasMetricSuffix(full, offset + match.length)) {
      return match;
    }
    return assignToken(map, 'AADHAAR', match);
  });

  // 5. Phone numbers (Indian +91/10-digit mobiles + international formatted numbers), guarding against budgets & counts
  out = out.replace(
    /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\b(?:[6-9]\d{9}|\d{3}[\s.-]\d{3}[\s.-]\d{4}|\d{5}[\s.-]\d{5})\b/g,
    (match, offset, full) => {
      if (hasCurrencyPrefix(full, offset) || hasMetricSuffix(full, offset + match.length)) {
        return match;
      }
      // Reject ISO-like dates (e.g. 2026-04-15 won't match 3-3-4/5-5, and reject plain commas)
      if (/^\d{4}-\d{2}-\d{2}$/.test(match)) return match;
      return assignToken(map, 'PHONE', match);
    }
  );

  // 6. Contextual PIN/Postal codes
  out = out.replace(
    /\b(pin(?:\s*code)?|postal(?:\s*code)?|zip(?:\s*code)?)\s*([:#-]?\s*)(\d{5,6})\b/gi,
    (_m, label: string, sep: string, code: string) => `${label}${sep}${assignToken(map, 'PIN', code)}`
  );

  // 7. Contextual street addresses
  out = out.replace(
    /\b(address|delivery\s+address|pickup\s+address|shop\s*no\.?|flat\s*no\.?|office\s+at)\s*([:=]\s*)([^\n;]{8,120})/gi,
    (_m, label: string, sep: string, addr: string) => `${label}${sep}${assignToken(map, 'ADDRESS', addr.trim())}`
  );

  // 8. Contextual person names (honorifics or explicit sender labels, avoiding generic nouns)
  out = out.replace(
    /\b((?:Dr|Mr|Mrs|Ms|Shri)\.\s+[A-Z][a-z]{1,24}(?:\s+[A-Z][a-z]{1,24})?)\b/g,
    (match) => assignToken(map, 'PERSON', match)
  );
  out = out.replace(
    /\b(client\s+name|contact\s+person|owner|from)\s*:\s*([A-Z][a-z]{1,24}(?:\s+[A-Z][a-z]{1,24}){0,2})\b/g,
    (_m, label: string, name: string) => `${label}: ${assignToken(map, 'PERSON', name)}`
  );

  return {
    maskedText: out,
    map,
    redactions: map.summaries,
  };
}

/**
 * Restores masked PII placeholders strictly inside local browser memory using the caller's PiiMaskMap.
 */
export function restorePiiLocally<T>(value: T, map: PiiMaskMap): T {
  const keys = Object.keys(map.tokenToOriginal);
  if (keys.length === 0) return value;

  if (typeof value === 'string') {
    let restored: string = value;
    for (const token of keys) {
      if (restored.includes(token)) {
        restored = restored.split(token).join(map.tokenToOriginal[token]);
      }
    }
    return restored as unknown as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => restorePiiLocally(item, map)) as unknown as T;
  }

  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = restorePiiLocally(v, map);
    }
    return out as T;
  }

  return value;
}

export function detectPiiSummary(text: string): PiiRedactionSummary[] {
  return scrubPiiForAi(text).redactions;
}
