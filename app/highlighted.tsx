import { splitByPhrases } from "@/lib/study";

/** Texto com um trecho destacado. */
export function Highlighted({ text, phrase }: { text: string; phrase: string }) {
  return splitByPhrases(text, [phrase]).map((segment, i) =>
    segment.word === null ? (
      segment.text
    ) : (
      <span key={i} className="c0">
        {segment.text}
      </span>
    ),
  );
}
