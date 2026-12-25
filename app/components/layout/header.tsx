"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { parseISODate, toISODate } from "@/app/lib/calendar-dates";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { can } from "@/lib/auth/permissions";
import { Plus, Bell, ChevronRight, Menu } from "lucide-react";
import { useMe } from "@/app/hooks/use-me";
import { Finder, useFinderHighlight } from "./finder";
import { AriaName, PracticeButton, PracticePanel, useGuideControl } from "./practice";
import { TodayMark, BrandWordmark } from "@/app/components/brand/brand-wordmark";
import { useTerms } from "@/app/hooks/use-terms";
import { navText, visibleNavItems, type NavArea } from "@/app/constants/navigation";
import type { SidebarBadges } from "@/app/types/api";
import { Modal } from "@/app/components/ui/modal";

function watchDay(update: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  function refresh() {
    clearTimeout(timer);
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(refresh, midnight.getTime() - now.getTime());
    update();
  }
  refresh();
  document.addEventListener("visibilitychange", refresh);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", refresh);
  };
}

function AgendaToday() {
  const today = useSyncExternalStore(watchDay, () => toISODate(new Date()), () => "");
  const params = useSearchParams();
  if (!today) return <span className="size-11" aria-hidden="true"/>;
  const date = parseISODate(today);
  const month = date.toLocaleDateString("it-IT", {month:"short"}).slice(0,3).toUpperCase();
  // Cambia la chiave della vista anche se l'utente si è spostato dalla giornata odierna dentro Agenda.
  const href = "/agenda?giorno=" + today + (params.toString() === "giorno=" + today ? "&oggi=1" : "");
  return <Link href={href} aria-label="Agenda di oggi" title="Agenda di oggi"
    className="flex flex-col items-center justify-center size-11 rounded-[13px] border border-line bg-surface hover:border-line-strong font-extrabold leading-none">
    <span className="text-[19px]">{date.getDate()}</span>
    <span className="text-[11px] text-pink">{month}</span>
  </Link>;
}

interface HeaderProps {
  onMenuClick: () => void;
  area: NavArea;
  title: string;
  subtitle: string;
  badges: SidebarBadges | null;
}

export default function Header({ onMenuClick, area, title, subtitle, badges }: HeaderProps) {
  const { data: me } = useMe();
  const terms = useTerms();
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [panel, setPanel] = useState<"search" | "alerts" | "create" | null>(null);
  useFinderHighlight();
  const {restart,closeGuide} = useGuideControl();
  const search = (button:HTMLButtonElement) => { setOpener(button); setPanel("search"); };
  const items = visibleNavItems(area, me);
  const pathname = usePathname();
  const params = useSearchParams();
  const actions = [
    { path: "/agenda", permission: "calendar:write", label: "Nuovo appuntamento" },
    { path: "/attivita", permission: "tasks:write", label: "Nuova attività" },
    { path: "/clienti", permission: "clients:write", label: `Nuovo ${terms.clientSingular.toLowerCase()}` },
    { path: "/preventivi", permission: "quotes:write", label: `Nuovo ${terms.quoteSingular.toLowerCase()}` },
    { path: "/magazzino", permission: "inventory:write", label: `Nuovo ${terms.itemSingular.toLowerCase()}` },
  ] as const;
  const shortcuts = actions.flatMap(action => {
    const item = items.find(i => i.href.endsWith(action.path));
    if (!item || !can(me?.permissions, action.permission)) return [];
    // La shell rimonta il modulo al cambio dei parametri anche riaprendo la stessa azione.
    const value = pathname === item.href && params.get("nuovo") === "1" ? "2" : "1";
    return [{ ...action, icon: item.icon, href: item.href + "?nuovo=" + value }];
  });
  const links = items.filter(i => i.badge && badges?.[i.badge]);
  const close = () => setPanel(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpener(document.activeElement instanceof HTMLElement ? document.activeElement : null);
        setPanel("search");
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  return <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-y-3 lg:flex lg:flex-wrap lg:gap-3">
    <div className="flex gap-1 sm:gap-2 items-center lg:order-1">
      <button onClick={onMenuClick} className="lg:hidden grid place-items-center size-11" aria-label="Apri menu"><Menu size={24} strokeWidth={2.6}/></button>
      {can(me?.permissions, "calendar:read") && <AgendaToday/>}
    </div>
    <Link href={area === "studio" ? "/" : "/contabile"} className="lg:hidden flex justify-center"><BrandWordmark/></Link>
    <div className="min-w-0 max-lg:order-3 max-lg:col-span-3 lg:flex-1 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h1 className="font-bold text-[25px] sm:text-[30px] xl:text-[34px] tracking-[-.045em] leading-tight">{title}<span className="text-pink">.</span></h1>
        <p className={`text-ink-muted mt-1 text-xs sm:text-sm font-medium ${pathname !== "/" ? "max-lg:hidden" : ""}`}>{subtitle}</p>
      </div>
      <PracticeButton searching={panel === "search"} onSearch={search}/>
    </div>
    <div className="flex items-center gap-1 sm:gap-2 justify-end lg:order-2">
      <button onClick={e => { setOpener(e.currentTarget); setPanel("alerts"); }} aria-label="Notifiche"
        className="relative grid place-items-center size-11 bg-surface border border-line hover:border-line-strong rounded-[13px]">
        <Bell size={22} strokeWidth={2.3}/>{!!links.length && <span className="absolute right-2 top-2 size-2.5 border-2 border-surface rounded-full bg-pink"/>}
      </button>
      {!!shortcuts.length && <button aria-label="Crea" title="Crea" onClick={e => { setOpener(e.currentTarget); setPanel("create"); }}
        className="shrink-0 flex gap-1.5 items-center justify-center size-11 rounded-[13px] bg-accent text-white text-xs">
        <Plus size={23} strokeWidth={2.5}/>
      </button>}
    </div>
    <PracticePanel onSearch={search}/>
    {panel && <Modal title={panel === "search" ? <span className="aria-ask">Chiedi ad <AriaName/></span> : panel === "create" ? "Crea" : "Notifiche"} opener={opener} onClose={close}>
      {panel === "search" ? <Finder close={() => {closeGuide();close();}} restart={restart && (()=>{close();restart();})}/> :
        panel === "create" ? <div className="divide-y divide-line">
        {shortcuts.map(({label,href,icon:Icon}) => <Link key={href} href={href} onClick={close}
          className="flex items-center gap-3 py-4 px-2 text-sm font-semibold rounded-lg hover:bg-surface-muted">
          <Icon className="text-pink" size={19}/>{label}<ChevronRight size={17} className="ml-auto"/>
        </Link>)}
      </div> : <div className="divide-y divide-line text-sm">
        {links.map(({label,href,icon:Icon,badge}) => <Link key={href} onClick={close} className="flex gap-3 items-center p-3 hover:bg-surface-muted" href={href}>{href === "/" && area === "studio" ? <TodayMark/> : <Icon size={17}/>}<span className="flex-1">{navText(label,terms)}</span>
          {panel === "alerts" && badge && <strong className="text-accent">{badges?.[badge]}</strong>}<ChevronRight size={16}/></Link>)}
        {!links.length && <p className="p-3 text-ink-muted">Nessuna notifica</p>}
      </div>}
    </Modal>}
  </header>;
}
