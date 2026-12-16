"use client";

import { useState, type FormEvent } from "react";
import { accessStore } from "@/lib/translation-api";

/** Pede a senha do app. Só aparece na versão publicada na internet. */
export function PasswordForm({ onSubmit }: { onSubmit: () => void }) {
  const { password: rejected } = accessStore.use();
  const [password, setPassword] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    accessStore.set({ password: password.trim(), needed: false });
    onSubmit();
  }

  return (
    <form className="password" onSubmit={submit}>
      <label htmlFor="app-password">
        {rejected ? "Senha incorreta. Tente de novo:" : "Digite a senha do app para traduzir:"}
      </label>
      <input
        id="app-password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button className="button">Entrar</button>
    </form>
  );
}
