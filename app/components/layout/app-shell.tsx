"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import Sidebar from "./sidebar";
import MobileNav from "./mobile-nav";
import { PracticeProvider } from "./practice";
import Header from "./header";
import { currentNavItem, navText, type NavArea } from "@/app/constants/navigation";
import { useSidebarBadges } from "@/app/hooks/use-sidebar-badges";
import { useMe } from "@/app/hooks/use-me";
import { useTerms } from "@/app/hooks/use-terms";

interface AppShellProps {
  area: NavArea;
  children: ReactNode;
}

const noopSubscribe = () => () => {};

// Su iPad la tastiera può ridurre la finestra visibile senza modificare 100dvh.
function useTabletViewport() {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = frame.current;
    const viewport = window.visualViewport;
    if (!root || !viewport) return;
    const touch = window.matchMedia("(min-width: 600px) and (any-pointer: coarse)");
    function sync() {
      if (!root || !viewport) return;
      const reduced = touch.matches && viewport.scale === 1 && window.innerHeight - viewport.height > 100;
      root.toggleAttribute("data-keyboard", reduced);
      if (reduced) {
        root.style.setProperty("--visible-height", viewport.height + "px");
        root.style.setProperty("--visible-top", viewport.offsetTop + "px");
      } else {
        root.style.removeProperty("--visible-height");
        root.style.removeProperty("--visible-top");
      }
    }
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    touch.addEventListener("change", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      touch.removeEventListener("change", sync);
    };
  }, []);
  return frame;
}

/** Data odierna in italiano, es. "Martedì, 13 ottobre 2026" (fuso del browser). */
function formatToday(): string {
  const d = new Date();
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const weekday = new Intl.DateTimeFormat("it-IT", { weekday: "long" }).format(d);
  const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" }).format(d);
  return `${cap(weekday)}, ${date}`;
}

/** Shell comune dei group (studio / contabile): sidebar, header e titolo dalla config di navigazione. */
export default function AppShell({ area, children }: AppShellProps) {
  const frame = useTabletViewport();
  const pathname = usePathname();
  const router = useRouter();
  const badges = useSidebarBadges(pathname);
  const paramsKey = useSearchParams().toString();
  const { data: me } = useMe();
  const terms = useTerms();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  // Server snapshot null: nessun mismatch di idratazione (la data è calcolata solo lato client)
  const today = useSyncExternalStore(noopSubscribe, formatToday, () => null);

  const studioName = me?.company?.name ?? null;
  const hour = useSyncExternalStore(noopSubscribe, () => new Date().getHours(), () => 10);
  const greeting = hour < 13 ? "Buongiorno" : hour < 18 ? "Buon pomeriggio" : "Buonasera";
  const current = currentNavItem(area, pathname);
  const isDashboard = area === "studio" && pathname === "/";
  const { title, subtitle } = isDashboard
    ? {
        title: me?.user.firstName ? `${greeting}, ${me.user.firstName}` : "Oggi",
        subtitle: [today, studioName].filter(Boolean).join("  ·  "),
      }
    : {
        title: current ? navText(current.title, terms) : "",
        subtitle: current ? navText(current.subtitle, terms) : "",
      };

  // Ritorno da OAuth: /?module=calendar&sync=google-ok|google-error → /agenda con esito
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sync = params.get("sync");
    if (params.get("module") === "calendar") {
      router.replace(`/agenda${sync ? `?sync=${encodeURIComponent(sync)}` : ""}`);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincronizzazione con URL (ritorno OAuth)
    if (sync === "google-ok") setSyncNotice({ type: "success", text: "Google Calendar collegato con successo." });
    else if (sync === "google-error") setSyncNotice({ type: "error", text: "Connessione a Google Calendar non riuscita. Riprova." });
    if (sync) window.history.replaceState(null, "", window.location.pathname);
  }, [pathname, router]);

  useEffect(() => {
    if (!syncNotice) return;
    const timer = setTimeout(() => setSyncNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [syncNotice]);

  return (
    <PracticeProvider key={pathname} area={area}>
    <div ref={frame} className="studio-frame flex h-dvh overflow-hidden bg-background">

      <Sidebar badges={badges} area={area} isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <MobileNav area={area} badges={badges} isMenuOpen={mobileMenuOpen} onOpenMenu={() => setMobileMenuOpen(true)} />

      <main key={pathname} className="studio-page flex-1 min-w-0 overflow-y-auto" inert={mobileMenuOpen}>
        <div className="studio-content mx-auto max-w-[1580px] px-3.5 py-4 sm:px-7 sm:py-5 lg:py-7 xl:p-9 space-y-5 xl:space-y-6 pb-24 sm:pb-24 lg:pb-8">
          <Header badges={badges} area={area} title={title} subtitle={subtitle} onMenuClick={() => setMobileMenuOpen(true)} />

          {/* Sync notice (ritorno OAuth) */}
          {syncNotice && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-xs font-semibold
                ${syncNotice.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-700"}`}
            >
              <span>{syncNotice.text}</span>
              <button onClick={() => setSyncNotice(null)} className="p-0.5 opacity-60 hover:opacity-100" title="Chiudi" aria-label="Chiudi">
                <X size={12} />
              </button>
            </div>
          )}

          <div key={paramsKey}>{children}</div>
        </div>
      </main>
    </div>
    </PracticeProvider>
  );
}
