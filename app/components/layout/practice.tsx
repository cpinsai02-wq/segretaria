"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, RotateCcw, Search, X } from "lucide-react";
import { visibleNavItems, type NavArea } from "@/app/constants/navigation";
import { useMe } from "@/app/hooks/use-me";
import { can } from "@/lib/auth/permissions";

type Exercise = [title: string, first: string, second: string, feedback: string];

const exercises: Record<string, Exercise> = {
  "/": ["Organizza la settimana", "Nell’agenda qui sotto, scegli un giorno diverso da oggi.", "Ora tocca «Torna a oggi» sotto le date.", "Sei di nuovo sulla giornata di oggi. Puoi controllare altre date senza uscire dalla panoramica."],
  "/agenda": ["Filtra gli appuntamenti", "Scegli uno stato nella legenda per filtrare gli appuntamenti.", "Controlla quanti appuntamenti restano. Tocca «Mostra tutti» per togliere il filtro.", "Hai ripristinato l’agenda completa. I filtri funzionano anche in Settimana e Mese."],
  "/chat": ["Trova i messaggi da leggere", "Nell’elenco delle conversazioni, tocca «Non lette».", "Tocca «Tutte» per includere anche le chat già lette.", "Hai ritrovato tutte le conversazioni senza cambiare lo stato di lettura."],
  "/attivita": ["Distingui le attività del team", "Tocca «Personale» per vedere le attività dello staff.", "Tocca «Tutte» per includere anche le attività dell’AI.", "Ora puoi confrontare il lavoro del team con quello dell’AI."],
  "/clienti": ["Cerca una scheda", "Nell’elenco, digita almeno due lettere nel campo di ricerca.", "Osserva il numero di risultati e cancella il testo della ricerca.", "Hai ripristinato l’elenco. Puoi cercare anche per codice o telefono."],
  "/preventivi": ["Controlla gli invii", "Tocca «Inviati» per vedere le proposte in attesa di risposta.", "Tocca «Tutti» per rivedere anche bozze e proposte già valutate.", "Hai ripristinato l’elenco completo."],
  "/magazzino": ["Prepara il riordino", "Attiva «Solo sotto scorta» sotto la ricerca.", "Ora disattiva «Solo sotto scorta» per rivedere gli altri articoli.", "Hai controllato le scorte senza modificare le quantità."],
  "/impostazioni": ["Esplora le impostazioni", "Tocca la scheda «Agenda» qui sotto per vedere i tipi di appuntamento.", "Tocca «Studio» per tornare alle impostazioni generali.", "Ora sai dove trovare la durata degli appuntamenti e le impostazioni dello studio."],
  "/contabile": ["Confronta gli importi", "Tocca «Accettati» nel riepilogo.", "Prendi nota dell’importo e tocca «Totale» per confrontarlo con tutte le proposte.", "Il totale include anche le proposte ancora in attesa di risposta."],
};

type Step = 1 | 2;
type Mode = "welcome" | "here" | "guide" | "closed";
interface Practice {
  mode: Mode;
  show: (mode: Mode) => void;
  complete: (step: Step) => void;
  exercise?: Exercise;
  completed: number;
}
const Context = createContext<Practice | null>(null);
const noop = () => {};
export const usePracticeOpen = () => useContext(Context)?.mode === "guide";
export const usePractice = () => useContext(Context)?.complete ?? noop;

// Quando il browser limita la memoria dei file locali, conserva la guida tra le sezioni.
const session = new Map<string, Mode>();
function initialMode(key: string): Mode {
  if (typeof window === "undefined") return "closed";
  try {
    if (process.env.NEXT_PUBLIC_ARIA_DEMO === "1") return session.get(key) ?? "welcome";
    const active = sessionStorage.getItem(key);
    if (active === "guide" || active === "here" || active === "welcome") return active;
    return localStorage.getItem(key) ? "closed" : "welcome";
  } catch { return session.get(key) ?? "welcome"; }
}

export function PracticeProvider({ area, children }: { area: NavArea; children: ReactNode }) {
  const { data: me } = useMe();
  const path = usePathname();
  const [selected, setSelected] = useState<{key:string; mode:Mode} | null>(null);
  const [completed, setCompleted] = useState(0);
  const key = `segretaria.aria.practice.${me?.company?.id}.${me?.user.id}`;
  const mode = selected?.key === key ? selected.mode : me?.company ? initialMode(key) : "closed";
  const current = visibleNavItems(area, me).some(item => item.href === path);
  const available = current && (path !== "/" || can(me?.permissions, "calendar:read"));
  const exercise = available ? exercises[path.replace(/^\/contabile\//, "/")] : undefined;
  function show(next: Mode) {
    setSelected({key, mode:next});
    setCompleted(0);
    session.set(key, next);
    if (process.env.NEXT_PUBLIC_ARIA_DEMO === "1") return;
    try {
      if (next === "closed") sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, next);
      if (next === "closed" || next === "guide") localStorage.setItem(key, "seen");
    } catch { /* Sessione in memoria. */ }
  }
  const value: Practice | null = me?.company ? {
    mode, show, exercise, completed,
    complete: mode === "guide" && exercise ? step => setCompleted(prev => step === prev + 1 ? step : prev) : noop,
  } : null;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useGuideControl() {
  const p = useContext(Context);
  return {restart: p?.exercise ? () => p.show("guide") : undefined, closeGuide: () => p?.show("closed")};
}

export function AriaName() {
  return <span className="aria-name">Ar<span>iA</span></span>;
}

export function PracticeButton({onSearch, searching}: {searching: boolean; onSearch:(button:HTMLButtonElement)=>void}) {
  const p = useContext(Context);
  if (!p) return null;
  const open = p.mode !== "closed";
  const search = !open || p.completed === 2;
  const label = search ? "Chiedi ad AriA" : p.mode === "guide" ? "Chiudi la guida di AriA" :
    p.mode === "welcome" ? "Continua con AriA" : "Inizia la guida con AriA";
  return <button type="button" className="aria-trigger"
    aria-expanded={searching || open} aria-controls={open && !search ? "aria-guide" : undefined}
    aria-label={label} title={label} aria-haspopup={search ? "dialog" : undefined}
    onClick={e => search ? onSearch(e.currentTarget) : p.show(p.mode === "welcome" ? "here" : p.mode === "here" ? "guide" : "closed")}>
    <span className="aria-head" aria-hidden="true"/>
    <span>AriA</span>
  </button>;
}

export function PracticePanel({onSearch}: {onSearch: (button:HTMLButtonElement) => void}) {
  const p = useContext(Context);
  if (!p || p.mode === "closed") return null;
  const done = p.completed === 2;
  const mood = p.mode === "welcome" || done ? "felice" : p.mode === "here" || p.completed ? "sorpresa" : "curiosa";
  return <section id="aria-guide" className="aria-card" aria-label="Guida di AriA" data-mode={p.mode}>
    <div className="aria-art" aria-hidden="true"><div className="aria-character" data-mood={mood}/></div>
    <div role="status" aria-atomic="true" className="aria-copy">
      {p.mode === "welcome" ? <>
        <p className="aria-kicker">La tua assistente</p>
        <p className="aria-message"><strong>Ciao, io sono <AriaName/>.</strong>{"\n"}Sarò la tua spalla che ti accompagnerà lungo la guida!</p>
      </> : p.mode === "here" ? <>
        <h2>Mi troverai sempre disponibile qui</h2>
        <p>Tocca la mia testolina per iniziare la guida. Quando hai finito, toccala di nuovo per cercare in tutta SegretarIA.</p>
      </> : p.exercise ? <>
        <div className="aria-kicker"><AriaName/> · {done ? "2 su 2" : `Passaggio ${p.completed + 1} di 2`}
          <span className="aria-progress" aria-hidden="true"><i style={{width:p.completed * 50 + "%"}}/></span>
        </div>
        <h2>{done ? "Guida completata" : p.exercise[0]}</h2>
        <p>{p.exercise[p.completed+1]}{done && " Ora tocca la mia testolina per cercare in tutta SegretarIA."}</p>
      </> : <><h2><AriaName/></h2><p>Apri una sezione dal menu per iniziare un esercizio, oppure usa la ricerca.</p></>}
    </div>
    <div className="aria-actions">
      {p.mode !== "guide" ? <button className="aria-primary" onClick={() => p.show(p.mode === "welcome" ? "here" : "guide")}>
        {p.mode === "welcome" ? <span>Piacere, <AriaName/>!</span> : "Inizia la guida"} <ArrowRight size={17}/>
      </button> : done ? <>
        <button className="aria-primary" onClick={() => p.show("closed")}>Fine</button>
        <button onClick={() => p.show("guide")}>Riprova</button>
      </> : <>
        <button onClick={e => onSearch(e.currentTarget)}><Search size={16}/> Cerca</button>
        <button aria-label="Rivedi la presentazione" title="Rivedi la presentazione" onClick={() => p.show("welcome")}><RotateCcw size={16}/></button>
      </>}
    </div>
    <button className="aria-close" onClick={() => p.show("closed")} aria-label="Chiudi guida"><X size={19}/></button>
  </section>;
}
