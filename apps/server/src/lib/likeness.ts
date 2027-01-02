/** Two texts share at least this part of their words to be taken for the same one. */
export const SIMILAR = 0.5;

const MIN_WORD = 4;

/** What a text is about: its longer words without names of files, numbers and endings. */
export function wordsOf(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replaceAll(/`[^`]*`|\S*[/.]\w+\S*/g, " ")
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length >= MIN_WORD)
    .map((word) => word.slice(0, 6));
  return new Set(words);
}

export function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const common = [...a].filter((word) => b.has(word)).length;
  const all = new Set([...a, ...b]).size;
  return all === 0 ? 0 : common / all;
}
