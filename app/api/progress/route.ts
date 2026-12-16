// Guarda no banco as respostas e os flashcards, para aparecerem em todos os aparelhos.
import { denyAccess } from "@/lib/access";
import { fail, readJson } from "@/lib/ai";
import { hasDb, loadProgress, saveProgress } from "@/lib/db";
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
  const denied = denyAccess(request);
  if (denied) return denied;
  if (!hasDb()) return new Response(null, { status: 204 }); // sem banco, fica só no navegador

  const body = await readJson(request);
  if (!Array.isArray(body?.changes) || body.changes.length > MAX_CHANGES || !body.changes.every(isChange)) {
    return fail("Pedido inválido.", 400);
  }

  try {
    if (body.changes.length > 0) await saveProgress(body.changes);
    return Response.json({ entries: body.load ? await loadProgress() : [] });
  } catch (e) {
    console.error("Erro ao sincronizar:", e);
    return fail("Não deu para acessar o banco. Seu progresso continua salvo neste navegador.", 502);
  }
}
