"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { knowledgeStore, wordKey, type Knowledge } from "@/lib/knowledge";
import type { LyricLine, Lyrics } from "@/lib/lyrics-api";
import { guessLanguage, listSongWords, splitVerse, type SongWord } from "@/lib/song-words";
import type { Track } from "@/lib/spotify-api";
import { accessStore } from "@/lib/app-api";
import { hasWords, splitByPhrases, type Study, type StudyLine } from "@/lib/study";
import { getSavedStudy, translateSong } from "@/lib/translation-api";
import { usePlaybackPosition } from "./now-playing-card";
import { PasswordForm } from "./password-form";
import { WordPanel } from "./word-panel";

const MANUAL_SCROLL_PAUSE_MS = 4000;
// Espera antes de traduzir uma música nova, para não gastar com as que você pula.
const TRANSLATE_DELAY_MS = 8000;

type StudyState =
  | { kind: "waiting" }
  | { kind: "translating" }
  | { kind: "done"; study: Study }
  | { kind: "error"; message: string };

function useStudy(track: Track, lines: string[]) {
  const [state, setState] = useState<StudyState>({ kind: "waiting" });
  const [attempt, setAttempt] = useState(0);
  const { title, mainArtist: artist } = track;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const song = { title, artist, lines };

    async function run() {
      try {
        let study = await getSavedStudy(song, signal);
        if (!study) {
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, TRANSLATE_DELAY_MS));
          if (signal.aborted) return;
          setState({ kind: "translating" });
          study = await translateSong(song, signal);
        }
        if (study) setState({ kind: "done", study });
      } catch (e) {
        if (signal.aborted) return;
        setState({ kind: "error", message: e instanceof Error ? e.message : "Não deu para traduzir a letra." });
      }
    }

    run();
    return () => controller.abort();
  }, [title, artist, lines, attempt]);

  const retry = () => {
    setState({ kind: "translating" });
    setAttempt((n) => n + 1);
  };
  return { state, retry };
}

type StudyLyricsProps = { track: Track; lyrics: Extract<Lyrics, { kind: "synced" | "plain" }> };

/** Letra com a tradução abaixo de cada verso, as palavras coloridas pelo que você conhece e o painel lateral. */
export function StudyLyrics({ track, lyrics }: StudyLyricsProps) {
  const texts = useMemo(
    () => (lyrics.kind === "synced" ? lyrics.lines.map((l) => l.text) : lyrics.text.split(/\r?\n/)),
    [lyrics],
  );
  const { state, retry } = useStudy(track, texts);
  const study = state.kind === "done" ? state.study : null;
  const needsPassword = accessStore.use().needed;
  const guess = useMemo(() => guessLanguage(texts), [texts]);
  const language = study?.language ?? guess;
  const words = useMemo(() => listSongWords(texts, study, language), [texts, study, language]);
  const [selected, setSelected] = useState<SongWord | null>(null);
  const linesProps: LinesProps = { texts, study, language, onSelect: setSelected };

  return (
    <>
      <div className="status" role="status">
        {state.kind === "waiting" && "A tradução começa em alguns segundos…"}
        {state.kind === "translating" && "Traduzindo a letra… na primeira vez pode demorar um pouco."}
        {study?.language === "pt" && "Esta música já está em português."}
        {state.kind === "error" && !needsPassword && (
          <>
            <span className="error">{state.message}</span>{" "}
            <button className="button ghost" onClick={retry}>
              Tentar de novo
            </button>
          </>
        )}
      </div>
      {needsPassword && <PasswordForm onSubmit={retry} />}
      {lyrics.kind === "plain" && <p className="muted">Esta letra não tem sincronia com a música.</p>}
      {language !== "pt" && (
        <p className="legend">
          <span className="word level-yes">conheço</span>
          <span className="word level-unsure">não tenho certeza</span>
          <span className="word level-no">não conheço</span>
          {study && (
            <span>
              <span className="pair pair-0">mesmo fundo</span> = expressão e sua tradução
            </span>
          )}
        </p>
      )}
      <div className="study">
        {lyrics.kind === "synced" ? (
          <SyncedLyrics track={track} lines={lyrics.lines} {...linesProps} />
        ) : (
          <section className="lyrics plain" aria-label="Letra" tabIndex={0}>
            <Lines active={null} {...linesProps} />
          </section>
        )}
        {language !== "pt" && (
          <WordPanel
            words={words}
            selected={selected}
            onSelect={setSelected}
            song={track.title}
            artist={track.artists}
          />
        )}
      </div>
    </>
  );
}

type LinesProps = {
  texts: string[];
  study: Study | null;
  language: Study["language"];
  onSelect: (word: SongWord) => void;
};

type SyncedLyricsProps = LinesProps & { track: Track; lines: LyricLine[] };

function SyncedLyrics({ track, lines, ...linesProps }: SyncedLyricsProps) {
  const { study } = linesProps;
  const position = usePlaybackPosition(track);
  const active = lines.findLastIndex((line) => line.timeMs <= position);
  const boxRef = useRef<HTMLElement>(null);
  const pausedUntil = useRef(0);

  // Mantém o verso atual no centro, a menos que a pessoa tenha acabado de rolar a letra.
  // Depende também de "study": quando a tradução chega, os versos mudam de altura.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || Date.now() < pausedUntil.current) return;
    const line = box.children[Math.max(active, 0)] as HTMLElement;
    box.scrollTo({ top: line.offsetTop - (box.clientHeight - line.offsetHeight) / 2, behavior: "smooth" });
  }, [active, study]);

  const pauseScroll = () => {
    pausedUntil.current = Date.now() + MANUAL_SCROLL_PAUSE_MS;
  };

  return (
    <section
      className="lyrics"
      aria-label="Letra"
      tabIndex={0}
      ref={boxRef}
      onWheel={pauseScroll}
      onTouchMove={pauseScroll}
      onKeyDown={pauseScroll}
    >
      <Lines active={active} {...linesProps} />
    </section>
  );
}

function Lines({ texts, study, language, onSelect, active }: LinesProps & { active: number | null }) {
  const knowledge = knowledgeStore.use();
  return texts.map((text, i) => (
    <Line
      key={i}
      text={text}
      study={study?.lines[text]}
      language={language}
      active={i === active}
      knowledge={knowledge}
      onSelect={onSelect}
    />
  ));
}

type LineProps = {
  text: string;
  study: StudyLine | undefined;
  language: Study["language"];
  active: boolean;
  knowledge: Knowledge;
  onSelect: (word: SongWord) => void;
};

// memo: a posição da música muda a cada quadro, mas só os versos que mudaram precisam ser refeitos.
const Line = memo(function Line({ text, study, language, active, knowledge, onSelect }: LineProps) {
  const phrases = study?.words ?? [];
  // Palavra ainda não respondida conta como desconhecida.
  const levelClass = (key: string) => `level-${knowledge[key] ?? "no"}`;
  // O mesmo fundo no verso e na tradução mostra o que foi traduzido pelo quê.
  const pairClass = (phrase: number) => `pair pair-${phrase}`;

  return (
    <div className={active ? "line active" : "line"} aria-current={active || undefined}>
      <p className="verse" lang={language === "other" ? undefined : language}>
        {!hasWords(text)
          ? "♪"
          : language === "pt"
            ? text
            : splitVerse(text, study, language).map(({ text: part, word }, i) =>
                word ? (
                  <button
                    key={i}
                    className={`word ${levelClass(word.key)} ${word.phrase ? pairClass(phrases.indexOf(word.phrase)) : ""}`}
                    onClick={() => onSelect(word)}
                  >
                    {part}
                  </button>
                ) : (
                  part
                ),
              )}
      </p>
      {study && (
        <p className="translation">
          {splitByPhrases(study.translation, phrases.map((p) => p.target)).map((segment, i) =>
            segment.word === null ? (
              segment.text
            ) : (
              <span
                key={i}
                className={`${levelClass(wordKey(language, phrases[segment.word].source))} ${pairClass(segment.word)}`}
              >
                {segment.text}
              </span>
            ),
          )}
        </p>
      )}
    </div>
  );
});
