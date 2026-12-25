"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ArrowUpRight, Search, RotateCcw } from "lucide-react";
import { useMe } from "@/app/hooks/use-me";
import { navText, visibleNavItems } from "@/app/constants/navigation";
import { apiFetch } from "@/app/lib/api-client";
import { can } from "@/lib/auth/permissions";
import { clean, matches, wordsOf, type Hit } from "@/app/lib/finder";
import { appointmentStates } from "@/app/lib/appointment-status";

// La ricerca resta in memoria solo durante il passaggio alla destinazione.
let pending: {nonce:string; words:string[]} | undefined;

function matchSpan(text:string, words:string[]) {
  if (!words.length) return;
  const lower = clean(text);
  const phrase = words.join(" ");
  for (const term of [phrase,...words]) {
    const start = lower.indexOf(term);
    if (term && start >= 0) {
      // Riporta gli indici normalizzati al testo originale, inclusi gli accenti combinati.
      let from = start, to = start + term.length;
      const original = text.trim();
      for (let i=0; i<=to && i<original.length; i++) {
        if (/[\u0300-\u036f]/.test(original[i])) {
          if (i<=from) from++;
          to++;
        }
      }
      return [from, to] as const;
    }
  }
}

function ResultText({text,words}:{text:string;words:string[]}) {
  const span = matchSpan(text,words);
  if (!span) return text;
  const [start,end] = span;
  return <>{text.slice(0,start)}<span className="aria-match">{text.slice(start,end)}</span>{text.slice(end)}</>;
}

// Misura il testo senza spezzare o sostituire i nodi gestiti da React.
function lightUp(node:HTMLElement, words:string[]) {
  const marks:HTMLElement[] = [];
  // Il contenitore con ellissi taglierebbe il bordo luminoso.
  const anchor = node.matches(".truncate") && node.parentElement ? node.parentElement : node;
  if (!node.matches("button,input")) {
    const walker = document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
    let first:Text | undefined;
    let found:Text | undefined;
    let span;
    for (let child = walker.nextNode(); child; child = walker.nextNode()) {
      const text = child as Text;
      if (!text.data.trim()) continue;
      first ??= text;
      span = matchSpan(text.data,words);
      if (span) { found = text; break; }
    }
    const text = found ?? first;
    if (text) {
      const range = document.createRange();
      const offset = text.data.length - text.data.trimStart().length;
      range.setStart(text,offset + (span?.[0] ?? 0));
      range.setEnd(text,offset + (span?.[1] ?? text.data.trim().length));
      const box = node.getBoundingClientRect();
      const origin = anchor.getBoundingClientRect();
      for (const rect of Array.from(range.getClientRects())) {
        if (!rect.width || rect.left >= box.right) continue;
        const mark = document.createElement("span");
        mark.className = "aria-word";
        mark.setAttribute("aria-hidden","true");
        Object.assign(mark.style,{
          top: (rect.top-origin.top-anchor.clientTop-1)+"px",
          left: (rect.left-origin.left-anchor.clientLeft-4)+"px",
          width: (Math.min(rect.right,box.right)-rect.left+8)+"px",
          height: (rect.height+2)+"px"
        });
        marks.push(mark);
      }
    }
  }
  const className = marks.length ? "aria-anchor" : "aria-found";
  const target = marks.length ? anchor : node;
  target.classList.add(className);
  if (marks.length) target.append(...marks);
  return () => {
    target.classList.remove(className);
    marks.forEach(mark=>mark.remove());
  };
}

export function useFinderHighlight() {
  const params = useSearchParams();
  const path = usePathname();
  const key = params.get("luce");
  const nonce = params.get("ricerca");
  useEffect(() => {
    if (!key || !nonce) return;
    let clear: (()=>void) | undefined;
    let timer:number;
    const find = () => {
      const nodes = document.querySelectorAll<HTMLElement>("main h1, [data-finder], main button, main h2[id], main #promemoria");
      for (const node of nodes) {
        const match = key === "heading" ? node.matches("main header h1") :
          node.dataset.finder === key || node.id === key ||
          (node.tagName === "BUTTON" && clean(node.getAttribute("aria-label") || node.textContent || "") === clean(key));
        if (!match) continue;
        const details = node.closest("details");
        if (details) details.open = true;
        if (!node.getClientRects().length) continue;
        const words = pending?.nonce === nonce ? pending.words : [];
        if (pending?.nonce === nonce) pending = undefined;
        node.scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
        clear = lightUp(node,words);
        timer = window.setTimeout(clear,1800);
        return true;
      }
      return false;
    };
    const observer = new MutationObserver(()=>{ if (find()) observer.disconnect(); });
    const frame = requestAnimationFrame(()=>{
      if (!find()) observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
    });
    const deadline = window.setTimeout(()=>observer.disconnect(),8000);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      clearTimeout(deadline);
      clearTimeout(timer);
      clear?.();
    };
  },[key,nonce,path]);
}

type ResponseState = {query:string; hits:Hit[]; error?:boolean};
export function Finder({close,restart}:{close:()=>void;restart?():void}) {
  const {data:me} = useMe();
  const router = useRouter();
  const current = usePathname();
  const [value,setValue] = useState("");
  const [response,setResponse] = useState<ResponseState>();
  const [retry,setRetry] = useState(0);
  const query = value.trim();
  const words = wordsOf(query);
  const scopes:Record<string,string> = {
    appuntamenti:"/agenda",appuntamento:"/agenda",agenda:"/agenda",promemoria:"/promemoria",
    chat:"/chat",messaggi:"/chat",messaggio:"/chat",clienti:"/clienti",pazienti:"/clienti",
    preventivi:"/preventivi",preventivo:"/preventivi",attivita:"/attivita",magazzino:"/magazzino"
  };
  const scope = words.length > 1 ? scopes[words[0]] : undefined;
  const lookup = scope ? words.slice(1).join(" ") : query;
  const active = words.length > 0;
  useEffect(()=>{
    if (!active) return;
    const abort = new AbortController();
    const timer = setTimeout(async()=>{
      try {
        const hits = await apiFetch<Hit[]>("/api/finder",{method:"POST",body:JSON.stringify({query:lookup}),signal:abort.signal});
        if (!abort.signal.aborted) setResponse({query,hits});
      } catch {
        if (!abort.signal.aborted) setResponse({query,hits:[],error:true});
      }
    },180);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[query,lookup,active,retry]);
  if (!me) return null;
  const studio = me.profile === "contabile" ? [] : visibleNavItems("studio",me);
  const accounting = me.profile === "staff" ? [] : visibleNavItems("contabile",me);
  const nav = current.startsWith("/contabile") ? [...accounting,...studio] : [...studio,...accounting];
  const sections = new Map<string,{path:string;label:string}>();
  const hits:Hit[] = [];
  for (const item of nav) {
    if (item.area === "contabile" && item.href === "/") continue;
    const key = item.href.replace(/^\/contabile\//,"/");
    if (sections.has(key)) continue;
    const label = navText(item.label,me.terms);
    sections.set(key,{path:item.href,label});
    if (matches(words,label,key,navText(item.title,me.terms),key==="/"?"home dashboard":"",key==="/agenda"?"calendario appuntamenti":""))
      hits.push({label,detail:"Sezione",path:item.href,target:"heading"});
  }
  function control(section:string,label:string,target=label,group="",aliases="") {
    const page = sections.get(section);
    if (!page || !active || !matches(words,label,aliases,group,page.label)) return;
    hits.push({label,target,detail:page.label+(group ? " · "+group : " · Comando"),
      path:page.path+(group ? "?gruppo="+group : "")});
  }
  for (const label of ["Giorno","Settimana","Mese",...Object.values(appointmentStates).map(s=>s.label)]) control("/agenda",label);
  if (can(me.permissions,"reminders:read")) control("/agenda","Promemoria","promemoria");
  for (const label of ["Tutte","Non lette","AI Attiva"]) control("/chat",label);
  for (const label of ["Tutte","Solo AI","Personale"]) control("/attivita",label);
  for (const [key,label] of Object.entries({all:"Tutti",pending_ai:"Bozze AI",quote_sent:"Inviati",approved:"Accettati",declined:"Rifiutati"}))
    control("/preventivi",label,key);
  control("/magazzino","Solo sotto scorta","below","","riordino");
  for (const label of ["Totale","Accettati","In attesa","Bozze AI"]) control("/contabile",label);
  for (const [section,label,permission] of [
    ["/agenda","Nuovo appuntamento","calendar:write"],["/attivita","Nuova attività","tasks:write"],
    ["/clienti","Nuovo "+me.terms.clientSingular,"clients:write"],["/preventivi","Nuovo "+me.terms.quoteSingular,"quotes:write"],
    ["/magazzino","Nuovo "+me.terms.itemSingular,"inventory:write"]
  ] as const) if (can(me.permissions,permission)) control(section,label,label,"","crea aggiungi");
  const setting = (label:string,key:string,group="Studio") => control("/impostazioni",label,"settings-"+key,group);
  setting("Settore","sector");
  setting("Terminologia","terms");
  setting("Moduli","modules");
  setting("Tipi di appuntamento","appointment-types","Agenda");
  if (can(me.permissions,"members:manage")) {
    setting("Membri e inviti","members","Team");
    setting("Ruoli e permessi","roles","Team");
  }
  if (me.modules.inventory) {
    setting("Tipi di articolo","inventory-types","Magazzino");
    if (can(me.permissions,"inventory:write")) setting("Categorie","inventory-categories","Magazzino");
  }
  const ready = response?.query === query;
  if (active && ready) for (const hit of response.hits) {
    const key = "/"+hit.path.split(/[/?]/)[1];
    if (scope && scope !== (hit.target.startsWith("rem-") ? "/promemoria" : key)) continue;
    const page = sections.get(key);
    if (!page || (hit.target.startsWith("rem-") && !can(me.permissions,"reminders:read"))) continue;
    hits.push({...hit,path:page.path+hit.path.slice(key.length),detail:[page.label,hit.detail].filter(Boolean).join(" · ")});
  }
  const rank = (hit:Hit) => clean(hit.label) === words.join(" ") ? 0 : matches(words,hit.label) ? 1 : 2;
  if (active) hits.sort((a,b)=>rank(a)-rank(b));
  function go(hit:Hit) {
    close();
    const nonce = String(Date.now());
    pending = {nonce,words:wordsOf(lookup)};
    window.setTimeout(()=>{if (pending?.nonce === nonce) pending = undefined;},10000);
    router.push(hit.path+(hit.path.includes("?")?"&":"?")+new URLSearchParams({luce:hit.target,ricerca:nonce}));
  }
  return <div className="aria-finder space-y-3">
    <div className="flex items-center gap-3"><span className="aria-head shrink-0" aria-hidden="true"/>
      <p className="text-sm font-semibold">Cosa vuoi trovare? Cerco in tutte le sezioni a cui hai accesso.</p>
    </div>
    <label className="flex gap-2 items-center rounded-xl border border-line p-3 focus-within:border-pink">
      <Search size={18} className="text-pink"/>
      <input data-autofocus type="search" maxLength={120} value={value} onChange={e=>setValue(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter" && active && hits.length && !e.nativeEvent.isComposing) go(hits[0]);}}
        aria-label="Cerca in SegretarIA" placeholder="Nome, messaggio, pulsante…" className="min-w-0 flex-1 outline-none text-base bg-transparent"/>
    </label>
    <div role="status" className="text-xs font-semibold text-ink-muted">
      {!active ? "Vai a una sezione" : !ready ? "Cerco…" : response.error ?
        <button onClick={()=>{setResponse(undefined);setRetry(n=>n+1);}}>Dati non disponibili. Riprova</button> :
        hits.length ? hits.length+(hits.length===1?" risultato":" risultati") : "Non ho trovato nulla. Prova con un nome o una parola più breve."}
    </div>
    <div key={query} className="aria-results overflow-y-auto max-h-[42dvh] divide-y divide-line">
      {hits.map(hit=><button type="button" key={hit.path+"#"+hit.target} onClick={()=>go(hit)}
        className="w-full flex items-center text-left gap-2 px-3 py-2.5 rounded-xl hover:bg-surface-muted focus-visible:bg-surface-muted">
        <span className="min-w-0 flex-1"><strong className="block truncate text-sm"><ResultText text={hit.label} words={words}/></strong>
          <span className="block text-xs text-ink-muted truncate"><ResultText text={hit.detail} words={words}/></span></span>
        <ArrowUpRight size={16} className="text-pink"/>
      </button>)}
    </div>
    {restart && <button className="flex items-center gap-2 text-xs font-semibold py-2" onClick={restart}><RotateCcw size={15}/>Rifai la guida di questa sezione</button>}
  </div>;
}
