// Mantém respostas e flashcards iguais em todos os aparelhos.
// O navegador continua sendo a cópia principal em uso: sem internet ou sem banco, o app funciona igual
// e as mudanças esperam numa lista de pendentes.
import { accountStore, post } from "./app-api";
import { cardStore, parseCards, type Flashcard } from "./flashcards";
import { knowledgeStore, parseKnowledge } from "./knowledge";
import { createLocalStore } from "./local-store";
import { MAX_CHANGES, type Change, type Entry } from "./progress";

const PENDING_KEY = "sync_pending";
const OWNER_KEY = "data_owner"; // conta dona do progresso guardado neste navegador
const PUSH_DELAY_MS = 1500; // junta várias respostas seguidas num pedido só
const OLDEST = 1; // o que existia antes da primeira sincronização perde para o que já está no banco

type Pending = Record<string, number>; // chave -> quando mudou

/** "off": sem conta; "ok": tudo salvo; qualquer outro texto: o erro. */
export const syncStatus = createLocalStore<string>("sync_status", "off", String);

function localEntries(knowledge = knowledgeStore.get(), cards = cardStore.get()): Map<string, unknown> {
  return new Map<string, unknown>([
    ...Object.entries(knowledge).map(([key, level]): [string, unknown] => [`k:${key}`, level]),
    ...cards.map((card): [string, unknown] => [`c:${card.id}`, card]),
  ]);
}

function readPending(): Pending {
  const json = localStorage.getItem(PENDING_KEY);
  // Primeira vez neste navegador: tudo o que já existe precisa subir.
  if (json === null) return Object.fromEntries([...localEntries().keys()].map((key) => [key, OLDEST]));
  return JSON.parse(json);
}

function writePending(pending: Pending) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}

let applying = false; // gravando o que veio do banco: não é mudança da pessoa
let pushTimer: ReturnType<typeof setTimeout> | undefined;

function markChanged(before: Map<string, unknown>, after: Map<string, unknown>) {
  if (applying) return;
  const pending = readPending();
  const now = Date.now();
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(key) !== after.get(key)) pending[key] = now;
  }
  writePending(pending);
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => sync(false), PUSH_DELAY_MS);
}

knowledgeStore.onChange((before, after) => markChanged(localEntries(before, []), localEntries(after, [])));
cardStore.onChange((before, after) => markChanged(localEntries({}, before), localEntries({}, after)));

/** Passa o progresso deste navegador para a conta. Se era de outra, apaga a cópia local e devolve false. */
export function claimLocalData(userId: string): boolean {
  const owner = localStorage.getItem(OWNER_KEY);
  if (owner === userId) return true;
  if (owner === null) {
    localStorage.removeItem(PENDING_KEY); // de antes das contas: sobe tudo para a primeira que entrar
  } else {
    applying = true;
    try {
      knowledgeStore.set({});
      cardStore.set([]);
    } finally {
      applying = false;
    }
    writePending({});
  }
  localStorage.setItem(OWNER_KEY, userId);
  return owner === null;
}

/** Troca a cópia local pela do banco, preservando o que mudou aqui e ainda não subiu. */
function applyRemote(entries: Entry[], pending: Pending) {
  const merged = new Map(entries.map(({ key, value }) => [key, value]));
  const local = localEntries();
  for (const key of Object.keys(pending)) {
    if (local.has(key)) merged.set(key, local.get(key));
    else merged.delete(key);
  }
  const ofKind = (prefix: string) => [...merged].filter(([key]) => key.startsWith(prefix));
  applying = true;
  try {
    knowledgeStore.set(parseKnowledge(Object.fromEntries(ofKind("k:").map(([key, level]) => [key.slice(2), level]))));
    cardStore.set(parseCards(ofKind("c:").map(([, card]) => card as Flashcard)));
  } finally {
    applying = false;
  }
}

async function run(load: boolean) {
  const userId = accountStore.get()?.userId;
  if (!userId) return syncStatus.set("off");
  const sent = readPending();
  const local = localEntries();
  const changes: Change[] = Object.entries(sent).map(([key, updatedAt]) => ({
    key,
    value: local.get(key) ?? null,
    updatedAt,
  }));
  if (changes.length === 0 && !load) return;

  let entries: Entry[] = [];
  for (let i = 0; i === 0 || i < changes.length; i += MAX_CHANGES) {
    const isLast = i + MAX_CHANGES >= changes.length;
    const body = { userId, changes: changes.slice(i, i + MAX_CHANGES), load: load && isLast };
    const result = await post<{ entries: Entry[] }>("/api/progress", body);
    entries = result?.entries ?? [];
  }

  if (accountStore.get()?.userId !== userId) return; // trocou de conta durante o envio

  // O que mudou durante o envio continua pendente.
  const pending = Object.fromEntries(Object.entries(readPending()).filter(([key, at]) => sent[key] !== at));
  writePending(pending);
  if (load) applyRemote(entries, pending);
  syncStatus.set("ok");
}

let queue: Promise<void> = Promise.resolve();

/** Envia as mudanças daqui e, com load, busca as dos outros aparelhos. Um pedido por vez. */
export function sync(load: boolean) {
  queue = queue
    .then(() => run(load))
    .catch((e) => syncStatus.set(e instanceof Error ? e.message : "Não deu para sincronizar."));
  return queue;
}
