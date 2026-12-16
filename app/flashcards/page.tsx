"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent } from "react";
import {
  exportBackup,
  importBackup,
  nextInterval,
  postponeKnownCards,
  removeCard,
  reviewCard,
  useFlashcards,
  type Flashcard,
  type Grade,
} from "@/lib/flashcards";
import { knowledgeStore, type Level } from "@/lib/knowledge";
import { accessStore } from "@/lib/app-api";
import { syncStatus } from "@/lib/progress-sync";
import { Highlighted } from "../highlighted";
import { PasswordForm } from "../password-form";
import { SwipeDeck, type Direction, type SwipeOption } from "../swipe-deck";

const GRADES: Record<Direction, { grade: Grade; label: string; level: Level }> = {
  left: { grade: "again", label: "Errei", level: "no" },
  up: { grade: "hard", label: "Difícil", level: "unsure" },
  right: { grade: "easy", label: "Fácil", level: "yes" },
};

function intervalLabel(days: number) {
  if (days === 0) return "10 min";
  return days === 1 ? "1 dia" : `${days} dias`;
}

export default function FlashcardsPage() {
  const cards = useFlashcards();
  const knowledge = knowledgeStore.use();
  const needsPassword = accessStore.use().needed;
  const status = syncStatus.use();
  const [now, setNow] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  // Atualiza a hora, para os cartões reaparecerem quando vencerem.
  useEffect(() => {
    postponeKnownCards();
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 10_000);
    return () => clearInterval(timer);
  }, []);

  if (now === null) return null;

  const due = cards.filter((c) => c.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt);

  function download() {
    const url = URL.createObjectURL(new Blob([exportBackup()], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "flashcards.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const count = importBackup(await file.text());
      setNow(Date.now());
      setMessage(`Cartões importados: ${count}.`);
    } catch {
      setMessage("Este arquivo não é um backup de flashcards.");
    }
    input.value = ""; // permite escolher o mesmo arquivo de novo
  }

  return (
    <main className="flashcards">
      <nav className="top">
        <Link className="button ghost" href="/">
          Voltar à música
        </Link>
      </nav>
      <h1 className="brand">Flashcards</h1>
      {needsPassword && <PasswordForm />}

      {cards.length === 0 && (
        <p className="muted">Você ainda não guardou nenhuma palavra. Durante a música, as palavras que você marcar com “Não” ou “Não tenho certeza” aparecem aqui.</p>
      )}
      {cards.length > 0 && due.length === 0 && <p className="muted">Tudo revisado por agora. Volte mais tarde.</p>}
      {due.length > 0 && (
        <>
          <p className="muted">Para revisar: {due.length}</p>
          <Review card={due[0]} next={due[1]} />
        </>
      )}

      {cards.length > 0 && (
        <section className="deck">
          <h2>Minhas palavras ({cards.length})</h2>
          <ul>
            {cards.map((card) => (
              <li key={card.id}>
                <span>
                  <strong className={`level-${knowledge[card.id] ?? "no"}`}>{card.word}</strong> <span className="muted">{card.meaning}</span>
                </span>
                <button className="button ghost" aria-label={`Remover ${card.word}`} onClick={() => removeCard(card.id)}>
                  Remover
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions">
        {cards.length > 0 && (
          <button className="button ghost" onClick={download}>
            Exportar
          </button>
        )}
        <label className="button ghost">
          Importar
          <input className="sr-only" type="file" accept="application/json,.json" onChange={upload} />
        </label>
      </div>
      <p className="muted" role="status">
        {message}
      </p>
      {!needsPassword && (
        <p className="muted sync">
          {status === "ok" && "Progresso salvo no banco: aparece em todos os seus aparelhos."}
          {status === "off" && "Progresso salvo só neste navegador."}
          {status !== "ok" && status !== "off" && status}
        </p>
      )}
    </main>
  );
}

function Review({ card, next }: { card: Flashcard; next: Flashcard | undefined }) {
  const cardKey = `${card.id}-${card.dueAt}`;
  const [flippedKey, setFlippedKey] = useState<string | null>(null);
  const flipped = flippedKey === cardKey;

  const option = (direction: Direction): SwipeOption => {
    const { grade, label, level } = GRADES[direction];
    return { label, level, detail: intervalLabel(nextInterval(card.intervalDays, grade)) };
  };

  return (
    <section className="flashcard">
      <SwipeDeck
        cardKey={cardKey}
        options={{ left: option("left"), up: option("up"), right: option("right") }}
        onAnswer={(direction) => reviewCard(card.id, GRADES[direction].grade)}
        onTap={() => setFlippedKey(flipped ? null : cardKey)}
        next={next && <p className="front">{next.word}</p>}
      >
        <p className="front">{card.word}</p>
        <p className="context">
          <Highlighted text={card.verse} phrase={card.word} />
        </p>
        {flipped ? (
          <>
            <hr />
            <p className="back">{card.meaning}</p>
            {card.note && <p className="muted">{card.note}</p>}
            <p className="translation">
              <Highlighted text={card.translation} phrase={card.meaning} />
            </p>
            <p className="muted">
              {card.song}, {card.artist}
            </p>
          </>
        ) : (
          <p className="muted hint-tap">Clique no cartão para ver a resposta</p>
        )}
      </SwipeDeck>
    </section>
  );
}
