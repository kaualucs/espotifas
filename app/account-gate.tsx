"use client";

import { useEffect, useState, type ReactNode } from "react";
import { loadAccount } from "@/lib/account";
import { accountStore, SignedOutError } from "@/lib/app-api";
import { KeysForm } from "./keys-form";
import { LeaveButton } from "./leave-button";
import { LoginForm } from "./login-form";

/** Só mostra a tela para quem entrou na conta e já cadastrou as chaves. */
export function AccountGate({ children }: { children: ReactNode }) {
  const account = accountStore.use();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // O Spotify não aceita "localhost" no login: se a página abriu por ele, troca para 127.0.0.1.
    if (window.location.hostname === "localhost") {
      window.location.replace(window.location.href.replace("//localhost", "//127.0.0.1"));
      return;
    }
    loadAccount()
      .catch((e: Error) => {
        if (!(e instanceof SignedOutError)) setError(e.message);
      })
      .finally(() => setChecked(true));
  }, []);

  if (!account) return checked && <LoginForm notice={error} />;

  // Sem banco (só no PC), as chaves vêm do .env.local.
  if (!account.userId && !account.clientId) {
    return (
      <main>
        <p className="hint">
          Falta o Client ID. Copie o arquivo <code>.env.local.example</code> para <code>.env.local</code>, cole o
          Client ID do painel do Spotify e reinicie o <code>npm run dev</code>.
        </p>
      </main>
    );
  }
  if (account.userId && !(account.clientId && account.hasGeminiKey)) {
    return (
      <main>
        <nav className="top">
          <LeaveButton />
        </nav>
        <h1 className="brand">Falta só conectar</h1>
        <p className="muted">São duas chaves gratuitas, só suas. Você faz isso uma vez.</p>
        <KeysForm account={account} />
      </main>
    );
  }
  return children;
}
