import { NextResponse, type NextRequest } from "next/server";

const ADMIN_SESSION_COOKIE = "bloumeid_admin_session";

function getConfiguredMasterKey(): string {
  return (process.env.ADMIN_MASTER_KEY ?? "bloumeid_dev_master_key_2026").trim();
}

async function sha256HexWebCrypto(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

async function constantTimeSecretEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256HexWebCrypto(a), sha256HexWebCrypto(b)]);
  return constantTimeHexEqual(hashA, hashB);
}

async function hmacSha256WebCrypto(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  const bytes = new Uint8Array(sigBuf);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const SESSION_MAX_TTL_MS = 24 * 60 * 60 * 1000 + 60_000;

async function verifySessionTokenEdge(token: string | undefined): Promise<boolean> {
  if (!token || token.length > 512) return false;
  const masterKey = getConfiguredMasterKey();
  if (!masterKey) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [role, expiresStr, sig] = parts;
  if (role !== "admin" || !expiresStr || !/^\d{10,16}$/.test(expiresStr) || !sig) return false;

  const nowMs = Date.now();
  const expiresAt = Number(expiresStr);
  if (!Number.isSafeInteger(expiresAt) || expiresAt < nowMs || expiresAt > nowMs + SESSION_MAX_TTL_MS) {
    return false;
  }

  const expected = await hmacSha256WebCrypto(masterKey, `${role}.${expiresStr}`);
  return constantTimeHexEqual(expected, sig);
}

const PROTECTED_PATHS = [
  "/dashboard",
  "/events",
  "/rules",
  "/sites",
  "/visitors",
  "/settings",
  "/get-started",
  "/webhooks",
  "/releases",
  "/smart-signals",
  "/health",
  "/security",
  "/usage",
  "/migrate",
  "/guides",
];

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api/admin/") &&
    pathname !== "/api/admin/auth/login" &&
    pathname !== "/api/admin/auth/logout"
  ) {
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    const validCookie = await verifySessionTokenEdge(token);
    const headerKey = request.headers.get("x-admin-master-key")?.trim();
    const masterKey = getConfiguredMasterKey();
    const validHeader =
      Boolean(headerKey) &&
      (headerKey?.length ?? 0) <= 512 &&
      Boolean(masterKey) &&
      (await constantTimeSecretEqual(headerKey ?? "", masterKey));

    if (!validCookie && !validHeader) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
    const adminResponse = NextResponse.next();
    adminResponse.headers.set("Cache-Control", "no-store");
    adminResponse.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return adminResponse;
  }

  const isProtectedPage = PROTECTED_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  if (!isProtectedPage) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const valid = await verifySessionTokenEdge(token);

  if (!valid) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", pathname.slice(0, 256));
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set("Cache-Control", "no-store");
    redirectRes.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return redirectRes;
  }

  const pageResponse = NextResponse.next();
  pageResponse.headers.set("Cache-Control", "no-store");
  pageResponse.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return pageResponse;
}

export const config = {
  matcher: [
    "/api/admin/:path*",
    "/dashboard/:path*",
    "/events/:path*",
    "/rules/:path*",
    "/sites/:path*",
    "/visitors/:path*",
    "/settings/:path*",
    "/get-started/:path*",
    "/webhooks/:path*",
    "/releases/:path*",
    "/smart-signals/:path*",
    "/health/:path*",
    "/security/:path*",
    "/usage/:path*",
    "/migrate/:path*",
    "/guides/:path*",
  ],
};
