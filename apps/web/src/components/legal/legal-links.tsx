"use client";

import * as React from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/provider";
import { isBloumeInstance } from "@/lib/legal-host";
import { cn } from "@/lib/utils";

// Le domaine ne change pas pendant la visite : rien à observer.
const subscribe = () => () => {};

export function LegalLinks({ className }: { className?: string }) {
  const { dict } = useI18n();
  // Lu côté navigateur : la page d'accueil est prérendue au build, sans domaine connu.
  const visible = React.useSyncExternalStore(
    subscribe,
    () => isBloumeInstance(window.location.host),
    () => false
  );
  if (!visible) return null;

  const links = [
    { href: "/privacy", label: dict.legal.privacy },
    { href: "/terms", label: dict.legal.terms },
    { href: "/legal", label: dict.legal.notice },
  ];

  return (
    <nav
      aria-label={dict.legal.navLabel}
      className={cn("flex flex-wrap items-center justify-center gap-x-4 gap-y-2", className)}
    >
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="transition-colors hover:text-foreground">
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
