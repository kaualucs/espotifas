// Separa a letra em palavras clicáveis e monta a lista de palavras da música.
import { wordKey } from "./knowledge";
import { hasWords, splitByPhrases, type Study, type StudyLine, type StudyWord } from "./study";

export type SongWord = {
  key: string; // a chave de wordKey()
  word: string;
  verse: string;
  translation: string; // do verso; vazia enquanto a letra não foi traduzida
  phrase: StudyWord | null; // preenchido nas palavras principais do verso
};

export type VersePart = { text: string; word: SongWord | null };

// "don't" é uma palavra só; aspas e pontuação em volta ficam de fora.
const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

export function splitVerse(verse: string, study: StudyLine | undefined, language: string): VersePart[] {
  const phrases = study?.words ?? [];
  const translation = study?.translation ?? "";
  const toWord = (word: string, phrase: StudyWord | null): SongWord => ({
    key: wordKey(language, word),
    word,
    verse,
    translation,
    phrase,
  });

  const parts: VersePart[] = [];
  for (const segment of splitByPhrases(verse, phrases.map((p) => p.source))) {
    if (segment.word !== null) {
      parts.push({ text: segment.text, word: toWord(segment.text, phrases[segment.word]) });
      continue;
    }
    let cursor = 0;
    for (const match of segment.text.matchAll(WORD)) {
      if (!hasWords(match[0])) continue; // só números
      if (match.index > cursor) parts.push({ text: segment.text.slice(cursor, match.index), word: null });
      parts.push({ text: match[0], word: toWord(match[0], null) });
      cursor = match.index + match[0].length;
    }
    if (cursor < segment.text.length) parts.push({ text: segment.text.slice(cursor), word: null });
  }
  return parts;
}

/** Palavras da música sem repetir: primeiro as principais, depois as que mais aparecem. */
export function listSongWords(verses: string[], study: Study | null, language: string): SongWord[] {
  const found = new Map<string, { word: SongWord; count: number }>();
  for (const verse of verses) {
    for (const { word } of splitVerse(verse, study?.lines[verse], language)) {
      if (!word) continue;
      const entry = found.get(word.key);
      if (!entry) found.set(word.key, { word, count: 1 });
      else {
        entry.count++;
        if (!entry.word.phrase && word.phrase) entry.word = word;
      }
    }
  }
  return [...found.values()]
    .sort((a, b) => Number(b.word.phrase !== null) - Number(a.word.phrase !== null) || b.count - a.count)
    .map((entry) => entry.word);
}

const COMMON_WORDS = {
  en: "the and you i to my me it in is of on your that we be",
  es: "que el la y en los mi tu yo te es con por las una pa",
  pt: "que o e não eu você um uma do da com meu em pra os na",
};

/** Palpite do idioma pelas palavras mais comuns, usado até a tradução chegar. */
export function guessLanguage(verses: string[]): Study["language"] {
  const words = verses.join(" ").toLowerCase().match(WORD) ?? [];
  let best: Study["language"] = "other";
  let bestCount = 0;
  for (const language of ["en", "es", "pt"] as const) {
    const common = new Set(COMMON_WORDS[language].split(" "));
    const count = words.filter((w) => common.has(w)).length;
    if (count > bestCount) [best, bestCount] = [language, count];
  }
  return best;
}
