import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/version";
import { NO_STORE_HEADERS, extractServerApiSecretKey } from "@/lib/security";
import { z } from "zod";
import { extractRealClientIp } from "@/lib/engine/network";
import { checkSlidingWindowRateLimit } from "@/lib/engine/redis";
import { DatabaseUnavailableError, getEventByPublicId, verifySiteSecretKey } from "@/lib/engine/repository";

const RequestIdParamSchema = z.string().regex(/^req_[0-9a-zA-Z_]+$/);

/**
 * Fingerprint.com Server API (`GET /api/v1/events/[requestId]`) compatible endpoint.
 * Returns both Fingerprint.com `products` (`identification`, `botd`, `vpn`, `tor`, `ipInfo`, `tampering`, `incognito`)
 * and BloumeID/ThumbmarkJS verification fields.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
): Promise<NextResponse> {
  const clientIp = extractRealClientIp(request.headers);
  const rl = await checkSlidingWindowRateLimit({
    key: `server_api_events:${clientIp}`,
    windowSeconds: 60,
    maxRequests: 240,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": "60" } }
    );
  }

  const secretKey = extractServerApiSecretKey(request, true);
  if (!secretKey || secretKey.length > 256 || !secretKey.startsWith("bid_sec_")) {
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
      { error: "Unable to load fingerprint event" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  if (!event || event.sitePublicId !== site.publicId) {
    return NextResponse.json(
      { error: "Fingerprint event not found" },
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
      confidence: event.confidence,
      linkedId: event.linkedId,
      tag: event.tag,
      products: {
        identification: {
          data: {
            visitorId: event.visitorPublicId,
            requestId: event.publicId,
            browserDetails: {
              browserName: event.browser ?? "Unknown",
              os: event.os ?? "Unknown",
              device: event.device ?? "Desktop",
              userAgent: event.userAgent,
            },
            incognito: event.isIncognito,
            ip: event.ipAddress,
            ipLocation: {
              city: { name: event.city },
              country: { code: event.country, name: event.country },
              latitude: event.latitude,
              longitude: event.longitude,
              asn: {
                asn: event.asnNumber ? `AS${event.asnNumber}` : null,
                name: event.asnOrg,
              },
            },
            timestamp: new Date(event.createdAt).getTime(),
            time: event.createdAt,
            url: event.origin ?? "",
            tag: event.tag ?? {},
            linkedId: event.linkedId ?? "",
            confidence: { score: event.confidence, revision: APP_VERSION },
            visitorFound: true,
          },
        },
        botd: {
          data: {
            bot: {
              result: event.isBot ? "bad" : "notDetected",
              type: event.isBot ? "automationTool" : undefined,
            },
          },
        },
        vpn: {
          data: {
            result: event.isVpn || event.isProxy,
            confidence: "high",
          },
        },
        tor: {
          data: {
            result: event.isTor,
          },
        },
        tampering: {
          data: {
            result: event.isSpoofed,
            anomalyScore: event.dangerLevel / 5,
          },
        },
        suspectScore: {
          data: {
            result: event.dangerLevel * 20,
          },
        },
      },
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
        latitude: event.latitude,
        longitude: event.longitude,
      },
      createdAt: event.createdAt,
      components: event.components,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

