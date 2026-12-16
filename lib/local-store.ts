// Guarda um valor no localStorage e avisa os componentes quando ele muda, inclusive em outra aba.
import { useSyncExternalStore } from "react";

export function createLocalStore<T>(key: string, empty: T, parse: (data: unknown) => T) {
  let value: T | null = null;
  const listeners = new Set<() => void>();
  let changeListener: ((before: T, after: T) => void) | null = null;
  const notifyAll = () => listeners.forEach((notify) => notify());

  function get(): T {
    if (value === null) {
      try {
        const json = localStorage.getItem(key);
        value = json === null ? empty : parse(JSON.parse(json));
      } catch {
        value = empty;
      }
    }
    return value;
  }

  function set(next: T) {
    const before = get();
    localStorage.setItem(key, JSON.stringify(next));
    value = next;
    notifyAll();
    changeListener?.(before, next);
  }

  // Outra aba mexeu: descarta a cópia em memória e lê de novo.
  function onStorage(e: StorageEvent) {
    if (e.key !== key && e.key !== null) return;
    value = null;
    notifyAll();
  }

  function subscribe(notify: () => void) {
    if (listeners.size === 0) {
      value = null; // pode ter mudado em outra aba enquanto ninguém escutava
      window.addEventListener("storage", onStorage);
    }
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  }

  /** Avisa a cada mudança feita nesta aba. */
  function onChange(listener: (before: T, after: T) => void) {
    changeListener = listener;
  }

  return { get, set, onChange, use: () => useSyncExternalStore(subscribe, get, () => empty) };
}
