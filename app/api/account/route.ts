// Dados da conta: o Client ID do Spotify e a chave do Gemini de cada pessoa.
import { requireAccount, toInfo } from "@/lib/access";
import { updateAccount, type AccountRow } from "@/lib/db";
import { fail, failFromDb, readJson } from "@/lib/http";
import { encrypt } from "@/lib/secrets";

const MAX_KEY = 200;

export async function GET() {
  const account = await requireAccount();
  return account instanceof Response ? account : Response.json(toInfo(account));
}

/** Pergunta ao Google se a chave vale, sem gastar a cota. Só recusa quando ele recusar. */
async function isRejected(key: string) {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(10_000),
    });
    return [400, 401, 403].includes(res.status);
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const account = await requireAccount();
  if (account instanceof Response) return account;
  if (!account.userId) return fail("No PC, as chaves ficam no arquivo .env.local.", 400);

  const body = await readJson(request);
  if (typeof body?.clientId !== "string" || typeof body.geminiKey !== "string") return fail("Pedido inválido.", 400);
  const clientId = body.clientId.trim().toLowerCase();
  const geminiKey = body.geminiKey.trim() || account.geminiKey; // vazia = manter a atual

  if (!/^[0-9a-f]{32}$/.test(clientId)) {
    return fail("O Client ID do Spotify tem 32 letras e números. Copie de novo no painel.", 400);
  }
  if (!geminiKey) return fail("Falta a chave do Gemini.", 400);
  const changes: Partial<AccountRow> = { spotify_client_id: clientId };
  if (geminiKey !== account.geminiKey) {
    if (!/^[\x21-\x7e]+$/.test(geminiKey) || geminiKey.length > MAX_KEY || (await isRejected(geminiKey))) {
      return fail("O Google não aceitou esta chave do Gemini. Copie de novo no AI Studio.", 400);
    }
    changes.gemini_key = encrypt(geminiKey, account.userId);
  }

  try {
    await updateAccount(account.userId, changes);
    return Response.json(toInfo({ ...account, clientId, geminiKey }));
  } catch (e) {
    return failFromDb(e);
  }
}
