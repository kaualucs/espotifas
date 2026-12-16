"use client";

import { useEffect } from "react";
import { accessStore } from "@/lib/app-api";
import { sync } from "@/lib/progress-sync";

/** Sincroniza ao abrir o app, ao voltar para a aba e quando a senha muda. */
export function ProgressSync() {
  const { password } = accessStore.use();

  useEffect(() => {
    sync(true);
    const onVisibilityChange = () => sync(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [password]);

  return null;
}
