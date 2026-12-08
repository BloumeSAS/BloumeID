import { NextResponse } from "next/server";
import { z } from "zod";
import { NO_STORE_HEADERS, extractServerApiSecretKey } from "@/lib/security";
import { checkSlidingWindowRateLimit } from "@/lib/engine/redis";
import {
  DatabaseUnavailableError,
  getEventByPublicId,
  verifySiteSecretKey,
} from "@/lib/engine/repository";

const RequestIdParamSchema = z.string().regex(/^req_[0-9a-zA-Z_]+$/);

export async function GET(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
): Promise<NextResponse> {
  const secretKey = extractServerApiSecretKey(request);
  if (!secretKey || !secretKey.startsWith("bid_sec_") || secretKey.length > 256) {
    return NextResponse.json(
      { error: "Missing or invalid secret key (must start with bid_sec_)" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  let site: Awaited<ReturnType<typeof verifySiteSecretKey>>;
  let event: Awaited<ReturnType<typeof getEventByPublicId>>;
  try {
    site = await verifySiteSecretKey(secretKey);
    if (!site) {
      return NextResponse.json(
        { error: "Unauthorized secret key" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const rl = await checkSlidingWindowRateLimit({
      key: `server_api:request:${site.publicId}`,
      windowSeconds: 60,
      maxRequests: 240,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": "60" } }
      );
    }

    const { requestId } = await context.params;
    const parsedId = RequestIdParamSchema.safeParse(requestId.trim());
    if (!parsedId.success) {
      return NextResponse.json(
        { error: "Invalid requestId format" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    event = await getEventByPublicId(parsedId.data);
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: "Unable to load request" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  if (!event || event.sitePublicId !== site.publicId) {
    return NextResponse.json(
      { error: "Fingerprint request not found" },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      verified: true,
      requestId: event.publicId,
      visitorId: event.visitorPublicId,
      siteId: event.sitePublicId,
      thumbmark: event.fullHash,
      hardwareHash: event.hardwareHash,
      dangerLevel: event.dangerLevel,
      action: event.ruleAction,
      matchedRuleId: event.matchedRuleId,
      confidence: event.confidence,
      flags: {
        isBot: event.isBot,
        isSpoofed: event.isSpoofed,
        isVpn: event.isVpn,
        isTor: event.isTor,
        isDatacenter: event.isDatacenter,
        isProxy: event.isProxy,
        isIncognito: event.isIncognito,
        crossBrowserMatched: event.crossBrowserMatched,
      },
      network: {
        ipAddress: event.ipAddress,
        ipSubnet: event.ipSubnet,
        ja4Hash: event.ja4Hash,
        asnNumber: event.asnNumber,
        asnOrg: event.asnOrg,
        country: event.country,
        city: event.city,
      },
      browser: {
        name: event.browser ?? "Unknown",
        version: "0.0",
        os: event.os ?? "Unknown",
        osVersion: "",
        device: event.device ?? "Desktop",
      },
      createdAt: event.createdAt,
      components: event.components,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

