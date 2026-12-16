import { getAccessToken } from "./spotify-auth";

export type Track = {
  kind: "track";
  id: string;
  title: string;
  artists: string;
  mainArtist: string; // só o primeiro: é por ele que a letra é buscada
  album: string;
  coverUrl: string | null;
  durationMs: number;
  progressMs: number; // posição que o Spotify informou...
  receivedAt: number; // ...no momento em que a resposta chegou (Date.now())
  isPlaying: boolean;
};

export type NowPlaying =
  | Track
  | { kind: "nothing" } // nada tocando, ou Spotify fechado
  | { kind: "other"; type: string }; // anúncio, podcast etc.

export class NotLoggedInError extends Error {}

export class RateLimitError extends Error {
  retryAfterMs: number;
  constructor(retryAfterMs: number) {
    super("O Spotify pediu para esperar um pouco antes de consultar de novo.");
    this.retryAfterMs = retryAfterMs;
  }
}

/** Chama a API do player, renovando o login se preciso. */
async function player(path: string, method = "GET"): Promise<Response> {
  const request = (token: string) =>
    fetch(`https://api.spotify.com/v1/me/player/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

  let token = await getAccessToken();
  if (!token) throw new NotLoggedInError();
  let res = await request(token);
  if (res.status === 401) {
    // Token recusado: renova uma vez e tenta de novo.
    token = await getAccessToken(true);
    if (!token) throw new NotLoggedInError();
    res = await request(token);
  }
  if (res.status === 429) {
    const seconds = Number(res.headers.get("Retry-After")) || 5;
    throw new RateLimitError(seconds * 1000);
  }
  return res;
}

export type PlayerCommand = "play" | "pause" | "next" | "previous";

/** Controla o aparelho em que a música está tocando. */
export async function sendCommand(command: PlayerCommand) {
  const res = await player(command, command === "play" || command === "pause" ? "PUT" : "POST");
  if (res.ok) return;
  if (res.status === 404) throw new Error("Abra o Spotify no celular ou no PC e tente de novo.");
  if (res.status === 403) throw new Error("O Spotify não permitiu este comando agora.");
  throw new Error(`O Spotify respondeu com erro ${res.status}.`);
}

/** Pergunta ao Spotify o que está tocando agora e em que ponto da música. */
export async function getNowPlaying(): Promise<NowPlaying> {
  const res = await player("currently-playing");
  if (res.status === 204) return { kind: "nothing" };
  if (res.status === 403) {
    throw new Error("O Spotify recusou o acesso (403). Confira se você entrou com a mesma conta Premium do painel.");
  }
  if (!res.ok) throw new Error(`O Spotify respondeu com erro ${res.status}.`);

  const receivedAt = Date.now();
  const data = await res.json();
  const item = data.item;

  if (data.currently_playing_type !== "track" || !item) {
    return { kind: "other", type: data.currently_playing_type ?? "unknown" };
  }

  return {
    kind: "track",
    id: item.id ?? `local:${item.name}`,
    title: item.name,
    artists: (item.artists ?? []).map((a: { name: string }) => a.name).join(", "),
    mainArtist: item.artists?.[0]?.name ?? "",
    album: item.album?.name ?? "",
    coverUrl: item.album?.images?.[0]?.url ?? null,
    durationMs: item.duration_ms,
    progressMs: data.progress_ms ?? 0,
    receivedAt,
    isPlaying: Boolean(data.is_playing),
  };
}
