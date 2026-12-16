// Busca a letra na LRCLIB (lrclib.net): gratuita e sem chave.
import type { Track } from "./spotify-api";

export type LyricLine = { timeMs: number; text: string };

export type Lyrics =
  | { kind: "synced"; lines: LyricLine[] }
  | { kind: "plain"; text: string } // tem a letra, mas sem os tempos
  | { kind: "instrumental" }
  | { kind: "none" };

type LrclibEntry = {
  duration: number; // em segundos
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
};

const BASE_URL = "https://lrclib.net/api";
// Versões com duração diferente (ao vivo, remix) deixariam a letra fora de sincronia.
const MAX_DURATION_DIFF_S = 3;

/** Converte o formato LRC ("[01:23.45] texto") em linhas com o tempo em milissegundos. */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    // Tira os tempos da linha e, se houver, os de cada palavra (<01:23.45>).
    const text = raw.replace(/\[[^\]]*\d:\d[^\]]*\]|<\d+:\d+(?:\.\d+)?>/g, "").replace(/\s+/g, " ").trim();
    for (const [, minutes, seconds] of stamps) {
      lines.push({ timeMs: Math.round((Number(minutes) * 60 + Number(seconds)) * 1000), text });
    }
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

async function query<T>(path: string, params: Record<string, string>, signal: AbortSignal): Promise<T | null> {
  const res = await fetch(`${BASE_URL}/${path}?${new URLSearchParams(params)}`, { signal });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`A LRCLIB respondeu com erro ${res.status}.`);
  return res.json();
}

function toLyrics(entry: LrclibEntry | null | undefined): Lyrics {
  if (!entry) return { kind: "none" };
  if (entry.syncedLyrics) {
    const lines = parseLrc(entry.syncedLyrics);
    if (lines.length > 0) return { kind: "synced", lines };
  }
  if (entry.plainLyrics) return { kind: "plain", text: entry.plainLyrics };
  return entry.instrumental ? { kind: "instrumental" } : { kind: "none" };
}

export async function getLyrics(track: Track, signal: AbortSignal): Promise<Lyrics> {
  const names = { track_name: track.title, artist_name: track.mainArtist };
  const durationS = track.durationMs / 1000;

  const exact = toLyrics(
    await query<LrclibEntry>(
      "get",
      { ...names, album_name: track.album, duration: String(Math.round(durationS)) },
      signal,
    ),
  );
  if (exact.kind === "synced" || exact.kind === "instrumental") return exact;

  // Não achou sincronizada com o álbum exato: procura a mesma gravação em outros álbuns.
  const found = (await query<LrclibEntry[]>("search", names, signal)) ?? [];
  const sameLength = found
    .filter((e) => Math.abs(e.duration - durationS) <= MAX_DURATION_DIFF_S)
    .sort((a, b) => Math.abs(a.duration - durationS) - Math.abs(b.duration - durationS));
  const synced = toLyrics(sameLength.find((e) => e.syncedLyrics));
  if (synced.kind === "synced") return synced;
  return exact.kind === "none" ? toLyrics(sameLength[0]) : exact;
}
