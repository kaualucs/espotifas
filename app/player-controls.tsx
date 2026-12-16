"use client";

import { useState } from "react";
import { sendCommand, type PlayerCommand } from "@/lib/spotify-api";
import { canControlPlayback, login } from "@/lib/spotify-auth";

type PlayerControlsProps = {
  isPlaying: boolean;
  onCommand: (command: PlayerCommand) => void; // chamado depois que o Spotify aceita
};

export function PlayerControls({ isPlaying, onCommand }: PlayerControlsProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quem entrou antes de os botões existirem ainda não deu essa permissão.
  if (!canControlPlayback()) {
    return (
      <div className="controls">
        <button className="button ghost" onClick={() => login()}>
          Liberar os botões de tocar e pular
        </button>
      </div>
    );
  }

  async function send(command: PlayerCommand) {
    setBusy(true);
    setError(null);
    try {
      await sendCommand(command);
      onCommand(command);
    } catch (e) {
      setError(e instanceof Error ? e.message : "O Spotify não respondeu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="controls">
        <button className="control" aria-label="Música anterior" disabled={busy} onClick={() => send("previous")}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M6 5h2.5v14H6zM19 5v14L9.5 12z" />
          </svg>
        </button>
        <button
          className="control main"
          aria-label={isPlaying ? "Pausar" : "Tocar"}
          disabled={busy}
          onClick={() => send(isPlaying ? "pause" : "play")}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d={isPlaying ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5v14l11-7z"} />
          </svg>
        </button>
        <button className="control" aria-label="Próxima música" disabled={busy} onClick={() => send("next")}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M15.5 5H18v14h-2.5zM5 5l9.5 7L5 19z" />
          </svg>
        </button>
      </div>
      {error && (
        <p className="error" role="status">
          {error}
        </p>
      )}
    </>
  );
}
