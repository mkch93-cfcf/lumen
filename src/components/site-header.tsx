"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { SettingsDialog } from "@/components/settings-dialog";
import { useKeyStatus } from "@/components/providers";

const LINKS = [
  { href: "/", label: "Chat" },
  { href: "/images", label: "Images" },
  { href: "/templates", label: "Templates" },
  { href: "/wildcards", label: "Wildcards" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const { config } = useKeyStatus();

  return (
    <header className="z-20 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 md:px-8">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="min-w-0">
            <span className="font-heading text-2xl leading-none tracking-tight">Lumen</span>
            <span className="ml-2 hidden text-sm text-muted-foreground sm:inline">
              a Gemini studio
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Sections">
            {LINKS.map((link) => (
              <NavLink key={link.href} href={link.href} label={link.label} active={pathname === link.href} />
            ))}
          </nav>
          <SettingsDialog />
        </div>
        <nav className="flex gap-1 md:hidden" aria-label="Sections">
          {LINKS.map((link) => (
            <NavLink key={link.href} href={link.href} label={link.label} active={pathname === link.href} />
          ))}
        </nav>
      </div>
      {config?.mock || config?.atlasMock ? (
        <p className="border-t border-border/70 bg-accent px-4 py-1.5 text-center text-xs text-accent-foreground">
          Local preview. Responses are mocked and no API key is sent.
        </p>
      ) : null}
    </header>
  );
}

function NavLink({
  href,
  label,
  active,
}: {
  href: "/" | "/images" | "/templates" | "/wildcards";
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full px-3 py-1.5 text-sm transition-colors",
        active
          ? "bg-foreground text-background"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
}
