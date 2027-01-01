export type InlineView = { id: number; kind: "bold" | "code" | "text"; text: string };

export type BlockView = { id: number } & (
  | { kind: "code" | "paragraph"; text: string }
  | { kind: "heading"; level: number; text: string }
  /** `isMet` is `null` for an item that is not a criterion. */
  | { kind: "list"; items: Array<{ id: number; isMet: boolean | null; text: string }> }
);

const HEADING = /^(#{1,6})\s+(.*)$/;
const ITEM = /^\s*[-*]\s+(?:\[([ xX])\]\s+)?(.*)$/;
const FENCE = /^```/;

/**
 * The Markdown a document of a feature is made of: headings, lists, code and paragraphs. Everything else stays the
 * text it is, so what the user approves is what the agents read.
 */
export function documentBlocks(content: string): Array<BlockView> {
  const blocks: Array<BlockView> = [];
  let isCode = false;
  for (const [id, line] of content.split("\n").entries()) {
    if (!isCode && isNote(line)) continue;
    const last = blocks.at(-1);
    if (FENCE.test(line)) {
      isCode = !isCode;
      if (isCode) blocks.push({ id, kind: "code", text: "" });
      continue;
    }
    if (isCode && last?.kind === "code") {
      last.text += last.text === "" ? line : `\n${line}`;
      continue;
    }
    const [, hashes, heading = ""] = HEADING.exec(line) ?? [];
    const item = ITEM.exec(line);
    if (hashes) blocks.push({ id, kind: "heading", level: hashes.length, text: heading });
    else if (item) {
      const [, box, text = ""] = item;
      const view = { id, isMet: box === undefined ? null : box !== " ", text };
      if (last?.kind === "list" && !isApart(last.items.at(-1)?.id, id)) last.items.push(view);
      else blocks.push({ id, items: [view], kind: "list" });
    } else if (line.trim() !== "" && line.trim() !== "---") {
      if (last?.kind === "paragraph" && !isApart(last.id + last.text.split("\n").length - 1, id)) {
        last.text += `\n${line}`;
      } else blocks.push({ id, kind: "paragraph", text: line });
    }
  }
  return blocks;
}

/** The note research starts with. Only a whole line is one, so no other text can be hidden from the user. */
function isNote(line: string): boolean {
  return line.startsWith("<!--") && line.endsWith("-->");
}

/** Whether something other than the next line lies between two lines. */
function isApart(before: number | undefined, after: number): boolean {
  return before === undefined || after - before > 1;
}

/** Bold and code inside a line. */
export function inlineViews(text: string): Array<InlineView> {
  return text
    .split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/)
    .map((part, id): InlineView => {
      if (/^`.+`$/.test(part)) return { id, kind: "code", text: part.slice(1, -1) };
      if (/^\*\*.+\*\*$/.test(part)) return { id, kind: "bold", text: part.slice(2, -2) };
      return { id, kind: "text", text: part };
    })
    .filter((part) => part.text !== "");
}
