"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Level } from "@/lib/knowledge";

export type Direction = "left" | "up" | "right";
export type SwipeOption = { label: string; detail?: string; level: Level }; // level define a cor

const DIRECTIONS: Direction[] = ["left", "up", "right"];
const ARROWS: Record<Direction, string> = { left: "←", up: "↑", right: "→" };
const KEYS: Record<string, Direction> = { ArrowLeft: "left", ArrowUp: "up", ArrowRight: "right" };

const DRAG_START_PX = 8; // menos que isso é um clique, não um arrasto
const SWIPE_PX = 70; // distância para valer como resposta
const LEAVE_MS = 200; // o mesmo tempo da transição no CSS

function directionOf(x: number, y: number, min: number): Direction | null {
  if (-y > min && -y > Math.abs(x)) return "up";
  if (Math.abs(x) > min) return x < 0 ? "left" : "right";
  return null;
}

type SwipeDeckProps = {
  cardKey: string;
  options: Record<Direction, SwipeOption>;
  onAnswer: (direction: Direction) => void;
  onTap: () => void;
  next?: ReactNode; // o cartão que aparece atrás
  children: ReactNode;
};

/** Cartão que se responde arrastando para a esquerda, para cima ou para a direita, ou pelos botões. */
export function SwipeDeck({ cardKey, options, onAnswer, onTap, next, children }: SwipeDeckProps) {
  const [leaving, setLeaving] = useState<Direction | null>(null);

  function answer(direction: Direction) {
    if (leaving) return;
    setLeaving(direction);
    setTimeout(() => {
      setLeaving(null);
      onAnswer(direction);
    }, LEAVE_MS);
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const direction = KEYS[e.key];
    if (direction) {
      e.preventDefault(); // não rolar a página
      answer(direction);
    } else if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onTap();
    }
  }

  return (
    <div className="swipe" role="group" aria-label="Cartão" tabIndex={0} onKeyDown={onKeyDown}>
      <div className="swipe-stack">
        {next && (
          <div className="swipe-card behind" aria-hidden>
            {next}
          </div>
        )}
        <SwipeCard key={cardKey} options={options} leaving={leaving} onSwipe={answer} onTap={onTap}>
          {children}
        </SwipeCard>
      </div>
      <div className="swipe-options">
        {DIRECTIONS.map((direction) => {
          const { label, detail, level } = options[direction];
          return (
            <button key={direction} className={`swipe-option level-${level}`} onClick={() => answer(direction)}>
              <span aria-hidden>{ARROWS[direction]}</span>
              {label}
              {detail && <small>{detail}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type SwipeCardProps = {
  options: Record<Direction, SwipeOption>;
  leaving: Direction | null;
  onSwipe: (direction: Direction) => void;
  onTap: () => void;
  children: ReactNode;
};

function SwipeCard({ options, leaving, onSwipe, onTap, children }: SwipeCardProps) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);

  function onPointerDown(e: PointerEvent) {
    if (leaving || e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY };
    moved.current = false;
  }

  function onPointerMove(e: PointerEvent) {
    if (!start.current) return;
    const x = e.clientX - start.current.x;
    const y = e.clientY - start.current.y;
    if (!moved.current) {
      if (Math.hypot(x, y) < DRAG_START_PX) return;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId); // continua recebendo o arrasto fora do cartão
    }
    setDrag({ x, y });
  }

  function onPointerUp(e: PointerEvent) {
    if (!start.current) return;
    const direction = directionOf(e.clientX - start.current.x, e.clientY - start.current.y, SWIPE_PX);
    start.current = null;
    setDrag(null);
    if (moved.current && direction) onSwipe(direction);
  }

  function cancel() {
    start.current = null;
    setDrag(null);
  }

  const leaning = leaving ?? (drag && directionOf(drag.x, drag.y, SWIPE_PX / 3));
  const strength = leaving || !drag ? 1 : Math.min(1, Math.hypot(drag.x, drag.y) / SWIPE_PX);

  return (
    <div
      className={`swipe-card${drag ? " dragging" : ""}${leaving ? ` leaving-${leaving}` : ""}`}
      style={drag ? { transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 20}deg)` } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancel}
      onPointerLeave={() => {
        if (!moved.current) start.current = null;
      }}
      onClick={() => {
        if (!moved.current) onTap(); // soltar depois de arrastar não conta como clique
      }}
    >
      {leaning && (
        <span className={`stamp level-${options[leaning].level}`} style={{ opacity: strength }}>
          {options[leaning].label}
        </span>
      )}
      {children}
    </div>
  );
}
