// Quem está usando o app. Só para uso no servidor.
import { cookies } from "next/headers";
import type { AccountInfo } from "./app-api";
import { ensureAccount, getAccount, hasDb } from "./db";
import { fail, failFromDb } from "./http";
import { decrypt, sign, verify } from "./secrets";

const COOKIE = "session";
const SESSION_DAYS = 90;

type Session = { userId: string; email: string; expiresAt: number };

/** userId null = app no PC sem banco: uma pessoa só, com as chaves do .env.local. */
export type Account = { userId: string | null; email: string; clientId: string; geminiKey: string };

export function noDb() {
  return fail("Falta conectar o banco Supabase ao projeto. Veja o README.", 503);
}

/** Entra na conta: grava o cookie da sessão. */
export async function startSession(request: Request, userId: string, email: string) {
  await ensureAccount(userId);
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const session: Session = { userId, email, expiresAt: Date.now() + maxAge * 1000 };
  (await cookies()).set(COOKIE, sign(session), {
    httpOnly: true,
    secure: request.headers.get("x-forwarded-proto") === "https",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** Devolve a conta de quem fez o pedido, ou a resposta de recusa. */
export async function requireAccount(): Promise<Account | Response> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!hasDb()) {
    // Na internet, sem contas, qualquer pessoa gastaria a cota de quem publicou.
    if (process.env.VERCEL) return noDb();
    return {
      userId: null,
      email: "",
      clientId: process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID?.trim() ?? "",
      geminiKey: process.env.GEMINI_API_KEY?.trim() ?? "",
    };
  }

  const session = token ? (verify(token) as Session | null) : null;
  if (!session || session.expiresAt < Date.now()) return fail("Entre na sua conta.", 401);
  try {
    const row = await getAccount(session.userId);
    if (!row) return fail("Entre na sua conta.", 401); // conta apagada
    return {
      userId: session.userId,
      email: session.email,
      clientId: row.spotify_client_id ?? "",
      geminiKey: row.gemini_key ? decrypt(row.gemini_key, session.userId) : "",
    };
  } catch (e) {
    return failFromDb(e);
  }
}

/** O que o navegador pode saber da conta. A chave do Gemini nunca sai do servidor. */
export function toInfo({ userId, email, clientId, geminiKey }: Account): AccountInfo {
  return { userId, email, clientId, hasGeminiKey: geminiKey !== "" };
}
