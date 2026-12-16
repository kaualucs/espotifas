// Guarda no banco as respostas e os flashcards de cada conta, para aparecerem em todos os aparelhos.
import { requireAccount } from "@/lib/access";
import { loadProgress, saveProgress } from "@/lib/db";
import { fail, readJson, UserError } from "@/lib/http";
import { MAX_CHANGES, type Change } from "@/lib/progress";

const MAX_KEY = 200;
const MAX_VALUE = 5000;

function isChange(c: Partial<Change> | null): c is Change {
  return (
    !!c &&
    typeof c.key === "string" &&
    /^[kc]:/.test(c.key) &&
    c.key.length <= MAX_KEY &&
    Number.isSafeInteger(c.updatedAt) &&
    c.value !== undefined &&
    JSON.stringify(c.value).length <= MAX_VALUE
  );
}

export async function POST(request: Request) {
  const account = await requireAccount();
  if (account instanceof Response) return account;
  if (!account.userId) return fail("Este app está sem banco.", 400);

  const body = await readJson(request);
  if (!Array.isArray(body?.changes) || body.changes.length > MAX_CHANGES || !body.changes.every(isChange)) {
    return fail("Pedido inválido.", 400);
  }
  // Outra aba entrou em outra conta: não mistura o progresso das duas.
  if (body.userId !== account.userId) return fail("A conta mudou em outra aba. Recarregue a página.", 409);

  try {
    if (body.changes.length > 0) await saveProgress(account.userId, body.changes);
    return Response.json({ entries: body.load ? await loadProgress(account.userId) : [] });
  } catch (e) {
    console.error("Erro ao sincronizar:", e);
    const message = e instanceof UserError ? e.message : "Não deu para acessar o banco.";
    return fail(`${message} Seu progresso continua salvo neste navegador.`, 502);
  }
}
