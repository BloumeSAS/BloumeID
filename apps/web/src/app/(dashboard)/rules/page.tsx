"use client";

import * as React from "react";
import { Play, Plus, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import type { SecurityRuleAction } from "@bloume/id";
import {
  evaluateSecurityRules,
  type RuleConditionField,
  type RuleConditionOperator,
} from "@/lib/engine/rules";
import { useI18n } from "@/i18n/provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableMono } from "@/components/ui/copyable-mono";
import { DataPagination } from "@/components/ui/data-pagination";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { paginateArray } from "@/lib/pagination";
import type { PublicSecurityRuleDTO } from "@/types";

export default function SecurityRulesPage() {
  const { dict, selectedSiteId, refreshTick } = useI18n();
  const [rules, setRules] = React.useState<PublicSecurityRuleDTO[]>([]);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(15);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [action, setAction] = React.useState<SecurityRuleAction>("block");
  const [field, setField] = React.useState<RuleConditionField>("isTor");
  const [operator, setOperator] = React.useState<RuleConditionOperator>("eq");
  const [valueStr, setValueStr] = React.useState("true");
  const [priority, setPriority] = React.useState(25);
  const [savingRule, setSavingRule] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);

  // Live Rule Simulator Sandbox State
  const [simDanger, setSimDanger] = React.useState(4);
  const [simCountry, setSimCountry] = React.useState("DE");
  const [simAsn, setSimAsn] = React.useState(24940);
  const [simIsTor, setSimIsTor] = React.useState(true);
  const [simIsVpn, setSimIsVpn] = React.useState(false);
  const [simIsBot, setSimIsBot] = React.useState(false);
  const [simIsSpoofed, setSimIsSpoofed] = React.useState(false);
  const [simIsDatacenter, setSimIsDatacenter] = React.useState(true);

  const loadRules = React.useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/admin/rules?siteId=${encodeURIComponent(selectedSiteId)}`,
        { signal }
      );
      if (res.ok && !signal?.aborted) {
        const data = (await res.json()) as { rules: PublicSecurityRuleDTO[] };
        setRules(data.rules);
      }
    } catch {
      // Ignore abort or transient fetch errors
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedSiteId]);

  React.useEffect(() => {
    setPage(1);
  }, [selectedSiteId]);

  React.useEffect(() => {
    const controller = new AbortController();
    void loadRules(controller.signal);
    return () => controller.abort();
  }, [loadRules, refreshTick]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRule) return;
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const parsedVal: string | number | boolean =
      valueStr === "true"
        ? true
        : valueStr === "false"
          ? false
          : Number.isFinite(Number(valueStr)) && valueStr.trim() !== ""
            ? Number(valueStr)
            : valueStr;

    const safePriority = Number.isFinite(priority) ? Math.max(1, Math.min(1000, Math.round(priority))) : 25;
    setSavingRule(true);
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sitePublicId: selectedSiteId === "all" ? null : selectedSiteId,
          name: trimmedName,
          action,
          priority: safePriority,
          conditions: [{ field, operator, value: parsedVal }],
        }),
      });

      if (res.ok) {
        setName("");
        setCreateOpen(false);
        await loadRules();
      }
    } catch {
      // Ignore transient network errors on rule creation
    } finally {
      setSavingRule(false);
    }
  };

  const applyTemplate = async (tpl: {
    name: string;
    action: SecurityRuleAction;
    priority: number;
    field: RuleConditionField;
    operator: RuleConditionOperator;
    value: string | number | boolean;
  }) => {
    if (savingRule) return;
    setSavingRule(true);
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sitePublicId: selectedSiteId === "all" ? null : selectedSiteId,
          name: tpl.name,
          action: tpl.action,
          priority: tpl.priority,
          conditions: [{ field: tpl.field, operator: tpl.operator, value: tpl.value }],
        }),
      });
      if (res.ok) {
        await loadRules();
      }
    } catch {
      // Ignore transient network errors on template creation
    } finally {
      setSavingRule(false);
    }
  };

  const handleToggle = async (publicId: string, isEnabled: boolean) => {
    if (savingRule) return;
    setSavingRule(true);
    try {
      const res = await fetch("/api/admin/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicId, isEnabled }),
      });
      if (res.ok) {
        setRules((prev) => prev.map((r) => (r.publicId === publicId ? { ...r, isEnabled } : r)));
      }
    } catch {
      // Ignore transient network errors on rule toggle
    } finally {
      setSavingRule(false);
    }
  };

  const handleDelete = async (publicId: string) => {
    if (savingRule) return;
    setSavingRule(true);
    try {
      const res = await fetch(`/api/admin/rules?publicId=${encodeURIComponent(publicId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setRules((prev) => prev.filter((r) => r.publicId !== publicId));
      }
    } catch {
      // Ignore transient network errors on rule deletion
    } finally {
      setSavingRule(false);
    }
  };

  // Real-time evaluation of the sandbox parameters against active rules
  const simulatedOutcome = React.useMemo(() => {
    return evaluateSecurityRules(rules, {
      sitePublicId: selectedSiteId === "all" ? "site_sandbox_preview" : selectedSiteId,
      visitorPublicId: "vis_sandbox_test",
      dangerLevel: simDanger,
      country: simCountry,
      asnNumber: simAsn,
      ipSubnet: "185.220.101.0/24",
      isTor: simIsTor,
      isVpn: simIsVpn,
      isBot: simIsBot,
      isSpoofed: simIsSpoofed,
      isDatacenter: simIsDatacenter,
    });
  }, [
    rules,
    selectedSiteId,
    simDanger,
    simCountry,
    simAsn,
    simIsTor,
    simIsVpn,
    simIsBot,
    simIsSpoofed,
    simIsDatacenter,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{dict.rules.title}</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">{dict.rules.subtitle}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} data-testid="open-create-rule-btn">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{dict.rules.createRule}</span>
        </Button>
      </div>

      {/* 1-Click Enterprise Policy Templates */}
      <Card className="border-primary/25 bg-primary/5">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-sm">{dict.rules.templatesTitle}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={savingRule}
            onClick={() =>
              applyTemplate({
                name: dict.rules.tplTorBlock,
                action: "block",
                priority: 5,
                field: "isTor",
                operator: "eq",
                value: true,
              })
            }
          >
            <Plus className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
            <span>{dict.rules.tplTorBlock}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={savingRule}
            onClick={() =>
              applyTemplate({
                name: dict.rules.tplBotChallenge,
                action: "challenge",
                priority: 10,
                field: "isBot",
                operator: "eq",
                value: true,
              })
            }
          >
            <Plus className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            <span>{dict.rules.tplBotChallenge}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={savingRule}
            onClick={() =>
              applyTemplate({
                name: dict.rules.tplSpoofBlock,
                action: "block",
                priority: 15,
                field: "isSpoofed",
                operator: "eq",
                value: true,
              })
            }
          >
            <Plus className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
            <span>{dict.rules.tplSpoofBlock}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={savingRule}
            onClick={() =>
              applyTemplate({
                name: dict.rules.tplDatacenterFlag,
                action: "flag",
                priority: 30,
                field: "isDatacenter",
                operator: "eq",
                value: true,
              })
            }
          >
            <Plus className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            <span>{dict.rules.tplDatacenterFlag}</span>
          </Button>
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={dict.rules.createRule}
        closeLabel={dict.common.close}
      >
        <form onSubmit={handleCreate} aria-busy={savingRule} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="rule-name">{dict.rules.ruleName}</Label>
            <Input
              id="rule-name"
              data-testid="new-rule-name"
              maxLength={160}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={dict.rules.ruleNamePlaceholder}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rule-field">{dict.rules.conditionField}</Label>
            <select
              id="rule-field"
              value={field}
              onChange={(e) => setField(e.target.value as RuleConditionField)}
              className="flex h-9 w-full cursor-pointer rounded-md border border-input bg-background px-3 text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs"
            >
              <option value="isTor">isTor</option>
              <option value="isVpn">isVpn</option>
              <option value="isDatacenter">isDatacenter</option>
              <option value="isBot">isBot</option>
              <option value="isSpoofed">isSpoofed</option>
              <option value="dangerLevel">dangerLevel</option>
              <option value="country">country (ISO)</option>
              <option value="asnNumber">asnNumber</option>
              <option value="ipSubnet">ipSubnet</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rule-op">{dict.rules.conditionOperator}</Label>
            <select
              id="rule-op"
              value={operator}
              onChange={(e) => setOperator(e.target.value as RuleConditionOperator)}
              className="flex h-9 w-full cursor-pointer rounded-md border border-input bg-background px-3 text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs"
            >
              <option value="eq">eq (=)</option>
              <option value="neq">neq (!=)</option>
              <option value="gte">gte (&gt;=)</option>
              <option value="in">in (list)</option>
              <option value="not_in">not_in</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rule-val">{dict.rules.conditionValue}</Label>
            <Input
              id="rule-val"
              value={valueStr}
              onChange={(e) => setValueStr(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rule-priority">{dict.rules.priority}</Label>
            <Input
              id="rule-priority"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
            />
          </div>

          <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
            <div className="min-w-[160px] flex-1 space-y-1.5">
              <Label htmlFor="rule-action">{dict.rules.ruleAction}</Label>
              <select
                id="rule-action"
                value={action}
                onChange={(e) => setAction(e.target.value as SecurityRuleAction)}
                className="flex h-9 w-full cursor-pointer rounded-md border border-input bg-background px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs"
              >
                <option value="block">{dict.rules.actionBlock}</option>
                <option value="challenge">{dict.rules.actionChallenge}</option>
                <option value="flag">{dict.rules.actionFlag}</option>
                <option value="allow">{dict.rules.actionAllow}</option>
              </select>
            </div>
            <Button type="submit" data-testid="create-rule-btn" disabled={savingRule}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{dict.common.create}</span>
            </Button>
          </div>
        </form>
      </Dialog>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Interactive Live Rule Simulator Sandbox */}
        <Card className="min-w-0 border-border bg-card lg:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Play className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <CardTitle className="text-base">{dict.rules.sandboxTitle}</CardTitle>
            </div>
            <CardDescription className="text-xs">{dict.rules.sandboxSubtitle}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="sim-danger" className="text-xs">
                  Danger (0-5)
                </Label>
                <Input
                  id="sim-danger"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={5}
                  value={simDanger}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setSimDanger(Number.isFinite(parsed) ? Math.max(0, Math.min(5, Math.trunc(parsed))) : 0);
                  }}
                  className="h-8 font-mono text-base sm:text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sim-country" className="text-xs">
                  ISO Country
                </Label>
                <Input
                  id="sim-country"
                  value={simCountry}
                  onChange={(e) => setSimCountry(e.target.value.toUpperCase())}
                  className="h-8 font-mono text-base sm:text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sim-asn" className="text-xs">
                  ASN
                </Label>
                <Input
                  id="sim-asn"
                  type="number"
                  inputMode="numeric"
                  value={simAsn}
                  onChange={(e) => setSimAsn(Number(e.target.value))}
                  className="h-8 font-mono text-base sm:text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  ["isTor", simIsTor, setSimIsTor, dict.flags.tor],
                  ["isVpn", simIsVpn, setSimIsVpn, dict.flags.vpn],
                  ["isBot", simIsBot, setSimIsBot, dict.flags.bot],
                  ["isSpoofed", simIsSpoofed, setSimIsSpoofed, dict.flags.spoofed],
                  ["isDatacenter", simIsDatacenter, setSimIsDatacenter, dict.flags.datacenter],
                ] as const
              ).map(([key, val, setter, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg border border-border bg-secondary/20 px-2.5 py-1.5"
                >
                  <span className="truncate text-xs">{label}</span>
                  <Switch checked={val} onCheckedChange={setter} ariaLabel={label} />
                </div>
              ))}
            </div>

            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/35 bg-primary/10 px-4 py-3"
            >
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">
                  {dict.rules.sandboxVerdict}
                </p>
                <Badge
                  variant={
                    simulatedOutcome.action === "block"
                      ? "destructive"
                      : simulatedOutcome.action === "challenge"
                        ? "warning"
                        : "success"
                  }
                  className="mt-1 font-mono text-xs uppercase"
                >
                  {simulatedOutcome.action}
                </Badge>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {dict.rules.sandboxMatched}
                </p>
                <p className="mt-1 font-mono text-xs font-semibold text-foreground">
                  {simulatedOutcome.matchedRuleId ?? dict.common.none}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Rules List */}
      <div className="grid gap-4">
        {paginateArray(rules, page, pageSize).items.map((rule) => (
          <Card key={rule.publicId}>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate font-semibold">{rule.name}</span>
                  <CopyableMono
                    value={rule.publicId}
                    copyLabel={dict.common.copy}
                    copiedLabel={dict.common.copied}
                  />
                  <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                    {dict.rules.priority}: #{rule.priority}
                  </Badge>
                  <Badge
                    variant={
                      rule.action === "block"
                        ? "destructive"
                        : rule.action === "challenge"
                          ? "warning"
                          : "success"
                    }
                  >
                    {rule.action}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1.5 font-mono text-xs text-muted-foreground">
                  {rule.conditions.map((c, idx) => (
                    <Badge key={idx} variant="outline" className="font-mono text-xs">
                      {c.field} {c.operator} {String(c.value)}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="text-right font-mono text-xs">
                  <p className="text-muted-foreground">{dict.rules.hitCount}</p>
                  <p className="font-bold tabular-nums text-foreground">{rule.hitCount.toLocaleString()}</p>
                </div>

                <Switch
                  checked={rule.isEnabled}
                  disabled={savingRule}
                  ariaLabel={rule.name}
                  onCheckedChange={(checked) => handleToggle(rule.publicId, checked)}
                />

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={savingRule}
                  aria-label={dict.common.delete}
                  title={dict.common.delete}
                  onClick={() => handleDelete(rule.publicId)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <DataPagination
        page={page}
        pageSize={pageSize}
        totalItems={rules.length}
        totalPages={Math.max(1, Math.ceil(rules.length / pageSize))}
        pageSizeOptions={[10, 15, 25, 50]}
        isLoading={isLoading}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </div>
  );
}
