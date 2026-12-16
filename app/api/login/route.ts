// Entra numa conta ou cria uma nova.
import { noDb, startSession } from "@/lib/access";
import { createUser, hasDb, signIn } from "@/lib/db";
import { fail, failFromDb, readJson } from "@/lib/http";

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72; // limite do Supabase

export async function POST(request: Request) {
  if (!hasDb()) return noDb();

  const body = await readJson(request);
  if (typeof body?.email !== "string" || typeof body.password !== "string") return fail("Pedido inválido.", 400);
  const email = body.email.trim().toLowerCase();
  const { password } = body;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return fail("Este e-mail não é válido.", 400);
  if (body.create && password.length < MIN_PASSWORD) {
    return fail(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`, 400);
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD) return fail("Esta senha é longa demais.", 400);

  try {
    const userId = await (body.create ? createUser : signIn)(email, password);
    await startSession(request, userId, email);
    return Response.json({ ok: true });
  } catch (e) {
    return failFromDb(e);
  }
}
