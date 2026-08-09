export interface FormulaBlockMatch {
  from: number;
  to: number;
  sourceFrom: number;
  source: string;
}

export interface SelectionRange {
  from: number;
  to: number;
}

export function findFormulaBlocks(text: string): FormulaBlockMatch[] {
  const matches: FormulaBlockMatch[] = [];
  const lines = splitLines(text);

  for (let index = 0; index < lines.length; index += 1) {
    const markerLine = lines[index];
    if (markerLine.content.trim() !== "fff") continue;

    const sourceLines: SourceLine[] = [];
    let nextIndex = index + 1;

    while (
      nextIndex < lines.length &&
      lines[nextIndex].content.trim().length > 0
    ) {
      sourceLines.push(lines[nextIndex]);
      nextIndex += 1;
    }

    if (sourceLines.length === 0) continue;

    const sourceFrom = sourceLines[0].from;
    const lastSourceLine = sourceLines[sourceLines.length - 1];
    matches.push({
      from: markerLine.from,
      to: lastSourceLine.contentTo,
      sourceFrom,
      source: text.slice(sourceFrom, lastSourceLine.contentTo)
    });

    index = nextIndex - 1;
  }

  return matches;
}

export function selectionTouchesBlock(
  selection: SelectionRange,
  block: FormulaBlockMatch
): boolean {
  return selection.from <= block.to && selection.to >= block.from;
}

interface SourceLine {
  from: number;
  contentTo: number;
  content: string;
}

function splitLines(text: string): SourceLine[] {
  const lines: SourceLine[] = [];
  const pattern = /([^\r\n]*)(?:\r\n|\n|\r|$)/g;

  for (const match of text.matchAll(pattern)) {
    if (match.index === undefined) continue;
    if (match.index === text.length && match[0].length === 0) break;

    const content = match[1] ?? "";
    lines.push({
      from: match.index,
      contentTo: match.index + content.length,
      content
    });
  }

  return lines;
}
