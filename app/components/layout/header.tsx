"use client";

import { useEffect, useState } from "react";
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
    <div className="lg:hidden flex gap-1 sm:gap-2 items-center">
      <button onClick={onMenuClick} className="grid place-items-center size-10" aria-label="Apri menu"><Menu size={22}/></button>
      <PracticeButton searching={panel === "search"} onSearch={search}/>
    </div>
    <Link href={area === "studio" ? "/" : "/contabile"} className="lg:hidden flex justify-center"><BrandWordmark/></Link>
    <div className="min-w-0 max-lg:order-3 max-lg:col-span-3 lg:flex-1 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h1 className="font-bold text-[25px] sm:text-[30px] xl:text-[34px] tracking-[-.045em] leading-tight">{title}<span className="text-pink">.</span></h1>
        <p className={`text-ink-muted mt-1 text-xs sm:text-sm font-medium ${pathname !== "/" ? "max-lg:hidden" : ""}`}>{subtitle}</p>
      </div>
    </div>
    <div className="flex items-center gap-1 sm:gap-2 justify-end">
      <div className="hidden lg:block"><PracticeButton searching={panel === "search"} onSearch={search}/></div>
      <button onClick={e => { setOpener(e.currentTarget); setPanel("alerts"); }} aria-label="Notifiche"
        className="relative grid place-items-center size-10 bg-surface border border-line hover:border-line-strong rounded-xl">
        <Bell size={19}/>{!!links.length && <span className="absolute right-2 top-2 size-2.5 border-2 border-surface rounded-full bg-pink"/>}
      </button>
      {!!shortcuts.length && <button aria-label="Crea" title="Crea" onClick={e => { setOpener(e.currentTarget); setPanel("create"); }}
        className="shrink-0 flex gap-1.5 items-center justify-center size-10 lg:w-auto lg:px-3 rounded-xl bg-accent text-white text-xs">
        <Plus size={19}/><span className="hidden lg:block">Crea</span>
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
