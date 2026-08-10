import { normalizeFormulaSignature, type VariableRange } from "./parser";

export type VisualizationKind =
  | "cylinder-lateral-diameter"
  | "cylinder-lateral-radius"
  | "circle-area"
  | "circle-circumference"
  | "sphere-area"
  | "sphere-volume"
  | "pythagorean"
  | "pythagorean-squared";

export interface FormulaPresentation {
  kind: VisualizationKind | null;
  title: string;
  resultSymbolLatex: string | null;
}

export interface FittedDimensions {
  width: number;
  height: number;
}

export interface VisualizationInteraction {
  onInspect?: (latex: string, region: SVGElement) => void;
  onInspectEnd?: () => void;
}

type Values = Readonly<Record<string, number>>;
type Ranges = ReadonlyMap<string, VariableRange>;

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export function findFormulaPresentation(source: string): FormulaPresentation {
  const signature = normalizeFormulaSignature(source);

  if (signature === "pdh") {
    return {
      kind: "cylinder-lateral-diameter",
      title: "Площадь боковой поверхности цилиндра",
      resultSymbolLatex: "S_{\\text{бок}}"
    };
  }

  if (signature === "2prh") {
    return {
      kind: "cylinder-lateral-radius",
      title: "Площадь боковой поверхности цилиндра",
      resultSymbolLatex: "S_{\\text{бок}}"
    };
  }

  if (signature === "pr^2") {
    return {
      kind: "circle-area",
      title: "Площадь круга",
      resultSymbolLatex: "S"
    };
  }

  if (signature === "2pr") {
    return {
      kind: "circle-circumference",
      title: "Длина окружности",
      resultSymbolLatex: "L"
    };
  }

  if (signature === "4pr^2") {
    return {
      kind: "sphere-area",
      title: "Площадь поверхности шара",
      resultSymbolLatex: "S"
    };
  }

  if (
    signature === "4/3pr^3" ||
    signature === "(4/3)pr^3" ||
    signature === "4pr^3/3"
  ) {
    return {
      kind: "sphere-volume",
      title: "Объём шара",
      resultSymbolLatex: "V"
    };
  }

  if (
    signature === "sqrt(a^2+b^2)" ||
    signature === "sqrt(b^2+a^2)"
  ) {
    return {
      kind: "pythagorean",
      title: "Теорема Пифагора",
      resultSymbolLatex: "c"
    };
  }

  if (signature === "a^2+b^2" || signature === "b^2+a^2") {
    return {
      kind: "pythagorean-squared",
      title: "Теорема Пифагора",
      resultSymbolLatex: "c^{2}"
    };
  }

  return {
    kind: null,
    title: "Значение выражения",
    resultSymbolLatex: null
  };
}

export function renderVisualization(
  kind: VisualizationKind,
  container: HTMLElement,
  values: Values,
  ranges: Ranges,
  interaction?: VisualizationInteraction
): void {
  container.replaceChildren();

  switch (kind) {
    case "cylinder-lateral-diameter":
      renderCylinder(container, values, ranges, false, interaction);
      break;
    case "cylinder-lateral-radius":
      renderCylinder(container, values, ranges, true, interaction);
      break;
    case "circle-area":
    case "circle-circumference":
      renderCircle(container, values, ranges);
      break;
    case "sphere-area":
    case "sphere-volume":
      renderSphere(container, values, ranges);
      break;
    case "pythagorean":
    case "pythagorean-squared":
      renderPythagoreanTriangle(container, values, ranges);
      break;
  }
}

function renderCylinder(
  container: HTMLElement,
  values: Values,
  ranges: Ranges,
  usesRadius: boolean,
  interaction?: VisualizationInteraction
): void {
  const document = container.ownerDocument;
  const grid = document.createElement("div");
  grid.className = "ifm-visual-grid";
  container.appendChild(grid);

  const cylinderPanel = createVisualPanel(grid);
  const cylinderSvg = createSvg(
    cylinderPanel,
    "Цилиндр с обозначенными размерами"
  );

  const widthVariable = usesRadius ? "r" : "d";
  const widthValue = values[widthVariable] ?? 1;
  const heightValue = values.h ?? 1;
  const diameterValue = usesRadius ? widthValue * 2 : widthValue;
  const {
    width: cylinderWidth,
    height: cylinderHeight
  } = scalePhysicalDimensions(
    diameterValue,
    heightValue,
    ranges.get(widthVariable),
    ranges.get("h"),
    220,
    165,
    usesRadius ? 2 : 1
  );
  const centerX = 135;
  const centerY = 117.5;
  const topY = centerY - cylinderHeight / 2;
  const left = centerX - cylinderWidth / 2;
  const right = centerX + cylinderWidth / 2;
  const bottomY = topY + cylinderHeight;
  const capYRadius = Math.max(3, Math.min(18, cylinderWidth * 0.12));

  const top = appendSvg(cylinderSvg, "ellipse", "ifm-shape-visible ifm-cylinder-region", {
    cx: centerX,
    cy: topY,
    rx: cylinderWidth / 2,
    ry: capYRadius
  });
  appendSvg(cylinderSvg, "line", "ifm-shape-visible", {
    x1: left,
    y1: topY,
    x2: left,
    y2: bottomY
  });
  appendSvg(cylinderSvg, "line", "ifm-shape-visible", {
    x1: right,
    y1: topY,
    x2: right,
    y2: bottomY
  });
  appendSvg(cylinderSvg, "path", "ifm-shape-hidden", {
    d: `M ${left} ${bottomY} A ${cylinderWidth / 2} ${capYRadius} 0 0 1 ${right} ${bottomY}`
  });
  appendSvg(cylinderSvg, "path", "ifm-shape-visible", {
    d: `M ${left} ${bottomY} A ${cylinderWidth / 2} ${capYRadius} 0 0 0 ${right} ${bottomY}`
  });

  if (interaction?.onInspect && interaction.onInspectEnd) {
    const baseFormula = usesRadius
      ? "S_{\\text{осн}}=\\pi r^{2}"
      : "S_{\\text{осн}}=\\frac{\\pi d^{2}}{4}";
    const lateralFormula = usesRadius
      ? "S_{\\text{бок}}=2\\pi rh"
      : "S_{\\text{бок}}=\\pi dh";

    bindInspection(top, baseFormula, interaction);

    const side = appendSvg(cylinderSvg, "rect", "ifm-cylinder-hit ifm-cylinder-side-hit", {
      x: left,
      y: topY + capYRadius * 0.55,
      width: cylinderWidth,
      height: Math.max(3, cylinderHeight - capYRadius * 0.55)
    });
    bindInspection(side, lateralFormula, interaction);

    const bottom = appendSvg(cylinderSvg, "ellipse", "ifm-cylinder-hit ifm-cylinder-base-hit", {
      cx: centerX,
      cy: bottomY,
      rx: cylinderWidth / 2,
      ry: capYRadius
    });
    bindInspection(bottom, baseFormula, interaction);
  }
}

function bindInspection(
  region: SVGElement,
  latex: string,
  interaction: VisualizationInteraction
): void {
  region.addEventListener("pointerenter", () => {
    interaction.onInspect?.(latex, region);
  });
  region.addEventListener("pointerleave", () => {
    interaction.onInspectEnd?.();
  });
}

function renderCircle(
  container: HTMLElement,
  values: Values,
  ranges: Ranges
): void {
  const panel = createVisualPanel(container);
  const svg = createSvg(panel, "Круг с обозначенным радиусом");
  const radiusValue = values.r ?? 1;
  const radius = scaleMagnitude(radiusValue, ranges.get("r"), 98);
  const centerX = 135;
  const centerY = 112;

  appendSvg(svg, "circle", "ifm-shape-visible", {
    cx: centerX,
    cy: centerY,
    r: radius
  });
}

function renderSphere(
  container: HTMLElement,
  values: Values,
  ranges: Ranges
): void {
  const panel = createVisualPanel(container);
  const svg = createSvg(panel, "Каркас шара с видимыми и невидимыми линиями");
  const radiusValue = values.r ?? 1;
  const radius = scaleMagnitude(radiusValue, ranges.get("r"), 98);
  const centerX = 135;
  const centerY = 112;
  const equatorYRadius = radius * 0.28;
  const meridianXRadius = radius * 0.32;

  appendSvg(svg, "circle", "ifm-shape-visible", {
    cx: centerX,
    cy: centerY,
    r: radius
  });
  appendSvg(svg, "path", "ifm-shape-hidden", {
    d: `M ${centerX - radius} ${centerY} A ${radius} ${equatorYRadius} 0 0 1 ${centerX + radius} ${centerY}`
  });
  appendSvg(svg, "path", "ifm-shape-visible", {
    d: `M ${centerX - radius} ${centerY} A ${radius} ${equatorYRadius} 0 0 0 ${centerX + radius} ${centerY}`
  });
  appendSvg(svg, "path", "ifm-shape-hidden", {
    d: `M ${centerX} ${centerY - radius} A ${meridianXRadius} ${radius} 0 0 1 ${centerX} ${centerY + radius}`
  });
  appendSvg(svg, "path", "ifm-shape-visible", {
    d: `M ${centerX} ${centerY - radius} A ${meridianXRadius} ${radius} 0 0 0 ${centerX} ${centerY + radius}`
  });
}

function renderPythagoreanTriangle(
  container: HTMLElement,
  values: Values,
  ranges: Ranges
): void {
  const panel = createVisualPanel(container);
  const svg = createSvg(panel, "Прямоугольный треугольник с катетами a и b");
  const aValue = values.a ?? 1;
  const bValue = values.b ?? 1;
  const { width, height } = scalePhysicalDimensions(
    aValue,
    bValue,
    ranges.get("a"),
    ranges.get("b"),
    210,
    170
  );
  const left = (270 - width) / 2;
  const bottom = (235 + height) / 2;
  const top = bottom - height;
  const right = left + width;

  appendSvg(svg, "path", "ifm-shape-visible", {
    d: `M ${left} ${bottom} L ${right} ${bottom} L ${left} ${top} Z`
  });
}

function createVisualPanel(parent: HTMLElement): HTMLElement {
  const document = parent.ownerDocument;
  const panel = document.createElement("section");
  panel.className = "ifm-visual-panel";
  parent.appendChild(panel);
  return panel;
}

function createSvg(parent: HTMLElement, accessibleLabel: string): SVGSVGElement {
  const svg = parent.ownerDocument.createElementNS(
    SVG_NAMESPACE,
    "svg"
  ) as SVGSVGElement;
  svg.setAttribute("viewBox", "0 0 270 235");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", accessibleLabel);
  svg.classList.add("ifm-svg");
  parent.appendChild(svg);
  return svg;
}

function appendSvg(
  parent: SVGElement,
  tag: string,
  className: string,
  attributes: Record<string, string | number>
): SVGElement {
  const element = parent.ownerDocument.createElementNS(SVG_NAMESPACE, tag);
  element.setAttribute("class", className);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  parent.appendChild(element);
  return element;
}

export function scalePhysicalDimensions(
  widthValue: number,
  heightValue: number,
  widthRange: VariableRange | undefined,
  heightRange: VariableRange | undefined,
  maximumWidth: number,
  maximumHeight: number,
  widthRangeMultiplier = 1,
  minimumVisiblePixels = 3
): FittedDimensions {
  const widthMagnitude = finiteMagnitude(widthValue);
  const heightMagnitude = finiteMagnitude(heightValue);
  const maximumWidthMagnitude = rangeMagnitude(
    widthRange,
    widthMagnitude / Math.max(widthRangeMultiplier, Number.EPSILON)
  ) * widthRangeMultiplier;
  const maximumHeightMagnitude = rangeMagnitude(
    heightRange,
    heightMagnitude
  );
  const widthScale = maximumWidthMagnitude > 0
    ? maximumWidth / maximumWidthMagnitude
    : Number.POSITIVE_INFINITY;
  const heightScale = maximumHeightMagnitude > 0
    ? maximumHeight / maximumHeightMagnitude
    : Number.POSITIVE_INFINITY;
  const sharedScale = Math.min(widthScale, heightScale);
  const safeScale = Number.isFinite(sharedScale) ? sharedScale : 1;

  return {
    width: Math.min(
      maximumWidth,
      Math.max(minimumVisiblePixels, widthMagnitude * safeScale)
    ),
    height: Math.min(
      maximumHeight,
      Math.max(minimumVisiblePixels, heightMagnitude * safeScale)
    )
  };
}

function rangeMagnitude(
  range: VariableRange | undefined,
  fallback: number
): number {
  if (!range) return finiteMagnitude(fallback);
  return Math.max(finiteMagnitude(range.min), finiteMagnitude(range.max));
}

function scaleMagnitude(
  value: number,
  range: VariableRange | undefined,
  maximumPixels: number,
  minimumVisiblePixels = 3
): number {
  const magnitude = finiteMagnitude(value);
  if (!range) {
    return maximumPixels;
  }

  const maximumMagnitude = Math.max(
    finiteMagnitude(range.min),
    finiteMagnitude(range.max)
  );
  if (maximumMagnitude === 0) {
    return minimumVisiblePixels;
  }

  return Math.max(
    minimumVisiblePixels,
    Math.min(maximumPixels, (magnitude / maximumMagnitude) * maximumPixels)
  );
}

function finiteMagnitude(value: number): number {
  return Number.isFinite(value) ? Math.abs(value) : 0;
}
