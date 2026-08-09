import {
  StateField,
  type EditorState,
  type Extension,
  type Transaction
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType
} from "@codemirror/view";
import {
  findFormulaBlocks,
  selectionTouchesBlock,
  type FormulaBlockMatch
} from "./formula-blocks";
import { FormulaRenderer } from "./renderer";

export function createFormulaLivePreviewExtension(): Extension {
  const formulaDecorations = StateField.define<DecorationSet>({
    create(state: EditorState): DecorationSet {
      return buildDecorations(state);
    },
    update(
      decorations: DecorationSet,
      transaction: Transaction
    ): DecorationSet {
      if (transaction.docChanged || transaction.selection !== undefined) {
        return buildDecorations(transaction.state);
      }
      return decorations;
    },
    provide: (field) => EditorView.decorations.from(field)
  });

  return formulaDecorations;
}

class FormulaWidget extends WidgetType {
  private renderer: FormulaRenderer | null = null;

  constructor(
    private readonly source: string,
    private readonly sourceFrom: number
  ) {
    super();
  }

  eq(other: FormulaWidget): boolean {
    return (
      other.source === this.source && other.sourceFrom === this.sourceFrom
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const document = view.dom.ownerDocument;
    const wrapper = document.createElement("div");
    wrapper.className = "ifm-live-widget";
    wrapper.addEventListener("click", (event) => {
      if (event.target instanceof HTMLInputElement) return;
      view.dispatch({
        selection: { anchor: this.sourceFrom },
        scrollIntoView: true
      });
      view.focus();
    });

    const rendered = document.createElement("div");
    wrapper.appendChild(rendered);
    this.renderer = new FormulaRenderer(this.source, rendered);
    this.renderer.mount();

    return wrapper;
  }

  destroy(): void {
    this.renderer?.destroy();
    this.renderer = null;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function buildDecorations(state: EditorState): DecorationSet {
  const text = state.doc.toString();
  const blocks = findFormulaBlocks(text);
  const ranges = [];

  for (const block of blocks) {
    const isBeingEdited = state.selection.ranges.some((selection) =>
      selectionTouchesBlock(selection, block)
    );
    if (isBeingEdited) continue;

    for (const line of getBlockLines(state, block)) {
      ranges.push(
        Decoration.line({
          attributes: {
            class: "ifm-source-line-hidden",
            "aria-hidden": "true"
          }
        }).range(line.from)
      );
    }

    ranges.push(
      Decoration.widget({
        widget: new FormulaWidget(block.source, block.sourceFrom),
        block: true,
        side: 1
      }).range(block.to)
    );
  }

  return Decoration.set(ranges, true);
}

function getBlockLines(
  state: EditorState,
  block: FormulaBlockMatch
): Array<{ from: number }> {
  const document = state.doc;
  const lastPosition = Math.max(block.from, block.to - 1);
  const firstLine = document.lineAt(block.from).number;
  const lastLine = document.lineAt(lastPosition).number;
  const lines: Array<{ from: number }> = [];

  for (let lineNumber = firstLine; lineNumber <= lastLine; lineNumber += 1) {
    lines.push({ from: document.line(lineNumber).from });
  }

  return lines;
}
