"use client";

import * as React from "react";
import { KeyRound } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { sanitizeInternalRedirect } from "@/lib/security";
import { LegalLinks } from "@/components/legal/legal-links";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const { dict } = useI18n();
  const [masterKey, setMasterKey] = React.useState("");
  const [errorKey, setErrorKey] = React.useState<"invalidKey" | "rateLimited" | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErrorKey(null);

    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masterKey }),
      });

      if (res.ok) {
        const params = new URLSearchParams(window.location.search);
        const target = sanitizeInternalRedirect(
          params.get("next") ?? params.get("redirect") ?? params.get("callbackUrl")
        );
        window.location.assign(target);
        return;
      }

      if (res.status === 429) {
        setErrorKey("rateLimited");
      } else {
        setErrorKey("invalidKey");
      }
      setLoading(false);
    } catch {
      setErrorKey("invalidKey");
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background p-4 pt-16">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <LocaleSwitcher />
      </div>

      <Card className="w-full max-w-md overflow-hidden border-primary/25 bg-card/90 shadow-2xl backdrop-blur-md">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex justify-center">
            <BrandLogo variant="icon" size="xl" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">{dict.auth.title}</CardTitle>
          <CardDescription>{dict.auth.subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} aria-busy={loading} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="master-key-input">{dict.auth.masterKeyLabel}</Label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="master-key-input"
                  data-testid="master-key-input"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={Boolean(errorKey)}
                  value={masterKey}
                  onChange={(e) => setMasterKey(e.target.value)}
                  placeholder={dict.auth.masterKeyPlaceholder}
                  className="pl-9 font-mono"
                  required
                />
              </div>
            </div>

            {errorKey ? (
              <p
                role="alert"
                data-testid="login-error"
                className="break-words rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {dict.auth[errorKey]}
              </p>
            ) : null}

            <Button
              type="submit"
              data-testid="login-submit"
              className="w-full"
              disabled={loading}
            >
              {loading ? dict.common.loading : dict.auth.submit}
            </Button>
          </form>
        </CardContent>
      </Card>

      <LegalLinks className="mt-6 text-xs text-muted-foreground" />
    </div>
  );
}

