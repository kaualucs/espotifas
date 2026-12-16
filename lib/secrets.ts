// Assina a sessão e criptografa as chaves das pessoas. Só para uso no servidor.
// Tudo parte da SUPABASE_SECRET_KEY: se ela for trocada, todos entram de novo e recadastram a chave do Gemini.
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

const IV_BYTES = 12;
const TAG_BYTES = 16;

function deriveKey(purpose: "session" | "gemini") {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) throw new Error("Falta SUPABASE_SECRET_KEY.");
  return Buffer.from(hkdfSync("sha256", secret, "", `ingles-com-musica:${purpose}`, 32));
}

function signature(payload: string) {
  return createHmac("sha256", deriveKey("session")).update(payload).digest();
}

export function sign(data: object) {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${payload}.${signature(payload).toString("base64url")}`;
}

/** Devolve os dados assinados, ou null se alguém mexeu neles. */
export function verify(token: string): unknown {
  const [payload, sent = ""] = token.split(".");
  const expected = signature(payload);
  const received = Buffer.from(sent, "base64url");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  return JSON.parse(Buffer.from(payload, "base64url").toString());
}

/** "owner" amarra o texto à conta: copiado para outra, ele não abre. */
export function encrypt(text: string, owner: string) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", deriveKey("gemini"), iv).setAAD(Buffer.from(owner));
  const content = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), content]).toString("base64");
}

/** Devolve "" se não der para abrir, por exemplo depois de trocar a chave do Supabase. */
export function decrypt(text: string, owner: string) {
  try {
    const bytes = Buffer.from(text, "base64");
    const decipher = createDecipheriv("aes-256-gcm", deriveKey("gemini"), bytes.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAAD(Buffer.from(owner)).setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES), undefined, "utf8") + decipher.final("utf8");
  } catch {
    return "";
  }
}
