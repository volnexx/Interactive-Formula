import {
  formatNumber,
  FormulaSyntaxError,
  parseFormulaBlock,
  type ParsedFormulaBlock
} from "./parser";
import {
  findFormulaPresentation,
  renderVisualization,
  type FormulaPresentation
} from "./visualizations";

export class FormulaRenderer {
  private readonly abortController = new AbortController();
  private parsed: ParsedFormulaBlock | null = null;
  private presentation: FormulaPresentation | null = null;
  private values: Record<string, number> = {};
  private visualElement: HTMLElement | null = null;
  private readonly valueOutputs = new Map<string, HTMLOutputElement>();

  constructor(
    private readonly source: string,
    private readonly container: HTMLElement
  ) {}

  mount(): void {
    this.container.replaceChildren();
    this.container.classList.add("ifm-host");

    try {
      this.parsed = parseFormulaBlock(this.source);
      this.presentation = findFormulaPresentation(
        this.parsed.sourceExpression
      );
      this.values = Object.fromEntries(
        this.parsed.variables.map((name) => [
          name,
          this.parsed?.ranges.get(name)?.initial ?? 0
        ])
      );
      this.renderInterface();
      this.update();
    } catch (error) {
      this.renderError(error);
    }
  }

  destroy(): void {
    this.abortController.abort();
    this.valueOutputs.clear();
    this.container.replaceChildren();
    this.container.classList.remove("ifm-host");
  }

  private renderInterface(): void {
    if (!this.parsed || !this.presentation) return;

    const document = this.container.ownerDocument;
    const root = document.createElement("section");
    root.className = "ifm-root";
    root.setAttribute("aria-label", this.presentation.title);
    this.container.appendChild(root);

    if (this.presentation.kind) {
      this.visualElement = document.createElement("div");
      this.visualElement.className = "ifm-visual";
      root.appendChild(this.visualElement);
    }

    if (this.parsed.variables.length > 0) {
      const controls = document.createElement("div");
      controls.className = "ifm-controls";
      controls.setAttribute("aria-label", "Переменные формулы");
      root.appendChild(controls);

      for (const name of this.parsed.variables) {
        const range = this.parsed.ranges.get(name);
        if (!range) continue;

        const control = document.createElement("label");
        control.className = "ifm-control";

        const variable = document.createElement("span");
        variable.className = "ifm-variable";
        variable.textContent = name;
        variable.setAttribute("aria-hidden", "true");

        const input = document.createElement("input");
        input.className = "ifm-slider";
        input.type = "range";
        input.min = String(range.min);
        input.max = String(range.max);
        input.step = String(range.step);
        input.value = String(range.initial);
        input.setAttribute(
          "aria-label",
          `${name}: ${range.min}–${range.max}`
        );
        input.addEventListener(
          "input",
          () => {
            this.values[name] = Number(input.value);
            this.update();
          },
          { signal: this.abortController.signal }
        );

        const output = document.createElement("output");
        output.className = "ifm-value";
        output.value = formatNumber(range.initial);
        output.textContent = output.value;
        this.valueOutputs.set(name, output);

        control.append(variable, input, output);
        controls.appendChild(control);
      }
    }
  }

  private update(): void {
    if (!this.parsed || !this.presentation) return;

    for (const [name, output] of this.valueOutputs) {
      output.value = formatNumber(this.values[name] ?? 0);
      output.textContent = output.value;
    }

    if (this.presentation.kind && this.visualElement) {
      renderVisualization(
        this.presentation.kind,
        this.visualElement,
        this.values,
        this.parsed.ranges
      );
    }
  }

  private renderError(error: unknown): void {
    const document = this.container.ownerDocument;
    const element = document.createElement("div");
    element.className = "ifm-error";

    if (error instanceof FormulaSyntaxError || error instanceof Error) {
      element.textContent = error.message;
    } else {
      element.textContent = "Не удалось отобразить формулу.";
    }

    this.container.appendChild(element);
  }
}
