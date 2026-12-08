import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticatedFromRequest } from "@/lib/auth";
import { NO_STORE_HEADERS, parseSafeJsonBody, safeParseRequestUrl, sanitizeCsvCell } from "@/lib/security";
import { globalThreatTrie } from "@/lib/engine/cidr-trie";
import {
  ensureDefaultTrieSeeded,
  evaluateIpThreatIntel,
  syncAllThreatFeeds,
} from "@/lib/engine/feeds";
import { downloadAndUpdateGeoLite2, getGeoIpStatus } from "@/lib/engine/geoip";
import { extractRealClientIp } from "@/lib/engine/network";
import { checkSlidingWindowRateLimit } from "@/lib/engine/redis";
import {
  DatabaseUnavailableError,
  listFingerprintEvents,
  listThreatFeedStatuses,
  listVisitors,
  purgeOldFingerprintEvents,
  resolvePeriodRange,
} from "@/lib/engine/repository";

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync_feeds") }),
  z.object({ action: z.literal("update_geolite2"), licenseKey: z.string().trim().max(256).optional() }),
  z.object({
    action: z.literal("lookup_ip"),
    ipAddress: z.string().trim().pipe(z.union([z.ipv4(), z.ipv6()])),
  }),
  z.object({
    action: z.literal("purge_events"),
    retentionDays: z.number().int().min(1).max(3650),
  }),
]);

export async function GET(request: Request): Promise<NextResponse> {
  if (!isAdminAuthenticatedFromRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  ensureDefaultTrieSeeded();
  const parsedUrl = safeParseRequestUrl(request.url);
  if (!parsedUrl) {
    return NextResponse.json({ error: "Invalid request URL" }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const exportFormat = parsedUrl.searchParams.get("export");

  try {
    if (exportFormat === "json") {
      const { since } = resolvePeriodRange("30d");
      const [recentEvents, visitors] = await Promise.all([
        listFingerprintEvents({ since, limit: 50, includeComponents: true }),
        listVisitors(),
      ]);
      return new NextResponse(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            visitors,
            recentEvents,
          },
          null,
          2
        ),
        {
          status: 200,
          headers: {
            ...NO_STORE_HEADERS,
            "Content-Type": "application/json",
            "Content-Disposition": 'attachment; filename="bloumeid-export.json"',
          },
        }
      );
    }

    if (exportFormat === "csv") {
      const { since } = resolvePeriodRange("30d");
      const recentEvents = await listFingerprintEvents({
        since,
        limit: 100,
        includeComponents: false,
      });

      const csvHeader =
        "requestId,visitorId,siteId,fullHash,hardwareHash,ipAddress,country,asnNumber,dangerLevel,ruleAction,isBot,isSpoofed,isVpn,isTor,createdAt";
      const csvRows = recentEvents.map((e) =>
        [
          e.publicId,
          e.visitorPublicId,
          e.sitePublicId,
          e.fullHash,
          e.hardwareHash,
          e.ipAddress,
          e.country ?? "",
          e.asnNumber ?? "",
          e.dangerLevel,
          e.ruleAction,
          e.isBot,
          e.isSpoofed,
          e.isVpn,
          e.isTor,
          e.createdAt,
        ]
          .map(sanitizeCsvCell)
          .join(",")
      );

      return new NextResponse([csvHeader, ...csvRows].join("\n"), {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="bloumeid-export.csv"',
        },
      });
    }

    const feeds = await listThreatFeedStatuses();
    const geoip = getGeoIpStatus();
    const rawRetention = Number(process.env.RETENTION_DAYS ?? 90);
    const retentionDaysDefault =
      Number.isFinite(rawRetention) && rawRetention >= 1
        ? Math.min(3650, Math.round(rawRetention))
        : 90;

    return NextResponse.json(
      {
        trieTotalCidrs: globalThreatTrie.size(),
        feeds,
        geoip,
        retentionDaysDefault,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: "Unable to load settings" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isAdminAuthenticatedFromRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const clientIp = extractRealClientIp(request.headers);
  const rl = await checkSlidingWindowRateLimit({
    key: `admin_settings_post:${clientIp}`,
    windowSeconds: 60,
    maxRequests: 20,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": "60" } }
    );
  }

  const bodyResult = await parseSafeJsonBody(request);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = ActionSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    if (parsed.data.action === "sync_feeds") {
      const syncResult = await syncAllThreatFeeds();
      return NextResponse.json(syncResult, { status: 200, headers: NO_STORE_HEADERS });
    }

    if (parsed.data.action === "update_geolite2") {
      const geoResult = await downloadAndUpdateGeoLite2({
        licenseKey: parsed.data.licenseKey || undefined,
      });
      return NextResponse.json(geoResult, { status: 200, headers: NO_STORE_HEADERS });
    }

    if (parsed.data.action === "lookup_ip") {
      const normalizedIp = parsed.data.ipAddress.replace(/^::ffff:/i, "");
      const intel = await evaluateIpThreatIntel(normalizedIp);
      return NextResponse.json(
        {
          ipAddress: normalizedIp,
          ...intel,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const purgedCount = await purgeOldFingerprintEvents(parsed.data.retentionDays);
    return NextResponse.json({ purgedCount }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: "Unable to process settings action" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
