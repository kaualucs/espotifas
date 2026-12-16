"use client";

import { useEffect, useState } from "react";
import { addCard, getCard, postponeCard, restoreCard, type Flashcard } from "@/lib/flashcards";
import { knowledgeStore, setLevel, type Level } from "@/lib/knowledge";
import type { SongWord } from "@/lib/song-words";
import type { WordInfo } from "@/lib/study";
import { Highlighted } from "./highlighted";
import { SwipeDeck, type Direction, type SwipeOption } from "./swipe-deck";

const OPTIONS: Record<Direction, SwipeOption> = {
  left: { label: "Não", level: "no" },
  up: { label: "Não tenho certeza", level: "unsure" },
  right: { label: "Sim", level: "yes" },
};

// Cada palavra é buscada uma vez por visita; o servidor também guarda no disco.
const lookups = new Map<string, Promise<WordInfo>>();

function lookup({ key, word }: SongWord): Promise<WordInfo> {
  let job = lookups.get(key);
  if (!job) {
    job = fetch("/api/word", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word, language: key.slice(0, key.indexOf(":")) }),
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Não deu para buscar a tradução.");
      return data as WordInfo;
    });
    job.catch(() => lookups.delete(key)); // permite tentar de novo
    lookups.set(key, job);
  }
  return job;
}

/** Guarda a resposta. Só o que você ainda não domina vira flashcard. */
async function rate(item: SongWord, level: Level, song: string, artist: string) {
  setLevel(item.key, level);
  if (level === "yes") return postponeCard(item.key);
  const info = await lookup(item);
  if (knowledgeStore.get()[item.key] !== level) return; // mudou de ideia enquanto carregava
  addCard({
    id: item.key,
    word: item.word,
    meaning: item.phrase?.target ?? info.meaning,
    note: item.phrase?.note || info.note,
    verse: item.verse,
    translation: item.translation,
    song,
    artist,
  });
}

type Answered = { item: SongWord; level: Level | undefined; card: Flashcard | undefined }; // como estava antes

type WordPanelProps = {
  words: SongWord[];
  selected: SongWord | null; // palavra clicada na letra
  onSelect: (word: SongWord | null) => void;
  song: string;
  artist: string;
};

/** Pergunta, uma por vez, as palavras da música que você ainda não respondeu. */
export function WordPanel({ words, selected, onSelect, song, artist }: WordPanelProps) {
  const knowledge = knowledgeStore.use();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [history, setHistory] = useState<Answered[]>([]);
  const [flip, setFlip] = useState<{ key: string; open: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const unanswered = words.filter((w) => !knowledge[w.key]);
  const pending = [
    ...unanswered.filter((w) => !skipped.includes(w.key)),
    ...skipped.flatMap((key) => unanswered.find((w) => w.key === key) ?? []),
  ];

  // A palavra pode ter sido clicada antes de a tradução do verso chegar.
  const clicked = selected && !selected.translation ? (words.find((w) => w.key === selected.key) ?? selected) : selected;
  const current = clicked ?? pending[0];
  const next = pending.find((w) => w.key !== current?.key);
  const open = current !== undefined && (flip?.key === current.key ? flip.open : clicked !== null);

  function answer(direction: Direction) {
    const { level } = OPTIONS[direction];
    setHistory([...history, { item: current, level: knowledge[current.key], card: getCard(current.key) }]);
    setProblem(null);
    setFlip(null);
    onSelect(null);
    rate(current, level, song, artist).catch((e) => {
      const reason = e instanceof Error ? e.message : "Não deu para buscar a tradução.";
      setProblem(`“${current.word}” não virou flashcard. ${reason}`);
    });
  }

  function undo() {
    const last = history[history.length - 1];
    setHistory(history.slice(0, -1));
    setLevel(last.item.key, last.level);
    restoreCard(last.item.key, last.card);
    setProblem(null);
    setFlip({ key: last.item.key, open: false });
    onSelect(last.item);
  }

  function skip() {
    setSkipped([...skipped.filter((key) => key !== current.key), current.key]);
    setFlip(null);
    onSelect(null);
  }

  return (
    <aside className="panel" aria-label="Palavras da música">
      {current ? (
        <>
          <p className="label">Você conhece esta palavra?</p>
          <SwipeDeck
            cardKey={current.key}
            options={OPTIONS}
            onAnswer={answer}
            onTap={() => setFlip({ key: current.key, open: !open })}
            next={next && <p className="front">{next.word}</p>}
          >
            <p className={knowledge[current.key] ? `front level-${knowledge[current.key]}` : "front"}>{current.word}</p>
            {open ? (
              <WordDetails item={current} />
            ) : (
              <>
                <p className="context">
                  <Highlighted text={current.verse} phrase={current.word} />
                </p>
                <p className="muted hint-tap">Clique no cartão para ver a tradução</p>
              </>
            )}
          </SwipeDeck>
        </>
      ) : (
        <p className="muted">Você já respondeu todas as palavras desta música. Clique em qualquer uma para rever.</p>
      )}
      <div className="panel-footer">
        <button className="link" disabled={history.length === 0} onClick={undo}>
          Desfazer
        </button>
        <span className="muted">{pending.length > 0 ? `Faltam ${pending.length}` : "Tudo respondido"}</span>
        <button className="link" disabled={!next} onClick={skip}>
          Pular
        </button>
      </div>
      {problem && (
        <p className="error" role="status">
          {problem}
        </p>
      )}
    </aside>
  );
}

function WordDetails({ item }: { item: SongWord }) {
  const [info, setInfo] = useState<WordInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    lookup(item).then(
      (data) => !ignore && setInfo(data),
      (e) => !ignore && setError(e instanceof Error ? e.message : "Não deu para buscar a tradução."),
    );
    return () => {
      ignore = true;
    };
  }, [item]);

  const meaning = item.phrase?.target ?? info?.meaning;
  const note = item.phrase?.note || info?.note;

  return (
    <>
      {meaning && <p className="back">{meaning}</p>}
      {note && <p className="muted">{note}</p>}
      {!info && !error && <p className="muted">Buscando…</p>}
      {error && <p className="error">{error}</p>}
      {info && (
        <div className="example">
          <p className="label">Exemplo</p>
          <p>{info.example}</p>
          <p className="muted">{info.exampleTranslation}</p>
        </div>
      )}
      <div className="example">
        <p className="label">Na música</p>
        <p>
          <Highlighted text={item.verse} phrase={item.word} />
        </p>
        {item.translation && <p className="muted">{item.translation}</p>}
      </div>
    </>
  );
}
