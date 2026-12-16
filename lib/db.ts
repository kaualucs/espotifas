// Banco de dados (Supabase). Só para uso no servidor: a chave secreta dá acesso a tudo.
// Sem as variáveis do Supabase, o app funciona igual, guardando tudo só no navegador.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Change, Entry } from "./progress";

const PAGE_SIZE = 1000; // o Supabase devolve no máximo 1000 linhas por consulta

let client: SupabaseClient | null = null;

export function hasDb() {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SECRET_KEY?.trim());
}

function db() {
  client ??= createClient(process.env.SUPABASE_URL!.trim(), process.env.SUPABASE_SECRET_KEY!.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export async function getTranslation(kind: string, hash: string): Promise<unknown> {
  const { data, error } = await db().from("translations").select("data").eq("kind", kind).eq("hash", hash).maybeSingle();
  if (error) throw new Error(`Banco: ${error.message}`);
  return data?.data ?? null;
}

export async function saveTranslation(kind: string, hash: string, data: unknown) {
  const { error } = await db().from("translations").upsert({ kind, hash, data });
  if (error) throw new Error(`Banco: ${error.message}`);
}

export async function saveProgress(changes: Change[]) {
  const { error } = await db().rpc("save_progress", { changes });
  if (error) throw new Error(`Banco: ${error.message}`);
}

export async function loadProgress(): Promise<Entry[]> {
  const entries: Entry[] = [];
  for (;;) {
    const { data, error } = await db()
      .from("progress")
      .select("key, value")
      .not("value", "is", null)
      .order("key")
      .range(entries.length, entries.length + PAGE_SIZE - 1);
    if (error) throw new Error(`Banco: ${error.message}`);
    entries.push(...(data as Entry[]));
    if (data.length < PAGE_SIZE) return entries;
  }
}
