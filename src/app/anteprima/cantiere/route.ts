import type { NextRequest } from "next/server";
import { CLIENT_PROJECT_COOKIE } from "@/lib/data/client-context";
import { resolvePreviewTarget } from "@/lib/data/preview";
import { getPreviewActor, isSameOrigin, redirectTo } from "../shared";

const CLIENT_PATHS = ["/dashboard", "/foto", "/documenti", "/chat", "/impostazioni"];

// Anteprima di un cliente con più cantieri: sceglie quale mostrare (come il
// selettore del cliente, che in anteprima è bloccato perché Server Function).
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return redirectTo(request, "/dashboard");
  const ctx = await getPreviewActor();
  if (!ctx) return redirectTo(request, "/staff");
  const target = await resolvePreviewTarget(ctx.supabase, ctx.actor);
  if (!target || target.role !== "client") return redirectTo(request, "/staff");

  const formData = await request.formData();
  const projectId = String(formData.get("project_id") ?? "");
  const path = String(formData.get("path") ?? "");
  const back = CLIENT_PATHS.includes(path) ? path : "/dashboard";

  const { data: project } = await ctx.supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("client_id", target.id)
    .maybeSingle();

  const response = redirectTo(request, back);
  if (project) {
    response.cookies.set(CLIENT_PROJECT_COOKIE, project.id, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}
