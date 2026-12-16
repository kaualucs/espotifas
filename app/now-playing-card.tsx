"use client";

import { useEffect, useState } from "react";
import type { PlayerCommand, Track } from "@/lib/spotify-api";
import { PlayerControls } from "./player-controls";

/**
 * Posição estimada da música neste instante.
 * O Spotify só informa a posição a cada consulta (a cada 3 s). Entre uma consulta e outra,
 * somamos o tempo que passou desde a resposta. É esse número que vai sincronizar a letra no passo 2.
 */
export function usePlaybackPosition(track: Track) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!track.isPlaying) return;
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [track.isPlaying, track.receivedAt]);

  const elapsed = track.isPlaying ? Math.max(0, now - track.receivedAt) : 0;
  return Math.min(track.durationMs, track.progressMs + elapsed);
}

function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

type NowPlayingCardProps = { track: Track; onCommand: (command: PlayerCommand) => void };

export function NowPlayingCard({ track, onCommand }: NowPlayingCardProps) {
  const position = usePlaybackPosition(track);
  const percent = track.durationMs > 0 ? (position / track.durationMs) * 100 : 0;

  return (
    <section className="card">
      {track.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cover" src={track.coverUrl} alt={`Capa de ${track.album}`} />
      ) : (
        <div className="cover" aria-hidden />
      )}

      <div className="info">
        <p className="label">{track.isPlaying ? "Tocando agora" : "Pausado"}</p>
        <h1 className="title" title={track.title}>
          {track.title}
        </h1>
        <p className="artist">{track.artists}</p>

        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
          <div className="fill" style={{ width: `${percent}%` }} />
        </div>
        <div className="times">
          <span>{formatTime(position)}</span>
          <span>{formatTime(track.durationMs)}</span>
        </div>
        <PlayerControls isPlaying={track.isPlaying} onCommand={onCommand} />
      </div>
    </section>
  );
}
