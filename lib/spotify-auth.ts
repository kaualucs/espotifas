// Login com o Spotify usando "Authorization Code + PKCE".
// É o fluxo indicado para apps que rodam no navegador: não precisa do Client Secret.
import { accountStore } from "./app-api";

const CONTROL_SCOPE = "user-modify-playback-state"; // pausar e pular (exige Premium)
const SCOPES = ["user-read-currently-playing", CONTROL_SCOPE];

const KEYS = {
  verifier: "sp_code_verifier",
  state: "sp_state",
  access: "sp_access_token",
  refresh: "sp_refresh_token",
  expiresAt: "sp_expires_at",
  scope: "sp_scope",
} as const;

type TokenResponse = {
  access_token: string;
  expires_in: number; // em segundos
  refresh_token?: string;
  scope?: string; // permissões que a pessoa deu, separadas por espaço
};

class TokenError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Cada pessoa usa o app que criou no painel do Spotify. */
function clientId() {
  return accountStore.get()?.clientId ?? "";
}

export function redirectUri() {
  return `${window.location.origin}/callback`;
}

function randomString(length: number) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const values = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values, (v) => chars[v % chars.length]).join("");
}

async function codeChallenge(verifier: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/** Manda o usuário para a tela de login do Spotify. */
export async function login() {
  const verifier = randomString(64);
  const state = randomString(16);
  localStorage.setItem(KEYS.verifier, verifier);
  localStorage.setItem(KEYS.state, state);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId(),
    scope: SCOPES.join(" "),
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: await codeChallenge(verifier),
    state,
  });
  window.location.assign(`https://accounts.spotify.com/authorize?${params}`);
}

async function requestToken(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId(), ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TokenError(data.error_description || data.error || `Erro ${res.status} no login.`, res.status);
  }
  return data as TokenResponse;
}

function saveTokens(tokens: TokenResponse) {
  localStorage.setItem(KEYS.access, tokens.access_token);
  localStorage.setItem(KEYS.expiresAt, String(Date.now() + tokens.expires_in * 1000));
  if (tokens.scope) localStorage.setItem(KEYS.scope, tokens.scope);
  // Ao renovar, o Spotify pode mandar um refresh token novo. Se mandar, ele substitui o antigo.
  if (tokens.refresh_token) localStorage.setItem(KEYS.refresh, tokens.refresh_token);
}

/** Roda na página /callback: troca o "code" que o Spotify devolveu pelos tokens. */
export async function finishLogin(search: string) {
  const params = new URLSearchParams(search);
  const error = params.get("error");
  if (error) {
    throw new Error(error === "access_denied" ? "Você cancelou o login." : `O Spotify recusou o login: ${error}`);
  }

  const code = params.get("code");
  const verifier = localStorage.getItem(KEYS.verifier);
  if (!code || !verifier) throw new Error("Login incompleto. Volte e clique em entrar de novo.");
  if (params.get("state") !== localStorage.getItem(KEYS.state)) {
    throw new Error("A resposta do login não bate com o pedido. Volte e tente de novo.");
  }

  const tokens = await requestToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(),
    code_verifier: verifier,
  });
  saveTokens(tokens);
  localStorage.removeItem(KEYS.verifier);
  localStorage.removeItem(KEYS.state);
}

export function isLoggedIn() {
  return localStorage.getItem(KEYS.refresh) !== null || localStorage.getItem(KEYS.access) !== null;
}

/** Se a pessoa já deu permissão para pausar e pular músicas. */
export function canControlPlayback() {
  return (localStorage.getItem(KEYS.scope) ?? "").split(" ").includes(CONTROL_SCOPE);
}

export function logout() {
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
}

let refreshing: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(KEYS.refresh);
  if (!refreshToken) {
    logout();
    return null;
  }
  try {
    const tokens = await requestToken({ grant_type: "refresh_token", refresh_token: refreshToken });
    saveTokens(tokens);
    return tokens.access_token;
  } catch (e) {
    // 400 = refresh token vencido (dura 6 meses) ou acesso revogado: precisa entrar de novo.
    if (e instanceof TokenError && e.status === 400) {
      logout();
      return null;
    }
    throw e; // erro de rede: a próxima consulta tenta de novo
  }
}

/** Devolve um access token válido, renovando quando falta menos de 1 minuto para vencer. */
export async function getAccessToken(forceRefresh = false): Promise<string | null> {
  const token = localStorage.getItem(KEYS.access);
  const expiresAt = Number(localStorage.getItem(KEYS.expiresAt) ?? 0);
  if (!forceRefresh && token && Date.now() < expiresAt - 60_000) return token;

  if (!refreshing) {
    refreshing = refreshAccessToken().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}
