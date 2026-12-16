// Conta de quem está usando e pedidos do navegador ao servidor do app.
import { createLocalStore } from "./local-store";

/** userId null = app no PC sem banco: sem login, com as chaves do .env.local. */
export type AccountInfo = { userId: string | null; email: string; clientId: string; hasGeminiKey: boolean };

function parseAccount(data: unknown): AccountInfo | null {
  const account = data as Partial<AccountInfo> | null;
  return typeof account?.clientId === "string" ? (account as AccountInfo) : null;
}

/** null = ninguém entrou. A cópia no navegador só evita a espera ao abrir: quem decide é o servidor. */
export const accountStore = createLocalStore<AccountInfo | null>("account", null, parseAccount);

/** Ninguém entrou, ou a sessão venceu. */
export class SignedOutError extends Error {}

async function send<T>(path: string, init: RequestInit): Promise<T | null> {
  const res = await fetch(path, init);
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    accountStore.set(null); // volta para a tela de entrar
    throw new SignedOutError(data.error);
  }
  if (!res.ok) throw new Error(data.error ?? "O servidor do app não respondeu.");
  return data;
}

/** Devolve null quando o servidor responde que não tem nada (204). */
export function post<T>(path: string, body: object, signal?: AbortSignal): Promise<T | null> {
  return send(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export function get<T>(path: string): Promise<T | null> {
  return send(path, { cache: "no-store" });
}
