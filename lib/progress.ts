// Formato do progresso trocado entre o navegador e o servidor.

/** "k:" + palavra = resposta (Level); "c:" + palavra = flashcard. */
export type Entry = { key: string; value: unknown };

/** value null = apagado. updatedAt decide qual mudança vale quando dois aparelhos mexem na mesma palavra. */
export type Change = Entry & { updatedAt: number };

export const MAX_CHANGES = 1000; // por pedido
