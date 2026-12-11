import type { NextRequest } from "next/server";
import { CLIENT_PROJECT_COOKIE } from "@/lib/data/client-context";
import { PREVIEW_COOKIE } from "@/lib/preview";
import { isSameOrigin, redirectTo } from "../shared";

const RETURN_PATHS = new Set(["/staff/utenti", "/staff/clienti"]);

// Chiude l'anteprima e torna all'elenco da cui era partita. Togliere il
// cookie è sempre innocuo, quindi non serve controllare chi è collegato.
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return redirectTo(request, "/staff");
  const formData = await request.formData();
  const back = String(formData.get("ritorno") ?? "");

  const response = redirectTo(request, RETURN_PATHS.has(back) ? back : "/staff");
  response.cookies.delete(PREVIEW_COOKIE);
  response.cookies.delete(CLIENT_PROJECT_COOKIE);
  return response;
}
