"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { hasClientId, isLoggedIn, login, logout } from "@/lib/spotify-auth";
import { getNowPlaying, NotLoggedInError, RateLimitError, type NowPlaying, type PlayerCommand } from "@/lib/spotify-api";
import { LyricsPanel } from "./lyrics-panel";
import { NowPlayingCard } from "./now-playing-card";

const AFTER_COMMAND_MS = 500; // tempo para o Spotify aplicar o comando
const POLL_MS = 3000; // consultar mais rápido que isso só gasta a cota da API

export default function Home() {
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollNow = useRef<() => void>(() => {});

  // O login fica salvo no navegador, então só dá pra ler depois que a página carrega.
  useEffect(() => {
    // O Spotify não aceita "localhost" no login: se a página abriu por ele, troca para 127.0.0.1.
    if (window.location.hostname === "localhost") {
      window.location.replace(window.location.href.replace("//localhost", "//127.0.0.1"));
      return;
    }
    setLoggedIn(isLoggedIn());
    setReady(true);
  }, []);

  // Consulta o Spotify a cada 3 s enquanto a aba estiver visível.
  useEffect(() => {
    if (!loggedIn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let busy = false;

    async function poll() {
      clearTimeout(timer);
      if (stopped || busy || document.visibilityState === "hidden") return;
      busy = true;
      let next = POLL_MS;
      try {
        const data = await getNowPlaying();
        if (stopped) return;
        setNowPlaying(data);
        setError(null);
        // Música acabando: consulta logo depois do fim, pra trocar de faixa sem atraso.
        if (data.kind === "track" && data.isPlaying) {
          const left = data.durationMs - data.progressMs;
          if (left < POLL_MS) next = Math.max(left + 300, 500);
        }
      } catch (e) {
        if (e instanceof NotLoggedInError) {
          setLoggedIn(false);
          return;
        }
        if (e instanceof RateLimitError) next = e.retryAfterMs;
        setError(e instanceof Error ? e.message : "Erro desconhecido.");
      } finally {
        busy = false;
      }
      if (!stopped) timer = setTimeout(poll, next);
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") poll();
    };

    pollNow.current = poll;
    poll();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopped = true;
      pollNow.current = () => {};
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [loggedIn]);

  function onCommand(command: PlayerCommand) {
    if (command === "play" || command === "pause") {
      // Mostra o efeito na hora, sem esperar a próxima consulta.
      setNowPlaying((track) => {
        if (track?.kind !== "track") return track;
        const now = Date.now();
        const progressMs = track.isPlaying ? track.progressMs + now - track.receivedAt : track.progressMs;
        return { ...track, progressMs, receivedAt: now, isPlaying: command === "play" };
      });
    }
    setTimeout(() => pollNow.current(), AFTER_COMMAND_MS);
  }

  if (!ready) return null;

  if (!hasClientId()) {
    return (
      <main>
        <p className="hint">
          Falta o Client ID. Copie o arquivo <code>.env.local.example</code> para <code>.env.local</code>, cole o
          Client ID do painel do Spotify e reinicie o <code>npm run dev</code>.
        </p>
      </main>
    );
  }

  if (!loggedIn) {
    return (
      <main>
        <h1 className="brand">Inglês com música</h1>
        <button className="button" onClick={() => login()}>
          Entrar com Spotify
        </button>
      </main>
    );
  }

  return (
    <main>
      <nav className="top">
        <Link className="button ghost" href="/flashcards">
          Flashcards
        </Link>
        <button
          className="button ghost"
          onClick={() => {
            logout();
            setNowPlaying(null);
            setLoggedIn(false);
          }}
        >
          Sair
        </button>
      </nav>

      {nowPlaying === null && !error && <p className="muted">Procurando o que está tocando…</p>}
      {nowPlaying?.kind === "nothing" && <p className="muted">Nada tocando. Dê play no Spotify, no celular ou no PC.</p>}
      {nowPlaying?.kind === "other" && <p className="muted">Tocando um anúncio ou podcast. Espere a próxima música.</p>}
      {nowPlaying?.kind === "track" && (
        <>
          <NowPlayingCard track={nowPlaying} onCommand={onCommand} />
          <LyricsPanel key={nowPlaying.id} track={nowPlaying} />
        </>
      )}
      {error && <p className="error">{error}</p>}
    </main>
  );
}
