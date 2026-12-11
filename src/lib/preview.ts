// Anteprima "Visualizza come": l'account Admin MC vede il portale come lo
// vede un altro profilo (cliente o staff), in sola lettura, senza entrare
// nel suo account. Riservata a quell'unico account: lo controllano proxy,
// contesti (staff/cliente) e le route /anteprima/*.
//
// File condiviso tra server e browser: niente import solo-server qui.

import type { UserRole } from "@/lib/types";

// Profilo cliente o staff mostrato in anteprima (httpOnly).
export const PREVIEW_COOKIE = "anteprima";
export const PREVIEW_MAX_AGE = 60 * 60 * 8;

// Admin MC (admin@lenuvolecasaedesign.it). Si confronta l'id, che non
// cambia anche se l'email dell'account viene modificata.
export const PREVIEW_ADMIN_PROFILE_ID = "44463a54-1bb3-47cf-9d1c-4088598d1cfc";

export function canUsePreview(profile: { id: string; role: UserRole; active: boolean } | null | undefined) {
  return !!profile && profile.id === PREVIEW_ADMIN_PROFILE_ID && profile.role === "owner" && profile.active;
}

// Profili che si possono vedere in anteprima.
export function isPreviewableRole(role: UserRole) {
  return role === "client" || role === "staff";
}

export const PREVIEW_READ_ONLY_MESSAGE = "Anteprima: sola lettura, non si può modificare nulla.";

// ---------------------------------------------------------------------------
// Client Supabase in sola lettura
// ---------------------------------------------------------------------------
// Le letture passano, le scritture (insert/update/upsert/delete, rpc,
// caricamenti/eliminazioni di file) non partono e restituiscono un errore.
// isActive() si valuta a ogni chiamata: nel browser il client è uno solo e
// diventa di sola lettura solo quando la pagina è in anteprima.

const TABLE_WRITES = new Set(["insert", "update", "upsert", "delete"]);
const STORAGE_WRITES = new Set(["upload", "update", "remove", "move", "copy", "uploadToSignedUrl", "createSignedUploadUrl"]);

const BLOCKED_RESULT = {
  data: null,
  error: { message: PREVIEW_READ_ONLY_MESSAGE, code: "PREVIEW_READ_ONLY", details: null, hint: null },
  count: null,
  status: 403,
  statusText: "Anteprima",
};

// Catena "finta": accetta qualsiasi metodo (.eq(), .select(), ...) e alla fine
// risolve con l'errore di sola lettura, senza mai contattare il database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const blockedChain: any = new Proxy(function () {}, {
  get(_target, prop) {
    if (prop === "then") {
      return (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(BLOCKED_RESULT).then(resolve, reject);
    }
    return blockedChain;
  },
  apply() {
    return blockedChain;
  },
});

function guard<T extends object>(target: T, blocked: Set<string>, isActive: () => boolean): T {
  return new Proxy(target, {
    get(t, prop) {
      if (typeof prop === "string" && blocked.has(prop) && isActive()) return () => blockedChain;
      const value = Reflect.get(t, prop);
      return typeof value === "function" ? value.bind(t) : value;
    },
  });
}

type SupabaseLike = {
  from: (table: string) => object;
  storage: { from: (bucket: string) => object };
};

export function readOnlySupabase<T extends SupabaseLike>(client: T, isActive: () => boolean = () => true): T {
  return new Proxy(client, {
    get(t, prop) {
      if (prop === "from") {
        return (table: string) => guard(t.from(table), TABLE_WRITES, isActive);
      }
      if (prop === "rpc") {
        const rpc = Reflect.get(t, prop) as (...args: unknown[]) => unknown;
        return (...args: unknown[]) => (isActive() ? blockedChain : rpc.apply(t, args));
      }
      if (prop === "storage") {
        const storage = t.storage;
        return new Proxy(storage, {
          get(s, sp) {
            if (sp === "from") return (bucket: string) => guard(s.from(bucket), STORAGE_WRITES, isActive);
            const value = Reflect.get(s, sp);
            return typeof value === "function" ? value.bind(s) : value;
          },
        });
      }
      const value = Reflect.get(t, prop);
      return typeof value === "function" ? value.bind(t) : value;
    },
  });
}

// Stato dell'anteprima nella pagina del browser: lo attiva il banner
// dell'anteprima (reso dai layout solo dopo i controlli sul server).
let browserPreviewActive = false;

export function setBrowserPreviewActive(active: boolean) {
  browserPreviewActive = active;
}

export function isBrowserPreviewActive() {
  return browserPreviewActive;
}
