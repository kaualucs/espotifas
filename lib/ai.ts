// Chamadas ao Gemini. Só para uso no servidor: a chave da API nunca pode chegar ao navegador.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { getTranslation, hasDb, saveTranslation } from "./db";

// Todos têm plano gratuito, cada um com a sua cota. Se um estiver sobrecarregado ou sem cota, o app tenta o próximo.
// O 3.6 fica por último porque demora mais de um minuto por letra.
const MODELS = {
  best: ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.6-flash"], // traduz melhor primeiro
  light: ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash"], // mais leve primeiro
};
const ROUNDS = 3; // quantas vezes passa pela lista toda
const ROUND_DELAY_MS = 3000;

/** Erro com mensagem pronta para mostrar na tela. */
export class UserError extends Error {}

type Question = {
  system: string;
  content: string;
  schema: Record<string, unknown>;
  prefer: "best" | "light";
};

function apiKey() {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

export function hasApiKey() {
  return apiKey() !== "";
}

/** Código HTTP do erro, quando a API chegou a responder. */
function statusOf(e: unknown) {
  const status = (e as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : null;
}

/** Faz uma pergunta e devolve a resposta no formato do schema. */
export async function askAI<T>({ system, content, schema, prefer }: Question): Promise<T> {
  const client = new GoogleGenAI({ apiKey: apiKey() });
  const ask = async (model: string): Promise<T> => {
    const interaction = await client.interactions.create(
      {
        model,
        input: content,
        system_instruction: system,
        store: false,
        generation_config: { thinking_level: "low" },
        response_format: { type: "text", mime_type: "application/json", schema },
      },
      { maxRetries: 0 }, // em vez de insistir no mesmo modelo, passa para o próximo
    );
    if (interaction.status === "incomplete") throw new UserError("O texto é longo demais para traduzir.");
    if (!interaction.output_text) throw new UserError("A IA não quis traduzir este texto.");
    return JSON.parse(interaction.output_text);
  };

  let available = MODELS[prefer];
  let lastError: unknown;
  for (let round = 0; round < ROUNDS && available.length > 0; round++) {
    if (round > 0) await new Promise((resolve) => setTimeout(resolve, ROUND_DELAY_MS * round));
    for (const model of available) {
      try {
        return await ask(model);
      } catch (e) {
        const status = statusOf(e);
        const unavailable = status === 404 || status === 429; // não existe mais ou acabou a cota
        const overloaded = status !== null && status >= 500; // costuma passar em segundos
        if (!unavailable && !overloaded) throw e;
        console.warn(`${model} indisponível (${status}).`);
        if (unavailable) available = available.filter((m) => m !== model);
        lastError = e;
      }
    }
  }
  throw lastError;
}

function cacheEntry(folder: string, key: unknown) {
  const hash = createHash("sha256").update(JSON.stringify(key)).digest("hex");
  return { hash, file: path.join(process.cwd(), ".cache", folder, `${hash}.json`) };
}

export async function readCache<T>(folder: string, key: unknown): Promise<T | null> {
  const { hash, file } = cacheEntry(folder, key);
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    // Não está no disco.
  }
  if (!hasDb()) return null;
  try {
    return (await getTranslation(folder, hash)) as T | null;
  } catch (e) {
    console.error("Não deu para ler a tradução do banco:", e);
    return null;
  }
}

async function writeCache(folder: string, key: unknown, result: unknown) {
  const { hash, file } = cacheEntry(folder, key);
  try {
    if (hasDb()) await saveTranslation(folder, hash, result);
  } catch (e) {
    console.error("Não deu para salvar a tradução no banco:", e);
  }
  if (process.env.VERCEL) return; // lá o disco não aceita gravação
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(result));
  } catch (e) {
    console.error("Não deu para salvar a tradução no disco:", e);
  }
}

// Pedidos iguais ao mesmo tempo dividem a mesma chamada, para não gastar a cota duas vezes.
const running = new Map<string, Promise<unknown>>();

/** Roda "create" e guarda o resultado, para não pedir a mesma coisa de novo. */
export function createOnce<T>(folder: string, key: unknown, create: () => Promise<T>): Promise<T> {
  const { file } = cacheEntry(folder, key);
  let job = running.get(file) as Promise<T> | undefined;
  if (!job) {
    job = create()
      .then(async (result) => {
        await writeCache(folder, key, result);
        return result;
      })
      .finally(() => running.delete(file));
    running.set(file, job);
  }
  return job;
}

export function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

export function missingKey() {
  return fail("Falta a chave do Gemini. Coloque GEMINI_API_KEY no arquivo .env.local.", 503);
}

/** Lê o corpo do pedido. Exigir JSON impede que outro site aberto no navegador gaste a sua cota. */
export async function readJson(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  return request.json().catch(() => null);
}

export function failFrom(e: unknown) {
  console.error("Erro ao traduzir:", e);
  if (e instanceof UserError) return fail(e.message, 502);
  const status = statusOf(e);
  const details = String((e as { body?: unknown } | null)?.body ?? "");
  if (status === 401 || status === 403 || details.includes("API_KEY_INVALID") || details.includes("API key not valid")) {
    return fail("A chave GEMINI_API_KEY não foi aceita.", 502);
  }
  if (status === 429) return fail("A cota gratuita do Gemini acabou por enquanto. Tente de novo mais tarde.", 502);
  if (status !== null && status >= 500) {
    return fail("O Gemini gratuito está sobrecarregado agora. Tente de novo em alguns minutos.", 502);
  }
  if (status !== null) return fail(`O Gemini respondeu com erro ${status}.`, 502);
  return fail("Não deu para traduzir. Confira a sua internet e tente de novo.", 502);
}
