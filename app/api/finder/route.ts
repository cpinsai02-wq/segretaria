import { and, eq, isNull, ne, sql, desc, type SQLWrapper } from "drizzle-orm";
import { clients, quotes, tasks, reminders, inventoryItems as stock, calendarEvents as events, messages, conversations as chats } from "@/drizzle/schema";
import { withCompany } from "@/lib/db";
import { apiOk, handleApiError } from "@/lib/api";
import { can, profileOf } from "@/lib/auth/permissions";
import { readJsonObject } from "@/lib/validation";
import { dateInZone, timeInZone } from "@/lib/data/format";
import { getCalendarTimeZone } from "@/lib/calendar-sync/time";
import { recordHit, wordsOf, type Hit } from "@/app/lib/finder";

// POST evita di registrare nomi e recapiti nella URL.
export async function POST(request:Request) {
  try {
    const {query} = await readJsonObject(request);
    const words = wordsOf(typeof query === "string" ? query.slice(0,120) : "");
    if (!words.length || words.length > 16) return apiOk([]);
    const contains = (...fields:SQLWrapper[]) => {
      const value = sql`translate(lower(concat_ws(' ', ${sql.join(fields, sql`, `)})), 'àèéìòù', 'aeeiou')`;
      return and(...words.map(w => sql`strpos(${value}, ${w}) > 0`));
    };
    return apiOk(await withCompany(async (tx,{companyId,permissions,role}) => {
      const hits:Hit[] = [];
      const limit = 20;
      const tz = getCalendarTimeZone();
      if (can(permissions,"clients:read")) {
        const rows = await tx.select({id:clients.code,name:clients.name,phone:clients.phone}).from(clients)
          .where(and(eq(clients.companyId,companyId),contains(clients.name,clients.phone,clients.email,clients.code)))
          .orderBy(clients.name).limit(limit);
        for (const r of rows) hits.push(recordHit("/clienti",r.id,r.name,r.phone || r.id));
      }
      if (can(permissions,"quotes:read")) {
        const rows = await tx.select({id:quotes.id,name:quotes.client,type:quotes.quoteType,date:quotes.quoteDate}).from(quotes)
          .where(and(eq(quotes.companyId,companyId),contains(quotes.client,quotes.quoteType,quotes.description,quotes.amount,quotes.quoteDate)))
          .orderBy(desc(quotes.quoteDate)).limit(limit);
        for (const r of rows) hits.push(recordHit("/preventivi",r.id,r.name,r.type+" · "+r.date));
      }
      if (profileOf(role) === "contabile") return hits;
      if (can(permissions,"calendar:read")) {
        const rows = await tx.select({id:events.id,title:events.title,start:events.startAt,allDay:events.allDay}).from(events)
          .where(and(eq(events.companyId,companyId),contains(events.title,events.description,sql`to_char(${events.startAt} at time zone ${tz},'YYYY-MM-DD HH24:MI')`)))
          .orderBy(sql`abs(extract(epoch from (${events.startAt} - now())))`).limit(limit);
        for (const r of rows) {
          const day = dateInZone(r.start,tz);
          hits.push(recordHit("/agenda",r.id,r.title,day+" · "+(r.allDay ? "Tutto il giorno" : timeInZone(r.start,tz)),day));
        }
        if (can(permissions,"reminders:read")) {
          const rows = await tx.select({id:reminders.id,text:reminders.text}).from(reminders)
            .where(and(eq(reminders.companyId,companyId),ne(reminders.status,"archived"),contains(reminders.text))).limit(limit);
          for (const r of rows) hits.push(recordHit("/promemoria",r.id,r.text,"Promemoria"));
        }
      }
      if (can(permissions,"tasks:read")) {
        const rows = await tx.select({id:tasks.id,title:tasks.title}).from(tasks)
          .where(and(eq(tasks.companyId,companyId),contains(tasks.title,tasks.description,tasks.assignedTo))).limit(limit);
        for (const r of rows) hits.push(recordHit("/attivita",r.id,r.title,""));
      }
      if (can(permissions,"inventory:read")) {
        const rows = await tx.select({id:stock.id,name:stock.name,sku:stock.sku}).from(stock)
          .where(and(eq(stock.companyId,companyId),isNull(stock.archivedAt),contains(stock.name,stock.sku,stock.note))).limit(limit);
        for (const r of rows) hits.push(recordHit("/magazzino",r.id,r.name,r.sku));
      }
      if (can(permissions,"chat:read")) {
        const people = await tx.select({id:chats.id,name:chats.name}).from(chats)
          .where(and(eq(chats.companyId,companyId),contains(chats.name))).limit(limit);
        for (const r of people) hits.push(recordHit("/chat",r.id,r.name,"Conversazione"));
        const rows = await tx.select({id:messages.id,chat:chats.id,name:chats.name,body:messages.body}).from(messages)
          .innerJoin(chats,eq(chats.id,messages.conversationId))
          .where(and(eq(messages.companyId,companyId),eq(chats.companyId,companyId),ne(messages.senderType,"ai_draft"),contains(messages.body)))
          .orderBy(desc(messages.sentAt)).limit(limit);
        for (const r of rows) hits.push(recordHit("/chat",r.chat,r.name,r.body.slice(0,150),undefined,r.id));
      }
      return hits;
    }));
  } catch (error) { return handleApiError(error); }
}
