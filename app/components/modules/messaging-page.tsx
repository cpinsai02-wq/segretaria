"use client";

import { usePractice } from "../layout/practice";

import { useSearchParams } from "next/navigation";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Search, Send, Check, X, Sparkles, ChevronDown, ArrowLeft, LoaderCircle } from "lucide-react";
import { apiFetch } from "@/app/lib/api-client";
import { useApiData } from "@/app/hooks/use-api-data";
import { useTerms } from "@/app/hooks/use-terms";
import { refreshBadges } from "@/app/hooks/use-sidebar-badges";
import { Skeleton, SkeletonRows, ErrorState } from "@/app/components/ui/async-state";
import type { ChatListItem, Message } from "@/app/types/messaging";
import type { CreateMessageInput } from "@/app/types/api";

type ChatTab = "Tutte" | "Non lette" | "AI Attiva";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Operazione non riuscita. Riprova.";
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function MessagingPage() {
  const practice = usePractice();
  const params = useSearchParams();
  const chatsHook = useApiData<ChatListItem[]>("/api/conversations");
  const chats = chatsHook.data ?? [];
  const { mutate: mutateChats } = chatsHook;
  const terms = useTerms();

  const [tab, setTab] = useState<ChatTab>(params.get("filtro") === "non-letti" ? "Non lette" : "Tutte");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(params.get("id"));
  const [mobileChatOpen, setMobileChatOpen] = useState(params.has("id"));
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftText, setDraftText] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const messagesHook = useApiData<Message[]>(
    selectedId ? `/api/conversations/${encodeURIComponent(selectedId)}/messages` : null
  );
  const messages = messagesHook.data ?? [];
  const { mutate: mutateMessages } = messagesHook;

  const selectedChat = chats.find(c => c.id === selectedId) ?? null;
  const pendingDraft = messages.find(m => m.from === "ai-draft") ?? null;

  const query = search.trim().toLowerCase();
  const filteredChats = chats.filter(c => {
    const byTab = tab === "Non lette" ? c.unread > 0 : tab === "AI Attiva" ? c.ai : true;
    const bySearch = !query || c.name.toLowerCase().includes(query);
    return byTab && bySearch;
  });

  const firstUnread = filteredChats.find(c => c.unread > 0);

  function selectChat(chat: ChatListItem) {
    if (chat.id !== selectedId) {
      setReplyText("");
      setDraftOpen(false);
      setDraftText(null);
    }
    setSelectedId(chat.id);
    setActionError(null);
    setMobileChatOpen(true);
  }

  // Stessa lettura sia dalla lista che da un link diretto della dashboard.
  const reading = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedChat?.unread || reading.current === selectedChat.id) return;
    const id = selectedChat.id;
    reading.current = id;
    apiFetch<null>(`/api/conversations/${encodeURIComponent(id)}/read`, { method: "POST" })
      .then(() => mutateChats(list => (list ?? []).map(c => c.id === id ? { ...c, unread: 0 } : c)))
      .catch(() => { reading.current = null; })
      .finally(refreshBadges);
  }, [selectedChat, mutateChats]);

  async function sendMessage(text: string, draftId?: string) {
    if (!selectedId) return;
    const body: CreateMessageInput = { from: "user", text };
    setSending(true);
    setActionError(null);
    try {
      const created = await apiFetch<Message>(`/api/conversations/${encodeURIComponent(selectedId)}/messages`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      mutateMessages(list => [...(list ?? []).filter(m => m.id !== draftId), created]);
      mutateChats(list =>
        (list ?? []).map(c => (c.id === selectedId ? { ...c, snippet: created.text, time: created.time } : c))
      );
      refreshBadges();
      setDraftText(null);
      if (!draftId) setReplyText("");
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  function approveDraft() {
    if (!pendingDraft) return;
    const text = (draftText ?? pendingDraft.text).trim();
    if (!text) return;
    void sendMessage(text, pendingDraft.id);
  }

  // Nessun endpoint per scartare la bozza: rimossa solo dalla vista corrente
  function discardDraft() {
    if (!pendingDraft) return;
    mutateMessages(list => (list ?? []).filter(m => m.id !== pendingDraft.id));
    setDraftText(null);
  }

  function handleReplySubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || sending) return;
    void sendMessage(text);
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)] gap-4 h-[calc(100dvh-216px)] lg:h-[calc(100dvh-165px)] min-h-[420px]">
      {/* Chat list */}
      <div className={`bg-surface rounded-2xl overflow-hidden flex flex-col border border-line ${
        mobileChatOpen ? "hidden md:flex" : "flex"
      }`}>
        <div className="px-4 py-4 border-b border-line">
          <h2 className="text-sm font-semibold text-ink">Conversazioni</h2>

          <div {...practice.search} className="mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm bg-surface-muted border border-line focus-within:border-accent transition-colors">
            <Search size={13} className="text-ink-muted flex-shrink-0" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Cerca conversazioni"
              className="min-w-0 bg-transparent outline-none flex-1 text-xs text-ink placeholder-ink-muted"
              placeholder={`Cerca ${terms.clientSingular.toLowerCase()}…`}
            />
          </div>
        </div>

        <div className="flex gap-1.5 px-4 pt-3 pb-2">
          {(["Tutte", "Non lette", "AI Attiva"] as const).map(t => (
            <button
              key={t}
              aria-pressed={tab === t}
              {...practice.click(t)}
              onClick={() => setTab(t)}
              className={`flex-1 px-1 min-h-10 rounded-xl text-xs font-semibold transition-colors
                ${tab === t
                  ? "bg-accent text-accent-ink"
                  : "bg-surface-muted text-ink-muted border border-line hover:bg-line"
                }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-line">
          {chatsHook.loading ? (
            <div className="p-4">
              <SkeletonRows rows={5} className="h-14" />
            </div>
          ) : chatsHook.error ? (
            <div className="p-4">
              <ErrorState message="Impossibile caricare le chat." onRetry={chatsHook.reload} />
            </div>
          ) : filteredChats.length === 0 ? (
            <p className="px-4 py-6 text-xs text-center text-ink-muted">{tab === "Non lette" && !query ? "Nessun messaggio da leggere." : "Nessuna conversazione trovata."}
              {(tab !== "Tutte" || query) && <button className="block mx-auto mt-3 underline font-semibold py-2" onClick={() => {setTab("Tutte");setSearch("");practice.complete("Tutte");practice.complete("clear");}}>Mostra tutte</button>}</p>
          ) : (
            filteredChats.map(chat => {
              const active = chat.id === selectedId;
              return (
                <button
                  key={chat.id}
                  onClick={() => selectChat(chat)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors
                    ${active ? "bg-surface-muted border-l-4 border-l-pink" : "hover:bg-surface-muted"}`}
                >
                  <div
                    className="w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold text-white [background-color:var(--avatar-color)]"
                    style={{ ["--avatar-color" as string]: chat.color }}
                  >
                    {chat.initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-sm font-semibold text-ink truncate">{chat.name}</span>
                      {chat.ai && (
                        <span className="flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-pink text-white flex-shrink-0">
                          <Bot size={8} /> AI
                        </span>
                      )}
                    </div>
                    <p className="text-xs truncate text-ink-muted">{chat.snippet}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <span className="text-[11px] text-ink-muted">{chat.time}</span>
                    {chat.unread > 0 && (
                      <span className="w-5 h-5 rounded-full text-accent-ink text-[10px] font-bold flex items-center justify-center bg-accent">
                        {chat.unread}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Conversation */}
      <div className={`overflow-hidden min-w-0 flex-col border border-line ${selectedChat
        ? "isolate rounded-[22px] bg-[radial-gradient(ellipse_at_100%_100%,#fbe1ed,transparent_50%),linear-gradient(145deg,#f8eddf,#fcfaf5_48%,#faf4ed)] shadow-[inset_0_1px_1px_#fffe,0_5px_18px_#4b2d2008]"
        : "rounded-2xl bg-surface"} ${
        !mobileChatOpen ? "hidden md:flex" : "flex"
      }`}>
        {selectedChat ? (
          <>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3 pl-2 pr-3 md:px-4 py-2.5 bg-white/50 backdrop-blur-xl shadow-[inset_0_1px_0_#fffd,0_1px_0_#4b2d2012]">
              {/* Back button on mobile */}
              <button
                onClick={() => setMobileChatOpen(false)}
                className="md:hidden grid place-items-center size-10 shrink-0 rounded-[13px] border border-line bg-white/60 shadow-[inset_0_1px_0_white,0_2px_4px_#4b2d2008] hover:bg-white"
                data-guide-return="Usa la freccia per tornare alle conversazioni." aria-label="Torna alle chat"
              >
                <ArrowLeft size={18} />
              </button>

              <div
                className="size-9 rounded-full shadow-[inset_0_2px_3px_#ffffff59,0_0_0_2px_#fffd] flex-shrink-0 flex items-center justify-center text-xs font-bold text-white [background-color:var(--avatar-color)]"
                style={{ ["--avatar-color" as string]: selectedChat.color }}
              >
                {selectedChat.initials}
              </div>
              <div className="flex-1 min-w-0">
                <p data-finder="record" className="text-sm font-bold text-ink truncate">{selectedChat.name}</p>
                <p className="text-[11px] text-ink-muted">WhatsApp</p>
              </div>
              {selectedChat.ai && (
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/15" />
                  AI attivo
                </span>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 sm:py-5 space-y-3">
              {messagesHook.loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-2/3" />
                  <Skeleton className="h-12 w-1/2 ml-auto" />
                  <Skeleton className="h-12 w-3/5" />
                </div>
              ) : messagesHook.error ? (
                <ErrorState message="Impossibile caricare i messaggi." onRetry={messagesHook.reload} />
              ) : (
                messages.filter(m => m.from !== "ai-draft").map(m => (
                  <div key={m.id} className={`flex ${m.from === "user" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[91%] sm:max-w-[80%] lg:max-w-[72%] [overflow-wrap:anywhere] rounded-[18px] px-3.5 py-2.5 text-sm leading-relaxed shadow-[inset_0_1px_0_#ffffff80,0_2px_6px_#4b2d200a]
                        ${m.from === "user" ? "rounded-br-md bg-[#bc306f] text-white" : "rounded-bl-md bg-white/80 ring-1 ring-ink/5 text-ink"}`}
                    >
                      <p className="flow-root">
                        <span data-finder={"msg-" + m.id} className="whitespace-pre-wrap">{m.text}</span>
                        <span className={`float-right ml-3 mt-1.5 text-[10px] tabular-nums ${m.from === "user" ? "text-white/90" : "text-ink-muted"}`}>
                          {m.time}
                        </span>
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {actionError && (
              <div className="mx-5 mb-2">
                <ErrorState message={actionError} />
              </div>
            )}

            {/* AI draft preview — waits for user approval before sending */}
            {pendingDraft && (
              <div className="mx-2.5 sm:mx-4 mb-2 rounded-[18px] bg-white/50 ring-1 ring-ink/10 shadow-[inset_0_1px_0_#fffe] backdrop-blur-xl shrink-0">
                <button aria-expanded={draftOpen} className="flex w-full items-center gap-2 min-h-11 px-3.5 rounded-[18px] font-semibold text-xs md:hidden hover:bg-white/40" onClick={() => setDraftOpen(!draftOpen)}>
                  <Sparkles size={16} className="text-pink"/> Bozza AI
                  <span className="ml-auto text-ink-muted">{draftOpen ? "Riduci" : "Rivedi"}</span>
                  <ChevronDown size={16} className={draftOpen ? "rotate-180" : ""} />
                </button>
                <div className={`px-3 pb-3 md:pt-3 ${draftOpen ? "block" : "hidden md:block"}`}>
                <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                  <span className="hidden md:flex items-center gap-2 font-semibold text-ink"><Sparkles size={16} className="text-pink"/>Bozza AI</span>
                  Controlla il testo prima di inviare
                </p>
                <textarea
                  aria-label="Bozza AI modificabile"
                  value={draftText ?? pendingDraft.text}
                  onChange={e => setDraftText(e.target.value)}
                  rows={3}
                  className="block w-full rounded-xl ring-1 ring-ink/10 bg-white/70 px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-pink resize-none"
                />
                <div className="flex flex-wrap items-center justify-end gap-2 mt-2">
                  <button
                    onClick={discardDraft}
                    disabled={sending}
                    className="flex items-center gap-1 px-3 min-h-11 rounded-[13px] text-xs font-semibold text-ink-muted bg-white/60 border border-line hover:bg-white transition-colors disabled:opacity-60"
                  >
                    <X size={13} /> Scarta
                  </button>
                  <button
                    onClick={approveDraft}
                    disabled={sending || !(draftText ?? pendingDraft.text).trim()}
                    className="flex items-center gap-1 px-3 min-h-11 rounded-[13px] text-xs font-semibold text-white bg-[#bc306f] hover:brightness-95 transition-colors disabled:opacity-60"
                  >
                    {sending ? <LoaderCircle size={13} className="animate-spin" /> : <Check size={13} />} Approva e invia
                  </button>
                </div>
                </div>
              </div>
            )}

            {/* Manual reply */}
            <form onSubmit={handleReplySubmit} className={`${pendingDraft && draftOpen ? "hidden md:flex" : "flex"} items-center gap-1 mx-2.5 sm:mx-4 mb-2.5 sm:mb-4 p-1 rounded-[20px] border border-line bg-white/70 backdrop-blur-xl shadow-[inset_0_1px_1px_white,0_3px_10px_#4b2d200a] focus-within:ring-2 focus-within:ring-pink/50 shrink-0`}>
              <input
                type="text"
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                placeholder="Scrivi un messaggio…"
                aria-label="Scrivi un messaggio"
                className="flex-1 min-w-0 pl-3 py-2 text-sm text-ink bg-transparent placeholder:text-ink/65 outline-none"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                aria-label="Invia"
                className="size-11 grid place-items-center rounded-[15px] text-white enabled:bg-pink shadow-[inset_0_2px_3px_#ffffff50,0_2px_4px_#e04a9520] enabled:hover:brightness-95 shrink-0 disabled:bg-pink/15 disabled:text-[#ae2866] disabled:shadow-none"
              >
                {sending ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={18} />}
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col gap-3 items-center justify-center text-sm text-ink-muted text-center p-5">
            <h2 className="text-lg font-bold text-ink">{firstUnread ? "Da leggere" : "Conversazioni"}</h2>
            {firstUnread ? <button className="rounded-xl bg-accent px-4 py-3 text-white" onClick={() => selectChat(firstUnread)}>
              Apri la chat con {firstUnread.name}
            </button> : <p>Seleziona una conversazione per vedere i messaggi.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
