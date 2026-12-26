import { can, type Permission } from "@/lib/auth/permissions";
import type { MeResponse } from "@/app/types/api";

export interface GuideStep {
  target: string;
  title: string;
  instruction: string;
  readOnly?: boolean;
  /** Passaggio da cui dipende questa azione, se viene saltato. */
  requires?: string;
}

const step = (target: string, title: string, instruction: string, options?: Pick<GuideStep, "readOnly" | "requires">): GuideStep =>
  ({ target, title, instruction, ...options });

/** Le azioni della guida cambiano solo la vista. Le tappe informative si leggono con Avanti. */
export function practiceSteps(path: string, me: MeResponse): GuideStep[] {
  const allows = (permission: Permission) => can(me.permissions, permission);
  switch (path.replace(/^\/contabile\//, "/")) {
    case "/":
      return [
        step("alerts", "Controlla le notifiche", "Tocca la campanella per vedere quali sezioni richiedono attenzione. Chiudi la tendina con la X."),
        ...(allows("calendar:read") ? [
          step("days", "Esplora la settimana", "Scorri le date o tocca un giorno diverso da oggi. I puntini sotto i numeri indicano gli appuntamenti."),
          step("today", "Torna a oggi", "Tocca «OGGI» sotto le date per riportare al centro la giornata di oggi.", { requires: "days" }),
          step("open-agenda", "Apri la giornata", "«Apri agenda» porta al giorno selezionato. Per restare qui e proseguire, tocca «Avanti».", { readOnly: true }),
        ] : []),
        ...(allows("reminders:read") ? [
          step("reminders", "Rivedi i promemoria", "Qui trovi i promemoria in ordine di orario. «Vedi tutti» apre l’elenco completo in Agenda.", { readOnly: true }),
        ] : []),
      ];
    case "/agenda":
      return [
        step("Day", "Parti da un giorno", "Tocca «Giorno» per vedere gli orari della data selezionata."),
        step("date", "Apri il calendario", "Tocca la data in alto. Dal calendario puoi cambiare anche mese e anno.", { requires: "Day" }),
        step("pick", "Scegli una data", "Tocca un numero nel calendario per vedere gli appuntamenti di quel giorno.", { requires: "date" }),
        step("Week", "Confronta le giornate", "Tocca «Settimana» per vedere gli impegni dei giorni vicini."),
        step("Month", "Guarda il mese", "Tocca «Mese» per vedere come sono distribuiti gli appuntamenti."),
        step("current", "Ritrova la giornata", "Tocca «Oggi» per tornare agli orari di oggi."),
        step("status", "Filtra gli appuntamenti", "Tocca uno stato nella legenda per vedere solo gli appuntamenti corrispondenti."),
        step("reset", "Rimuovi il filtro", "Tocca «Mostra tutti» per rimuovere il filtro. Puoi usare la legenda anche nella settimana e nel mese.", { requires: "status" }),
      ];
    case "/chat":
      return [
        step("Non lette", "Trova i messaggi da leggere", "Tocca «Non lette». Il numero rosa indica quanti messaggi restano da leggere nella chat."),
        step("AI Attiva", "Individua le chat con AI", "Tocca «AI Attiva» per vedere le conversazioni in cui è abilitata l’assistenza."),
        step("Tutte", "Rivedi tutte le chat", "Tocca «Tutte» per includere anche le conversazioni già lette."),
        step("search", "Cerca per nome", "Scrivi le prime due lettere di un nome nella ricerca delle conversazioni."),
        step("clear", "Ripristina l’elenco", "Cancella il testo della ricerca. I messaggi restano nello stesso stato di lettura.", { requires: "search" }),
      ];
    case "/attivita":
      return [
        step("human", "Guarda il lavoro del team", "Tocca «Personale» per vedere le attività dello staff."),
        step("ai", "Controlla il lavoro dell’AI", "Tocca «Solo AI» per vedere le attività dell’assistente."),
        step("all", "Riunisci le attività", "Tocca «Tutte» per confrontare il lavoro del team con quello dell’AI."),
        step("progress", "Leggi l’avanzamento", "Il conteggio e la barra mostrano quante delle attività visibili sono già completate.", { readOnly: true }),
      ];
    case "/clienti":
      return [
        step("search", "Cerca una scheda", "Digita almeno due lettere di un nome. Puoi cercare anche per codice, telefono o email."),
        step("clear", "Controlla i risultati", "Guarda il conteggio accanto alla ricerca, poi cancella il testo per rivedere l’elenco.", { requires: "search" }),
        step("record", "Apri una scheda", "Tocca la prima riga per vedere i dati anagrafici e i contatti."),
        ...(allows("sensitive:read") ? [
          step("history", "Consulta lo storico", "Tocca «Storico prestazioni» per aprire la tendina.", { requires: "record" }),
          step("visits", "Leggi lo storico", "Qui trovi le prestazioni registrate. Quando hai finito di leggere, tocca «Avanti».", { readOnly: true, requires: "history" }),
        ] : []),
        step("list", "Torna all’elenco", "Tocca «Elenco» per tornare alla ricerca delle schede.", { requires: "record" }),
      ];
    case "/preventivi":
      return [
        step("pending_ai", "Rivedi le bozze", "Tocca «Bozze AI» per trovare le proposte da controllare prima dell’invio."),
        step("quote_sent", "Controlla gli invii", "Tocca «Inviati» per vedere le proposte in attesa di risposta."),
        step("approved", "Controlla le conferme", "Tocca «Accettati» per vedere le proposte approvate."),
        step("declined", "Individua i rifiuti", "Tocca «Rifiutati» per vedere le proposte respinte."),
        step("all", "Rivedi l’elenco", "Tocca «Tutti» per riunire le proposte di ogni stato."),
      ];
    case "/magazzino":
      return [
        step("search", "Trova un articolo", "Scrivi almeno due caratteri del nome o del codice SKU."),
        step("clear", "Rivedi il catalogo", "Cancella il testo della ricerca per controllare le scorte di tutti gli articoli visibili.", { requires: "search" }),
        step("below", "Prepara il riordino", "Seleziona «Solo sotto scorta» per vedere gli articoli sotto la soglia di riordino."),
        step("stock", "Rimuovi il filtro", "Tocca di nuovo «Solo sotto scorta» per includere gli altri articoli.", { requires: "below" }),
      ];
    case "/impostazioni":
      return [
        step("Agenda", "Esplora l’agenda", "Tocca «Agenda» per vedere i tipi di appuntamento e la loro durata."),
        ...(allows("members:manage") ? [step("Team", "Conosci il team", "Tocca «Team» per trovare i membri dello studio, i ruoli e i permessi.")] : []),
        ...(me.modules.inventory ? [step("Magazzino", "Consulta i tipi di articolo", "Tocca «Magazzino» per vedere come sono organizzati gli articoli.")] : []),
        step("Studio", "Torna allo studio", "Tocca «Studio» per ritrovare settore, moduli e terminologia."),
        step("settings", "Orientati tra le impostazioni", "Qui puoi controllare il settore dello studio. Per la guida basta leggere, senza cambiare le impostazioni.", { readOnly: true }),
      ];
    case "/contabile":
      return [
        step("Bozze AI", "Esamina le bozze", "Tocca «Bozze AI» per vedere il valore delle proposte ancora da controllare."),
        step("In attesa", "Controlla gli invii", "Tocca «In attesa» per vedere l’importo delle proposte inviate."),
        step("Accettati", "Confronta gli importi", "Tocca «Accettati» per vedere le proposte già approvate e il loro valore."),
        step("Totale", "Ritorna al totale", "Tocca «Totale» per confrontare l’importo con quello di tutte le proposte."),
      ];
    default: return [];
  }
}
