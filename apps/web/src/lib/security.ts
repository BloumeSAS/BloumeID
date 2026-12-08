export const MAX_PUBLIC_JSON_BYTES = 64 * 1024;
export const MAX_JSON_DEPTH = 6;
export const MAX_TOP_LEVEL_KEYS = 64;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Recursively detects prototype-pollution keys and excessive object nesting.
 */
export function isJsonPayloadSafe(
  value: unknown,
  depth = 0,
  maxDepth = MAX_JSON_DEPTH,
  maxTopKeys = MAX_TOP_LEVEL_KEYS
): boolean {
  if (depth > maxDepth) return false;
  if (value === null || typeof value !== "object") return true;
  if (Array.isArray(value)) {
    if (value.length > 256) return false;
    return value.every((item) => isJsonPayloadSafe(item, depth + 1, maxDepth, maxTopKeys));
  }
  const keys = Object.keys(value as Record<string, unknown>);
  if (depth === 0 && keys.length > maxTopKeys) return false;
  for (const key of keys) {
    if (DANGEROUS_KEYS.has(key)) return false;
    const child = (value as Record<string, unknown>)[key];
    if (!isJsonPayloadSafe(child, depth + 1, maxDepth, maxTopKeys)) {
      return false;
    }
  }
  return true;
}

/**
 * Parses a JSON HTTP request body safely, enforcing byte size limit and prototype-pollution guards.
 */
async function readBoundedPayloadBytes(
  source: {
    headers: Headers;
    body: ReadableStream<Uint8Array> | null;
    text?: () => Promise<string>;
    arrayBuffer?: () => Promise<ArrayBuffer>;
  },
  maxBytes: number
): Promise<{ ok: true; buffer: Buffer } | { ok: false; status: 400 | 413; error: string }> {
  const limitLabel = `Payload exceeds ${Math.round(maxBytes / 1024)} KB limit`;
  const contentLenHeader = source.headers.get("content-length");
  if (contentLenHeader !== null) {
    const trimmedLen = contentLenHeader.trim();
    if (!/^\d+$/.test(trimmedLen)) {
      return { ok: false, status: 400, error: "Invalid Content-Length header" };
    }
    const contentLen = Number(trimmedLen);
    if (!Number.isSafeInteger(contentLen)) {
      return { ok: false, status: 413, error: limitLabel };
    }
    if (contentLen > maxBytes) {
      return { ok: false, status: 413, error: limitLabel };
    }
  }

  if (source.body && typeof source.body.getReader === "function") {
    const reader = source.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => undefined);
            return { ok: false, status: 413, error: limitLabel };
          }
          chunks.push(value);
        }
      }
      return { ok: true, buffer: Buffer.concat(chunks, totalBytes) };
    } catch {
      return { ok: false, status: 400, error: "Unable to read request body" };
    }
  }

  try {
    if (typeof source.arrayBuffer === "function") {
      const buf = Buffer.from(await source.arrayBuffer());
      if (buf.length > maxBytes) {
        return { ok: false, status: 413, error: limitLabel };
      }
      return { ok: true, buffer: buf };
    }
    const rawText = source.text ? await source.text() : "";
    const textBuf = Buffer.from(rawText, "utf8");
    if (textBuf.length > maxBytes) {
      return { ok: false, status: 413, error: limitLabel };
    }
    return { ok: true, buffer: textBuf };
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body" };
  }
}

export async function readBoundedBinaryBuffer(
  source: {
    headers: Headers;
    body: ReadableStream<Uint8Array> | null;
    arrayBuffer: () => Promise<ArrayBuffer>;
  },
  maxBytes: number
): Promise<{ ok: true; buffer: Buffer } | { ok: false; status: 400 | 413; error: string }> {
  return readBoundedPayloadBytes(source, maxBytes);
}

export async function readBoundedPayloadText(
  source: {
    headers: Headers;
    body: ReadableStream<Uint8Array> | null;
    text: () => Promise<string>;
  },
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; status: 400 | 413; error: string }> {
  const bytesResult = await readBoundedPayloadBytes(source, maxBytes);
  if (!bytesResult.ok) return bytesResult;
  return { ok: true, text: bytesResult.buffer.toString("utf8") };
}

export async function parseSafeJsonBody(
  request: Request,
  maxBytes = MAX_PUBLIC_JSON_BYTES
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string }
> {
  const textResult = await readBoundedPayloadText(request, maxBytes);
  if (!textResult.ok) {
    return textResult;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(textResult.text);
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON payload" };
  }

  if (!isJsonPayloadSafe(parsed)) {
    return { ok: false, status: 400, error: "Unsafe or malformed JSON structure" };
  }

  return { ok: true, data: parsed };
}

/**
 * Neutralizes spreadsheet formula injection prefixes and applies RFC-4180 CSV quoting.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^(?:[=+\-@\t\r]|\s+[=+\-@])/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replaceAll('"', '""')}"`;
  }
  return formulaSafe;
}

/**
 * Prevents Open Redirects by accepting only strict relative internal paths.
 */
export function sanitizeInternalRedirect(target?: string | null): string {
  if (!target) return "/dashboard";
  const trimmed = target.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/dashboard";
  }
  if (/^\/[a-zA-Z0-9\-_/]*$/.test(trimmed)) {
    return trimmed;
  }
  return "/dashboard";
}

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

/**
 * Safely parses a request URL without throwing on malformed or relative URL strings.
 */
export function safeParseRequestUrl(requestUrl: string): URL | null {
  if (!requestUrl || requestUrl.length > 8192) {
    return null;
  }
  try {
    const parsed = new URL(requestUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Extracts `bid_sec_` credentials from Authorization Bearer, X-BloumeID-Secret,
 * or Fingerprint.com-compatible headers/query parameters.
 */
export function extractServerApiSecretKey(
  request: Request,
  allowLegacyApiKeyParam = false
): string {
  const auth = request.headers.get("authorization");
  if (auth && auth.length <= 512) {
    const bearerMatch = auth.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch?.[1]) {
      return bearerMatch[1].trim();
    }
  }
  const headerKey =
    request.headers.get("x-bloumeid-secret") ??
    (allowLegacyApiKeyParam ? request.headers.get("auth-api-key") : null);
  if (headerKey && headerKey.length <= 512) {
    return headerKey.trim();
  }
  if (allowLegacyApiKeyParam && request.url.includes("?")) {
    const parsedUrl = safeParseRequestUrl(request.url);
    return (parsedUrl?.searchParams.get("api_key") ?? "").trim();
  }
  return "";
}
