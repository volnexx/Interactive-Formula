import {
  MarkdownRenderChild,
  Plugin,
  type MarkdownPostProcessorContext
} from "obsidian";
import { findFormulaBlocks } from "./formula-blocks";
import { createFormulaLivePreviewExtension } from "./live-preview";
import { FormulaRenderer } from "./renderer";

export default class InteractiveFormulasPlugin extends Plugin {
  async onload(): Promise<void> {
    this.registerMarkdownPostProcessor((element, context) => {
      renderFormulaParagraphs(element, context);
    });

    this.registerEditorExtension(createFormulaLivePreviewExtension());
  }
}

function renderFormulaParagraphs(
  element: HTMLElement,
  context: MarkdownPostProcessorContext
): void {
  const section = context.getSectionInfo(element);
  if (!section) return;

  const blocks = findFormulaBlocks(section.text);
  if (blocks.length === 0) return;

  const paragraphs = [
    ...(element.matches("p") ? [element] : []),
    ...Array.from(element.querySelectorAll<HTMLElement>("p"))
  ];
  const usedParagraphs = new Set<HTMLElement>();

  for (const block of blocks) {
    const blockText = section.text.slice(block.from, block.to);
    const paragraph = paragraphs.find(
      (candidate) =>
        !usedParagraphs.has(candidate) &&
        normalizeRenderedText(candidate.textContent ?? "") ===
          normalizeRenderedText(blockText)
    );

    if (!paragraph) continue;
    usedParagraphs.add(paragraph);

    const host = paragraph.ownerDocument.createElement("div");
    paragraph.replaceWith(host);
    context.addChild(new FormulaRenderChild(host, block.source));
  }
}

function normalizeRenderedText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

class FormulaRenderChild extends MarkdownRenderChild {
  private renderer: FormulaRenderer | null = null;

  constructor(
    container: HTMLElement,
    private readonly source: string
  ) {
    super(container);
  }

  onload(): void {
    this.renderer = new FormulaRenderer(this.source, this.containerEl);
    this.renderer.mount();
  }

  onunload(): void {
    this.renderer?.destroy();
    this.renderer = null;
  }
}
