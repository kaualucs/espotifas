// Flashcards salvos no navegador, com repetição espaçada.
import { knowledgeStore, parseKnowledge, setLevel, type Level } from "./knowledge";
import { createLocalStore } from "./local-store";

export type Flashcard = {
  id: string; // a mesma chave de wordKey()
  word: string;
  meaning: string;
  note: string;
  verse: string;
  translation: string;
  song: string;
  artist: string;
  dueAt: number; // quando revisar (Date.now())
  intervalDays: number; // 0 = cartão novo ou errado na última vez
};

export type Grade = "again" | "hard" | "easy";

const DAY_MS = 24 * 60 * 60 * 1000;
const AGAIN_MS = 10 * 60 * 1000;
const LEVEL_BY_GRADE: Record<Grade, Level> = { again: "no", hard: "unsure", easy: "yes" };

function isCard(c: Partial<Flashcard> | null): c is Flashcard {
  return (
    !!c &&
    [c.id, c.word, c.meaning, c.note, c.verse, c.translation, c.song, c.artist].every((v) => typeof v === "string") &&
    Number.isFinite(c.dueAt) &&
    Number.isFinite(c.intervalDays)
  );
}

export function parseCards(data: unknown): Flashcard[] {
  if (!Array.isArray(data)) throw new Error("Dados inválidos.");
  return data.filter(isCard);
}

export const cardStore = createLocalStore<Flashcard[]>("flashcards", [], parseCards);

export const useFlashcards = cardStore.use;

export function removeCard(id: string) {
  cardStore.set(cardStore.get().filter((c) => c.id !== id));
}

/** Cria o cartão para revisar já. Se a palavra já tem cartão, não muda nada. */
export function addCard(card: Omit<Flashcard, "dueAt" | "intervalDays">) {
  if (cardStore.get().some((c) => c.id === card.id)) return;
  cardStore.set([...cardStore.get(), { ...card, dueAt: Date.now(), intervalDays: 0 }]);
}

export function getCard(id: string) {
  return cardStore.get().find((c) => c.id === id);
}

/** Volta o cartão ao estado anterior; sem estado anterior, remove. */
export function restoreCard(id: string, card: Flashcard | undefined) {
  if (!card) return removeCard(id);
  cardStore.set(cardStore.get().map((c) => (c.id === id ? card : c)));
}

/** Próximo intervalo, em dias. Acertar aumenta o intervalo; errar volta ao começo. */
export function nextInterval(current: number, grade: Grade) {
  if (grade === "again") return 0;
  if (grade === "hard") return Math.max(1, Math.round(current * 1.2));
  return current === 0 ? 3 : Math.round(current * 2.5);
}

/** Agenda a próxima revisão e atualiza a cor da palavra nas letras. */
export function reviewCard(id: string, grade: Grade) {
  cardStore.set(
    cardStore.get().map((c) => {
      if (c.id !== id) return c;
      const intervalDays = nextInterval(c.intervalDays, grade);
      return { ...c, intervalDays, dueAt: Date.now() + (intervalDays === 0 ? AGAIN_MS : intervalDays * DAY_MS) };
    }),
  );
  setLevel(id, LEVEL_BY_GRADE[grade]);
}

/** Você disse que já sabe: se o cartão está para revisar, conta como "Fácil". */
export function postponeCard(id: string) {
  const card = getCard(id);
  if (card && card.dueAt <= Date.now()) reviewCard(id, "easy");
}

/** Adia os cartões de palavras que já estão verdes e nunca foram revisadas. */
export function postponeKnownCards() {
  const knowledge = knowledgeStore.get();
  for (const { id, intervalDays } of cardStore.get()) {
    if (intervalDays === 0 && knowledge[id] === "yes") reviewCard(id, "easy");
  }
}

export function exportBackup() {
  return JSON.stringify({ cards: cardStore.get(), knowledge: knowledgeStore.get() }, null, 2);
}

/** Junta o backup ao que já existe, sem sobrescrever nada. Devolve quantos cartões entraram. */
export function importBackup(json: string) {
  const data = JSON.parse(json);
  const imported = parseCards(data?.cards);
  const knowledge = parseKnowledge(data.knowledge ?? {});

  const known = new Set(cardStore.get().map((c) => c.id));
  const added = imported.filter((c) => !known.has(c.id) && known.add(c.id));
  cardStore.set([...cardStore.get(), ...added]);
  knowledgeStore.set({ ...knowledge, ...knowledgeStore.get() });
  return added.length;
}
