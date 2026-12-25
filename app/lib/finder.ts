export type Hit = { label:string; detail:string; path:string; target:string };

export function clean(text:string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
}

export function wordsOf(text:string) {
  return clean(text).replace(/^(?:aria[, ]+)?(?:(?:mi )?(?:cerca(?:mi)?|trova(?:mi)?|mostra(?:mi)?|dove (?:si trova|e)))\s+/,"")
    .replace(/[?]+$/,"").split(/\s+/).filter(w => w && !/^(?:il|lo|la|le|gli|di|del|della|per|un|una|in|su|pulsante|bottone)$/.test(w));
}

export function matches(words:string[], ...values:unknown[]) {
  const text = clean(values.join(" "));
  return words.every(w => text.includes(w));
}

export function recordHit(path:string, id:string, label:string, detail:string, day?:string, message?:string):Hit {
  const target = message ? "msg-"+message : path === "/promemoria" ? "rem-"+id :
    path === "/attivita" ? "task" : "record";
  const params = new URLSearchParams({id});
  if (day) params.set("giorno",day);
  const href = path === "/promemoria" ? "/agenda" : path === "/magazzino" ?
    path+"/"+encodeURIComponent(id) : path+"?"+params;
  return {label,detail,path:href,target};
}
