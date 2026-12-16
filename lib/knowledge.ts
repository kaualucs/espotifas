// O quanto você conhece cada palavra. Vale para todas as músicas e fica salvo no navegador.
import { createLocalStore } from "./local-store";

export type Level = "yes" | "unsure" | "no";
export type Knowledge = Record<string, Level>; // a chave vem de wordKey()

export function parseKnowledge(data: unknown): Knowledge {
  if (typeof data !== "object" || data === null || Array.isArray(data)) throw new Error("Dados inválidos.");
  return Object.fromEntries(
    Object.entries(data).filter(([, level]) => level === "yes" || level === "unsure" || level === "no"),
  );
}

export const knowledgeStore = createLocalStore<Knowledge>("knowledge", {}, parseKnowledge);

/** O idioma entra na chave porque a mesma grafia pode ser outra palavra ("once" em inglês e em espanhol). */
export function wordKey(language: string, word: string) {
  return `${language}:${word.trim().toLowerCase().replaceAll("’", "'")}`;
}

/** Sem nível, a palavra volta a contar como não respondida. */
export function setLevel(key: string, level: Level | undefined) {
  const { [key]: _, ...others } = knowledgeStore.get();
  knowledgeStore.set(level ? { ...others, [key]: level } : others);
}
