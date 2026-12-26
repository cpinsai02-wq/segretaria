"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, CalendarDays, Check, ChevronDown, X } from "lucide-react";
import { useApiData } from "@/app/hooks/use-api-data";
import type { useDailyBriefing } from "@/app/hooks/use-daily-briefing";
import { addDays, ALL_DAY_LABEL, formatLongDate } from "@/app/lib/calendar-dates";
import type { CalendarEventData, ReminderData } from "@/app/types/calendar";
import { AriaName } from "./practice";

interface Props {
  briefing: ReturnType<typeof useDailyBriefing>;
  name?: string | null;
  onClose: () => void;
  compact?: boolean;
}

export function BriefingDialog(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return <dialog ref={ref} aria-label="Briefing di AriA" className="aria-briefing-dialog"
    onCancel={props.onClose} onClick={event => {
      if (event.target === event.currentTarget) props.onClose();
    }}>
    <AriaBriefing {...props} compact/>
  </dialog>;
}

export function AriaBriefing({ briefing, name, onClose, compact = false }: Props) {
  const { today, calendar, reminders } = briefing;
  const events = useApiData<CalendarEventData[]>(calendar ? `/api/calendar/events?from=${today}&to=${addDays(today,1)}` : null);
  const notes = useApiData<ReminderData[]>(reminders ? "/api/reminders" : null);
  const loading = events.loading || notes.loading;
  const appointments = (events.data ?? []).filter(e => e.date === today);
  const active = (notes.data ?? []).filter(r => r.date === today && r.status === "active");
  const entries = [
    ...appointments.map(e => ({ id:"event-"+e.id, time:e.time, title:e.title, icon:CalendarDays, detail:e.description })),
    ...active.map(r => ({ id:"note-"+r.id, time:r.time, title:r.text, icon:Bell, detail:r.priority === "high" ? "Promemoria urgente" : "Promemoria" })),
  ].sort((a,b) => (a.time === ALL_DAY_LABEL ? "" : a.time).localeCompare(b.time === ALL_DAY_LABEL ? "" : b.time));
  const [now, setNow] = useState(() => new Date().toTimeString().slice(0,5));
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toTimeString().slice(0,5)), 60_000);
    return () => clearInterval(timer);
  }, []);
  const next = entries.find(e => e.time !== ALL_DAY_LABEL && e.time >= now);
  const totals = [
    appointments.length > 0 && (appointments.length === 1 ? "un appuntamento" : appointments.length+" appuntamenti"),
    active.length > 0 && (active.length === 1 ? "un promemoria" : active.length+" promemoria"),
  ].filter(Boolean);
  const urgent = active.filter(r => r.priority === "high");
  const focus = urgent.find(r => r.text !== next?.title);
  return <section aria-label="Briefing di AriA"
    className={compact ? "relative p-4 sm:p-5" : "relative order-last w-full col-span-full rounded-[24px] border border-brand/15 bg-linear-to-br from-[#efe0d0] via-[#ebd6c3] to-[#e2c3a9] shadow-[inset_0_1px_1px_#ffffff99] p-4 sm:px-6"}>
    <button type="button" onClick={onClose} aria-label="Chiudi briefing" className="absolute top-2 right-2 grid size-10 place-items-center rounded-full hover:bg-white/40"><X size={18}/></button>
    <div className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 ${compact ? "" : "sm:gap-x-6"}`}>
      <div aria-hidden="true" className={`aria-briefing-portrait ${compact ? "w-14 h-16 sm:w-16 sm:h-20" : "w-14 h-16 sm:w-28 sm:h-32 sm:row-span-2"}`}/>
      <div className={compact ? "pr-8" : "pr-6 sm:self-end"}>
        <p className="text-[11px] font-bold text-ink">{formatLongDate(today)}</p>
        <h2 className={`font-extrabold tracking-tight leading-tight my-1 ${compact ? "text-xl sm:text-2xl" : "text-xl sm:text-2xl"}`}>Briefing con <AriaName/></h2>
      </div>
      <div aria-live="polite" className={`col-span-full text-sm leading-snug [overflow-wrap:anywhere] ${compact ? "mt-2" : "sm:col-start-2 sm:self-start"}`}>
        {loading ? <p>Controllo gli impegni di oggi…</p> : <>
          {!!totals.length && <p>Ciao{name ? " "+name : ""}! Oggi hai <strong>{totals.join(" e ")}</strong>.</p>}
          {!entries.length && !events.error && !notes.error && <p>Per oggi non ci sono impegni in programma.</p>}
          {next && <p className="mt-1">{next.icon === CalendarDays ? "Prossimo appuntamento" : "Prossimo promemoria"} alle <strong>{next.time}</strong> · {next.title}</p>}
          {focus && <p className="mt-1"><strong>Priorità alta</strong> · {focus.time} · {focus.text}</p>}
        </>}
        {events.error && <p>Agenda non disponibile. <button className="underline" onClick={events.reload}>Riprova</button></p>}
        {notes.error && <p>Promemoria non disponibili. <button className="underline" onClick={notes.reload}>Riprova</button></p>}
      </div>
    </div>
    {!loading && entries.length > 0 && <details className="group mt-3 rounded-2xl bg-white/45 border border-white/50" open={compact}>
      <summary className="flex items-center justify-between gap-2 min-h-11 px-4 text-sm font-bold list-none [&::-webkit-details-marker]:hidden">
        Impegni di oggi ({entries.length})<ChevronDown size={17} className="group-open:rotate-180"/>
      </summary>
      <ul className="px-3 pb-2 max-h-[34dvh] overflow-y-auto overscroll-contain divide-y divide-line">
        {entries.map(({id,time,title,detail,icon:Icon}) => <li key={id} className="flex items-start gap-2 py-2.5 text-sm">
          <span className="w-14 shrink-0 font-semibold tabular-nums text-xs">{time}</span>
          <Icon aria-label={Icon === CalendarDays ? "Appuntamento" : "Promemoria"} size={15} className="shrink-0 mt-0.5 text-[#ac2867]"/>
          <span className="min-w-0 [overflow-wrap:anywhere]"><strong>{title}</strong>{detail && <span className="block text-xs text-ink-muted">{detail}</span>}</span>
        </li>)}
      </ul>
    </details>}
    {!compact && <button disabled={loading} onClick={onClose} className="mt-3 ml-auto flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brand-hover disabled:opacity-60"><Check size={16}/>Ho letto</button>}
  </section>;
}
