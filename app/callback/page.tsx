"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { finishLogin } from "@/lib/spotify-auth";

// O Spotify manda o usuário de volta pra cá depois do login, com um "code" na URL.
export default function Callback() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // Em modo dev o React roda os efeitos duas vezes, e o "code" só pode ser usado uma vez.
    if (started.current) return;
    started.current = true;

    finishLogin(window.location.search)
      .then(() => window.location.replace("/"))
      .catch((e) => setError(e instanceof Error ? e.message : "Erro desconhecido no login."));
  }, []);

  return (
    <main>
      {error ? (
        <>
          <p className="error">{error}</p>
          <Link className="button" href="/">
            Voltar
          </Link>
        </>
      ) : (
        <p className="muted">Conectando ao Spotify…</p>
      )}
    </main>
  );
}
