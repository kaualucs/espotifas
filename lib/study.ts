// Tipos e funções da tradução, usados tanto no servidor quanto no navegador.

export type StudyWord = {
  source: string; // como aparece no verso original
  target: string; // como aparece na tradução
  note: string; // explicação curta, em português
};

export type StudyLine = { translation: string; words: StudyWord[] };

export type Study = {
  language: "en" | "es" | "pt" | "other";
  lines: Record<string, StudyLine>; // a chave é o texto do verso: versos repetidos são traduzidos uma vez só
};

/** Explicação de uma palavra fora do contexto da música. */
export type WordInfo = { meaning: string; note: string; example: string; exampleTranslation: string };

/** Linhas vazias ou só com "♪" não têm o que traduzir. */
export function hasWords(text: string) {
  return /\p{L}/u.test(text);
}

/** Acha um trecho no texto, sem diferenciar maiúsculas e sem casar com pedaço de outra palavra. */
export function findPhrase(text: string, phrase: string): [start: number, end: number] | null {
  const escaped = phrase.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return null;
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").exec(text);
  return match ? [match.index, match.index + match[0].length] : null;
}

export type Segment = { text: string; word: number | null }; // word = posição em StudyLine.words

/** Corta o texto em pedaços, marcando os que são palavras de estudo. */
export function splitByPhrases(text: string, phrases: string[]): Segment[] {
  const found = phrases
    .map((phrase, word) => ({ word, range: findPhrase(text, phrase) }))
    .filter((f): f is { word: number; range: [number, number] } => f.range !== null)
    .sort((a, b) => a.range[0] - b.range[0]);

  const segments: Segment[] = [];
  let cursor = 0;
  for (const { word, range } of found) {
    const [start, end] = range;
    if (start < cursor) continue; // trechos sobrepostos: fica o primeiro
    if (start > cursor) segments.push({ text: text.slice(cursor, start), word: null });
    segments.push({ text: text.slice(start, end), word });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), word: null });
  return segments;
}
