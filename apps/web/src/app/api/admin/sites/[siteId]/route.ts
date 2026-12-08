import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticatedFromRequest } from "@/lib/auth";
import { NO_STORE_HEADERS, parseSafeJsonBody } from "@/lib/security";
import {
  DatabaseUnavailableError,
  deleteSiteRecord,
  listSites,
  updateSiteRecord,
} from "@/lib/engine/repository";
import { normalizeDomainPattern } from "@/lib/engine/network";
import { validateWebhookUrl } from "@/lib/engine/webhooks";

const SiteIdParamSchema = z.string().regex(/^site_[0-9a-zA-Z_]+$/);

const PatchSiteByIdSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  domains: z.array(z.string().trim().min(1).max(253)).min(1).max(100).optional(),
  webhookUrl: z.string().max(2048).nullable().optional(),
  riskThreshold: z.number().int().min(0).max(5).optional(),
  config: z
    .object({
      webrtc: z.boolean().optional(),
      audio: z.boolean().optional(),
      canvas: z.boolean().optional(),
      webgl: z.boolean().optional(),
      fonts: z.boolean().optional(),
    })
    .optional(),
  isActive: z.boolean().optional(),
  rotateKeys: z.boolean().optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ siteId: string }> }
): Promise<NextResponse> {
  if (!isAdminAuthenticatedFromRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  const { siteId } = await context.params;
  const parsedId = SiteIdParamSchema.safeParse(siteId);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid site publicId" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  try {
    const sites = await listSites();
    const site = sites.find((s) => s.publicId === parsedId.data);
    if (!site) {
      return NextResponse.json({ error: "Site not found" }, { status: 404, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ site }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ error: "Unable to load site" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ siteId: string }> }
): Promise<NextResponse> {
  if (!isAdminAuthenticatedFromRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  const { siteId } = await context.params;
  const parsedId = SiteIdParamSchema.safeParse(siteId);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid site publicId" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  const bodyResult = await parseSafeJsonBody(request);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status, headers: NO_STORE_HEADERS }
    );
  }
  const parsed = PatchSiteByIdSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  const normalizedWebhook =
    parsed.data.webhookUrl === undefined
      ? undefined
      : parsed.data.webhookUrl && parsed.data.webhookUrl.trim().length > 0
        ? parsed.data.webhookUrl.trim()
        : null;
  if (normalizedWebhook) {
    const check = validateWebhookUrl(normalizedWebhook);
    if (!check.valid) {
      return NextResponse.json(
        { error: check.reason ?? "Invalid webhookUrl" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
  }
  const normalizedDomains =
    parsed.data.domains !== undefined
      ? Array.from(
          new Set(
            parsed.data.domains
              .map((d) => normalizeDomainPattern(d))
              .filter((d): d is string => Boolean(d) && d.length <= 253)
          )
        )
      : undefined;
  if (normalizedDomains && normalizedDomains.length === 0) {
    return NextResponse.json(
      { error: "At least one valid domain is required" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  try {
    const updated = await updateSiteRecord(parsedId.data, {
      ...parsed.data,
      domains: normalizedDomains,
      webhookUrl: normalizedWebhook,
    });
    if (!updated) {
      return NextResponse.json({ error: "Site not found" }, { status: 404, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ site: updated }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ error: "Unable to update site" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ siteId: string }> }
): Promise<NextResponse> {
  if (!isAdminAuthenticatedFromRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  const { siteId } = await context.params;
  const parsedId = SiteIdParamSchema.safeParse(siteId);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid site publicId" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  try {
    const deleted = await deleteSiteRecord(parsedId.data);
    return NextResponse.json({ deleted }, { status: deleted ? 200 : 404, headers: NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof DatabaseUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ error: "Unable to delete site" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
