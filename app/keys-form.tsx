"use client";

import { useState, type FormEvent } from "react";
import { saveKeys } from "@/lib/account";
import type { AccountInfo } from "@/lib/app-api";
import { redirectUri } from "@/lib/spotify-auth";

/** Client ID do Spotify e chave do Gemini, com o passo a passo para conseguir cada um. */
export function KeysForm({ account }: { account: AccountInfo }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    setMessage(null);
    try {
      await saveKeys(String(form.get("clientId")), String(form.get("geminiKey")));
      (element.elements.namedItem("geminiKey") as HTMLInputElement).value = "";
      setMessage({ ok: true, text: "Salvo." });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Não deu para salvar." });
    }
    setBusy(false);
  }

  return (
    <form className="form wide" onSubmit={submit}>
      <h2>1. Spotify</h2>
      <ol>
        <li>
          Abra o{" "}
          <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
            painel do Spotify
          </a>{" "}
          e entre com a sua conta. Ela precisa ser Premium.
        </li>
        <li>
          Clique em <strong>Create app</strong> e invente um nome e uma descrição.
        </li>
        <li>
          Em <strong>Redirect URI</strong>, cole este endereço:
          <span className="copy">
            <code>{redirectUri()}</code>
            <button
              type="button"
              className="button ghost"
              onClick={() => navigator.clipboard.writeText(redirectUri()).then(() => setCopied(true))}
            >
              {copied ? "Copiado" : "Copiar"}
            </button>
          </span>
        </li>
        <li>
          Aceite os termos e clique em <strong>Save</strong>. Se ele perguntar qual API você vai usar, marque Web API.
        </li>
        <li>
          Copie o <strong>Client ID</strong> do app. O Client Secret não é necessário.
        </li>
      </ol>
      <label>
        Client ID do Spotify
        <input name="clientId" defaultValue={account.clientId} autoComplete="off" spellCheck={false} required />
      </label>

      <h2>2. Gemini</h2>
      <ol>
        <li>
          Abra o{" "}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Google AI Studio
          </a>{" "}
          e entre com a sua conta do Google.
        </li>
        <li>Crie uma chave de API e copie. O plano gratuito já serve.</li>
      </ol>
      <label>
        Chave do Gemini
        <input
          name="geminiKey"
          type="password"
          autoComplete="off"
          placeholder={account.hasGeminiKey ? "Já cadastrada. Deixe vazio para manter." : undefined}
          required={!account.hasGeminiKey}
        />
      </label>
      <p className="muted">A chave fica guardada com criptografia e só é usada para as suas traduções.</p>

      <p className={message?.ok ? "muted" : "error"} role="status">
        {message?.text}
      </p>
      <button className="button" disabled={busy}>
        {busy ? "Conferindo…" : "Salvar"}
      </button>
    </form>
  );
}
