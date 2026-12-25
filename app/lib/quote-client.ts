// I preventivi storici possono riportare solo il nominativo.
// Non dedurre mai l'identità da un nome parziale, ambiguo o da un ID obsoleto.
type Contact = { id: string; code: string; name: string };
const normalized = (name:string) => name.trim().replace(/\s+/g," ").normalize("NFC").toLocaleLowerCase("it");

export function quoteClientLookup(contacts: Contact[]) {
  const ids = new Map<string, Contact>();
  const names = new Map<string, string | undefined>();
  for (const contact of contacts) {
    ids.set(contact.id,contact);
    const key = normalized(contact.name);
    if (key) names.set(key,names.has(key) ? undefined : contact.code);
  }
  return (quote:{client:string; clientId?:string | null}) => {
    const key = normalized(quote.client);
    if (!quote.clientId) return names.get(key);
    const contact = ids.get(quote.clientId);
    return contact && normalized(contact.name) === key ? contact.code : undefined;
  };
}
