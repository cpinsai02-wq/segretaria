"use client";

import { usePractice } from "../layout/practice";

import { usePathname, useSearchParams } from "next/navigation";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Search, Calendar, ChevronRight, ChevronDown, Shield, ArrowLeft, Plus,
  SlidersHorizontal, LoaderCircle, X,
} from "lucide-react";
import { PatientQuotes } from "./quote-document";
import { apiFetch } from "@/app/lib/api-client";
import { useApiData } from "@/app/hooks/use-api-data";
import { refreshBadges } from "@/app/hooks/use-sidebar-badges";
import { useMe } from "@/app/hooks/use-me";
import { useTerms } from "@/app/hooks/use-terms";
import { can } from "@/lib/auth/permissions";
import { Skeleton, SkeletonRows, ErrorState } from "@/app/components/ui/async-state";
import { SECTOR_OPTIONS } from "@/app/constants/sectors";
import ClientAttributesForm from "@/app/components/modules/client-attributes-form";
import ClientAssetsSection from "@/app/components/modules/client-assets-section";
import type { ClientAttributes, ClientResponse, CreateClientInput, Sector } from "@/app/types/api";

interface ClientForm {
  name: string;
  /** "" = non indicato */
  gender: "" | "F" | "M";
  dateOfBirth: string; // YYYY-MM-DD dal input date, "" = non indicata
  phone: string;
  email: string;
  address: string;
  fiscalCode: string;
  clientType: Sector;
  attributes: ClientAttributes;
}

const EMPTY_FORM: ClientForm = {
  name: "",
  gender: "",
  dateOfBirth: "",
  phone: "",
  email: "",
  address: "",
  fiscalCode: "",
  clientType: "generico",
  attributes: {},
};

const INPUT_CLASS =
  "w-full rounded-xl px-3 py-2 text-sm bg-surface border border-line-strong outline-none focus:border-accent focus:ring-1 focus:ring-accent";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Operazione non riuscita. Riprova.";
}

/** "1995-06-14" → "14 giugno 1995" (formato usato nelle schede) */
function formatBirthDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

/** Campi obbligatori per il tipo Client; quelli clinici partono vuoti e si completano in seguito */
function buildNewClient(f: ClientForm): CreateClientInput {
  return {
    name: f.name.trim(),
    gender: f.gender || null,
    avatar: "",
    dateOfBirth: f.dateOfBirth ? formatBirthDate(f.dateOfBirth) : null,
    phone: f.phone.trim(),
    email: f.email.trim(),
    address: f.address.trim(),
    fiscalCode: f.fiscalCode.trim().toUpperCase(),
    clientType: f.clientType,
    attributes: f.attributes,
    recommendation: "",
    insurance: { provider: "Privato", policyNumber: "", type: "Nessuna", expiration: "" },
    previousVisit: { date: "", doctor: "", summary: "Nessuna visita precedente", details: "" },
    treatments: [],
  };
}

/** Foto del cliente oppure iniziali se la foto manca */
function ClientAvatar({ client, className }: { client: Pick<ClientResponse, "name" | "avatar" | "initials">; className: string }) {
  return (
    <span className={`relative rounded-full overflow-hidden flex-shrink-0 bg-surface-muted flex items-center justify-center ${className}`}>
      {client.avatar ? (
        <Image src={client.avatar} alt={client.name} fill unoptimized className="object-cover" sizes="48px" />
      ) : (
        <span className="text-[11px] font-bold text-ink-muted">{client.initials}</span>
      )}
    </span>
  );
}

interface ClientAttributesCardProps {
  client: ClientResponse;
  canWrite: boolean;
  canWriteSensitive: boolean;
  onSaved: (client: ClientResponse) => void;
}

/** Campi del settore: modificabili con clients:write (i sensibili con sensitive:write), in sola lettura per gli altri. */
function ClientAttributesCard({ client, canWrite, canWriteSensitive, onSaved }: ClientAttributesCardProps) {
  const [draft, setDraft] = useState<ClientAttributes | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await apiFetch<ClientResponse>(`/api/clients/${encodeURIComponent(client.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ attributes: draft }),
      });
      onSaved(updated);
      setDraft(null);
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="patient-attributes">
      <div className="flex justify-end">
        {canWrite && draft === null && (
          <button
            onClick={() => setDraft({ ...client.attributes })}
            className="estimate-action mb-2"
          >
            Modifica
          </button>
        )}
      </div>

      <ClientAttributesForm
        clientType={client.clientType}
        values={draft ?? client.attributes}
        onChange={(key, value) => setDraft(d => ({ ...(d ?? client.attributes), [key]: value }))}
        readOnly={draft === null}
        canEditSensitive={canWriteSensitive}
      />

      {draft && (
        <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-line">
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setSaveError(null);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-ink bg-surface-muted border border-line-strong hover:bg-line"
          >
            Annulla
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover disabled:opacity-60"
          >
            {saving && <LoaderCircle size={12} className="animate-spin" />}
            Salva campi
          </button>
        </div>
      )}
      {saveError && <p role="alert" className="mt-2 text-xs font-semibold text-red-800">{saveError}</p>}
    </div>
  );
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function ClientsPage() {
  const practice = usePractice();
  const params = useSearchParams();
  const pathname = usePathname();
  const clientsHook = useApiData<ClientResponse[]>("/api/clients");
  const clients = clientsHook.data ?? [];
  const { data: me } = useMe();
  const terms = useTerms();
  // Le API omettono i dati sensibili senza sensitive:read: le sezioni sensibili restano nascoste
  const canWrite = can(me?.permissions, "clients:write");
  const canSensitive = can(me?.permissions, "sensitive:read");
  const canWriteSensitive = can(me?.permissions, "sensitive:write");
  const hasAssets = me?.modules.assets === true;

  const [selectedClientId, setSelectedClientId] = useState<string | null>(params.get("id"));
  const [viewMode, setViewMode] = useState<"detail" | "list">(params.get("id") ? "detail" : "list");
  const [searchQuery, setSearchQuery] = useState("");

  const [showNewModal, setShowNewModal] = useState(params.has("nuovo"));
  const emptyForm: ClientForm = { ...EMPTY_FORM, clientType: me?.company?.sector ?? EMPTY_FORM.clientType };
  const [form, setForm] = useState<ClientForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Dettaglio completo dal server; nel frattempo si usa la riga della lista
  const detailHook = useApiData<ClientResponse>(
    viewMode === "detail" && selectedClientId ? `/api/clients/${encodeURIComponent(selectedClientId)}` : null
  );
  const listItem = clients.find(c => c.id === selectedClientId) ?? null;
  const currentClient: ClientResponse | null =
    detailHook.data && detailHook.data.id === selectedClientId ? detailHook.data : listItem;

  const query = searchQuery.trim().toLowerCase();
  const filteredClients = clients.filter(
    c =>
      c.name.toLowerCase().includes(query) ||
      c.id.toLowerCase().includes(query) ||
      c.phone.includes(searchQuery.trim()) ||
      c.email.toLowerCase().includes(query) ||
      c.fiscalCode.toLowerCase().includes(query)
  );

  function openDetail(id: string) {
    document.querySelector("main")?.scrollTo({top: 0});
    setSelectedClientId(id);
    setViewMode("detail");
  }

  function openCreate() {
    setForm(emptyForm);
    setFormError(null);
    setShowNewModal(true);
  }

  function handleClientSaved(updated: ClientResponse) {
    clientsHook.mutate(list => (list ?? []).map(c => (c.id === updated.id ? updated : c)));
    detailHook.mutate(() => updated);
  }

  async function submitClient(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError("Inserisci nome e cognome.");
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      const created = await apiFetch<ClientResponse>("/api/clients", {
        method: "POST",
        body: JSON.stringify(buildNewClient(form)),
      });
      clientsHook.mutate(list => [...(list ?? []), created]);
      refreshBadges();
      setShowNewModal(false);
      openDetail(created.id);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const newClientModal = canWrite && showNewModal && (
    <div className="fixed inset-0 z-50 bg-sidebar/40 flex items-center justify-center p-4">
      <form role="dialog" aria-modal="true" aria-label={terms.clientSingular} onSubmit={submitClient} className="patient-form bg-surface rounded-2xl border border-line w-full max-w-md p-5 space-y-3.5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-line">
          <p className="text-sm font-bold text-ink">Nuovo {terms.clientSingular}</p>
          <button type="button" onClick={() => setShowNewModal(false)} className="p-1 rounded-lg text-ink-muted hover:bg-surface-muted" aria-label="Chiudi">
            <X size={15} />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="c-name" className="block text-xs font-bold text-ink mb-1">Nome e cognome</label>
            <input
              id="c-name"
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="c-dob" className="block text-xs font-bold text-ink mb-1">Data di nascita</label>
            <input
              id="c-dob"
              type="date"
              value={form.dateOfBirth}
              onChange={e => setForm({ ...form, dateOfBirth: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="c-gender" className="block text-xs font-bold text-ink mb-1">Sesso</label>
            <select
              id="c-gender"
              value={form.gender}
              onChange={e => setForm({ ...form, gender: e.target.value as "" | "F" | "M" })}
              className={INPUT_CLASS}
            >
              <option value="">Non indicato</option>
              <option value="F">Femmina</option>
              <option value="M">Maschio</option>
            </select>
          </div>
          <div>
            <label htmlFor="c-phone" className="block text-xs font-bold text-ink mb-1">Telefono</label>
            <input
              id="c-phone"
              type="tel"
              value={form.phone}
              onChange={e => setForm({ ...form, phone: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="c-email" className="block text-xs font-bold text-ink mb-1">Email</label>
            <input
              id="c-email"
              type="email"
              value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="c-address" className="block text-xs font-bold text-ink mb-1">Indirizzo</label>
            <input
              id="c-address"
              value={form.address}
              onChange={e => setForm({ ...form, address: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="c-cf" className="block text-xs font-bold text-ink mb-1">Codice fiscale</label>
            <input
              id="c-cf"
              value={form.fiscalCode}
              onChange={e => setForm({ ...form, fiscalCode: e.target.value })}
              className={`${INPUT_CLASS} uppercase`}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="c-type" className="block text-xs font-bold text-ink mb-1">Tipo cliente</label>
            <select
              id="c-type"
              value={form.clientType}
              onChange={e => setForm({ ...form, clientType: e.target.value as Sector, attributes: {} })}
              className={INPUT_CLASS}
            >
              {SECTOR_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <ClientAttributesForm
              clientType={form.clientType}
              values={form.attributes}
              onChange={(key, value) => setForm(f => ({ ...f, attributes: { ...f.attributes, [key]: value } }))}
              canEditSensitive={canWriteSensitive}
            />
          </div>
        </div>
        {formError && <p className="text-xs font-semibold text-red-800">{formError}</p>}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line">
          <button
            type="button"
            onClick={() => setShowNewModal(false)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-ink bg-surface-muted border border-line-strong hover:bg-line"
          >
            Annulla
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-accent-ink bg-accent hover:bg-accent-hover shadow-sm disabled:opacity-60"
          >
            {submitting && <LoaderCircle size={12} className="animate-spin" />}
            Salva {terms.clientSingular}
          </button>
        </div>
      </form>
    </div>
  );

  // ── Stato iniziale: caricamento / errore / elenco vuoto ──
  if (viewMode === "list" && clientsHook.loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <div className="bg-surface rounded-2xl border border-line p-4">
          <SkeletonRows rows={5} className="h-12" />
        </div>
      </div>
    );
  }


  const base = pathname.startsWith("/contabile") ? "/contabile" : "";
  const history = currentClient?.treatments ?? [];
  const cover = currentClient?.insurance;
  const hasCover = cover && (cover.policyNumber || cover.provider || cover.type);
  return (
    <div className="patient-directory">
      {clientsHook.error && <ErrorState message={clientsHook.error} onRetry={clientsHook.reload} />}
      {viewMode === "list" ? (
        <section className="directory-panel">
          <div className="directory-toolbar">
            <label className="directory-search">
              <Search size={17} aria-hidden="true"/>
              <input type="search" value={searchQuery} aria-label={"Cerca "+terms.clientPlural.toLowerCase()}
                onChange={e=>{
                  const value = e.target.value;
                  setSearchQuery(value);
                  if (value.trim().length >= 2) practice(1);
                  if (!value) practice(2);
                }} placeholder="Nome, codice, telefono o email"/>
            </label>
            <span aria-live="polite">{filteredClients.length} {query ? "di "+clients.length : clients.length === 1 ? terms.clientSingular.toLowerCase() : terms.clientPlural.toLowerCase()}</span>
            {canWrite && <button className="estimate-action bg-accent" onClick={openCreate}>
              <Plus size={16}/> Nuovo {terms.clientSingular.toLowerCase()}
            </button>}
          </div>
          {filteredClients.length ? <>
            <div className="directory-labels" aria-hidden="true">
              <span>{terms.clientSingular}</span><span>Contatti</span><span>Data di nascita</span><span>Convenzione</span>
            </div>
            <ul>{filteredClients.map(c=><li key={c.id}>
              <button className="directory-entry" onClick={()=>openDetail(c.id)}>
                <span className="directory-name">
                  <ClientAvatar client={c} className="size-10 border border-line"/>
                  <span><strong>{c.name}</strong><small>{c.id}</small></span>
                </span>
                <span className="directory-contact">{c.phone || "—"}<small>{c.email}</small></span>
                <span className="directory-birth">{c.dateOfBirth || "—"}</span>
                <span className="directory-insurance">{c.insurance?.provider || "—"}</span>
                <ChevronRight className="directory-chevron" size={18} aria-hidden="true"/>
              </button>
            </li>)}</ul>
          </> : <div className="directory-empty">
            <p>{query ? "Nessun risultato per questa ricerca." : "Nessuna scheda in anagrafica."}</p>
            {query && <button onClick={()=>{setSearchQuery("");practice(2);}}>Cancella ricerca</button>}
          </div>}
        </section>
      ) : <>
        <div className="patient-toolbar">
          <button onClick={()=>setViewMode("list")}><ArrowLeft size={16}/> Elenco</button>
          {clients.length>0 && <select aria-label={"Cambia "+terms.clientSingular.toLowerCase()} value={selectedClientId ?? ""} onChange={e=>openDetail(e.target.value)}>
            {clients.map(c=><option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}
          </select>}
          {can(me?.permissions,"calendar:write") && !base && <Link className="estimate-action bg-accent" href="/agenda?nuovo=1"><Plus size={15}/> Nuovo appuntamento</Link>}
        </div>
        {!currentClient ? detailHook.error ? <ErrorState message="Impossibile caricare la scheda." onRetry={detailHook.reload}/> :
          <Skeleton className="h-96"/> :
        <div className="patient-profile" key={currentClient.id}>
          <section className="patient-identity">
            <div className="directory-name">
              <ClientAvatar client={currentClient} className="size-14 border border-line"/>
              <div><h2 data-finder="record">{currentClient.name}</h2><small>{currentClient.id}</small></div>
            </div>
            <dl className="identity-grid">
              <div><dt>Data di nascita</dt><dd>{currentClient.dateOfBirth || "—"}{currentClient.age != null && " · "+currentClient.age+" anni"}</dd></div>
              <div><dt>Codice fiscale</dt><dd>{currentClient.fiscalCode || "—"}</dd></div>
              <div><dt>Telefono</dt><dd>{currentClient.phone ? <a href={"tel:"+currentClient.phone.replace(/[^+0-9]/g,"")}>{currentClient.phone}</a> : "—"}</dd></div>
              <div><dt>Email</dt><dd>{currentClient.email ? <a href={"mailto:"+currentClient.email}>{currentClient.email}</a> : "—"}</dd></div>
              <div><dt>Indirizzo</dt><dd>{currentClient.address || "—"}</dd></div>
              {currentClient.gender && <div><dt>Sesso</dt><dd>{currentClient.gender}</dd></div>}
            </dl>
          </section>
          <div className="patient-records">
            {can(me?.permissions,"quotes:read") && <PatientQuotes client={currentClient} base={base}/>}
            {canSensitive && <details className="patient-fold" id="prestazioni">
              <summary><Calendar size={17}/> Storico prestazioni <span>{history.length}</span><ChevronDown size={17}/></summary>
              <div>
                {currentClient.recommendation && <p className="clinical-note">{currentClient.recommendation}</p>}
                {currentClient.previousVisit?.details && <div className="clinical-previous">
                  <strong>Visita precedente</strong>
                  <small>{[currentClient.previousVisit.date,currentClient.previousVisit.doctor].filter(Boolean).join(" · ")}</small>
                  <p>{currentClient.previousVisit.details}</p>
                </div>}
                {history.length ? <ul>{history.map(t=><li key={t.id} className="treatment-row">
                  <div><strong>{t.treatment}</strong><small>{t.date} · {t.doctor}</small></div>
                  <div><b>{t.cost}</b><small>{t.status}</small></div>
                </li>)}</ul> : <p>Nessuna prestazione registrata.</p>}
              </div>
            </details>}
            {hasCover && <details className="patient-fold">
              <summary><Shield size={17}/> Convenzione e tessera <ChevronDown size={17}/></summary>
              <dl className="identity-grid">
                <div><dt>Convenzione</dt><dd>{cover.provider || "—"}</dd></div>
                <div><dt>Tipo</dt><dd>{cover.type || "—"}</dd></div>
                {cover.policyNumber && <div><dt>Tessera</dt><dd>{cover.policyNumber}</dd></div>}
                {cover.expiration && <div><dt>Scadenza</dt><dd>{cover.expiration}</dd></div>}
              </dl>
            </details>}
            <details className="patient-fold">
              <summary><SlidersHorizontal size={17}/> Campi personalizzati <ChevronDown size={17}/></summary>
              <ClientAttributesCard client={currentClient} canWrite={canWrite} canWriteSensitive={canWriteSensitive} onSaved={handleClientSaved}/>
            </details>
            {hasAssets && <ClientAssetsSection clientId={currentClient.id} canWrite={canWrite} canWriteSensitive={canWriteSensitive}/>}
          </div>
        </div>}
      </>}
      {newClientModal}
    </div>
  );
}
