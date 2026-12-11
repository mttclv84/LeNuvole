import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_COOKIE, PREVIEW_READ_ONLY_MESSAGE, canUsePreview, isPreviewableRole } from "@/lib/preview";
import type { UserRole } from "@/lib/types";

const CLIENT_HOME = "/dashboard";
const STAFF_HOME = "/staff";
const LOGIN_PATH = "/login";
const NO_PROJECT_PATH = "/nessun-cantiere";
const SET_PASSWORD_PATH = "/imposta-password";

const CLIENT_PREFIXES = ["/dashboard", "/foto", "/documenti", "/chat", "/impostazioni"];
const STAFF_PREFIX = "/staff";

/**
 * Rinfresca la sessione Supabase su ogni richiesta e applica il routing per ruolo:
 * - non autenticato su rotta protetta -> /login
 * - cliente che prova ad aprire /staff -> CLIENT_HOME (o NO_PROJECT_PATH se non ha ancora un cantiere)
 * - staff/owner che apre le rotte cliente -> STAFF_HOME
 * - cliente registrato ma senza cantiere abbinato -> NO_PROJECT_PATH invece del dashboard
 * - staff disattivato dall'owner -> logout forzato
 * - cliente con password temporanea -> /imposta-password
 * - utente autenticato su /login -> redirect alla propria home
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isClientRoute = CLIENT_PREFIXES.some((p) => pathname.startsWith(p));
  const isStaffRoute = pathname.startsWith(STAFF_PREFIX);
  const isNoProjectRoute = pathname === NO_PROJECT_PATH;
  const isProtectedRoute = isClientRoute || isStaffRoute || isNoProjectRoute;

  if (!user) {
    if (isProtectedRoute) {
      const url = request.nextUrl.clone();
      url.pathname = LOGIN_PATH;
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Utente autenticato: recuperiamo ruolo, stato attivo e cantiere per instradarlo.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.active === false) {
    await supabase.auth.signOut();
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.searchParams.set("disabled", "1");
    return NextResponse.redirect(url);
  }

  // Anteprima "Visualizza come" (solo Admin MC, vedi lib/preview.ts): il
  // portale si instrada come per il profilo mostrato. Per chiunque altro il
  // cookie viene ignorato.
  let role = profile.role as UserRole;
  let subjectId = user.id;
  let inPreview = false;
  const previewTargetId = request.cookies.get(PREVIEW_COOKIE)?.value;
  if (previewTargetId && previewTargetId !== user.id && canUsePreview({ id: user.id, role: profile.role, active: profile.active })) {
    const { data: target } = await supabase.from("profiles").select("role").eq("id", previewTargetId).maybeSingle();
    if (target && isPreviewableRole(target.role)) {
      role = target.role as UserRole;
      subjectId = previewTargetId;
      inPreview = true;
    }
  }

  // In anteprima nessuna azione del portale (Server Function) può partire:
  // tutto in sola lettura. Si esce dall'anteprima con le route /anteprima/*.
  if (inPreview && request.method === "POST" && request.headers.has("next-action")) {
    return new NextResponse(PREVIEW_READ_ONLY_MESSAGE, { status: 403 });
  }

  // Un cliente può avere più cantieri (projects.client_id): ne basta uno.
  let isClientWithoutProject = false;
  if (role === "client") {
    const { data: anyProject } = await supabase
      .from("projects")
      .select("id")
      .eq("client_id", subjectId)
      .limit(1)
      .maybeSingle();
    isClientWithoutProject = !anyProject;
  }

  // Anteprima di un cliente senza cantiere: non c'è un portale da mostrare.
  if (inPreview && role === "client" && isClientWithoutProject) {
    const url = request.nextUrl.clone();
    url.pathname = "/staff/clienti";
    url.search = "";
    const response = NextResponse.redirect(url);
    response.cookies.delete(PREVIEW_COOKIE);
    return response;
  }

  const home = role !== "client" ? STAFF_HOME : isClientWithoutProject ? NO_PROJECT_PATH : CLIENT_HOME;

  // Cliente con password temporanea (impostata dallo staff): finché non ne
  // sceglie una sua, il portale lo porta solo su /imposta-password.
  if (
    !inPreview &&
    role === "client" &&
    user.app_metadata?.must_change_password &&
    (pathname === LOGIN_PATH || pathname === "/" || isClientRoute || isNoProjectRoute)
  ) {
    const url = request.nextUrl.clone();
    url.pathname = SET_PASSWORD_PATH;
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (pathname === LOGIN_PATH || pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = home;
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (role === "client" && isStaffRoute) {
    const url = request.nextUrl.clone();
    url.pathname = home;
    return NextResponse.redirect(url);
  }

  if (role !== "client" && (isClientRoute || isNoProjectRoute)) {
    const url = request.nextUrl.clone();
    url.pathname = STAFF_HOME;
    return NextResponse.redirect(url);
  }

  if (role === "client" && isClientRoute && isClientWithoutProject) {
    const url = request.nextUrl.clone();
    url.pathname = NO_PROJECT_PATH;
    return NextResponse.redirect(url);
  }

  if (role === "client" && isNoProjectRoute && !isClientWithoutProject) {
    const url = request.nextUrl.clone();
    url.pathname = CLIENT_HOME;
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}