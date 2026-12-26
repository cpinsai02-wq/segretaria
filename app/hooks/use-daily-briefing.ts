"use client";

import { useSyncExternalStore } from "react";
import { toISODate } from "@/app/lib/calendar-dates";
import type { MeResponse } from "@/app/types/api";
import { can } from "@/lib/auth/permissions";

const changed = "segretaria:briefing-read";
const fallback = new Map<string, string>();

function subscribeDay(update: () => void) {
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

function subscribeRead(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener("storage", update);
  };
}

// Salviamo solo la data di lettura, separata per studio e utente.
export function useDailyBriefing(me: MeResponse | null) {
  const key = me?.company ? `segretaria.briefing.${me.company.id}.${me.user.id}` : "";
  const calendar = can(me?.permissions, "calendar:read");
  const reminders = can(me?.permissions, "reminders:read");
  const today = useSyncExternalStore(subscribeDay, () => toISODate(new Date()), () => "");
  const read = useSyncExternalStore(subscribeRead, () => {
    if (!key) return "";
    if (fallback.has(key)) return fallback.get(key)!;
    try { return localStorage.getItem(key) ?? ""; }
    catch { return ""; }
  }, () => "");
  const available = !!key && !!today && (calendar || reminders);
  function markRead() {
    if (!available) return;
    try { localStorage.setItem(key, today); fallback.delete(key); }
    catch { fallback.set(key, today); }
    window.dispatchEvent(new Event(changed));
  }
  return { today, available, unread: available && read !== today, markRead, calendar, reminders, key };
}
