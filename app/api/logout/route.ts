import { endSession } from "@/lib/access";

export async function POST() {
  await endSession();
  return Response.json({ ok: true });
}
