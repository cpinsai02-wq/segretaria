import { apiOk, handleApiError } from "@/lib/api";
import { createQuote, listQuotes } from "@/lib/data/quotes";
import { withPermission } from "@/lib/db";
import { can } from "@/lib/auth/permissions";
import { parseQuoteInput, readJsonObject } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const withClients = new URL(request.url).searchParams.get("anagrafica") === "1";
    return apiOk(await withPermission("quotes:read", (tx, { companyId, permissions }) =>
      listQuotes(tx, companyId, withClients && can(permissions,"clients:read"))));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const input = parseQuoteInput(await readJsonObject(request));
    return apiOk(await withPermission("quotes:write", (tx, { companyId }) => createQuote(tx, companyId, input)), 201);
  } catch (err) {
    return handleApiError(err);
  }
}
