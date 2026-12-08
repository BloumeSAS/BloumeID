import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";

let cachedBundle: { content: string; etag: string; found: boolean } | null = null;

function loadUmdBundle(): { content: string; etag: string; found: boolean } {
  if (cachedBundle && process.env.NODE_ENV === "production") {
    return cachedBundle;
  }

  const candidatePaths = [
    path.join(process.cwd(), "public", "sdk", "v1", "bloumeid.js"),
    path.resolve(process.cwd(), "../../packages/bloumeid/dist/bloumeid.global.js"),
  ];

  for (const p of candidatePaths) {
    try {
      const content = fs.readFileSync(/*turbopackIgnore: true*/ p, "utf8");
      const etag = `"${crypto.createHash("sha256").update(content).digest("hex").slice(0, 32)}"`;
      cachedBundle = { content, etag, found: true };
      return cachedBundle;
    } catch {
      // Candidate not built or unreadable yet; try next candidate
    }
  }

  const fallback = "/* BloumeID SDK UMD bundle not built yet */";
  const etag = `"${crypto.createHash("sha256").update(fallback).digest("hex").slice(0, 32)}"`;
  return { content: fallback, etag, found: false };
}

function matchesEtag(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch || ifNoneMatch.length > 1024) return false;
  if (ifNoneMatch.trim() === "*") return true;
  return ifNoneMatch
    .split(",")
    .slice(0, 32)
    .some((part) => part.trim().replace(/^W\//i, "") === etag);
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "If-None-Match, Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}

export async function GET(request: Request): Promise<NextResponse> {
  const { content, etag, found } = loadUmdBundle();
  if (!found) {
    return new NextResponse(content, {
      status: 503,
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
        "Cross-Origin-Resource-Policy": "cross-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const ifNoneMatch = request.headers.get("if-none-match");

  if (matchesEtag(ifNoneMatch, etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "Access-Control-Allow-Origin": "*",
        "Cross-Origin-Resource-Policy": "cross-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      ETag: etag,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function HEAD(request: Request): Promise<NextResponse> {
  const res = await GET(request);
  return new NextResponse(null, { status: res.status, headers: res.headers });
}
