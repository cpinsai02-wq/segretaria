"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, formatLongDate, parseISODate, startOfWeek } from "@/app/lib/calendar-dates";
import { usePractice } from "../layout/practice";
import { DAYS_OF_WEEK } from "@/app/constants/calendar";

interface DayStripProps {
  today: string;
  date: string;
  datesWithEvents: Set<string>;
  unread: boolean;
  onSelect: (date: string) => void;
}

export function DayStrip({ date, today, datesWithEvents, unread, onSelect }: DayStripProps) {
  const practice = usePractice();
  const rail = useRef<HTMLDivElement>(null);
  const monday = startOfWeek(date);
  // Due settimane di margine per lato. Spostiamo la finestra solo al cambio di settimana.
  const days = useMemo(() => Array.from({ length: 35 }, (_, i) => {
    const iso = addDays(monday, i - 14);
    return { iso, label: formatLongDate(iso), weekday: DAYS_OF_WEEK[i % 7], number: parseISODate(iso).getDate() };
  }), [monday]);
  const index = days.findIndex(day => day.iso === date);
  const previous = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = rail.current!;
    const item = el.children[index] as HTMLElement;
    function center(animate: boolean) {
      const left = item.offsetLeft + (item.offsetWidth - el.clientWidth) / 2;
      el.scrollTo({ left, behavior: animate ? "smooth" : "instant" });
    }
    center(previous.current === monday && !matchMedia("(prefers-reduced-motion: reduce)").matches);
    previous.current = monday;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === el.clientWidth) return;
      width = el.clientWidth;
      center(false);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [monday, index]);

  useLayoutEffect(() => {
    const el = rail.current!;
    let timer: ReturnType<typeof setTimeout>;
    function settle() {
      const step = el.children[0].getBoundingClientRect().width;
      if (!step) return;
      const nearest = Math.round((el.scrollLeft + el.clientWidth / 2) / step - 0.5);
      if (days[nearest] && nearest !== index) onSelect(days[nearest].iso);
    }
    function scrolling() {
      clearTimeout(timer);
      timer = setTimeout(settle, 140);
    }
    el.addEventListener("scroll", scrolling);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("scroll", scrolling);
    };
  }, [days, index, onSelect]);

  const arrow = "grid place-items-center shrink-0 w-7 h-12 rounded-xl hover:bg-ink/5";
  return <div className="@container border-b border-line pb-2">
    <div {...practice.mark("days")} className="flex items-center -mx-1">
      <button className={arrow} aria-label="Settimana precedente" onClick={() => onSelect(addDays(date,-7))}><ChevronLeft size={17}/></button>
      <div ref={rail} role="group" aria-label="Giorni dell’agenda"
        className="relative min-w-0 flex flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain py-3 [scrollbar-width:none] [overflow-anchor:none] [mask-image:linear-gradient(to_right,transparent,black_10px,black_calc(100%-10px),transparent)] [&::-webkit-scrollbar]:hidden">
        {days.map((day,i) => {
          const selected = i === index;
          const isToday = day.iso === today;
          const booked = datesWithEvents.has(day.iso);
          return <button key={day.iso} aria-label={day.label + (isToday ? ", oggi" : "") + (booked ? ", con appuntamenti" : "") + (isToday && unread ? ", briefing da leggere" : "")}
            aria-pressed={selected} aria-current={isToday ? "date" : undefined} tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(day.iso)}
            onKeyDown={e => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const next = i + (e.key === "ArrowRight" ? 1 : -1);
              (rail.current?.children[next] as HTMLElement | undefined)?.focus({ preventScroll:true });
              onSelect(days[next].iso);
            }}
            className="flex justify-center shrink-0 basis-1/5 @[405px]:basis-[calc(100%/7)] snap-center rounded-2xl focus-visible:-outline-offset-2">
            <span className={`relative grid justify-items-center w-[94%] max-w-16 rounded-[16px] py-2 transition-colors ${selected
              ? "bg-pink text-white shadow-[inset_0_2px_3px_#ffffff40,0_3px_9px_#e04a9533]"
              : isToday ? "ring-1 ring-inset ring-pink/60 bg-pink/5" : "hover:bg-ink/5"}`}>
              {isToday && unread && <span className="absolute -top-0.5 right-0 size-2.5 rounded-full bg-pink ring-2 ring-surface"/>}
              <span className="text-[11px] sm:text-xs font-medium">{day.weekday}</span>
              <span className="text-xl font-bold leading-tight tabular-nums">{day.number}</span>
              <span className="mt-1 h-2 flex items-center gap-1">
                {isToday && <span className="text-[9px] font-semibold">Oggi</span>}
                {booked && <span className={`size-1 rounded-full ${selected ? "bg-white" : "bg-pink"}`}/>}
              </span>
            </span>
          </button>;
        })}
      </div>
      <button className={arrow} aria-label="Settimana successiva" onClick={() => onSelect(addDays(date,7))}><ChevronRight size={17}/></button>
    </div>
    <div className="flex items-center justify-between min-h-9 gap-2 px-1">
      <span aria-live="polite" className="text-xs font-semibold text-ink-muted">{days[index].label}</span>
      {date !== today && <button {...practice.mark("today")} className="rounded-xl bg-white border border-line px-3 min-h-9 text-xs font-bold hover:border-pink" onClick={() => onSelect(today)}>OGGI</button>}
    </div>
  </div>;
}
