"use client";

import { createPortal } from "react-dom";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Printer } from "lucide-react";
import { useMe } from "@/app/hooks/use-me";
import { useApiData } from "@/app/hooks/use-api-data";
import { useTerms } from "@/app/hooks/use-terms";
import { Modal } from "@/app/components/ui/modal";
import { ErrorState } from "@/app/components/ui/async-state";
import { quoteStatusMap } from "@/app/constants/quotes";
import type { ClientResponse } from "@/app/types/api";
import type { Quote } from "@/app/types/quotes";

export type QuoteRecipient = Pick<ClientResponse, "id" | "name" | "dateOfBirth" | "address" | "fiscalCode" | "phone" | "email">;
type DocumentProps = {quote:Quote; client?:QuoteRecipient | null};

export function QuoteStatus({quote}:{quote:Quote}) {
  const status = quoteStatusMap(useTerms())[quote.status];
  return <span className="estimate-status" style={{backgroundColor:status.bg,color:status.text}}>{status.label}</span>;
}

// Solo i campi destinati al cliente. Note interne e dati clinici non entrano nel documento.
function Paper({quote,client}:DocumentProps) {
  const {data:me} = useMe();
  const terms = useTerms();
  const contact = client && client.id === quote.clientCode ? client : null;
  const fields = [
    ["Data di nascita",contact?.dateOfBirth],["Codice fiscale",contact?.fiscalCode],
    ["Indirizzo",contact?.address],["Telefono",contact?.phone],["Email",contact?.email]
  ].filter(([,value])=>value?.trim());
  return <article className="estimate-paper">
    <div className="paper-heading">
      <strong>{me?.company?.name}</strong>
      <span>{quote.date}</span>
    </div>
    <div className="paper-person">
      <small>{terms.clientSingular}</small>
      <h2>{contact?.name || quote.client}</h2>
      <dl>{fields.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>
    <div className="paper-reference">
      <h3>{terms.quoteSingular}</h3>
      <span>{quote.id}</span>
      <strong>{quote.status === "pending_ai" ? "Bozza" : quoteStatusMap(terms)[quote.status].label}</strong>
    </div>
    <div className="paper-line"><div><small>Prestazione o servizio</small><p>{quote.type}</p></div>
      <div><small>Totale</small><strong>{quote.amount}</strong></div>
    </div>
  </article>;
}

// Un solo documento nel body, fuori da liste, finestre e aree scorrevoli.
export function QuotePrint({quote,client}:DocumentProps) {
  if (typeof document === "undefined") return null;
  return <>
    <button className="estimate-action" onClick={()=>window.print()}><Printer size={16}/> Stampa o PDF</button>
    {createPortal(<div className="estimate-print"><Paper quote={quote} client={client}/></div>, document.body)}
  </>;
}

export function PatientQuotes({client,base}:{client:ClientResponse;base:string}) {
  const terms = useTerms();
  const {data,loading,error,reload} = useApiData<Quote[]>("/api/quotes?anagrafica=1");
  const [preview,setPreview] = useState<{id:string; opener:HTMLButtonElement} | null>(null);
  const items = data?.filter(q=>q.clientCode===client.id) ?? [];
  const selected = items.find(q=>q.id===preview?.id);
  return <section className="patient-quotes">
    <h3>{terms.quotePlural}{data && <span>{items.length}</span>}</h3>
    {loading ? <p role="status">Caricamento…</p> : error ? <ErrorState message={error} onRetry={reload}/> :
      !items.length ? <p>Nessun {terms.quoteSingular.toLowerCase()} associato a questa scheda.</p> :
      items.map(q=><div className="patient-estimate" key={q.id}>
        <Link href={base+"/preventivi?id="+encodeURIComponent(q.id)}>
          <strong>{q.type}<ArrowUpRight size={15}/></strong>
          <span>{q.date} · {q.id}</span>
        </Link>
        <div><b>{q.amount}</b><QuoteStatus quote={q}/></div>
        <button aria-label={"Stampa preventivo "+q.id} title="Anteprima di stampa"
          onClick={e=>setPreview({id:q.id,opener:e.currentTarget})}><Printer size={17}/></button>
      </div>)}
    {selected && preview && <Modal title="Anteprima di stampa" opener={preview.opener} onClose={()=>setPreview(null)}>
      <Paper quote={selected} client={client}/>
      <div className="estimate-actions"><QuotePrint quote={selected} client={client}/></div>
    </Modal>}
  </section>;
}
