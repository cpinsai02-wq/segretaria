"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, RotateCcw, X } from "lucide-react";
import { visibleNavItems, type NavArea } from "@/app/constants/navigation";
import { useMe } from "@/app/hooks/use-me";
import { practiceSteps, type GuideStep } from "./practice-steps";

type Mode = "welcome" | "here" | "guide" | "closed";
interface Practice {
  mode: Mode;
  show: (mode: Mode) => void;
  advance: () => void;
  skip: () => void;
  steps: GuideStep[];
  index: number;
  done: boolean;
}

const Context = createContext<Practice | null>(null);

/** I moduli collegano i controlli alla guida senza dipendere dall’ordine dei passaggi. */
export function usePractice() {
  const guide = useContext(Context);
  const target = guide?.mode === "guide" ? guide.steps[guide.index]?.target : undefined;
  const matches = (id: string) => target === id;
  const mark = (...ids: string[]) => target && ids.includes(target)
    ? { "data-aria-current": target, "aria-describedby": "aria-instruction" } : {};
  const click = (id: string) => matches(id) ? { ...mark(id), onClickCapture: guide?.advance } : {};
  const complete = (id: string) => { if (matches(id)) guide?.advance(); };
  const search = matches("search") || matches("clear") ? {
    ...mark("search", "clear"),
    onInputCapture: (e: React.FormEvent<HTMLElement>) => {
      if (!(e.target instanceof HTMLInputElement)) return;
      if (e.target.value.trim().length >= 2) complete("search");
      if (!e.target.value) complete("clear");
    },
  } : {};
  return { target, mark, click, complete, search };
}

const MODES: readonly string[] = ["welcome", "here", "guide", "closed"];
const OFFLINE = process.env.NEXT_PUBLIC_OFFLINE_PREVIEW === "1";
/** Riserva quando localStorage non è disponibile (navigazione privata, anteprima locale) */
const memory = new Map<string, Mode>();

function savedMode(key: string): Mode {
  if (typeof window === "undefined") return "closed";
  const current = memory.get(key);
  if (current || OFFLINE) return current ?? "welcome";
  try {
    const saved = window.localStorage.getItem(key);
    return saved && MODES.includes(saved) ? saved as Mode : "welcome";
  } catch {
    return "welcome";
  }
}

function saveMode(key: string, mode: Mode) {
  memory.set(key, mode);
  if (OFFLINE) return;
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // Resta in memoria fino al ricaricamento
  }
}

export function PracticeProvider({ area, children }: { area: NavArea; children: ReactNode }) {
  const { data: me } = useMe();
  const path = usePathname();
  const [state, setState] = useState<{ key: string; mode: Mode } | null>(null);
  const [index, setIndex] = useState(0);
  const key = `segretaria.aria.practice.${me?.company?.id}.${me?.user.id}`;
  const mode: Mode = state?.key === key ? state.mode : me?.company ? savedMode(key) : "closed";
  const available = visibleNavItems(area, me).some(item => item.href === path);
  const steps = available && me ? practiceSteps(path, me) : [];
  const done = mode === "guide" && index >= steps.length;

  function show(next: Mode) {
    setState({ key, mode: next });
    setIndex(0);
    saveMode(key, next);
  }

  function skip() {
    // Non chiedere di annullare un filtro o chiudere una scheda mai aperta.
    const skipped = new Set([steps[index].target]);
    let next = index + 1;
    while (next < steps.length && skipped.has(steps[next].requires ?? "")) {
      skipped.add(steps[next].target);
      next++;
    }
    setIndex(next);
  }

  const value: Practice | null = me?.company ? {
    mode, show, steps, index, done, skip,
    advance: () => setIndex(current => current === index && !done ? index + 1 : current),
  } : null;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Comandi della guida per la ricerca */
export function useGuideControls() {
  const guide = useContext(Context);
  return {
    restart: guide?.steps.length ? () => guide.show("guide") : undefined,
    closeGuide: () => guide?.show("closed"),
  };
}

export function AriaName() {
  return <span className="whitespace-nowrap font-extrabold tracking-tight">Ar<span className="text-pink">iA</span></span>;
}

/** Testolina di AriA: si solleva quando la guida o la ricerca è aperta */
export function AriaHead({ className, active = false }: { className: string; active?: boolean }) {
  return <span aria-hidden="true" className={`block shrink-0 aspect-[1000/760] bg-contain bg-center bg-no-repeat transition-transform motion-reduce:transition-none ${
    active ? "bg-[url(/aria/testa-attiva.svg)] -translate-y-0.5" : "bg-[url(/aria/testa.svg)]"} ${className}`}/>;
}

const MOODS = {
  felice: "bg-[url(/aria/felice.webp)]",
  sorpresa: "bg-[url(/aria/sorpresa.webp)]",
};
const ACTION = "inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl px-3 text-sm font-semibold hover:bg-line";
const ACTION_MAIN = "inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl px-4 text-sm font-bold bg-brand text-white hover:bg-brand-hover";

interface AriaProps {
  onSearch: (opener: HTMLElement) => void;
}

/** La testolina: porta avanti la guida oppure, a guida chiusa o finita, apre la ricerca. */
export function AriaTrigger({ onSearch, searching, briefingOpen }: AriaProps & { searching: boolean; briefingOpen: boolean }) {
  const guide = useContext(Context);
  if (!guide) return null;
  const open = !briefingOpen && guide.mode !== "closed";
  const asks = !open || guide.done;
  const label = asks ? "Chiedi ad AriA"
    : guide.mode === "guide" ? "Chiudi la guida di AriA"
    : guide.mode === "welcome" ? "Continua con AriA" : "Inizia la guida con AriA";
  return <button type="button" className="shrink-0 inline-flex items-center gap-1.5 h-11 pl-2 pr-3 rounded-[14px] aria-glass aria-glass-rose text-[#530f36] text-lg leading-none font-extrabold tracking-tight" aria-expanded={searching || open}
    data-aria-current={open && guide.mode === "here" ? "" : undefined}
    aria-controls={open && !asks ? "aria-guide" : undefined} aria-label={label} title={label}
    aria-haspopup={asks ? "dialog" : undefined}
    onClick={e => asks
      ? onSearch(e.currentTarget)
      : guide.show(guide.mode === "welcome" ? "here" : guide.mode === "here" ? "guide" : "closed")}>
    <AriaHead className="w-8" active={searching || open}/><span>AriA</span>
  </button>;
}

/** Le istruzioni restano sopra ai controlli anche mentre si scorre la sezione. */
function Walkthrough({ guide, step, onSearch }: AriaProps & { guide: Practice; step: GuideStep }) {
  const card = useRef<HTMLElement>(null);
  const [hint, setHint] = useState("");
  useLayoutEffect(() => {
    const panel = card.current!;
    const main = panel.closest("main")!;
    let last: HTMLElement | null = null;
    let frame = 0;
    let width = main.clientWidth;
    let height = main.clientHeight;
    function locate() {
      const visible = (selector: string) => Array.from(main.querySelectorAll<HTMLElement>(selector))
        .find(node => node.getClientRects().length > 0);
      const target = visible("[data-aria-current]");
      const back = target ? undefined : visible("[data-guide-return]");
      const element = target ?? back;
      if (element === last && width === main.clientWidth && height === main.clientHeight) return;
      height = main.clientHeight;
      width = main.clientWidth;
      last?.removeAttribute("data-aria-back");
      last = element ?? null;
      back?.setAttribute("data-aria-back", "");
      setHint(back?.dataset.guideReturn ?? (element ? "" : "Questo comando non è visibile. Puoi saltare il passaggio o tornare alla vista precedente."));
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const bounds = main.getBoundingClientRect();
      const top = bounds.top + panel.offsetHeight + 24;
      const bottom = bounds.bottom - (window.innerWidth < 1024 ? 88 : 20);
      if (rect.top < top || rect.bottom > bottom) {
        main.scrollBy({
          top: rect.top - top - Math.max(0, (bottom - top - rect.height) / 2),
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
      }
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(locate);
    }
    // Alcuni controlli compaiono solo dopo il caricamento dei dati o il cambio di vista.
    const observer = new MutationObserver(schedule);
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "open", "data-aria-current"] });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      last?.removeAttribute("data-aria-back");
    };
  }, [step.target]);

  const { index, steps, advance, show } = guide;
  return <section id="aria-guide" aria-label="Guida di AriA" ref={card}
    className="sticky top-2 z-[21] rounded-[20px] border border-pink/25 bg-linear-to-r from-[#fbe3ed] to-[#fffbf6]/95 backdrop-blur-xl shadow-[0_5px_18px_#4b2d2014,inset_0_1px_1px_white] px-3 sm:px-5 py-2 sm:py-3">
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-1.5 sm:gap-x-4">
      <button className="row-span-2 sm:row-span-3 grid place-items-center size-11 sm:size-14 rounded-full hover:bg-white/50" aria-label="Chiedi ad AriA"
        onClick={e => onSearch(e.currentTarget)}><AriaHead active className="w-10 sm:w-14"/></button>
      <div role="status" aria-atomic="true" className="contents">
        <div className="col-start-2 row-start-1 self-end flex items-center gap-1.5 whitespace-nowrap text-xs font-bold text-ink-muted">
          <span><AriaName/> · {index + 1} di {steps.length}</span>
          <progress aria-hidden="true" className="max-[380px]:hidden w-16 min-w-0 h-1.5 rounded-full overflow-hidden appearance-none [&::-webkit-progress-bar]:bg-white [&::-webkit-progress-value]:bg-pink [&::-moz-progress-bar]:bg-pink" max={steps.length} value={index+1}/>
        </div>
        <h2 className="col-start-2 row-start-2 self-start font-extrabold tracking-tight text-base sm:text-lg leading-tight wrap-anywhere">{step.title}</h2>
        <p id="aria-instruction" className="col-span-full row-start-3 sm:col-start-2 sm:col-end-3 text-sm font-medium leading-snug mt-1">{hint || step.instruction}</p>
      </div>
      <button className={`col-start-3 row-start-1 row-span-2 sm:row-span-3 ${step.readOnly ? ACTION_MAIN + " max-sm:px-2" : "min-h-11 px-1 text-xs font-semibold text-ink-muted hover:underline"}`}
        onClick={step.readOnly ? advance : guide.skip}>{step.readOnly ? "Avanti" : "Salta"}</button>
      <button className="col-start-4 row-start-1 row-span-2 sm:row-span-3 grid size-10 place-items-center rounded-xl hover:bg-line" onClick={() => show("closed")} aria-label="Chiudi guida"><X size={18}/></button>
    </div>
  </section>;
}

export function AriaCard({ onSearch }: AriaProps) {
  const guide = useContext(Context);
  const done = guide?.done;
  useLayoutEffect(() => {
    if (done || guide?.mode === "here") document.querySelector("main")?.scrollTo({ top: 0 });
  }, [done, guide?.mode]);
  if (!guide || guide.mode === "closed") return null;
  const { mode, steps, index, show } = guide;
  if (mode === "guide" && steps[index]) {
    return <Walkthrough guide={guide} step={steps[index]} onSearch={onSearch}/>;
  }
  const mood = mode === "here" ? "sorpresa" : "felice";
  return <section id="aria-guide" aria-label="Guida di AriA"
    className="relative order-last col-span-full w-full grid grid-cols-[5.5rem_minmax(0,1fr)] sm:grid-cols-[8rem_minmax(0,1fr)] xl:grid-cols-[8rem_minmax(0,1fr)_auto] items-center gap-x-4 sm:gap-x-6 gap-y-3 rounded-[24px] border border-pink/20 bg-linear-to-r from-pink/15 to-surface p-4 pr-11 sm:px-6">
    <div aria-hidden="true" className={`h-28 sm:h-32 sm:max-xl:row-span-2 bg-contain bg-center bg-no-repeat ${MOODS[mood]}`}/>
    <div role="status" aria-atomic="true" className="min-w-0 max-w-prose text-sm sm:text-base font-medium leading-snug">
      {mode === "welcome" ? <>
        <p className="mb-1 text-xs font-bold text-ink-muted">La tua assistente</p>
        <p><strong className="block mb-1 text-xl sm:text-3xl font-extrabold tracking-tight">Ciao, io sono <AriaName/>.</strong> Sarò la tua spalla che ti accompagnerà lungo la guida!</p>
      </> : mode === "here" ? <>
        <h2 className="mb-1 text-xl sm:text-2xl leading-tight">Mi troverai sempre disponibile qui</h2>
        <p>Tocca la mia testolina per iniziare la guida. Quando hai finito, toccala di nuovo per cercare in tutta SegretarIA.</p>
      </> : steps.length ? <>
        <h2 className="mb-1 text-xl sm:text-2xl leading-tight">Guida completata</h2>
        <p>Tocca «Fine» per chiudere. Quando vuoi, tocca la mia testolina per cercare in SegretarIA o rifare la guida della sezione.</p>
      </> : <>
        <h2 className="mb-1 text-xl sm:text-2xl leading-tight"><AriaName/></h2>
        <p>Apri una sezione dal menu per iniziare un esercizio, oppure usa la ricerca.</p>
      </>}
    </div>
    <div className="max-sm:col-span-full flex flex-wrap items-center gap-1.5">
      {mode !== "guide" ? (
        <button className={ACTION_MAIN} data-aria-current={mode === "welcome" ? "" : undefined} onClick={() => show(mode === "welcome" ? "here" : "guide")}>
          {mode === "welcome" ? "Piacere, AriA!" : "Inizia la guida"} <ArrowRight size={17}/>
        </button>
      ) : <>
        <button className={ACTION_MAIN} data-aria-current="" onClick={() => show("closed")}>Fine</button>
        {!!steps.length && <button className={ACTION} onClick={() => show("guide")}><RotateCcw size={16}/>Riprova</button>}
      </>}
    </div>
    <button className="absolute top-1 right-1 size-10 grid place-items-center rounded-xl hover:bg-line" onClick={() => show("closed")} aria-label="Chiudi guida"><X size={19}/></button>
  </section>;
}
