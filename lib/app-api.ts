// Pedidos do navegador ao servidor do app, com a senha.
import { createLocalStore } from "./local-store";

/** Senha do app. "needed" liga quando o servidor recusa a senha atual. */
type Access = { password: string; needed: boolean };

function parseAccess(data: unknown): Access {
  const { password, needed } = (data ?? {}) as Partial<Access>;
  return { password: typeof password === "string" ? password : "", needed: needed === true };
}

export const accessStore = createLocalStore<Access>("app_access", { password: "", needed: false }, parseAccess);

/** Devolve null quando o servidor responde que não tem nada (204). */
export async function post<T>(path: string, body: object, signal?: AbortSignal): Promise<T | null> {
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-app-password": encodeURIComponent(accessStore.get().password), // cabeçalhos não aceitam acentos
    },
    body: JSON.stringify(body),
    signal,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) accessStore.set({ ...accessStore.get(), needed: true });
  if (!res.ok) throw new Error(data.error ?? "O servidor do app não respondeu.");
  return data;
}
