// Pede traduções ao servidor e guarda o resultado no navegador, para não gastar a cota de novo.
import { post } from "./app-api";
import type { Study, WordInfo } from "./study";

const CACHE_NAME = "traducoes-v1"; // mude o número para traduzir tudo de novo

// O Cache do navegador comporta muito mais que o localStorage, que fica só para os flashcards.
async function cacheUrl(kind: string, key: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(key)));
  const hex = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `/traducoes/${kind}/${hex}`;
}

async function readSaved<T>(kind: string, key: unknown): Promise<T | null> {
  try {
    const saved = await (await caches.open(CACHE_NAME)).match(await cacheUrl(kind, key));
    return saved ? await saved.json() : null;
  } catch {
    return null; // sem o Cache (aba anônima, por exemplo), o app só traduz de novo
  }
}

async function save(kind: string, key: unknown, value: unknown) {
  try {
    await (await caches.open(CACHE_NAME)).put(await cacheUrl(kind, key), Response.json(value));
  } catch (e) {
    console.warn("Não deu para salvar a tradução no navegador:", e);
  }
}

type Song = { title: string; artist: string; lines: string[] };

/** Tradução que já existe, no navegador ou no servidor. Não gasta a cota. */
export async function getSavedStudy(song: Song, signal: AbortSignal): Promise<Study | null> {
  const saved = await readSaved<Study>("letra", song.lines);
  if (saved) return saved;
  const study = await post<Study>("/api/study", { ...song, cachedOnly: true }, signal);
  if (study) await save("letra", song.lines, study);
  return study;
}

export async function translateSong(song: Song, signal: AbortSignal): Promise<Study | null> {
  const study = await post<Study>("/api/study", song, signal);
  if (study) await save("letra", song.lines, study);
  return study;
}

export async function explainWord(word: string, language: string): Promise<WordInfo> {
  const key = [language, word.trim().toLowerCase()];
  const saved = await readSaved<WordInfo>("palavra", key);
  if (saved) return saved;
  const info = await post<WordInfo>("/api/word", { word, language });
  if (!info) throw new Error("Não deu para buscar a tradução.");
  await save("palavra", key, info);
  return info;
}
