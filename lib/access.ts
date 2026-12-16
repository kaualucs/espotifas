// Senha que protege a tradução quando o app está na internet. Só para uso no servidor.
import { createHash, timingSafeEqual } from "node:crypto";
import { fail } from "./ai";

function sha256(text: string) {
  return createHash("sha256").update(text).digest();
}

function decode(header: string | null) {
  try {
    return decodeURIComponent(header ?? "");
  } catch {
    return "";
  }
}

/** Devolve a resposta de recusa, ou null se o pedido pode seguir. */
export function denyAccess(request: Request): Response | null {
  const password = process.env.APP_PASSWORD?.trim();
  if (!password) {
    // No PC só você acessa. Na internet, sem senha, qualquer pessoa gastaria a sua cota.
    if (!process.env.VERCEL) return null;
    return fail("Falta cadastrar APP_PASSWORD nas variáveis de ambiente do Vercel.", 503);
  }
  const sent = decode(request.headers.get("x-app-password"));
  return timingSafeEqual(sha256(sent), sha256(password)) ? null : fail("Digite a senha do app para traduzir.", 401);
}
