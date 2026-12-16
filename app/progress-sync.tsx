"use client";

import { useEffect } from "react";
import { accountStore } from "@/lib/app-api";
import { sync } from "@/lib/progress-sync";

/** Sincroniza ao abrir o app, ao voltar para a aba e ao entrar na conta. */
export function ProgressSync() {
  const userId = accountStore.use()?.userId;

  useEffect(() => {
    if (!userId) return;
    sync(true);
    const onVisibilityChange = () => sync(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [userId]);

  return null;
}
