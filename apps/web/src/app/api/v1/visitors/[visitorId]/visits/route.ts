import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/version";
import { NO_STORE_HEADERS, extractServerApiSecretKey, safeParseRequestUrl } from "@/lib/security";
import { paginateArray, parsePaginationParams } from "@/lib/pagination";
import { z } from "zod";
import {
  DatabaseUnavailableError,
  getVisitorByPublicId,
  verifySiteSecretKey,
} from "@/lib/engine/repository";
import { extractRealClientIp } from "@/lib/engine/network";
import { checkSlidingWindowRateLimit } from "@/lib/engine/redis";

const VisitorIdParamSchema = z.string().regex(/^vis_[0-9a-zA-Z_]+$/);

const VisitsQuerySchema = z.object({
  request_id: z.string().trim().regex(/^req_[0-9a-zA-Z_]+$/).max(128).optional(),
  linked_id: z.string().trim().max(256).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

/**
 * Fingerprint.com Server API (`GET /api/v1/visitors/[visitorId]/visits`) compatible endpoint
 * with `request_id`, `linked_id`, and `limit` query filtering.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ visitorId: string }> }
): Promise<NextResponse> {
  const clientIp = extractRealClientIp(request.headers);
  const rl = await checkSlidingWindowRateLimit({
    key: `server_api_visits:${clientIp}`,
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
  let data: Awaited<ReturnType<typeof getVisitorByPublicId>>;
  let parsedQueryData: z.infer<typeof VisitsQuerySchema>;
  let url: URL | null;
  try {
    site = await verifySiteSecretKey(secretKey);
    if (!site) {
      return NextResponse.json(
        { error: "Unauthorized secret key" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    url = safeParseRequestUrl(request.url);
    if (!url) {
      return NextResponse.json(
        { error: "Invalid request URL" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { visitorId } = await context.params;
    const parsedId = VisitorIdParamSchema.safeParse(visitorId.trim());
    if (!parsedId.success) {
      return NextResponse.json(
        { error: "Invalid visitorId format" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsedQuery = VisitsQuerySchema.safeParse({
      request_id: url.searchParams.get("request_id") ?? undefined,
      linked_id: url.searchParams.get("linked_id") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    if (!parsedQuery.success) {
      return NextResponse.json(
        { error: "Invalid query parameters" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    parsedQueryData = parsedQuery.data;

    data = await getVisitorByPublicId(parsedId.data, { includeEventComponents: false });
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: "Unable to load visitor visits" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  if (!data || data.visitor.sitePublicId !== site.publicId) {
    return NextResponse.json(
      { error: "Visitor not found" },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const requestIdFilter = parsedQueryData.request_id;
  const linkedIdFilter = parsedQueryData.linked_id;
  const limit = parsedQueryData.limit ?? 50;
  const { page, pageSize, hasExplicitPage } = parsePaginationParams(url.searchParams, limit);

  const filteredVisits = data.events
    .filter((e) => !requestIdFilter || e.publicId === requestIdFilter)
    .filter((e) => !linkedIdFilter || e.linkedId === linkedIdFilter);
  const paginated = hasExplicitPage
    ? paginateArray(filteredVisits, page, pageSize)
    : paginateArray(filteredVisits, 1, limit);

  const visits = paginated.items.map((e) => ({
      requestId: e.publicId,
      browserDetails: {
        browserName: e.browser ?? "Unknown",
        os: e.os ?? "Unknown",
        device: e.device ?? "Desktop",
        userAgent: e.userAgent,
      },
      incognito: e.isIncognito,
      ip: e.ipAddress,
      ipLocation: {
        city: { name: e.city },
        country: { code: e.country, name: e.country },
        latitude: e.latitude,
        longitude: e.longitude,
        asn: {
          asn: e.asnNumber ? `AS${e.asnNumber}` : null,
          name: e.asnOrg,
        },
      },
      timestamp: new Date(e.createdAt).getTime(),
      time: e.createdAt,
      url: e.origin ?? "",
      tag: e.tag ?? {},
      linkedId: e.linkedId ?? "",
      confidence: { score: e.confidence, revision: APP_VERSION },
      visitorFound: true,
      dangerLevel: e.dangerLevel,
      action: e.ruleAction,
    }));

  return NextResponse.json(
    {
      visitorId: data.visitor.publicId,
      visits,
      pagination: paginated.pagination,
      lastTimestamp: visits[visits.length - 1]?.timestamp ?? null,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

