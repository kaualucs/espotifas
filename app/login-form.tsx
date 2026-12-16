"use client";

import { useState, type FormEvent } from "react";
import { enter } from "@/lib/account";

export function LoginForm({ notice }: { notice: string | null }) {
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await enter(String(form.get("email")), String(form.get("password")), create);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não deu para entrar.");
    }
    setBusy(false);
  }

  return (
    <main>
      <h1 className="brand">Inglês com música</h1>
      <p className="muted">Aprenda inglês e espanhol com as músicas que você ouve no Spotify.</p>
      <form className="form" onSubmit={submit}>
        <h2>{create ? "Criar conta" : "Entrar"}</h2>
        <label>
          E-mail
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Senha
          <input
            name="password"
            type="password"
            autoComplete={create ? "new-password" : "current-password"}
            minLength={create ? 8 : undefined}
            aria-describedby={create ? "password-hint" : undefined}
            required
          />
        </label>
        {create && (
          <p className="muted" id="password-hint">
            Pelo menos 8 caracteres. Guarde bem: ainda não dá para recuperar a senha por e-mail.
          </p>
        )}
        <p className="error" role="alert">
          {error}
        </p>
        <button className="button" disabled={busy}>
          {busy ? "Um momento…" : create ? "Criar conta" : "Entrar"}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setCreate(!create);
            setError(null);
          }}
        >
          {create ? "Já tenho conta" : "Ainda não tenho conta"}
        </button>
      </form>
    </main>
  );
}
