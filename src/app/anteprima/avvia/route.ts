import type { NextRequest } from "next/server";
import { CLIENT_PROJECT_COOKIE } from "@/lib/data/client-context";
import { logEvent } from "@/lib/data/log-event";
import { PREVIEW_COOKIE, isPreviewableRole } from "@/lib/preview";
import { ROLE_LABEL, type Profile } from "@/lib/types";
import { PREVIEW_COOKIE_OPTIONS, getPreviewActor, isSameOrigin, redirectTo } from "../shared";

// Apre l'anteprima di un profilo cliente o staff (solo Admin MC).
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return redirectTo(request, "/staff");
  const ctx = await getPreviewActor();
  if (!ctx) return redirectTo(request, "/staff");

  const formData = await request.formData();
  const targetId = String(formData.get("profile_id") ?? "");
  const { data } = await ctx.supabase.from("profiles").select("*").eq("id", targetId).maybeSingle();
  const target = data as Profile | null;
  if (!target || target.id === ctx.actor.id || !isPreviewableRole(target.role)) return redirectTo(request, "/staff");

  if (target.role === "client") {
    const { data: anyProject } = await ctx.supabase.from("projects").select("id").eq("client_id", target.id).limit(1).maybeSingle();
    if (!anyProject) return redirectTo(request, "/staff/clienti");
  }

  await logEvent(ctx.supabase, "preview_started", {
    recordId: target.id,
    data: { target_name: target.display_name, target_role: ROLE_LABEL[target.role] },
  });

  const response = redirectTo(request, target.role === "client" ? "/dashboard" : "/staff");
  response.cookies.set(PREVIEW_COOKIE, target.id, PREVIEW_COOKIE_OPTIONS);
  // Si parte dal primo cantiere del cliente, non da una scelta precedente.
  response.cookies.delete(CLIENT_PROJECT_COOKIE);
  return response;
}
