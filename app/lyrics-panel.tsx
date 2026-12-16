"use client";

import { useEffect, useState } from "react";
import { getLyrics, type Lyrics } from "@/lib/lyrics-api";
import type { Track } from "@/lib/spotify-api";
import { StudyLyrics } from "./study-lyrics";

/** Use com key={track.id}: assim, ao trocar de música, o painel começa do zero. */
export function LyricsPanel({ track }: { track: Track }) {
  const [lyrics, setLyrics] = useState<Lyrics | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getLyrics(track, controller.signal).then(setLyrics, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
    // "track" muda a cada consulta ao Spotify; a letra só precisa ser buscada uma vez por música.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, attempt]);

  if (failed) {
    return (
      <>
        <p className="error">Não deu para buscar a letra.</p>
        <button
          className="button ghost"
          onClick={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
        >
          Tentar de novo
        </button>
      </>
    );
  }
  if (!lyrics) return <p className="muted">Buscando a letra…</p>;
  if (lyrics.kind === "none") return <p className="muted">Não encontramos a letra desta música.</p>;
  if (lyrics.kind === "instrumental") return <p className="muted">Música instrumental, sem letra.</p>;
  return <StudyLyrics track={track} lyrics={lyrics} />;
}
