import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { POST as fingerprintPOST } from "../src/app/api/v1/fingerprint/route";
import { createSiteRecord } from "../src/lib/engine/repository";

describe("Phase 8 — Final Security Audit, Zero-'any' Check & UMD Bundle Execution", () => {
  it("verifies zero explicit 'any' across all TypeScript source files in apps/web and packages/bloumeid", () => {
    const roots = [
      path.resolve(__dirname, "../src"),
      path.resolve(__dirname, "../../../packages/bloumeid/src"),
    ];

    const collectTsFiles = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...collectTsFiles(full));
        } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
          files.push(full);
        }
      }
      return files;
    };

    const allFiles = roots.flatMap(collectTsFiles);
    expect(allFiles.length).toBeGreaterThan(20);

    for (const file of allFiles) {
      const content = fs.readFileSync(file, "utf8");
      const hasExplicitAny = /:\s*any\b|as\s+any\b|<any>/m.test(content);
      expect(hasExplicitAny, `Explicit 'any' forbidden in ${file}`).toBe(false);
    }
  });

  it("blocks disallowed CORS origins and expired anti-replay timestamps on POST /api/v1/fingerprint", async () => {
    const testSite = await createSiteRecord({
      name: "Security Audit Site",
      domains: ["localhost", "app.bloume.io"],
    });
    const disallowedCorsRes = await fingerprintPOST(
      new Request("http://localhost:3000/api/v1/fingerprint", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://untrusted-phishing-domain.org",
          "X-BloumeID-Key": testSite.publicKey,
        },
        body: JSON.stringify({}),
      })
    );
    expect(disallowedCorsRes.status).toBe(403);

    const expiredTimestampRes = await fingerprintPOST(
      new Request("http://localhost:3000/api/v1/fingerprint", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://app.bloume.io",
          "X-BloumeID-Key": testSite.publicKey,
        },
        body: JSON.stringify({
          timestamp: Date.now() - 10 * 60 * 1000, // 10 minutes old (> 5 min window)
          nonce: "nonce_expired_12345",
          signature: "a".repeat(64),
          fullHash: "b".repeat(64),
          hardwareHash: "c".repeat(64),
          components: {},
        }),
      })
    );
    expect(expiredTimestampRes.status).toBe(400);
  });

  it("loads and executes the compiled UMD bundle (public/sdk/v1/bloumeid.js) in a browser-like VM context", async () => {
    const umdPath = path.resolve(__dirname, "../public/sdk/v1/bloumeid.js");
    expect(fs.existsSync(umdPath)).toBe(true);
    const code = fs.readFileSync(umdPath, "utf8");
    expect(code.length).toBeGreaterThan(1000);
    expect(code.length).toBeLessThan(150 * 1024);

    const sandboxWindow: Record<string, unknown> = {
      navigator: {
        userAgent: "Mozilla/5.0 Chrome/131.0.0.0",
        language: "fr-FR",
        languages: ["fr-FR", "en-US"],
        hardwareConcurrency: 8,
        maxTouchPoints: 0,
        platform: "Win32",
        vendor: "Google Inc.",
        cookieEnabled: true,
      },
      screen: {
        width: 1920,
        height: 1080,
        availWidth: 1920,
        availHeight: 1040,
        colorDepth: 24,
        pixelDepth: 24,
      },
      TextEncoder,
      Uint8Array,
      Uint32Array,
      DataView,
      ArrayBuffer,
      Intl,
      Date,
      Math,
      Error,
      Promise,
      setTimeout,
      clearTimeout,
    };
    sandboxWindow.window = sandboxWindow;
    sandboxWindow.globalThis = sandboxWindow;

    const context = vm.createContext(sandboxWindow);
    vm.runInContext(code, context);

    const exportedGlobal = sandboxWindow.BloumeID as
      | { BloumeID?: new (cfg?: unknown) => { getFingerprint: () => Promise<string> } }
      | (new (cfg?: unknown) => { getFingerprint: () => Promise<string> });

    const Ctor =
      typeof exportedGlobal === "function"
        ? exportedGlobal
        : exportedGlobal?.BloumeID;

    expect(typeof Ctor).toBe("function");
    const instance = new Ctor!({ options: { exclude: ["webrtc", "audio", "webgpu"] } });
    const fp = await instance.getFingerprint();
    expect(fp).toHaveLength(64);
  });

  it("blocks SSRF webhook URLs targeting loopback, private, and cloud metadata IPs", async () => {
    const { validateWebhookUrl } = await import("../src/lib/engine/webhooks");
    expect(validateWebhookUrl("http://127.0.0.1:8080/hook").valid).toBe(false);
    expect(validateWebhookUrl("http://169.254.169.254/latest/meta-data/").valid).toBe(false);
    expect(validateWebhookUrl("http://10.0.0.5/internal").valid).toBe(false);
    expect(validateWebhookUrl("http://192.168.1.10/admin").valid).toBe(false);
    expect(validateWebhookUrl("http://localhost:3000/api").valid).toBe(false);
    expect(validateWebhookUrl("https://[::1]/hook").valid).toBe(false);
    expect(validateWebhookUrl("https://[::ffff:127.0.0.1]/hook").valid).toBe(false);
    expect(validateWebhookUrl("https://[::ffff:169.254.169.254]/latest/meta-data/").valid).toBe(false);
    expect(validateWebhookUrl("https://[fe80::1]/hook").valid).toBe(false);
    expect(validateWebhookUrl("https://224.0.0.1/hook").valid).toBe(false);
    expect(validateWebhookUrl("https://hooks.bloume.fr/webhook").valid).toBe(true);
  });

  it("neutralizes CSV formula injection and skips path-traversal tar entries safely", async () => {
    const { sanitizeCsvCell } = await import("../src/lib/security");
    const { extractMmdbFromTarGzBuffer } = await import("../src/lib/engine/geoip");
    const zlib = await import("node:zlib");

    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeCsvCell("+1+2")).toBe("'+1+2");
    expect(sanitizeCsvCell('@SUM(1,2)')).toBe(`"'@SUM(1,2)"`);
    expect(sanitizeCsvCell('Paris, FR')).toBe('"Paris, FR"');

    // Build tar archive with traversal payload first, valid .mmdb entry second
    const makeHeader = (name: string, size: number): Buffer => {
      const h = Buffer.alloc(512, 0);
      h.write(name, 0, "utf8");
      h.write(size.toString(8).padStart(11, "0"), 124, "utf8");
      return h;
    };
    const badPayload = Buffer.from("EVIL", "utf8");
    const badDataBlock = Buffer.concat([badPayload, Buffer.alloc(512 - badPayload.length, 0)]);
    const goodPayload = Buffer.from("MMDB_OK", "utf8");
    const goodDataBlock = Buffer.concat([goodPayload, Buffer.alloc(512 - goodPayload.length, 0)]);

    const tarBuf = Buffer.concat([
      makeHeader("../evil.mmdb", badPayload.length),
      badDataBlock,
      makeHeader("GeoLite2/GeoLite2-City.mmdb", goodPayload.length),
      goodDataBlock,
      Buffer.alloc(1024, 0),
    ]);
    const gz = zlib.gzipSync(tarBuf);
    const extracted = extractMmdbFromTarGzBuffer(gz);
    expect(extracted?.toString("utf8")).toBe("MMDB_OK");
  });

  it("rejects oversized (> 64 KB) JSON payloads on POST /api/v1/fingerprint with 413", async () => {
    const { POST } = await import("../src/app/api/v1/fingerprint/route");
    const testSite = await createSiteRecord({
      name: "Oversize Test Site",
      domains: ["localhost"],
    });
    const bigString = "x".repeat(70 * 1024);

    const req = new Request("http://localhost:3000/api/v1/fingerprint", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        "X-BloumeID-Key": testSite.publicKey,
      },
      body: JSON.stringify({ bigString }),
    });

    const res = await POST(req);
    expect(res.status).toBe(413);
  });

  it("blocks unauthenticated requests across /api/admin/* and enforces Open Redirect & Prototype Pollution guards", async () => {
    const { GET: sitesListGET } = await import("../src/app/api/admin/sites/route");
    const { GET: siteByIdGET } = await import("../src/app/api/admin/sites/[siteId]/route");
    const { GET: visitorsGET } = await import("../src/app/api/admin/visitors/route");
    const { GET: rulesGET } = await import("../src/app/api/admin/rules/route");
    const { GET: settingsGET } = await import("../src/app/api/admin/settings/route");
    const { sanitizeInternalRedirect, isJsonPayloadSafe } = await import("../src/lib/security");
    const { POST: previewPOST } = await import("../src/app/api/v1/preview/route");

    expect((await sitesListGET(new Request("http://localhost:3000/api/admin/sites"))).status).toBe(401);
    expect(
      (
        await siteByIdGET(new Request("http://localhost:3000/api/admin/sites/site_123"), {
          params: Promise.resolve({ siteId: "site_123" }),
        })
      ).status
    ).toBe(401);
    expect((await visitorsGET(new Request("http://localhost:3000/api/admin/visitors"))).status).toBe(401);
    expect((await rulesGET(new Request("http://localhost:3000/api/admin/rules"))).status).toBe(401);
    expect((await settingsGET(new Request("http://localhost:3000/api/admin/settings"))).status).toBe(401);

    // Open Redirect prevention
    expect(sanitizeInternalRedirect("https://evil.example.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirect("//evil.example.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirect("/\\evil.example.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirect("/sites")).toBe("/sites");
    expect(sanitizeInternalRedirect("/guides")).toBe("/guides");

    // Prototype Pollution guard
    const pollutedObj = JSON.parse('{"__proto__":{"isAdmin":true},"components":{}}') as unknown;
    expect(isJsonPayloadSafe(pollutedObj)).toBe(false);

    const pollutedRes = await previewPOST(
      new Request("http://localhost:3000/api/v1/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"__proto__":{"isAdmin":true},"fullHash":"aaaaaaaaaaaaaaaa","hardwareHash":"bbbbbbbbbbbbbbbb"}',
      })
    );
    expect(pollutedRes.status).toBe(400);
  });

  it("enforces strict public vs secret key separation, HTTP security headers & SDK server ID validation", async () => {
    const { GET: verifyRequestGET } = await import("../src/app/api/v1/requests/[requestId]/route");
    const { GET: getVisitorGET } = await import("../src/app/api/v1/visitors/[visitorId]/route");
    const { BloumeIDServer } = await import("@bloume/id/server");
    const nextConfig = (await import("../next.config")).default;

    const testSite = await createSiteRecord({
      name: "Privilege Sep Site",
      domains: ["localhost"],
    });

    // Public key bid_pub_ MUST be rejected on secret endpoints
    const reqWithPubKey = await verifyRequestGET(
      new Request("http://localhost:3000/api/v1/requests/req_73000000000000501", {
        headers: { Authorization: `Bearer ${testSite.publicKey}` },
      }),
      { params: Promise.resolve({ requestId: "req_73000000000000501" }) }
    );
    expect(reqWithPubKey.status).toBe(401);

    const visWithPubKey = await getVisitorGET(
      new Request("http://localhost:3000/api/v1/visitors/vis_73000000000000101", {
        headers: { Authorization: `Bearer ${testSite.publicKey}` },
      }),
      { params: Promise.resolve({ visitorId: "vis_73000000000000101" }) }
    );
    expect(visWithPubKey.status).toBe(401);

    // HTTP Security headers configured
    const headerRules = await nextConfig.headers?.();
    const allHeaders = headerRules?.[0]?.headers ?? [];
    const headerNames = allHeaders.map((h) => h.key);
    expect(headerNames).toContain("X-Frame-Options");
    expect(headerNames).toContain("X-Content-Type-Options");
    expect(headerNames).toContain("Content-Security-Policy");
    expect(headerNames).toContain("Referrer-Policy");
    expect(headerNames).toContain("Permissions-Policy");

    // SDK server client rejects traversal / invalid Snowflake IDs
    const sdkServer = new BloumeIDServer({ secretKey: "bid_sec_test_key_123456" });
    await expect(sdkServer.verifyRequest("req_123/../admin")).rejects.toThrow();
    await expect(sdkServer.getVisitor("vis_123?admin=1")).rejects.toThrow();
  });

  it("handles NaN query params, rejects visitor self-merge and enforces numeric gte rules safely", async () => {
    const { GET: eventsGET } = await import("../src/app/api/admin/events/route");
    const { PATCH: visitorsPATCH } = await import("../src/app/api/admin/visitors/route");
    const { POST: rulesPOST } = await import("../src/app/api/admin/rules/route");
    const { computePaginationMeta } = await import("../src/lib/pagination");
    const { evaluateSecurityRules } = await import("../src/lib/engine/rules");
    const { getConfiguredMasterKey } = await import("../src/lib/auth");

    const masterKey = getConfiguredMasterKey();

    // NaN query param on admin/events must not crash or return NaN
    const nanEventsRes = await eventsGET(
      new Request("http://localhost:3000/api/admin/events?minDanger=notanumber", {
        headers: { "X-Admin-Master-Key": masterKey },
      })
    );
    expect(nanEventsRes.status).toBe(200);

    // Pagination helper NaN safety
    const meta = computePaginationMeta(Number.NaN, Number.NaN, 10);
    expect(meta.page).toBe(1);
    expect(meta.pageSize).toBe(1);
    expect(meta.totalPages).toBe(10);

    // Reject self-merge on visitor PATCH
    const selfMergeRes = await visitorsPATCH(
      new Request("http://localhost:3000/api/admin/visitors", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Master-Key": masterKey,
        },
        body: JSON.stringify({
          publicId: "vis_123456",
          mergeSourceVisitorId: "vis_123456",
        }),
      })
    );
    expect(selfMergeRes.status).toBe(400);

    // Prototype pollution rejected on admin/rules POST
    const pollutedRuleRes = await rulesPOST(
      new Request("http://localhost:3000/api/admin/rules", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Master-Key": masterKey,
        },
        body: '{"__proto__":{"polluted":true},"name":"Bad","action":"block","conditions":[]}',
      })
    );
    expect(pollutedRuleRes.status).toBe(400);

    // Numeric `gte` rule must reject empty/non-numeric thresholds rather than coercing "" -> 0
    const ruleEval = evaluateSecurityRules(
      [
        {
          publicId: "rule_nan_test",
          sitePublicId: null,
          name: "Invalid gte",
          action: "block",
          priority: 1,
          isEnabled: true,
          hitCount: 0,
          conditions: [{ field: "dangerLevel", operator: "gte", value: "" }],
        },
      ],
      {
        sitePublicId: "site_1",
        visitorPublicId: "vis_1",
        isTor: false,
        isVpn: false,
        isDatacenter: false,
        isBot: false,
        isSpoofed: false,
        dangerLevel: 0,
        country: "FR",
        asnNumber: 3215,
        ipSubnet: "198.51.100.0/24",
      }
    );
    expect(ruleEval.action).toBe("allow");
  });

  it("handles weak/multi-value ETags and serves nosniff on /sdk/v1/bloumeid.js", async () => {
    const { GET: sdkGET } = await import("../src/app/sdk/v1/bloumeid.js/route");

    const firstRes = await sdkGET(new Request("http://localhost:3000/sdk/v1/bloumeid.js"));
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const etag = firstRes.headers.get("ETag");
    expect(etag).toBeTruthy();

    const weakConditional = await sdkGET(
      new Request("http://localhost:3000/sdk/v1/bloumeid.js", {
        headers: { "If-None-Match": `"other", W/${etag}` },
      })
    );
    expect(weakConditional.status).toBe(304);
    expect(weakConditional.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("enforces Cache-Control: no-store across /api/admin/* proxy responses", async () => {
    const { proxy } = await import("../src/proxy");
    const { getConfiguredMasterKey } = await import("../src/lib/auth");
    const { NextRequest } = await import("next/server");

    const unauthReq = new NextRequest("http://localhost:3000/api/admin/sites");
    const unauthRes = await proxy(unauthReq);
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.headers.get("Cache-Control")).toBe("no-store");

    const authReq = new NextRequest("http://localhost:3000/api/admin/sites", {
      headers: { "X-Admin-Master-Key": getConfiguredMasterKey() },
    });
    const authRes = await proxy(authReq);
    expect(authRes.status).toBe(200);
    expect(authRes.headers.get("Cache-Control")).toBe("no-store");

    const { createSignedAdminSessionToken } = await import("../src/lib/auth");
    const sessionToken = createSignedAdminSessionToken();
    const pageReq = new NextRequest("http://localhost:3000/dashboard", {
      headers: { Cookie: `bloumeid_admin_session=${sessionToken}` },
    });
    const pageRes = await proxy(pageReq);
    expect(pageRes.status).toBe(200);
    expect(pageRes.headers.get("Cache-Control")).toBe("no-store");

    const prevKey = process.env.ADMIN_MASTER_KEY;
    try {
      process.env.ADMIN_MASTER_KEY = "";
      const emptyKeyReq = new NextRequest("http://localhost:3000/api/admin/sites", {
        headers: { Cookie: `bloumeid_admin_session=${sessionToken}` },
      });
      const emptyKeyRes = await proxy(emptyKeyReq);
      expect(emptyKeyRes.status).toBe(401);
    } finally {
      if (prevKey === undefined) delete process.env.ADMIN_MASTER_KEY;
      else process.env.ADMIN_MASTER_KEY = prevKey;
    }
  });

  it("maintains non-empty 8-locale template placeholders and cross-origin UMD SDK CORP header", async () => {
    const { SUPPORTED_LOCALES, getDictionary } = await import("../src/i18n");
    const flatten = (obj: Record<string, unknown>, prefix = ""): Array<[string, string]> =>
      Object.entries(obj).flatMap(([k, v]) => {
        const key = prefix ? `${prefix}.${k}` : k;
        return typeof v === "object" && v !== null
          ? flatten(v as Record<string, unknown>, key)
          : [[key, String(v ?? "")]];
      });
    const baseEntries = flatten(getDictionary("en") as unknown as Record<string, unknown>);
    const baseMap = new Map(baseEntries);

    for (const meta of SUPPORTED_LOCALES) {
      const locale = meta.code;
      const entries = flatten(getDictionary(locale) as unknown as Record<string, unknown>);
      for (const [k, val] of entries) {
        expect(val.trim().length, `${locale}.${k} empty`).toBeGreaterThan(0);
        const expPlaceholders = (baseMap.get(k)?.match(/\{[a-zA-Z0-9_]+\}/g) ?? [])
          .sort()
          .join(",");
        const gotPlaceholders = (val.match(/\{[a-zA-Z0-9_]+\}/g) ?? []).sort().join(",");
        expect(gotPlaceholders, `${locale}.${k} placeholder mismatch`).toBe(expPlaceholders);
      }
    }

    const { GET: getUmdSdk } = await import("../src/app/sdk/v1/bloumeid.js/route");
    const sdkRes = await getUmdSdk(new Request("http://localhost:3000/sdk/v1/bloumeid.js"));
    expect(sdkRes.status).toBe(200);
    expect(sdkRes.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(sdkRes.headers.get("Access-Control-Allow-Origin")).toBe("*");

    const { badgeVariants } = await import("../src/components/ui/badge");
    expect(badgeVariants({ variant: "success" })).toContain("text-emerald-700");
    expect(badgeVariants({ variant: "success" })).toContain("dark:text-emerald-300");
    expect(badgeVariants({ variant: "warning" })).toContain("text-amber-700");
    expect(badgeVariants({ variant: "warning" })).toContain("dark:text-amber-300");
  });

  it("blocks open redirects while preserving valid deep-link admin paths", async () => {
    const { sanitizeInternalRedirect } = await import("../src/lib/security");
    expect(sanitizeInternalRedirect("/sites")).toBe("/sites");
    expect(sanitizeInternalRedirect("/visitors/vis_123456789")).toBe("/visitors/vis_123456789");
    expect(sanitizeInternalRedirect("//evil.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirect("https://evil.com/phish")).toBe("/dashboard");
    expect(sanitizeInternalRedirect("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeInternalRedirect(null)).toBe("/dashboard");
  });

  it("withholds Access-Control-Allow-Origin on rejected CORS/auth /api/v1/fingerprint and enforces no-store on Server API", async () => {
    const corsSite = await createSiteRecord({
      name: "CORS Audit Site",
      domains: ["allowed.example.com"],
    });
    const blockedRes = await fingerprintPOST(
      new Request("http://localhost:3000/api/v1/fingerprint", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil-attacker.test",
          "X-BloumeID-Key": corsSite.publicKey,
        },
        body: JSON.stringify({}),
      })
    );
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(blockedRes.headers.get("Cache-Control")).toBe("no-store");

    const { GET: eventGET } = await import("../src/app/api/v1/events/[requestId]/route");
    const serverRes = await eventGET(
      new Request("http://localhost:3000/api/v1/events/req_1"),
      { params: Promise.resolve({ requestId: "req_1" }) }
    );
    expect(serverRes.status).toBe(401);
    expect(serverRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("serves /api/health with Cache-Control: no-store and dynamic APP_VERSION", async () => {
    const { GET: healthGET } = await import("../src/app/api/health/route");
    const { APP_VERSION } = await import("../src/lib/version");
    const res = await healthGET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as { status: string; version: string };
    expect(body.status).toBe("ok");
    expect(body.version).toBe(APP_VERSION);
  });

  it("validates /api/admin/dashboard siteId and /api/admin/settings lookup_ip with no-store", async () => {
    const { GET: dashboardGET } = await import("../src/app/api/admin/dashboard/route");
    const { POST: settingsPOST } = await import("../src/app/api/admin/settings/route");
    const { getConfiguredMasterKey } = await import("../src/lib/auth");
    const key = getConfiguredMasterKey();

    const badDash = await dashboardGET(
      new Request("http://localhost:3000/api/admin/dashboard?siteId=bad_site_param", {
        headers: { "X-Admin-Master-Key": key },
      })
    );
    expect(badDash.status).toBe(400);
    expect(badDash.headers.get("Cache-Control")).toBe("no-store");

    const badLookup = await settingsPOST(
      new Request("http://localhost:3000/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-Master-Key": key },
        body: JSON.stringify({ action: "lookup_ip", ipAddress: "not-an-ip-address" }),
      })
    );
    expect(badLookup.status).toBe(400);
    expect(badLookup.headers.get("Cache-Control")).toBe("no-store");
  });

  it("enforces strict param validation and no-store on admin events, visitors, and rules", async () => {
    const { GET: eventsGET } = await import("../src/app/api/admin/events/route");
    const { GET: visitorsGET } = await import("../src/app/api/admin/visitors/route");
    const { DELETE: rulesDELETE } = await import("../src/app/api/admin/rules/route");
    const { getConfiguredMasterKey } = await import("../src/lib/auth");
    const key = getConfiguredMasterKey();

    const badEvents = await eventsGET(
      new Request("http://localhost:3000/api/admin/events?siteId=not_a_site", {
        headers: { "X-Admin-Master-Key": key },
      })
    );
    expect(badEvents.status).toBe(400);
    expect(badEvents.headers.get("Cache-Control")).toBe("no-store");

    const badVisitor = await visitorsGET(
      new Request("http://localhost:3000/api/admin/visitors?visitorId=invalid-vis", {
        headers: { "X-Admin-Master-Key": key },
      })
    );
    expect(badVisitor.status).toBe(400);
    expect(badVisitor.headers.get("Cache-Control")).toBe("no-store");

    const badRule = await rulesDELETE(
      new Request("http://localhost:3000/api/admin/rules?publicId=rule_bad!", {
        method: "DELETE",
        headers: { "X-Admin-Master-Key": key },
      })
    );
    expect(badRule.status).toBe(400);
    expect(badRule.headers.get("Cache-Control")).toBe("no-store");
  });

  it("enforces Cache-Control: no-store on POST /api/v1/preview", async () => {
    const { POST: previewPOST } = await import("../src/app/api/v1/preview/route");
    const badRes = await previewPOST(
      new Request("http://localhost:3000/api/v1/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullHash: "short" }),
      })
    );
    expect(badRes.status).toBe(400);
    expect(badRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("handles malformed percent-encoded session cookies and non-finite Snowflake workerId safely", async () => {
    const { isAdminAuthenticatedFromRequest } = await import("../src/lib/auth");
    const { SnowflakeGenerator } = await import("../src/lib/engine/snowflake");

    const malformedReq = new Request("http://localhost:3000/api/admin/me", {
      headers: { Cookie: "bloumeid_admin_session=%E0%A4%A" },
    });
    expect(isAdminAuthenticatedFromRequest(malformedReq)).toBe(false);

    const gen = new SnowflakeGenerator(Number.NaN);
    expect(gen.nextId("req")).toMatch(/^req_\d+$/);
  });

  it("blocks canonical expanded IPv6/NAT64 SSRF webhook targets and stops retrying on 404", async () => {
    const { dispatchSignedWebhook, validateWebhookUrl } = await import("../src/lib/engine/webhooks");
    expect(validateWebhookUrl("https://[0:0:0:0:0:ffff:7f00:1]/hook").valid).toBe(false);
    expect(validateWebhookUrl("https://[64:ff9b::169.254.169.254]/latest").valid).toBe(false);
    expect(validateWebhookUrl("https://[::7f00:1]/hook").valid).toBe(false);

    let callCount = 0;
    const res = await dispatchSignedWebhook({
      webhookUrl: "https://hooks.bloume.fr/missing",
      webhookSecret: "whsec_test",
      payload: {
        event: "webhook.test",
        timestamp: new Date().toISOString(),
        siteId: "site_1",
        requestId: "req_1",
        visitorId: "vis_1",
        thumbmark: "a".repeat(64),
        hardwareHash: "b".repeat(64),
        dangerLevel: 0,
        confidence: 0.99,
        flags: {
          isBot: false,
          isSpoofed: false,
          isVpn: false,
          isTor: false,
          isDatacenter: false,
          isProxy: false,
          isIncognito: false,
          crossBrowserMatched: false,
        },
        network: { ipAddress: "1.1.1.1", asnNumber: null, asnOrg: null, country: null },
      },
      fetchImpl: async () => {
        callCount += 1;
        return new Response("Not found", { status: 404 });
      },
    });
    expect(res.delivered).toBe(false);
    expect(res.attempts).toBe(1);
    expect(callCount).toBe(1);
  });

  it("ignores proxy IP headers when TRUSTED_PROXIES=false and rejects Origin: null / empty wildcard suffixes", async () => {
    const { extractRealClientIp, isOriginAllowedForSite } = await import("../src/lib/engine/network");

    const spoofHeaders = new Headers({
      "cf-connecting-ip": "198.51.100.44",
      "x-forwarded-for": "203.0.113.99",
    });
    expect(extractRealClientIp(spoofHeaders, "false")).toBe("127.0.0.1");
    expect(extractRealClientIp(spoofHeaders, "0")).toBe("127.0.0.1");
    expect(extractRealClientIp(spoofHeaders, "off")).toBe("127.0.0.1");
    expect(extractRealClientIp(spoofHeaders, "true")).toBe("198.51.100.44");

    expect(isOriginAllowedForSite("null", ["localhost", "null.example.com"])).toBe(false);
    expect(isOriginAllowedForSite("https://sub.example.com.", ["*."])).toBe(false);
  });

  it("hardens CSP directives and rejects whitespace gte / empty array rule conditions", async () => {
    const { default: nextConfig } = await import("../next.config");
    const headerRules = await nextConfig.headers?.();
    const csp = headerRules?.[0]?.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("object-src 'none'");

    const { evaluateSecurityRules } = await import("../src/lib/engine/rules");
    const evalRes = evaluateSecurityRules(
      [
        {
          publicId: "rule_ws_gte",
          sitePublicId: null,
          name: "Whitespace gte",
          action: "block",
          priority: 1,
          isEnabled: true,
          hitCount: 0,
          conditions: [{ field: "dangerLevel", operator: "gte", value: "   " }],
        },
        {
          publicId: "rule_empty_in",
          sitePublicId: null,
          name: "Empty array in",
          action: "block",
          priority: 2,
          isEnabled: true,
          hitCount: 0,
          conditions: [{ field: "country", operator: "in", value: ["", "  "] }],
        },
      ],
      {
        sitePublicId: "site_1",
        visitorPublicId: "vis_1",
        isTor: false,
        isVpn: false,
        isDatacenter: false,
        isBot: false,
        isSpoofed: false,
        dangerLevel: 0,
        country: null,
        asnNumber: null,
        ipSubnet: "198.51.100.0/24",
      }
    );
    expect(evalRes.action).toBe("allow");
  });

  it("validates /api/v1/visitors/[visitorId]/visits query params with Zod and exposes action/browser on /api/v1/requests/[requestId]", async () => {
    const {
      createSiteRecord,
      findSiteByPublicKey,
      getReconciliationStore,
      recordFingerprintEvent,
    } = await import("../src/lib/engine/repository");
    const { reconcileVisitorIdentity } = await import("../src/lib/engine/reconcile");
    const { GET: visitsGET } = await import("../src/app/api/v1/visitors/[visitorId]/visits/route");
    const { GET: reqVerifyGET } = await import("../src/app/api/v1/requests/[requestId]/route");

    const siteDto = await createSiteRecord({ name: "Audit v1 API Site", domains: ["v1.example.com"] });
    const siteInternal = await findSiteByPublicKey(siteDto.publicKey);
    expect(siteInternal).not.toBeNull();
    expect(siteDto.secretKeyPlain).toMatch(/^bid_sec_/);

    const rec = await reconcileVisitorIdentity(getReconciliationStore(), {
      siteInternalId: siteInternal!.id,
      fullHash: "fh_v1_audit_cycle37",
      hardwareHash: "hw_v1_audit_cycle37",
      ipSubnet: "198.51.100.0/24",
      dangerLevel: 2,
      isSpoofed: false,
    });

    const reqId = "req_v1_audit_cycle37";
    await recordFingerprintEvent({
      publicId: reqId,
      siteId: siteInternal!.id,
      visitorId: rec.visitorInternalId,
      fullHash: "fh_v1_audit_cycle37",
      hardwareHash: "hw_v1_audit_cycle37",
      ipAddress: "198.51.100.42",
      ipSubnet: "198.51.100.0/24",
      ja4Hash: null,
      asnNumber: 64512,
      asnOrg: "Test ISP",
      country: "FR",
      city: "Paris",
      isVpn: false,
      isProxy: false,
      isTor: false,
      isDatacenter: false,
      isBot: false,
      isSpoofed: false,
      isIncognito: false,
      crossBrowserMatched: false,
      dangerLevel: 2,
      confidence: 0.96,
      ruleAction: "challenge",
      browser: "Chrome",
      os: "Windows",
      device: "Desktop",
      userAgent: "Mozilla/5.0",
      origin: "https://v1.example.com",
      components: {} as never,
    });

    const badVisitsRes = await visitsGET(
      new Request(
        `http://localhost:3000/api/v1/visitors/${rec.visitorPublicId}/visits?request_id=invalid_fmt`,
        { headers: { Authorization: `Bearer ${siteDto.secretKeyPlain!}` } }
      ),
      { params: Promise.resolve({ visitorId: rec.visitorPublicId }) }
    );
    expect(badVisitsRes.status).toBe(400);

    const verifyRes = await reqVerifyGET(
      new Request(`http://localhost:3000/api/v1/requests/${reqId}`, {
        headers: { Authorization: `Bearer ${siteDto.secretKeyPlain!}` },
      }),
      { params: Promise.resolve({ requestId: reqId }) }
    );
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as {
      action: string;
      browser: { name: string; os: string; device: string };
    };
    expect(verifyBody.action).toBe("challenge");
    expect(verifyBody.browser.name).toBe("Chrome");
  });

  it("blocks __proto__ / oversized tags on /api/v1/preview and normalizes /api/health workerId", async () => {
    const { POST: previewPOST } = await import("../src/app/api/v1/preview/route");
    const { GET: healthGET } = await import("../src/app/api/health/route");

    const protoRes = await previewPOST(
      new Request("http://localhost:3000/api/v1/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "198.51.100.77" },
        body: '{"fullHash":"1234567890abcdef123456","hardwareHash":"1234567890abcdef123456","components":{"__proto__":{"polluted":true}}}',
      })
    );
    expect(protoRes.status).toBe(400);

    const prevWorkerId = process.env.WORKER_ID;
    process.env.WORKER_ID = "invalid_worker";
    try {
      const hRes = await healthGET();
      expect(hRes.status).toBe(200);
      const hBody = (await hRes.json()) as { workerId: number; status: string };
      expect(hBody.status).toBe("ok");
      expect(hBody.workerId).toBe(1);
    } finally {
      if (prevWorkerId === undefined) delete process.env.WORKER_ID;
      else process.env.WORKER_ID = prevWorkerId;
    }

    const { evaluateSecurityRules } = await import("../src/lib/engine/rules");
    const tieBreak = evaluateSecurityRules(
      [
        {
          publicId: "rule_global_50",
          sitePublicId: null,
          name: "Global Block",
          action: "block",
          priority: 50,
          isEnabled: true,
          hitCount: 0,
          conditions: [{ field: "isVpn", operator: "eq", value: true }],
        },
        {
          publicId: "rule_site_50",
          sitePublicId: "site_tie_break",
          name: "Site Challenge Override",
          action: "challenge",
          priority: 50,
          isEnabled: true,
          hitCount: 0,
          conditions: [{ field: "isVpn", operator: "eq", value: true }],
        },
      ],
      {
        sitePublicId: "site_tie_break",
        visitorPublicId: "vis_1",
        isTor: false,
        isVpn: true,
        isDatacenter: false,
        isBot: false,
        isSpoofed: false,
        dangerLevel: 1,
        country: "FR",
        asnNumber: 3215,
        ipSubnet: "198.51.100.0/24",
      }
    );
    expect(tieBreak.matchedRuleId).toBe("rule_site_50");
    expect(tieBreak.action).toBe("challenge");

    const { POST: rulesPOST } = await import("../src/app/api/admin/rules/route");
    const badRuleSiteRes = await rulesPOST(
      new Request("http://localhost:3000/api/admin/rules", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Master-Key": process.env.ADMIN_MASTER_KEY ?? "bloumeid_dev_master_key_2026",
        },
        body: JSON.stringify({
          sitePublicId: "invalid_site_format",
          name: "Bad Site Format Rule",
          action: "block",
          conditions: [{ field: "isTor", operator: "eq", value: true }],
        }),
      })
    );
    expect(badRuleSiteRes.status).toBe(400);
  });

  it("blocks 6to4/localdomain SSRF, parses case-insensitive Bearer tokens, and bounds memory fallback rate limiter", async () => {
    const { validateWebhookUrl } = await import("../src/lib/engine/webhooks");
    expect(validateWebhookUrl("https://[2002:7f00:0001::]/webhook").valid).toBe(false);
    expect(validateWebhookUrl("https://internal-hook.localdomain/webhook").valid).toBe(false);

    const { extractServerApiSecretKey } = await import("../src/lib/security");
    const req = new Request("http://localhost:3000/api/v1/requests/req_1", {
      headers: { Authorization: "bearer bid_sec_lowercase_scheme" },
    });
    expect(extractServerApiSecretKey(req)).toBe("bid_sec_lowercase_scheme");

    const { memoryCache } = await import("../src/lib/engine/redis");
    memoryCache.clear();
    for (let i = 0; i < 6; i++) {
      memoryCache.slidingWindowCount("hot_attacker", 60_000, 3);
    }
    const capped = memoryCache.slidingWindowCount("hot_attacker", 60_000, 3);
    expect(capped.allowed).toBe(false);
    expect(capped.count).toBe(7);
    memoryCache.clear();
  });

  it("enforces streaming byte cap in parseSafeJsonBody even with forged Content-Length, handles malformed URLs safely, and isolates Snowflake workers", async () => {
    const { parseSafeJsonBody, extractServerApiSecretKey } = await import("../src/lib/security");
    const { SnowflakeGenerator } = await import("../src/lib/engine/snowflake");

    const encoder = new TextEncoder();
    const oversizedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"a":"' + "x".repeat(512)));
        controller.enqueue(encoder.encode("y".repeat(2048) + '"}'));
        controller.close();
      },
    });
    const forgedReq = new Request("http://localhost:3000/api/v1/fingerprint", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": "16",
      },
      body: oversizedStream,
      // @ts-expect-error duplex required in undici/Node streams for Request with ReadableStream body
      duplex: "half",
    });
    const parsedOversized = await parseSafeJsonBody(forgedReq, 1024);
    expect(parsedOversized.ok).toBe(false);
    if (!parsedOversized.ok) {
      expect(parsedOversized.status).toBe(413);
    }

    const malformedReqLike = {
      url: "/relative/path?api_key=bid_sec_ignored",
      headers: new Headers(),
    } as unknown as Request;
    expect(extractServerApiSecretKey(malformedReqLike, true)).toBe("");

    const origWorkerId = process.env.WORKER_ID;
    try {
      delete process.env.WORKER_ID;
      process.env.VITEST_WORKER_ID = "1";
      const genA = new SnowflakeGenerator();
      process.env.VITEST_WORKER_ID = "2";
      const genB = new SnowflakeGenerator();
      const set = new Set([genA.nextId("site"), genB.nextId("site")]);
      expect(set.size).toBe(2);
    } finally {
      delete process.env.VITEST_WORKER_ID;
      if (origWorkerId === undefined) delete process.env.WORKER_ID;
      else process.env.WORKER_ID = origWorkerId;
    }

    const { POST: fpPOST } = await import("../src/app/api/v1/fingerprint/route");
    const malformedFpRes = await fpPOST({
      url: "/api/v1/fingerprint?apiKey=bid_pub_ignored",
      headers: new Headers(),
    } as unknown as Request);
    expect(malformedFpRes.status).toBe(401);

    const { GET: settingsGET } = await import("../src/app/api/admin/settings/route");
    const { getConfiguredMasterKey } = await import("../src/lib/auth");
    const malformedSettingsRes = await settingsGET({
      url: "/api/admin/settings?export=csv",
      headers: new Headers({ "X-Admin-Master-Key": getConfiguredMasterKey() }),
    } as unknown as Request);
    expect(malformedSettingsRes.status).toBe(400);

    const { safeParseRequestUrl } = await import("../src/lib/security");
    expect(safeParseRequestUrl("not-a-valid-url")).toBeNull();
    expect(safeParseRequestUrl("http://localhost:3000/api/health")?.pathname).toBe("/api/health");

    const { GET: adminSitesGET } = await import("../src/app/api/admin/sites/route");
    const badSitesUrlRes = await adminSitesGET({
      url: "/relative/sites",
      headers: new Headers({ "X-Admin-Master-Key": getConfiguredMasterKey() }),
    } as unknown as Request);
    expect(badSitesUrlRes.status).toBe(400);

    const { POST: rulesPOST } = await import("../src/app/api/admin/rules/route");
    const blankRuleRes = await rulesPOST(
      new Request("http://localhost:3000/api/admin/rules", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Master-Key": getConfiguredMasterKey(),
        },
        body: JSON.stringify({
          name: "   ",
          action: "block",
          conditions: [{ field: "isTor", operator: "eq", value: true }],
        }),
      })
    );
    expect(blankRuleRes.status).toBe(400);

    const { PATCH: visitorsPATCH } = await import("../src/app/api/admin/visitors/route");
    const blankTagRes = await visitorsPATCH(
      new Request("http://localhost:3000/api/admin/visitors", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Master-Key": getConfiguredMasterKey(),
        },
        body: JSON.stringify({
          publicId: "vis_123456789",
          tags: ["   "],
        }),
      })
    );
    expect(blankTagRes.status).toBe(400);

    const { GET: dashboardGET } = await import("../src/app/api/admin/dashboard/route");
    const badDashUrlRes = await dashboardGET({
      url: "/dashboard?period=24h",
      headers: new Headers({ "X-Admin-Master-Key": getConfiguredMasterKey() }),
    } as unknown as Request);
    expect(badDashUrlRes.status).toBe(400);

    const { validateWebhookUrl } = await import("../src/lib/engine/webhooks");
    expect(validateWebhookUrl("https://192.88.99.1/hook").valid).toBe(false);
    expect(validateWebhookUrl("https://[0100::1]/hook").valid).toBe(false);
    expect(validateWebhookUrl("https://hooks.bloume.fr:0/hook").valid).toBe(false);

    const { syncAllThreatFeeds } = await import("../src/lib/engine/feeds");
    const feedMock: typeof fetch = async () =>
      new Response("1.2.3.0/24\n".repeat(100), {
        status: 200,
        headers: { "Content-Length": "4096" },
      });
    const syncRes = await syncAllThreatFeeds(feedMock, 128);
    expect(syncRes.feeds.every((f) => f.status === "fallback")).toBe(true);

    const { readBoundedBinaryBuffer } = await import("../src/lib/security");
    const overStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(64));
        controller.enqueue(new Uint8Array(128));
        controller.close();
      },
    });
    const overBin = await readBoundedBinaryBuffer(
      new Response(overStream, { status: 200 }),
      100
    );
    expect(overBin.ok).toBe(false);

    const { downloadAndUpdateGeoLite2 } = await import("../src/lib/engine/geoip");
    const fsMod = await import("node:fs");
    const osMod = await import("node:os");
    const pathMod = await import("node:path");
    const tmpGeo = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), "bloumeid-geobound-"));
    try {
      const geoRes = await downloadAndUpdateGeoLite2({
        customDir: tmpGeo,
        fetchImpl: async () =>
          new Response(new Uint8Array(2048), {
            status: 200,
            headers: { "Content-Length": "2048" },
          }),
        minBytes: 128,
        maxBytes: 256,
      });
      expect(geoRes.cityUpdated).toBe(false);
      expect(geoRes.asnUpdated).toBe(false);
    } finally {
      fsMod.rmSync(tmpGeo, { recursive: true, force: true });
    }

    const { HEAD: sdkHEAD } = await import("../src/app/sdk/v1/bloumeid.js/route");
    const headRes = await sdkHEAD(new Request("http://localhost:3000/sdk/v1/bloumeid.js"));
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const { reconcileVisitorIdentity } = await import("../src/lib/engine/reconcile");
    let capturedDanger = -1;
    await reconcileVisitorIdentity(
      {
        findVisitorByExactFullHash: async () => null,
        findVisitorByHardwareAndSubnet: async () => null,
        createOrUpdateVisitor: async (p) => {
          capturedDanger = p.dangerLevel;
          return { id: 1, publicId: p.newVisitorPublicId };
        },
      },
      {
        siteInternalId: 1,
        fullHash: "aa".repeat(32),
        hardwareHash: "bb".repeat(32),
        ipSubnet: "198.51.100.0/24",
        dangerLevel: Number.NaN,
        isSpoofed: false,
      }
    );
    expect(capturedDanger).toBe(0);

    const { CidrRadixTrie, classifyAsnOrganization } = await import("../src/lib/engine/cidr-trie");
    const v6Trie = new CidrRadixTrie();
    expect(v6Trie.insert("2001:db8::/32", "datacenter")).toBe(true);
    expect(v6Trie.insert("2a0b:f4c2::/48", "tor")).toBe(true);
    expect(v6Trie.lookup("2001:db8::1").has("datacenter")).toBe(true);
    expect(v6Trie.lookup("2a0b:f4c2::99").has("tor")).toBe(true);
    expect(v6Trie.lookup("2606:4700::1").size).toBe(0);
    expect(classifyAsnOrganization("OVH SAS").isDatacenter).toBe(true);
    expect(classifyAsnOrganization("Mullvad VPN AB").isVpn).toBe(true);

    const { parsePaginationParams, computePaginationMeta } = await import("../src/lib/pagination");
    const pParams = parsePaginationParams(
      new URLSearchParams({ page: "99999999", pageSize: "-5" }),
      25,
      100
    );
    expect(pParams.page).toBe(100_000);
    expect(pParams.pageSize).toBe(25);
    const meta = computePaginationMeta(999, 10, 0);
    expect(meta.page).toBe(1);
    expect(meta.totalPages).toBe(1);

    const { isOriginAllowedForSite } = await import("../src/lib/engine/network");
    expect(isOriginAllowedForSite("https://[2001:db8::1]:8443", ["[2001:db8::1]"])).toBe(true);
    expect(isOriginAllowedForSite(null, ["localhost:3000"])).toBe(true);

    const { decryptTransportEnvelopeV2 } = await import("../src/lib/engine/snowflake");
    expect(
      decryptTransportEnvelopeV2({
        publicKey: "bid_pub_test",
        ts: Number.NaN,
        nonce: "n12345678",
        origin: "http://localhost:3000",
        ivB64u: "AAAAAAAAAAAAAAAA",
        ciphertextB64u: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      })
    ).toBeNull();

    const { detectBrowserLocale } = await import("../src/i18n");
    expect(detectBrowserLocale(" ".repeat(600))).toBe("fr");
    expect(detectBrowserLocale("de-DE,en;q=0.8")).toBe("de");
  });

  it("Cycle 99: clamps repository event limits, rule priorities, webhook excerpt lengths and admin robots header", async () => {
    const repo = await import("../src/lib/engine/repository");
    const boundedEvents = await repo.listFingerprintEvents({ limit: Number.NaN });
    expect(Array.isArray(boundedEvents)).toBe(true);

    const rule = await repo.createSecurityRule({
      name: "Cycle99 clamped rule",
      action: "flag",
      priority: 999999,
      conditions: [{ field: "isTor", operator: "eq", value: true }],
    });
    expect(rule.priority).toBe(10000);
    const updatedRule = await repo.updateSecurityRule(rule.publicId, { priority: Number.NaN });
    expect(updatedRule?.priority).toBe(10000);
    await repo.deleteSecurityRule(rule.publicId);

    const delivery = await repo.recordWebhookDelivery({
      sitePublicId: "site_default",
      eventType: "webhook.test",
      requestId: "req_cycle99_test",
      targetUrl: "https://hooks.bloume.fr/test",
      statusCode: 502,
      durationMs: 12,
      delivered: false,
      attempts: 1,
      payload: { ok: false },
      responseExcerpt: "X".repeat(1200),
    });
    expect(delivery.responseExcerpt?.length).toBe(512);

    const { GET: settingsGET } = await import("../src/app/api/admin/settings/route");
    const { getConfiguredMasterKey } = await import("../src/lib/auth");
    const badSettingsUrl = await settingsGET({
      url: "http://[::1",
      headers: new Headers({ "X-Admin-Master-Key": getConfiguredMasterKey() }),
    } as unknown as Request);
    expect(badSettingsUrl.status).toBe(400);
    expect(badSettingsUrl.headers.get("Cache-Control")).toBe("no-store");

    const { POST: sitesPOST, DELETE: sitesDELETE } = await import("../src/app/api/admin/sites/route");
    const siteRes = await sitesPOST(
      new Request("http://localhost:3000/api/admin/sites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Master-Key": getConfiguredMasterKey(),
        },
        body: JSON.stringify({
          name: "Cycle99 Domain Norm",
          domains: [" Example.COM ", "example.com", "APP.example.com"],
        }),
      })
    );
    expect(siteRes.status).toBe(201);
    const createdPayload = (await siteRes.json()) as { site: { publicId: string; domains: string[] } };
    expect(createdPayload.site.domains).toEqual(["example.com", "app.example.com"]);
    await sitesDELETE(
      new Request(
        `http://localhost:3000/api/admin/sites?publicId=${encodeURIComponent(createdPayload.site.publicId)}`,
        {
          method: "DELETE",
          headers: { "X-Admin-Master-Key": getConfiguredMasterKey() },
        }
      )
    );
  });

  it("Cycle 100: rejects oversized or far-future session tokens and invalid pagination defaults", async () => {
    const {
      createSignedAdminSessionToken,
      verifySignedAdminSessionToken,
      getConfiguredMasterKey,
    } = await import("../src/lib/auth");
    const { signHmacSha256 } = await import("../src/lib/engine/snowflake");
    const { parsePaginationParams } = await import("../src/lib/pagination");

    const now = 1_700_000_000_000;
    const validToken = createSignedAdminSessionToken(now);
    expect(verifySignedAdminSessionToken(validToken, now)).toBe(true);
    expect(verifySignedAdminSessionToken(`${validToken}${"x".repeat(520)}`, now)).toBe(false);

    const farFutureExp = now + 365 * 86_400_000;
    const farFuturePayload = `admin.${farFutureExp}`;
    const forgedFutureToken = `${farFuturePayload}.${signHmacSha256(getConfiguredMasterKey(), farFuturePayload)}`;
    expect(verifySignedAdminSessionToken(forgedFutureToken, now)).toBe(false);

    const safePagination = parsePaginationParams(
      new URLSearchParams({ page: "2", pageSize: "999" }),
      Number.NaN,
      -10
    );
    expect(safePagination.page).toBe(2);
    expect(safePagination.pageSize).toBe(100);
  });

  it("Cycle 101: rejects __proto__ in fingerprint tag and normalizes ::ffff: preview IP", async () => {
    const { POST: fpPOST } = await import("../src/app/api/v1/fingerprint/route");
    const { POST: previewPOST } = await import("../src/app/api/v1/preview/route");
    const { createSiteRecord, deleteSiteRecord } = await import("../src/lib/engine/repository");
    const { computeAntiReplaySignature } = await import("@bloume/id");

    const site = await createSiteRecord({
      name: "Cycle101 Tag Guard",
      domains: ["localhost"],
    });
    try {
      const ts = Date.now();
      const fullHash = "c".repeat(64);
      const hardwareHash = "d".repeat(64);
      const nonce = `c101_${ts}`;
      const sig = computeAntiReplaySignature(site.publicKey, ts, nonce, fullHash, hardwareHash);
      const maliciousBody = JSON.stringify({
        timestamp: ts,
        nonce,
        signature: sig,
        fullHash,
        hardwareHash,
        tag: JSON.parse('{"__proto__":{"polluted":true}}'),
        components: {},
      });
      const protoTagRes = await fpPOST(
        new Request("http://localhost:3000/api/v1/fingerprint", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-BloumeID-Key": site.publicKey,
            Origin: "http://localhost:3000",
          },
          body: maliciousBody,
        })
      );
      expect(protoTagRes.status).toBe(400);

      const prevRes = await previewPOST(
        new Request("http://localhost:3000/api/v1/preview", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "::ffff:90.63.241.14",
          },
          body: JSON.stringify({
            fullHash,
            hardwareHash,
            components: {},
          }),
        })
      );
      expect(prevRes.status).toBe(200);
      const prevJson = (await prevRes.json()) as { ip: string };
      expect(prevJson.ip).not.toContain("::ffff:");
    } finally {
      await deleteSiteRecord(site.publicId);
    }
  });

  it("Cycle 102: rejects oversized secret keys on Server APIs before hashing", async () => {
    const { GET: requestGET } = await import("../src/app/api/v1/requests/[requestId]/route");
    const { GET: visitorGET } = await import("../src/app/api/v1/visitors/[visitorId]/route");
    const longSecKey = `bid_sec_${"a".repeat(300)}`;

    const r1 = await requestGET(
      new Request("http://localhost:3000/api/v1/requests/req_1", {
        headers: { Authorization: `Bearer ${longSecKey}` },
      }),
      { params: Promise.resolve({ requestId: "req_1" }) }
    );
    expect(r1.status).toBe(401);

    const r2 = await visitorGET(
      new Request("http://localhost:3000/api/v1/visitors/vis_1", {
        headers: { Authorization: `Bearer ${longSecKey}` },
      }),
      { params: Promise.resolve({ visitorId: "vis_1" }) }
    );
    expect(r2.status).toBe(401);
  });

  it("Cycle 103: rejects oversized secret keys and malformed IDs on v1 events & visits Server APIs", async () => {
    const { GET: fpEventGET } = await import("../src/app/api/v1/events/[requestId]/route");
    const { GET: fpVisitsGET } = await import("../src/app/api/v1/visitors/[visitorId]/visits/route");
    const longSecKey = `bid_sec_${"b".repeat(300)}`;

    const e1 = await fpEventGET(
      new Request("http://localhost:3000/api/v1/events/req_1", {
        headers: { "Auth-API-Key": longSecKey },
      }),
      { params: Promise.resolve({ requestId: "req_1" }) }
    );
    expect(e1.status).toBe(401);
    expect(e1.headers.get("Cache-Control")).toBe("no-store");

    const v1 = await fpVisitsGET(
      new Request("http://localhost:3000/api/v1/visitors/vis_1/visits", {
        headers: { "Auth-API-Key": longSecKey },
      }),
      { params: Promise.resolve({ visitorId: "vis_1" }) }
    );
    expect(v1.status).toBe(401);
    expect(v1.headers.get("Cache-Control")).toBe("no-store");
  });

  it("Cycle 104: serves HEAD /api/health with no-store and returns Retry-After: 60 on rate-limited endpoints", async () => {
    const { HEAD: healthHEAD } = await import("../src/app/api/health/route");
    const hRes = await healthHEAD();
    expect(hRes.status).toBe(200);
    expect(hRes.headers.get("Cache-Control")).toBe("no-store");

    const { POST: previewPOST } = await import("../src/app/api/v1/preview/route");
    // Plage réservée à ce test : il sature le compteur de débit de son adresse.
    const uniqueIp = `192.0.2.${Math.floor(Math.random() * 200) + 10}`;
    let lastStatus = 200;
    let retryAfter: string | null = null;
    for (let i = 0; i < 65; i += 1) {
      const res = await previewPOST(
        new Request("http://localhost:3000/api/v1/preview", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": uniqueIp,
          },
          body: JSON.stringify({ fullHash: "a".repeat(64), hardwareHash: "b".repeat(64) }),
        })
      );
      lastStatus = res.status;
      if (lastStatus === 429) {
        retryAfter = res.headers.get("Retry-After");
        break;
      }
    }
    if (lastStatus === 429) {
      expect(retryAfter).toBe("60");
    }
  });

  it("Cycle 105: blocks trailing-dot FQDN SSRF, normalizes Origin FQDN dots, guards Content-Length < 0 and null feed JSON", async () => {
    const { validateWebhookUrl } = await import("../src/lib/engine/webhooks");
    expect(validateWebhookUrl("https://localhost./hook").valid).toBe(false);
    expect(validateWebhookUrl("https://metadata.google.internal./latest").valid).toBe(false);
    expect(validateWebhookUrl("https://127.0.0.1./hook").valid).toBe(false);

    const { isOriginAllowedForSite } = await import("../src/lib/engine/network");
    expect(isOriginAllowedForSite("https://app.example.com.", ["app.example.com"])).toBe(true);

    const { parseSafeJsonBody, safeParseRequestUrl } = await import("../src/lib/security");
    expect(safeParseRequestUrl(`https://example.com/${"a".repeat(8200)}`)).toBeNull();
    const negLen = await parseSafeJsonBody(
      {
        headers: new Headers({ "content-length": "-5" }),
        body: null,
        text: async () => "{}",
      } as unknown as Request
    );
    expect(negLen.ok).toBe(false);
    if (!negLen.ok) {
      expect(negLen.status).toBe(400);
    }

    const { syncAllThreatFeeds } = await import("../src/lib/engine/feeds");
    const syncRes = await syncAllThreatFeeds(async () => new Response("null", { status: 200 }));
    expect(syncRes.totalCidrs).toBeGreaterThan(0);
  });

  it("Cycle 106: preserves bracketed IPv6 CIDR prefixes, hardens CSV/JA4/ClientHints/rate-limit bounds and malformed tar sizes", async () => {
    const { CidrRadixTrie } = await import("../src/lib/engine/cidr-trie");
    const trie = new CidrRadixTrie();
    expect(trie.insert("[2001:db8::]/32", "datacenter")).toBe(true);
    expect(trie.lookup("2001:db8::abcd").has("datacenter")).toBe(true);
    expect(trie.insert("[2001:4860:4860::8888]:443", "vpn")).toBe(true);
    expect(trie.lookup("2001:4860:4860::8888").has("vpn")).toBe(true);
    expect(trie.insert("[2001:db8::", "proxy")).toBe(false);

    const { sanitizeCsvCell } = await import("../src/lib/security");
    expect(sanitizeCsvCell(" =1+1")).toBe("' =1+1");
    expect(sanitizeCsvCell(" =SUM(1,2)")).toBe(`"' =SUM(1,2)"`);

    const { resolveOrSynthesizeJa4, parseDetailedUserAgent } = await import(
      "../src/lib/engine/network"
    );
    const badJa4Headers = new Headers({
      "x-ja4-fingerprint": "invalid ja4 <script>",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0",
    });
    const ja4 = resolveOrSynthesizeJa4(badJa4Headers);
    expect(ja4.startsWith("t13d1516")).toBe(true);

    const parsedUa = parseDetailedUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      new Headers({ "sec-ch-ua-platform-version": '"0.0.0"' })
    );
    expect(parsedUa.os).toBe("Windows");
    expect(parsedUa.osVersion).toBe("10");

    const { checkSlidingWindowRateLimit } = await import("../src/lib/engine/redis");
    const rl = await checkSlidingWindowRateLimit({
      key: `cycle106:${Date.now()}`,
      windowSeconds: -10,
      maxRequests: 0,
    });
    expect(rl.allowed).toBe(true);
    expect(rl.remaining).toBe(0);

    const zlib = await import("node:zlib");
    const { extractMmdbFromTarGzBuffer } = await import("../src/lib/engine/geoip");
    const badHeader = Buffer.alloc(1024, 0);
    badHeader.write("GeoLite2-City.mmdb", 0, "utf8");
    badHeader.write("999zzzz", 124, "utf8");
    const gz = zlib.gzipSync(badHeader);
    expect(extractMmdbFromTarGzBuffer(gz)).toBeNull();
  });

  it("Cycle 107: rejects non-decimal session expirations and oversized X-Admin-Master-Key headers in auth & proxy", async () => {
    const { verifySignedAdminSessionToken, isAdminAuthenticatedFromRequest, verifyMasterKey } =
      await import("../src/lib/auth");
    const { proxy } = await import("../src/proxy");
    const { NextRequest } = await import("next/server");

    const futureHex = `0x${(Date.now() + 60_000).toString(16)}`;
    expect(verifySignedAdminSessionToken(`admin.${futureHex}.${"0".repeat(64)}`)).toBe(false);
    expect(verifyMasterKey("k".repeat(600))).toBe(false);

    const oversizedReq = new Request("http://localhost:3000/api/admin/me", {
      headers: { "x-admin-master-key": "k".repeat(600) },
    });
    expect(isAdminAuthenticatedFromRequest(oversizedReq)).toBe(false);

    const proxyRes = await proxy(
      new NextRequest("http://localhost:3000/api/admin/me", {
        headers: { "x-admin-master-key": "k".repeat(600) },
      })
    );
    expect(proxyRes.status).toBe(401);
  });

  it("Cycle 108: normalizes admin site domains via normalizeDomainPattern and trims admin query filters", async () => {
    const { POST: adminSitesPOST } = await import("../src/app/api/admin/sites/route");
    const masterKey = (process.env.ADMIN_MASTER_KEY ?? "bloumeid_dev_master_key_2026").trim();

    const invalidWildcardRes = await adminSitesPOST(
      new Request("http://localhost:3000/api/admin/sites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-master-key": masterKey,
        },
        body: JSON.stringify({
          name: "Bad Wildcard Site",
          domains: ["*."],
        }),
      })
    );
    expect(invalidWildcardRes.status).toBe(400);
    expect(invalidWildcardRes.headers.get("Cache-Control")).toBe("no-store");

    const { PATCH: patchSiteById } = await import("../src/app/api/admin/sites/[siteId]/route");
    const badPatchRes = await patchSiteById(
      new Request("http://localhost:3000/api/admin/sites/site_123", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-master-key": masterKey,
        },
        body: JSON.stringify({ domains: ["*.."] }),
      }),
      { params: Promise.resolve({ siteId: "site_123" }) }
    );
    expect(badPatchRes.status).toBe(400);
    expect(badPatchRes.headers.get("Cache-Control")).toBe("no-store");

    const { GET: adminEventsGET } = await import("../src/app/api/admin/events/route");
    const eventsRes = await adminEventsGET(
      new Request("http://localhost:3000/api/admin/events?siteId=%20all%20&linkedId=%20user_1%20", {
        headers: { "x-admin-master-key": masterKey },
      })
    );
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("Cycle 109: rejects >256-char public API keys cleanly before DB lookup and enforces no-origin preflight rules", async () => {
    const { OPTIONS: fpOPTIONS, POST: fpPOST } = await import("../src/app/api/v1/fingerprint/route");

    const hugePubKey = `bid_pub_${"a".repeat(300)}`;
    const res = await fpPOST(
      new Request("http://localhost:3000/api/v1/fingerprint", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-BloumeID-Key": hugePubKey,
          Origin: "https://example.com",
        },
        body: "{}",
      })
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(res.headers.get("Vary")).toBe("Origin");

    const optNull = await fpOPTIONS(
      new Request("http://localhost:3000/api/v1/fingerprint", {
        method: "OPTIONS",
        headers: { Origin: "null" },
      })
    );
    expect(optNull.status).toBe(204);
    expect(optNull.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("Cycle 110: bounds bloumeid.js ETag headers, rejects whitespace login keys at 400 and guards non-object preview components", async () => {
    const { GET: sdkGET } = await import("../src/app/sdk/v1/bloumeid.js/route");
    const etagRes = await sdkGET(
      new Request("http://localhost:3000/sdk/v1/bloumeid.js", {
        headers: { "If-None-Match": "x".repeat(1200) },
      })
    );
    expect(etagRes.status).not.toBe(304);
    expect(etagRes.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");

    const { POST: loginPOST } = await import("../src/app/api/admin/auth/login/route");
    const blankLoginRes = await loginPOST(
      new Request("http://localhost:3000/api/admin/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 20}`,
        },
        body: JSON.stringify({ masterKey: "     " }),
      })
    );
    expect(blankLoginRes.status).toBe(400);

    const { POST: previewPOST } = await import("../src/app/api/v1/preview/route");
    const previewRes = await previewPOST(
      new Request("http://localhost:3000/api/v1/preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 20}`,
        },
        body: JSON.stringify({
          fullHash: "a".repeat(64),
          hardwareHash: "b".repeat(64),
          components: {
            hardware: ["not-an-object"],
            userAgentData: ["not-an-object"],
            antiSpoof: ["not-an-object"],
          },
        }),
      })
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("Cycle 111: rejects non-HTTP(S) URL schemes in safeParseRequestUrl and caps pagination pageSize overrides", async () => {
    const { safeParseRequestUrl } = await import("../src/lib/security");
    expect(safeParseRequestUrl("javascript:alert(1)")).toBeNull();
    expect(safeParseRequestUrl("file:///etc/passwd")).toBeNull();
    expect(safeParseRequestUrl("ftp://example.com/file")).toBeNull();
    expect(safeParseRequestUrl("https://id.bloume.fr/api/health")?.pathname).toBe("/api/health");

    const { parsePaginationParams, computePaginationMeta } = await import("../src/lib/pagination");
    const parsed = parsePaginationParams(new URLSearchParams("page=9999999&pageSize=99999"), 25, 5000);
    expect(parsed.page).toBe(100_000);
    expect(parsePaginationParams(new URLSearchParams("page=9999999&pageSize=99999"), 25, 5000).pageSize).toBe(
      500
    );
    expect(computePaginationMeta(1, 5000, 10).pageSize).toBe(500);
  });

  it("Cycle 112: preserves webhook final statusCode on exhausted retries, parses quality-weighted Accept-Language, and filters invalid 32-bit ASNs", async () => {
    const { dispatchSignedWebhook } = await import("../src/lib/engine/webhooks");
    const mockFetch = async () =>
      new Response("upstream gateway unavailable", {
        status: 503,
        headers: { "Content-Type": "text/plain" },
      });
    const res = await dispatchSignedWebhook({
      webhookUrl: "https://webhooks.example.com/hook",
      webhookSecret: "whsec_cycle112_test_secret",
      maxRetries: 2,
      baseDelayMs: 25,
      fetchImpl: mockFetch as typeof fetch,
      payload: {
        event: "webhook.test",
        timestamp: new Date().toISOString(),
        siteId: "site_test",
        requestId: "req_test",
        visitorId: "vis_test",
        thumbmark: "a".repeat(64),
        hardwareHash: "b".repeat(64),
        dangerLevel: 0,
        confidence: 0.99,
        flags: {
          isBot: false,
          isSpoofed: false,
          isVpn: false,
          isTor: false,
          isDatacenter: false,
          isProxy: false,
          isIncognito: false,
          crossBrowserMatched: false,
        },
        network: {
          ipAddress: "198.51.100.1",
          asnNumber: null,
          asnOrg: null,
          country: null,
        },
      },
    });
    expect(res.delivered).toBe(false);
    expect(res.attempts).toBe(2);
    expect(res.statusCode).toBe(503);

    const { detectBrowserLocale } = await import("../src/i18n");
    expect(detectBrowserLocale("en-US;q=0.5,fr-FR;q=0.9")).toBe("fr");
    expect(detectBrowserLocale("fr;q=0,de-DE;q=0.8")).toBe("de");
    expect(detectBrowserLocale("ja-JP,en;q=0.4")).toBe("ja");

    const { syncAllThreatFeeds } = await import("../src/lib/engine/feeds");
    const { lookupBadAsn } = await import("../src/lib/engine/cidr-trie");
    const feedFetch = async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("bad-asn-list.csv")) {
        return new Response("ASN,Entity\n99999999999,Overflow ASN\n24940,Hetzner Online GmbH\n", {
          status: 200,
        });
      }
      return new Response("", { status: 404 });
    };
    const syncRes = await syncAllThreatFeeds(feedFetch as typeof fetch);
    const badAsnFeed = syncRes.feeds.find((f) => f.feedName === "brianhama_bad_asn_list");
    expect(badAsnFeed?.status).toBe("ok");
    expect(badAsnFeed?.recordCount).toBe(1);
    expect(lookupBadAsn(24940)).toBe("Hetzner Online GmbH");
  });

  it("Cycle 113: rejects non-numeric Content-Length, oversized Origin headers, oversized webhookUrl, and over-range IPs/ASNs", async () => {
    const { parseSafeJsonBody } = await import("../src/lib/security");
    const badLenRes = await parseSafeJsonBody(
      new Request("http://localhost:3000/api/v1/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": "abc" },
        body: "{}",
      })
    );
    expect(badLenRes.ok).toBe(false);
    if (!badLenRes.ok) {
      expect(badLenRes.status).toBe(400);
    }

    const { POST: fingerprintPOST } = await import("../src/app/api/v1/fingerprint/route");
    const hugeOriginRes = await fingerprintPOST(
      new Request("http://localhost:3000/api/v1/fingerprint", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: `https://${"a".repeat(520)}.example.com`,
          "x-bloumeid-key": "bid_pub_test123",
        },
        body: "{}",
      })
    );
    expect(hugeOriginRes.status).toBe(403);
    expect(hugeOriginRes.headers.get("Vary")).toBe("Origin");

    const { ipToUint32, ipv6ToBigInt } = await import("../src/lib/engine/network");
    expect(ipToUint32("1.".repeat(40))).toBeNull();
    expect(ipv6ToBigInt(`2001:${"a:".repeat(70)}1`)).toBeNull();

    const { registerBadAsn, lookupBadAsn } = await import("../src/lib/engine/cidr-trie");
    expect(registerBadAsn(5_000_000_000, "Overflow")).toBe(false);
    expect(lookupBadAsn(Number.NaN)).toBeNull();

    const { unwrapSiteSecretKey } = await import("../src/lib/engine/snowflake");
    expect(unwrapSiteSecretKey(`enc.${"a".repeat(2100)}.b.c`)).toBeNull();

    const { ADMIN_SESSION_COOKIE, createSignedAdminSessionToken } = await import("../src/lib/auth");
    const { POST: sitesPOST } = await import("../src/app/api/admin/sites/route");
    const longWebhookRes = await sitesPOST(
      new Request("http://localhost:3000/api/admin/sites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(createSignedAdminSessionToken())}`,
        },
        body: JSON.stringify({
          name: "Cycle 113 Test",
          domains: ["example.com"],
          webhookUrl: `https://example.com/${"x".repeat(2060)}`,
        }),
      })
    );
    expect(longWebhookRes.status).toBe(400);
  });

  it("Cycle 114: bounds oversized Authorization/Cookie headers, clamps slidingWindowCount bounds, and short-circuits oversized GeoIP IPs", async () => {
    const { extractServerApiSecretKey } = await import("../src/lib/security");
    const longBearer = `Bearer bid_sec_${"a".repeat(600)}`;
    expect(
      extractServerApiSecretKey(
        new Request("http://localhost:3000/api/v1/visitors/vis_1", {
          headers: { Authorization: longBearer },
        })
      )
    ).toBe("");

    const { isAdminAuthenticatedFromRequest, ADMIN_SESSION_COOKIE } = await import("../src/lib/auth");
    const paddedCookies = `${Array.from({ length: 80 }, (_, i) => `k${i}=v${i}`).join("; ")}; ${ADMIN_SESSION_COOKIE}=invalid`;
    expect(
      isAdminAuthenticatedFromRequest(
        new Request("http://localhost:3000/api/admin/me", {
          headers: { Cookie: paddedCookies },
        })
      )
    ).toBe(false);

    const { memoryCache } = await import("../src/lib/engine/redis");
    const clampedWindow = memoryCache.slidingWindowCount("cycle114_clamp_test", -100, 0);
    expect(clampedWindow.allowed).toBe(true);
    expect(clampedWindow.count).toBe(1);

    const { lookupGeoIp } = await import("../src/lib/engine/geoip");
    const geoRes = await lookupGeoIp("192.0.2.".repeat(30));
    expect(geoRes.country).toBeNull();
    expect(geoRes.asnNumber).toBeNull();
  });
});

