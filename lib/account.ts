// Entrar, sair e mudar os dados da conta, no navegador.
import { accountStore, get, post, type AccountInfo } from "./app-api";
import { claimLocalData, sync } from "./progress-sync";
import { logout as disconnectSpotify } from "./spotify-auth";

function setAccount(next: AccountInfo) {
  const before = accountStore.get();
  if (next.userId && !claimLocalData(next.userId)) disconnectSpotify(); // era de outra pessoa
  else if (before && before.clientId !== next.clientId) disconnectSpotify(); // o login vale só para o app antigo
  accountStore.set(next);
}

/** Busca a conta no servidor. */
export async function loadAccount() {
  try {
    const account = await get<AccountInfo>("/api/account");
    if (account) setAccount(account);
  } catch (e) {
    if (accountStore.get()) return; // sem internet: segue com a cópia do navegador
    throw e;
  }
}

export async function enter(email: string, password: string, create: boolean) {
  await post("/api/login", { email, password, create });
  await loadAccount();
}

export async function saveKeys(clientId: string, geminiKey: string) {
  const account = await post<AccountInfo>("/api/account", { clientId, geminiKey });
  if (account) setAccount(account);
}

export async function leave() {
  await sync(false); // sobe o que ainda não subiu
  await post("/api/logout", {});
  disconnectSpotify();
  accountStore.set(null);
}
