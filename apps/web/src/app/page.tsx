"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Github,
  Globe,
  Layers,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import { BloumeID, type BloumeIDResult } from "@bloume/id";
import { useI18n } from "@/i18n/provider";
import { APP_VERSION, APP_VERSION_TAG } from "@/lib/version";
import { Badge } from "@/components/ui/badge";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableMono } from "@/components/ui/copyable-mono";
import { LegalLinks } from "@/components/legal/legal-links";
import { LandingPanelPreview } from "@/components/landing-panel-preview";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const GITHUB_REPO_URL = "https://github.com/BloumeSAS/BloumeID";
const NPM_URL = "https://www.npmjs.com/package/@bloume/id";
const BLOUME_URL = "https://bloume.fr";
const GITHUB_SPONSORS_URL = "https://github.com/sponsors/BloumeSAS";
const SPONSORS_SVG_URL = "https://uhq-panel-os-docs.bloume.fr/sponsors.svg";
const SPONSORS_TIERS_URL = "https://uhq-panel-os-docs.bloume.fr/sponsors";
const SPONSORS_CONTACT_EMAIL = "sponsor@bloume.fr";

export default function LandingPage() {
  const { theme, toggleTheme, dict } = useI18n();
  const [result, setResult] = React.useState<BloumeIDResult | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [elapsedMs, setElapsedMs] = React.useState<number>(0);
  const [jsonFormat, setJsonFormat] = React.useState<"thumbmark" | "fpjs" | "raw">("thumbmark");
  const [mockupApiFormat, setMockupApiFormat] = React.useState<"thumbmark" | "fpjs">("thumbmark");
  const [jsonCopied, setJsonCopied] = React.useState(false);
  const [cmdCopied, setCmdCopied] = React.useState(false);
  const [deployCopied, setDeployCopied] = React.useState(false);
  const [deployTab, setDeployTab] = React.useState<"coolify" | "docker" | "sdk">("coolify");
  const scannerRef = React.useRef<HTMLElement | null>(null);
  const scanAbortRef = React.useRef<AbortController | null>(null);
  const copyTimersRef = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  React.useEffect(() => {
    const timers = copyTimersRef.current;
    return () => {
      for (const timer of Object.values(timers)) {
        clearTimeout(timer);
      }
    };
  }, []);

  const copySnippet = React.useCallback(
    async (text: string, kind: "cmd" | "json" | "deploy") => {
      const setCopiedFlag =
        kind === "cmd" ? setCmdCopied : kind === "json" ? setJsonCopied : setDeployCopied;
      try {
        await navigator.clipboard.writeText(text);
        setCopiedFlag(true);
        const existing = copyTimersRef.current[kind];
        if (existing !== undefined) {
          clearTimeout(existing);
        }
        copyTimersRef.current[kind] = setTimeout(() => {
          delete copyTimersRef.current[kind];
          setCopiedFlag(false);
        }, 2000);
      } catch {
        // Clipboard API unavailable in restricted/non-HTTPS contexts
      }
    },
    []
  );

  const runLiveScan = React.useCallback(async () => {
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;
    setLoading(true);
    const t0 = performance.now();
    try {
      const client = new BloumeID({
        apiKey: "",
        endpoint: "",
        options: { timeout: 4000 },
      });
      const localRes = await client.get({ tag: "landing_live_inspector" });
      if (controller.signal.aborted) return;
      try {
        const previewRes = await fetch("/api/v1/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            fullHash: localRes.thumbmark,
            hardwareHash: localRes.hardwareHash,
            durationMs: localRes.info.durationMs,
            browserName: localRes.browserName,
            browserVersion: localRes.browserVersion,
            os: localRes.os,
            osVersion: localRes.osVersion,
            device: localRes.device,
            tag: "landing_live_inspector",
            components: localRes.components,
          }),
        });
        if (controller.signal.aborted) return;
        if (previewRes.ok) {
          const enriched = (await previewRes.json()) as BloumeIDResult;
          if (!controller.signal.aborted) setResult(enriched);
        } else {
          setResult(localRes);
        }
      } catch {
        if (!controller.signal.aborted) setResult(localRes);
      }
    } catch {
      // Fallback gracefully if offline
    } finally {
      if (!controller.signal.aborted) {
        setElapsedMs(Math.round(performance.now() - t0));
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    void runLiveScan();
    return () => scanAbortRef.current?.abort();
  }, [runLiveScan]);

  const scrollToScanner = () => {
    scannerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    void runLiveScan();
  };

  const formattedJson = React.useMemo(() => {
    if (!result) return "{}";
    if (jsonFormat === "thumbmark") {
      return JSON.stringify(
        {
          visitorId: result.visitorId,
          thumbmark: result.thumbmark,
          components: {
            audio: result.components?.audio ?? null,
            canvas: result.components?.canvas ?? null,
            fonts: result.components?.fonts ?? null,
            hardware: result.components?.hardware ?? null,
            math: result.components?.math ?? null,
            screen: result.components?.screen ?? null,
            webgl: result.components?.webgl ?? null,
            webrtc: result.components?.webrtc ?? null,
            speech: result.components?.speech ?? null,
          },
          info: {
            ip_address: {
              ip_address: result.info?.ipAddress ?? "127.0.0.1",
              autonomous_system_number: result.info?.asnNumber ?? null,
              ip_version: (result.info?.ipAddress ?? "").includes(":") ? "v6" : "v4",
            },
            classification: {
              tor: result.info?.isTor ?? false,
              vpn: result.info?.isVpn ?? false,
              datacenter: result.info?.isDatacenter ?? false,
              danger_level: result.info?.dangerLevel ?? 0,
              bot: result.info?.isBot ?? false,
            },
            uniqueness: {
              score: Math.round((result.confidence?.score ?? 0.99) * 100),
            },
            country: {
              iso_code: result.info?.country ?? "FR",
            },
            visitor: {
              id: result.visitorId,
              isNew: !result.visitorFound,
              firstSeen: result.firstSeenAt?.global ?? null,
              lastSeen: result.lastSeenAt?.global ?? null,
            },
          },
          version: APP_VERSION,
          requestId: result.requestId,
        },
        null,
        2,
      );
    }
    if (jsonFormat === "fpjs") {
      return JSON.stringify(
        {
          requestId: result.requestId,
          visitorId: result.visitorId,
          visitorFound: result.visitorFound,
          confidence: result.confidence,
          ip: result.info?.ipAddress ?? "127.0.0.1",
          ipLocation: {
            country: { code: result.info?.country ?? "FR" },
            city: { name: result.info?.city ?? "Paris" },
          },
          vpn: { result: result.info?.isVpn ?? false },
          tor: { result: result.info?.isTor ?? false },
          bot: { result: result.info?.isBot ? "bad" : "notDetected" },
          tampering: { result: result.info?.isSpoofed ?? false },
        },
        null,
        2,
      );
    }
    return JSON.stringify(result, null, 2);
  }, [result, jsonFormat]);

  const deploySnippet = React.useMemo(() => {
    if (deployTab === "coolify") {
      return `# Coolify 1-Click Dockerfile Buildpack
# 1. New Resource -> Public Repository -> https://github.com/BloumeSAS/BloumeID
# 2. Build Pack: Dockerfile
# 3. Set ADMIN_MASTER_KEY & DATABASE_URL -> Deploy`;
    }
    if (deployTab === "docker") {
      return `git clone https://github.com/BloumeSAS/BloumeID.git
cd BloumeID
docker compose up -d --build`;
    }
    return `pnpm add @bloume/id

import { BloumeID } from "@bloume/id";
const client = new BloumeID({ apiKey: "bid_pub_...", endpoint: "https://id.bloume.fr/api/v1/fingerprint" });
const res = await client.get({ tag: "checkout" });`;
  }, [deployTab]);

  const mockupSampleJson = React.useMemo(() => {
    if (mockupApiFormat === "thumbmark") {
      return `{
  "visitorId": "vis_251505519892631552",
  "thumbmark": "fb964b2fcb3e1d6e5ba469c2182c7e8e",
  "info": {
    "classification": { "tor": false, "vpn": false, "bot": false, "danger_level": 0 },
    "uniqueness": { "score": 99 },
    "country": { "iso_code": "FR" }
  },
  "version": "${APP_VERSION}"
}`;
    }
    return `{
  "requestId": "req_251566900457246720",
  "visitorId": "vis_251505519892631552",
  "visitorFound": true,
  "confidence": { "score": 0.99, "revision": "${APP_VERSION}" },
  "vpn": { "result": false },
  "tor": { "result": false },
  "bot": { "result": "notDetected" }
}`;
  }, [mockupApiFormat]);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background text-foreground">
      {/* Subtle julesb.dev architectural grid + radial halo */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-[linear-gradient(to_right,hsl(var(--border)/0.3)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)/0.3)_1px,transparent_1px)] bg-[size:40px_40px]"
      />
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[560px] bg-[radial-gradient(ellipse_75%_55%_at_50%_-10%,hsl(var(--primary)/0.20),transparent)]"
      />

      {/* 1. Floating Minimalist Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href="/">
              <BrandLogo variant="full" size="md" />
            </Link>
            <Badge variant="outline" className="hidden font-mono text-[10px] sm:inline-flex">
              {APP_VERSION_TAG} {dict.landing.openSourceBadge}
            </Badge>
          </div>

          <nav aria-label={dict.common.brandName} className="hidden items-center gap-6 text-xs font-medium text-muted-foreground lg:flex">
            <a href="#preview" className="transition-colors hover:text-foreground">
              {dict.landing.navPreview}
            </a>
            <a href="#scanner" className="transition-colors hover:text-foreground">
              {dict.landing.navScanner}
            </a>
            <a href="#architecture" className="transition-colors hover:text-foreground">
              {dict.landing.navArchitecture}
            </a>
            <a href="#compare" className="transition-colors hover:text-foreground">
              {dict.landing.navCompare}
            </a>
            <a href="#deploy" className="transition-colors hover:text-foreground">
              {dict.landing.navDeploy}
            </a>
            <a href="#sponsors" className="transition-colors hover:text-foreground">
              {dict.landing.navSponsors}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              <Github className="h-3.5 w-3.5" aria-hidden="true" />
              <span>GitHub</span>
            </a>
            <LocaleSwitcher variant="ghost" />
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? dict.common.themeLight : dict.common.themeDark}
              title={theme === "dark" ? dict.common.themeLight : dict.common.themeDark}
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </Button>
            <Link href="/dashboard" className={buttonVariants({ size: "sm", className: "h-8 text-xs" })}>
              <span>{dict.landing.adminConsole}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-24 px-4 py-12 sm:px-6 sm:py-16">
        {/* 2. Hero Split-Screen */}
        <section id="preview" className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left Column: Editorial & Conversion */}
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <Badge
              variant="outline"
              className="border-primary/40 bg-primary/10 px-3 py-1 font-mono text-[11px] text-primary"
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
              <span>{dict.landing.heroBadge} {APP_VERSION_TAG}</span>
            </Badge>

            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl sm:leading-[1.1]">
              {dict.landing.heroTitle}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {dict.landing.heroDescPrefix} <strong>Fingerprint.com</strong> {dict.landing.heroDescAnd}{" "}
              <strong>ThumbmarkJS Pro</strong>{dict.landing.heroDescSuffix}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={scrollToScanner} className="gap-2">
                <Activity className="h-4 w-4" aria-hidden="true" />
                <span>{dict.landing.ctaLiveScan}</span>
              </Button>
              <Link
                href="/dashboard"
                className={buttonVariants({ size: "lg", variant: "outline", className: "gap-2" })}
              >
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>{dict.landing.ctaExploreAdmin}</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={cmdCopied}
                aria-label={cmdCopied ? dict.common.copied : dict.common.copy}
                onClick={() => void copySnippet("pnpm add @bloume/id", "cmd")}
                className="inline-flex max-w-full cursor-pointer flex-wrap items-center gap-2 rounded-lg border border-border bg-card/80 px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="text-primary" aria-hidden="true">$</span>
                <span>pnpm add @bloume/id</span>
                {cmdCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-border/60 pt-5 text-xs sm:grid-cols-3">
              <div>
                <p className="font-mono text-base font-bold tabular-nums text-foreground">{dict.landing.statSignalsValue}</p>
                <p className="text-muted-foreground">{dict.landing.statSignalsLabel}</p>
              </div>
              <div>
                <p className="font-mono text-base font-bold tabular-nums text-foreground">&lt; 1 ms</p>
                <p className="text-muted-foreground">{dict.landing.statLatencyLabel}</p>
              </div>
              <div>
                <p className="font-mono text-base font-bold text-emerald-500">{dict.landing.statCostValue}</p>
                <p className="text-muted-foreground">{dict.landing.statCostLabel}</p>
              </div>
            </div>
          </div>

          {/* Right Column: High-Fidelity Interactive Panel Mockup */}
          <div className="min-w-0 lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-border/80 bg-card/95 shadow-2xl backdrop-blur">
              {/* macOS Window Titlebar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-secondary/40 px-4 py-2.5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                </div>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  id.bloume.fr — {dict.landing.mockupConsole} {APP_VERSION_TAG}
                </span>
                <Badge variant="outline" className="font-mono text-[10px] text-emerald-500">
                  {dict.landing.mockupLive}
                </Badge>
              </div>

              {/* Interactive Mockup Tabs */}
              <div className="p-4">
                <Tabs defaultValue="overview">
                  <TabsList className="mb-4 grid h-auto w-full grid-cols-1 gap-1 overscroll-x-contain sm:grid-cols-3 sm:gap-0">
                    <TabsTrigger value="overview" className="text-xs">
                      {dict.landing.tabOverview}
                    </TabsTrigger>
                    <TabsTrigger value="signals" className="text-xs">
                      {dict.landing.tabSmartSignals}
                    </TabsTrigger>
                    <TabsTrigger value="api" className="text-xs">
                      {dict.landing.tabApiJson}
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="overview" className="space-y-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-xl border border-border bg-secondary/20 p-3">
                        <p className="text-[11px] text-muted-foreground">{dict.landing.kpiIdentifications}</p>
                        <p className="mt-1 font-mono text-lg font-bold tabular-nums">142.8k</p>
                      </div>
                      <div className="rounded-xl border border-border bg-secondary/20 p-3">
                        <p className="text-[11px] text-muted-foreground">{dict.landing.kpiAccuracy}</p>
                        <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-500">99.2 %</p>
                      </div>
                      <div className="rounded-xl border border-border bg-secondary/20 p-3">
                        <p className="text-[11px] text-muted-foreground">{dict.landing.kpiThreatsBlocked}</p>
                        <p className="mt-1 font-mono text-lg font-bold tabular-nums text-rose-500">1 840</p>
                      </div>
                    </div>

                    <div className="space-y-2.5 rounded-xl border border-border bg-secondary/15 p-3.5">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="flex items-center gap-1.5">
                          <Globe className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>{dict.landing.topNetworksTitle}</span>
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">24h</span>
                      </div>
                      {[
                        { name: "Orange S.A. (AS3215)", pct: 46, color: "bg-primary" },
                        { name: "Free SAS (AS12322)", pct: 28, color: "bg-sky-500" },
                        { name: "Hetzner Online (AS24940 · DC)", pct: 14, color: "bg-amber-500" },
                      ].map((row) => (
                        <div key={row.name} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="min-w-0 truncate font-mono text-foreground">{row.name}</span>
                            <span className="shrink-0 font-mono tabular-nums text-muted-foreground">{row.pct}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                            <div className={`h-full ${row.color}`} style={{ width: `${row.pct}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </TabsContent>

                  <TabsContent value="signals" className="space-y-3">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/20 p-3 text-xs">
                        <span>{dict.landing.signalBot}</span>
                        <Badge variant="success">{dict.landing.signalClean}</Badge>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/20 p-3 text-xs">
                        <span>{dict.landing.signalVpnTor}</span>
                        <Badge variant="destructive">{dict.landing.signalDetected}</Badge>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/20 p-3 text-xs">
                        <span>{dict.landing.signalTampering}</span>
                        <Badge variant="success">{dict.landing.signalProtected}</Badge>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/20 p-3 text-xs">
                        <span>{dict.landing.signalCrossBrowser}</span>
                        <Badge variant="outline">hardwareHash</Badge>
                      </div>
                    </div>
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-rose-400">
                          {dict.landing.ruleTitle}
                        </span>
                        <Badge variant="destructive">{dict.landing.ruleAction}</Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        if (isTor === true) → HTTP 403 + Webhook HMAC
                      </p>
                    </div>
                  </TabsContent>

                  <TabsContent value="api" className="space-y-2.5">
                    <div role="group" aria-label={dict.landing.tabApiJson} className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        aria-pressed={mockupApiFormat === "thumbmark"}
                        variant={mockupApiFormat === "thumbmark" ? "default" : "outline"}
                        className="h-7 text-xs"
                        onClick={() => setMockupApiFormat("thumbmark")}
                      >
                        ThumbmarkJS
                      </Button>
                      <Button
                        size="sm"
                        aria-pressed={mockupApiFormat === "fpjs"}
                        variant={mockupApiFormat === "fpjs" ? "default" : "outline"}
                        className="h-7 text-xs"
                        onClick={() => setMockupApiFormat("fpjs")}
                      >
                        Fingerprint.com
                      </Button>
                    </div>
                    <pre className="max-h-[220px] max-w-full overflow-auto overscroll-x-contain rounded-xl border border-border bg-background/90 p-3 font-mono text-[11px] leading-relaxed">
                      {mockupSampleJson}
                    </pre>
                  </TabsContent>
                </Tabs>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Live Browser Scanner */}
        <section id="scanner" ref={scannerRef} className="scroll-mt-20 space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
                <h2 className="text-2xl font-bold tracking-tight">
                  {dict.landing.scannerTitle}
                </h2>
                <Badge variant="secondary" className="font-mono text-[11px] tabular-nums">
                  {loading ? "..." : `${elapsedMs} ms · 104 ${dict.landing.scannerSignalsUnit}`}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {dict.landing.scannerSubtitle}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void runLiveScan()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{dict.landing.scannerRerun}</span>
            </Button>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Visual Diagnostic Cards */}
            <div className="min-w-0 space-y-3 lg:col-span-5">
              <div className="min-w-0 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <p className="text-[11px] font-medium text-muted-foreground">{dict.landing.cardVisitorId}</p>
                <div className="mt-1 min-w-0">
                  <CopyableMono
                    value={result?.visitorId ?? "vis_loading..."}
                    copyLabel={dict.common.copy}
                    copiedLabel={dict.common.copied}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-border bg-card p-3.5">
                  <p className="text-[11px] text-muted-foreground">{dict.landing.cardFullHash}</p>
                  <div className="mt-1 min-w-0">
                    <CopyableMono
                      value={result?.thumbmark ?? "..."}
                      displayValue={result?.thumbmark ? `${result.thumbmark.slice(0, 14)}...` : "..."}
                      copyLabel={dict.common.copy}
                      copiedLabel={dict.common.copied}
                    />
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-card p-3.5">
                  <p className="text-[11px] text-muted-foreground">{dict.landing.cardHardwareHash}</p>
                  <div className="mt-1 min-w-0">
                    <CopyableMono
                      value={result?.hardwareHash ?? "..."}
                      displayValue={
                        result?.hardwareHash ? `${result.hardwareHash.slice(0, 14)}...` : "..."
                      }
                      copyLabel={dict.common.copy}
                      copiedLabel={dict.common.copied}
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-border bg-card p-3.5">
                  <p className="text-[11px] text-muted-foreground">{dict.landing.cardRiskConfidence}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-lg font-bold tabular-nums">
                      {result?.info?.dangerLevel ?? 0} / 5
                    </span>
                    <Badge
                      className="tabular-nums"
                      variant={
                        result?.info?.dangerLevel && result.info.dangerLevel >= 3
                          ? "destructive"
                          : "success"
                      }
                    >
                      {Math.round((result?.confidence?.score ?? 0.99) * 100)}%
                    </Badge>
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-card p-3.5">
                  <p className="text-[11px] text-muted-foreground">{dict.landing.cardOsBrowser}</p>
                  <p className="mt-1.5 truncate font-mono text-xs font-semibold">
                    {result ? `${result.browserName} · ${result.os}` : "..."}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-3.5">
                <p className="text-xs font-semibold text-primary">{dict.landing.cardGpuVerdicts}</p>
                <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                  {result?.components?.webgl?.renderer ?? "WebGL2 Renderer"}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Badge variant={result?.info?.isVpn ? "warning" : "secondary"}>
                    VPN: {result?.info?.isVpn ? dict.landing.yes : dict.landing.no}
                  </Badge>
                  <Badge variant={result?.info?.isTor ? "destructive" : "secondary"}>
                    Tor: {result?.info?.isTor ? dict.landing.yes : dict.landing.no}
                  </Badge>
                  <Badge variant={result?.info?.isBot ? "destructive" : "secondary"}>
                    Bot: {result?.info?.isBot ? dict.landing.yes : dict.landing.no}
                  </Badge>
                  <Badge variant={result?.info?.isSpoofed ? "destructive" : "secondary"}>
                    Spoofed: {result?.info?.isSpoofed ? dict.landing.yes : dict.landing.no}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Right: Terminal / Code Inspector */}
            <Card className="border-border/80 bg-card/90 lg:col-span-7">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border/60 py-3">
                <div role="group" aria-label={dict.landing.scannerTitle} className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    aria-pressed={jsonFormat === "thumbmark"}
                    variant={jsonFormat === "thumbmark" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setJsonFormat("thumbmark")}
                  >
                    {dict.landing.formatThumbmark}
                  </Button>
                  <Button
                    size="sm"
                    aria-pressed={jsonFormat === "fpjs"}
                    variant={jsonFormat === "fpjs" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setJsonFormat("fpjs")}
                  >
                    {dict.landing.formatFpjs}
                  </Button>
                  <Button
                    size="sm"
                    aria-pressed={jsonFormat === "raw"}
                    variant={jsonFormat === "raw" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setJsonFormat("raw")}
                  >
                    {dict.landing.formatRaw}
                  </Button>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  aria-pressed={jsonCopied}
                  className="h-7 text-xs"
                  onClick={() => void copySnippet(formattedJson, "json")}
                >
                  {jsonCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{jsonCopied ? dict.common.copied : dict.common.copy}</span>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <pre className="max-h-[360px] max-w-full overflow-auto overscroll-x-contain p-4 font-mono text-xs leading-relaxed">
                  {formattedJson}
                </pre>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* 4. Architecture 3-Step Pipeline */}
        <section id="architecture" className="scroll-mt-20 space-y-6">
          <div className="text-center">
            <Badge variant="outline" className="mb-2 font-mono text-[11px]">
              <Layers className="mr-1.5 h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{dict.landing.archBadge}</span>
            </Badge>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {dict.landing.archTitle}
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="min-w-0 overflow-hidden border-border/80 bg-card/80">
              <CardHeader>
                <Cpu className="h-5 w-5 text-primary" aria-hidden="true" />
                <CardTitle className="text-base">{dict.landing.archStep1Title}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.landing.archStep1Desc}
                </CardDescription>
              </CardHeader>
            </Card>
            <Card className="min-w-0 overflow-hidden border-border/80 bg-card/80">
              <CardHeader>
                <Zap className="h-5 w-5 text-primary" aria-hidden="true" />
                <CardTitle className="text-base">
                  {dict.landing.archStep2Title}
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.landing.archStep2Desc}
                </CardDescription>
              </CardHeader>
            </Card>
            <Card className="min-w-0 overflow-hidden border-border/80 bg-card/80">
              <CardHeader>
                <ShieldAlert className="h-5 w-5 text-primary" aria-hidden="true" />
                <CardTitle className="text-base">
                  {dict.landing.archStep3Title}
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.landing.archStep3Desc}
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        {/* 5. Interactive Admin Panel Preview */}
        <LandingPanelPreview />

        {/* 6. Technical Comparison Table */}
        <section id="compare" className="scroll-mt-20 space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {dict.landing.compareTitle}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              BloumeID {APP_VERSION_TAG} {dict.landing.compareSubtitle}
            </p>
          </div>
          <Card>
            <CardContent className="overflow-x-auto overscroll-x-contain p-0">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-border bg-secondary/30 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">{dict.landing.colCriterion}</th>
                    <th className="px-4 py-3 font-semibold text-primary">
                      BloumeID {APP_VERSION_TAG}
                    </th>
                    <th className="px-4 py-3 font-medium">Fingerprint.com (Pro)</th>
                    <th className="px-4 py-3 font-medium">ThumbmarkJS (OSS / Pro)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-4 py-3 font-medium">{dict.landing.rowLicense}</td>
                    <td className="px-4 py-3 text-emerald-500">
                      <Check className="mr-1 inline h-4 w-4" />
                      {dict.landing.rowLicenseBloume}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowLicenseFpjs}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowLicenseThumb}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">{dict.landing.rowCost}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-500">{dict.landing.rowCostBloume}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowCostFpjs}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowCostThumb}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">{dict.landing.rowSignals}</td>
                    <td className="px-4 py-3 text-emerald-500">
                      <Check className="mr-1 inline h-4 w-4" />
                      {dict.landing.rowSignalsBloume}
                    </td>
                    <td className="px-4 py-3">{dict.landing.rowSignalsFpjs}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowSignalsThumb}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">{dict.landing.rowGeoip}</td>
                    <td className="px-4 py-3 text-emerald-500">
                      <Check className="mr-1 inline h-4 w-4" />
                      {dict.landing.rowGeoipBloume}
                    </td>
                    <td className="px-4 py-3">
                      <Check className="mr-1 inline h-4 w-4 text-emerald-500" />
                      {dict.landing.rowGeoipFpjs}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <X className="mr-1 inline h-4 w-4 text-destructive" />
                      {dict.landing.rowGeoipThumb}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">{dict.landing.rowCrossBrowser}</td>
                    <td className="px-4 py-3 text-emerald-500">
                      <Check className="mr-1 inline h-4 w-4" />
                      {dict.landing.rowCrossBrowserBloume}
                    </td>
                    <td className="px-4 py-3">
                      <Check className="mr-1 inline h-4 w-4 text-emerald-500" />
                      {dict.landing.rowCrossBrowserFpjs}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <X className="mr-1 inline h-4 w-4 text-destructive" />
                      {dict.landing.rowCrossBrowserThumb}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">{dict.landing.rowRules}</td>
                    <td className="px-4 py-3 text-emerald-500">
                      <Check className="mr-1 inline h-4 w-4" />
                      {dict.landing.rowRulesBloume}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowRulesFpjs}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <X className="mr-1 inline h-4 w-4 text-destructive" />
                      {dict.landing.rowRulesThumb}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-medium">{dict.landing.rowSdkCompat}</td>
                    <td className="px-4 py-3 text-emerald-500">
                      <Check className="mr-1 inline h-4 w-4" />
                      {dict.landing.rowSdkCompatBloume}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowSdkCompatOther}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dict.landing.rowSdkCompatOther}</td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </section>

        {/* 7. Coolify & VPS Installation Guide + 1-Click Deployment */}
        <section id="deploy" className="scroll-mt-20 space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {dict.landing.guideTitle}
            </h2>
            <p className="mx-auto mt-1 max-w-2xl text-sm text-muted-foreground">
              {dict.landing.guideSubtitle}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="min-w-0 overflow-hidden border-border/80 bg-card/90">
              <CardHeader className="space-y-2">
                <Badge variant="outline" className="w-fit font-mono text-[11px]">
                  {dict.landing.guideOpt1Badge}
                </Badge>
                <CardTitle className="text-base">{dict.landing.guideOpt1Title}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.landing.guideOpt1Desc}
                </CardDescription>
              </CardHeader>
            </Card>
            <Card className="min-w-0 overflow-hidden border-primary/30 bg-card/90">
              <CardHeader className="space-y-2">
                <Badge variant="secondary" className="w-fit font-mono text-[11px]">
                  {dict.landing.guideOpt2Badge}
                </Badge>
                <CardTitle className="text-base">{dict.landing.guideOpt2Title}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.landing.guideOpt2Desc}
                </CardDescription>
              </CardHeader>
            </Card>
          </div>

          <Card className="min-w-0 overflow-hidden border-primary/25 bg-card/90">
            <CardHeader className="flex flex-col gap-3 border-b border-border/60 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Terminal className="h-5 w-5 text-primary" aria-hidden="true" />
                  <CardTitle className="text-base">{dict.landing.deployTitle}</CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {dict.landing.deploySubtitle}
                </CardDescription>
              </div>
              <div role="group" aria-label={dict.landing.deployTitle} className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  aria-pressed={deployTab === "coolify"}
                  variant={deployTab === "coolify" ? "default" : "outline"}
                  className="h-7 text-xs"
                  onClick={() => setDeployTab("coolify")}
                >
                  {dict.landing.deployCoolify}
                </Button>
                <Button
                  size="sm"
                  aria-pressed={deployTab === "docker"}
                  variant={deployTab === "docker" ? "default" : "outline"}
                  className="h-7 text-xs"
                  onClick={() => setDeployTab("docker")}
                >
                  {dict.landing.deployDocker}
                </Button>
                <Button
                  size="sm"
                  aria-pressed={deployTab === "sdk"}
                  variant={deployTab === "sdk" ? "default" : "outline"}
                  className="h-7 text-xs"
                  onClick={() => setDeployTab("sdk")}
                >
                  {dict.landing.deploySdk}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  aria-pressed={deployCopied}
                  className="h-7 text-xs"
                  onClick={() => void copySnippet(deploySnippet, "deploy")}
                >
                  {deployCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{deployCopied ? dict.common.copied : dict.common.copy}</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 p-4">
              <pre className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border bg-background p-4 font-mono text-xs leading-relaxed text-foreground">
                {deploySnippet}
              </pre>
              <p className="font-mono text-xs text-muted-foreground">
                {dict.landing.guideEnvHint}
              </p>
            </CardContent>
          </Card>
        </section>

        {/* 8. Open Source & Sponsors */}
        <section id="sponsors" className="scroll-mt-20 space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {dict.landing.sponsorsTitle}
            </h2>
            <p className="mx-auto mt-1 max-w-2xl text-sm text-muted-foreground">
              {dict.landing.sponsorsSubtitle}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="min-w-0 overflow-hidden border-border/80 bg-card/90">
              <CardHeader className="space-y-2 p-5">
                <CardTitle className="text-sm font-semibold">
                  {dict.landing.sponsorsCardMitTitle}
                </CardTitle>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  <Github className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{dict.landing.sponsorsCardMitLink}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </CardHeader>
            </Card>
            <Card className="min-w-0 overflow-hidden border-border/80 bg-card/90">
              <CardHeader className="p-5">
                <CardTitle className="text-sm font-semibold">
                  {dict.landing.sponsorsCardSelfHostedTitle}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="min-w-0 overflow-hidden border-border/80 bg-card/90">
              <CardHeader className="p-5">
                <CardTitle className="text-sm font-semibold">
                  {dict.landing.sponsorsCardCommunityTitle}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <a
            href={GITHUB_SPONSORS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center"
          >
            <img
              src={SPONSORS_SVG_URL}
              alt={dict.landing.sponsorsImageAlt}
              loading="lazy"
              decoding="async"
              className="mx-auto w-full max-w-[800px] rounded-xl border border-border/60 bg-card/60 p-2"
            />
          </a>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={GITHUB_SPONSORS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ size: "sm" })}
            >
              {dict.landing.sponsorsBecomeBtn}
            </a>
            <a
              href={SPONSORS_TIERS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              <span>{dict.landing.sponsorsTiersBtn}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <p className="text-center text-xs text-muted-foreground">
            {dict.landing.sponsorsContactLabel} :{" "}
            <a
              href={`mailto:${SPONSORS_CONTACT_EMAIL}`}
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {SPONSORS_CONTACT_EMAIL}
            </a>
          </p>
        </section>
      </main>

      <footer className="border-t border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2 text-center sm:justify-start sm:text-left">
            <BrandLogo variant="full" size="sm" showVersion />
            <span>
              · © 2026 {dict.landing.footerDevBy}{" "}
              <a
                href={BLOUME_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Bloume SAS
              </a>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
            <a href="#preview" className="transition-colors hover:text-foreground">
              {dict.landing.footerPreview}
            </a>
            <a href="#scanner" className="transition-colors hover:text-foreground">
              {dict.landing.footerLiveScanner}
            </a>
            <a href="#compare" className="transition-colors hover:text-foreground">
              {dict.landing.footerCompare}
            </a>
            <a href="#sponsors" className="transition-colors hover:text-foreground">
              {dict.landing.footerSponsors}
            </a>
            <Link href="/dashboard" className="transition-colors hover:text-foreground">
              {dict.landing.adminConsole}
            </Link>
            <a
              href={NPM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <span>npm @bloume/id</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-foreground"
            >
              GitHub
            </a>
          </div>
        </div>
        <LegalLinks className="border-t border-border/60 px-4 py-4 text-xs text-muted-foreground" />
      </footer>
    </div>
  );
}
