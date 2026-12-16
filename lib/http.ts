// Respostas e erros comuns das rotas do servidor.

/** Erro com mensagem pronta para mostrar na tela. */
export class UserError extends Error {}

export function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

/** Lê o corpo do pedido. Exigir JSON impede que outro site aberto no navegador use a sua conta. */
export async function readJson(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  return request.json().catch(() => null);
}

export function failFromDb(e: unknown) {
  if (e instanceof UserError) return fail(e.message, 400);
  console.error("Erro no banco:", e);
  return fail("Não deu para acessar o banco. Tente de novo em alguns minutos.", 502);
}
