// Banco de dados e contas (Supabase). Só para uso no servidor: a chave secreta dá acesso a tudo.
// Sem as variáveis do Supabase, o app roda no PC sem contas, guardando tudo só no navegador.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { UserError } from "./http";
import type { Change, Entry } from "./progress";

const PAGE_SIZE = 1000; // o Supabase devolve no máximo 1000 linhas por consulta
const NOT_CREATED = ["PGRST205", "PGRST202", "42P01", "42883"]; // tabela ou função que não existe

const AUTH_ERRORS: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_exists: "Já existe uma conta com este e-mail. Entre com a sua senha.",
  user_already_exists: "Já existe uma conta com este e-mail. Entre com a sua senha.",
  weak_password: "Esta senha é fácil demais. Escolha outra.",
  email_address_invalid: "Este e-mail não é válido.",
  validation_failed: "Confira o e-mail e a senha.",
  over_request_rate_limit: "Muitas tentativas. Espere alguns minutos e tente de novo.",
  user_banned: "Esta conta está bloqueada.",
};

let client: SupabaseClient | null = null;

export function hasDb() {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SECRET_KEY?.trim());
}

function newClient() {
  return createClient(process.env.SUPABASE_URL!.trim(), process.env.SUPABASE_SECRET_KEY!.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function db() {
  return (client ??= newClient());
}

function check(error: { message: string; code?: string } | null) {
  if (!error) return;
  if (error.code && NOT_CREATED.includes(error.code)) {
    throw new UserError("Falta criar as tabelas: rode o arquivo supabase/schema.sql no SQL Editor do Supabase.");
  }
  throw new Error(`Banco: ${error.message}`);
}

function checkAuth(error: { message: string; code?: string } | null) {
  if (!error) return;
  const message = AUTH_ERRORS[error.code ?? ""];
  throw message ? new UserError(message) : new Error(`Conta: ${error.message}`);
}

/** Cria a conta já confirmada: o app não envia e-mails. Devolve o id. */
export async function createUser(email: string, password: string) {
  const { data, error } = await db().auth.admin.createUser({ email, password, email_confirm: true });
  checkAuth(error);
  return data.user!.id;
}

/** Confere a senha e devolve o id. */
export async function signIn(email: string, password: string) {
  // Cliente à parte: depois do login, ele passa a agir em nome da pessoa, não do servidor.
  const { data, error } = await newClient().auth.signInWithPassword({ email, password });
  checkAuth(error);
  return data.user!.id;
}

export type AccountRow = { spotify_client_id: string | null; gemini_key: string | null };

export async function getAccount(userId: string): Promise<AccountRow | null> {
  const { data, error } = await db()
    .from("accounts")
    .select("spotify_client_id, gemini_key")
    .eq("user_id", userId)
    .maybeSingle();
  check(error);
  return data;
}

/** Cria a linha da conta, se ainda não existir. */
export async function ensureAccount(userId: string) {
  const { error } = await db()
    .from("accounts")
    .upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  check(error);
}

export async function updateAccount(userId: string, changes: Partial<AccountRow>) {
  const { error } = await db().from("accounts").update(changes).eq("user_id", userId);
  check(error);
}

export async function getTranslation(kind: string, hash: string): Promise<unknown> {
  const { data, error } = await db().from("translations").select("data").eq("kind", kind).eq("hash", hash).maybeSingle();
  check(error);
  return data?.data ?? null;
}

export async function saveTranslation(kind: string, hash: string, data: unknown) {
  const { error } = await db().from("translations").upsert({ kind, hash, data });
  check(error);
}

export async function saveProgress(userId: string, changes: Change[]) {
  const { error } = await db().rpc("save_user_progress", { owner: userId, changes });
  check(error);
}

export async function loadProgress(userId: string): Promise<Entry[]> {
  const entries: Entry[] = [];
  for (;;) {
    const { data, error } = await db()
      .from("user_progress")
      .select("key, value")
      .eq("user_id", userId)
      .not("value", "is", null)
      .order("key")
      .range(entries.length, entries.length + PAGE_SIZE - 1);
    check(error);
    entries.push(...(data as Entry[]));
    if (data!.length < PAGE_SIZE) return entries;
  }
}
