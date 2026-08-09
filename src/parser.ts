export type BinaryOperator = "+" | "-" | "*" | "/" | "^";

export type ExpressionNode =
  | { kind: "number"; value: number }
  | { kind: "variable"; name: string }
  | { kind: "constant"; name: "pi" | "e" }
  | { kind: "unary"; operator: "+" | "-"; operand: ExpressionNode }
  | {
      kind: "binary";
      operator: BinaryOperator;
      left: ExpressionNode;
      right: ExpressionNode;
    }
  | {
      kind: "call";
      name: "sqrt" | "sin" | "cos" | "tan" | "cot" | "ln" | "log" | "abs";
      argument: ExpressionNode;
    };

export interface VariableRange {
  name: string;
  min: number;
  max: number;
  step: number;
  initial: number;
}

export interface ParsedFormulaBlock {
  sourceExpression: string;
  expression: ExpressionNode;
  variables: string[];
  ranges: Map<string, VariableRange>;
}

type TokenType =
  | "number"
  | "variable"
  | "constant"
  | "function"
  | "operator"
  | "left-parenthesis"
  | "right-parenthesis"
  | "end";

interface Token {
  type: TokenType;
  text: string;
  value?: number;
}

const FUNCTION_ALIASES: Record<
  string,
  Extract<ExpressionNode, { kind: "call" }>["name"]
> = {
  sqrt: "sqrt",
  sin: "sin",
  cos: "cos",
  tan: "tan",
  tg: "tan",
  cot: "cot",
  ctg: "cot",
  ln: "ln",
  log: "log",
  abs: "abs"
};

const RANGE_PATTERN =
  /^([a-zA-Z])\s*(?::|=)?\s*(-?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*-\s*(-?(?:\d+(?:[.,]\d*)?|[.,]\d+))(?:\s*(?:\/|;)\s*((?:\d+(?:[.,]\d*)?|[.,]\d+)))?\s*$/;

export class FormulaSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormulaSyntaxError";
  }
}

export function parseFormulaBlock(source: string): ParsedFormulaBlock {
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  if (lines.length === 0) {
    throw new FormulaSyntaxError("В блоке отсутствует формула.");
  }

  const sourceExpression = lines[0];
  const expression = parseExpression(sourceExpression);
  const variables = [...collectVariables(expression)].sort();
  const ranges = new Map<string, VariableRange>();

  for (const line of lines.slice(1)) {
    const range = parseRangeLine(line);
    if (!range) {
      throw new FormulaSyntaxError(
        `Не удалось разобрать диапазон «${line}». Используй запись d: 1-10.`
      );
    }
    ranges.set(range.name, range);
  }

  const missingRanges = variables.filter((name) => !ranges.has(name));
  if (missingRanges.length > 0) {
    throw new FormulaSyntaxError(
      `Не заданы диапазоны для переменных: ${missingRanges.join(", ")}.`
    );
  }

  return {
    sourceExpression,
    expression,
    variables,
    ranges
  };
}

export function parseExpression(source: string): ExpressionNode {
  const tokens = insertImplicitMultiplication(tokenize(source));
  const parser = new ExpressionParser(tokens);
  return parser.parse();
}

export function evaluateExpression(
  node: ExpressionNode,
  variables: Readonly<Record<string, number>>
): number {
  switch (node.kind) {
    case "number":
      return node.value;
    case "variable": {
      const value = variables[node.name];
      if (value === undefined) {
        throw new Error(`Не задано значение переменной ${node.name}.`);
      }
      return value;
    }
    case "constant":
      return node.name === "pi" ? Math.PI : Math.E;
    case "unary": {
      const value = evaluateExpression(node.operand, variables);
      return node.operator === "-" ? -value : value;
    }
    case "binary": {
      const left = evaluateExpression(node.left, variables);
      const right = evaluateExpression(node.right, variables);
      switch (node.operator) {
        case "+":
          return left + right;
        case "-":
          return left - right;
        case "*":
          return left * right;
        case "/":
          return left / right;
        case "^":
          return left ** right;
      }
    }
    case "call": {
      const value = evaluateExpression(node.argument, variables);
      switch (node.name) {
        case "sqrt":
          return Math.sqrt(value);
        case "sin":
          return Math.sin(value);
        case "cos":
          return Math.cos(value);
        case "tan":
          return Math.tan(value);
        case "cot":
          return 1 / Math.tan(value);
        case "ln":
          return Math.log(value);
        case "log":
          return Math.log10(value);
        case "abs":
          return Math.abs(value);
      }
    }
  }
}

export function expressionToLatex(node: ExpressionNode): string {
  return latexFor(node, 0);
}

export function normalizeFormulaSignature(source: string): string {
  return source
    .toLowerCase()
    .replaceAll("π", "p")
    .replaceAll("pi", "p")
    .replaceAll("²", "^2")
    .replaceAll("³", "^3")
    .replace(/[×·*\s]/g, "")
    .replace(/^\((.+)\)$/, "$1");
}

export function formatNumber(value: number, maximumFractionDigits = 4): string {
  if (!Number.isFinite(value)) {
    return Number.isNaN(value) ? "не определено" : value > 0 ? "∞" : "−∞";
  }
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits,
    useGrouping: false
  }).format(normalized);
}

function tokenize(source: string): Token[] {
  const normalized = source
    .trim()
    .replaceAll("π", "pi")
    .replaceAll("−", "-")
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .replaceAll("×", "*")
    .replaceAll("·", "*")
    .replaceAll("²", "^2")
    .replaceAll("³", "^3")
    .replace(/(?<=\d),(?=\d)/g, ".");

  const tokens: Token[] = [];
  let index = 0;

  while (index < normalized.length) {
    const character = normalized[index];

    if (/\s/.test(character)) {
      index += 1;
      continue;
    }

    if (/\d|\./.test(character)) {
      const start = index;
      let dots = 0;
      while (index < normalized.length && /[\d.]/.test(normalized[index])) {
        if (normalized[index] === ".") dots += 1;
        index += 1;
      }
      const raw = normalized.slice(start, index);
      const value = Number(raw);
      if (dots > 1 || !Number.isFinite(value)) {
        throw new FormulaSyntaxError(`Некорректное число «${raw}».`);
      }
      tokens.push({ type: "number", text: raw, value });
      continue;
    }

    if (/[a-zA-Z]/.test(character)) {
      const start = index;
      while (
        index < normalized.length &&
        /[a-zA-Z]/.test(normalized[index])
      ) {
        index += 1;
      }
      const word = normalized.slice(start, index).toLowerCase();
      if (word === "pi") {
        tokens.push({ type: "constant", text: "pi" });
      } else if (word in FUNCTION_ALIASES) {
        tokens.push({
          type: "function",
          text: FUNCTION_ALIASES[word]
        });
      } else {
        for (const letter of word) {
          if (letter === "p") {
            tokens.push({ type: "constant", text: "pi" });
          } else if (letter === "e") {
            tokens.push({ type: "constant", text: "e" });
          } else {
            tokens.push({ type: "variable", text: letter });
          }
        }
      }
      continue;
    }

    if ("+-*/^".includes(character)) {
      tokens.push({ type: "operator", text: character });
      index += 1;
      continue;
    }

    if (character === "(") {
      tokens.push({ type: "left-parenthesis", text: character });
      index += 1;
      continue;
    }

    if (character === ")") {
      tokens.push({ type: "right-parenthesis", text: character });
      index += 1;
      continue;
    }

    if (character === "√") {
      tokens.push({ type: "function", text: "sqrt" });
      index += 1;
      continue;
    }

    throw new FormulaSyntaxError(`Неизвестный символ «${character}».`);
  }

  tokens.push({ type: "end", text: "" });
  return tokens;
}

function insertImplicitMultiplication(tokens: Token[]): Token[] {
  const result: Token[] = [];

  for (const token of tokens) {
    const previous = result[result.length - 1];
    if (
      previous &&
      previous.type !== "end" &&
      token.type !== "end" &&
      canEndValue(previous) &&
      canStartValue(token) &&
      !(previous.type === "function" && token.type === "left-parenthesis")
    ) {
      result.push({ type: "operator", text: "*" });
    }
    result.push(token);
  }

  return result;
}

function canEndValue(token: Token): boolean {
  return (
    token.type === "number" ||
    token.type === "variable" ||
    token.type === "constant" ||
    token.type === "right-parenthesis"
  );
}

function canStartValue(token: Token): boolean {
  return (
    token.type === "number" ||
    token.type === "variable" ||
    token.type === "constant" ||
    token.type === "function" ||
    token.type === "left-parenthesis"
  );
}

class ExpressionParser {
  private position = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): ExpressionNode {
    const expression = this.parseAddition();
    const token = this.peek();
    if (token.type !== "end") {
      throw new FormulaSyntaxError(`Лишний фрагмент «${token.text}».`);
    }
    return expression;
  }

  private parseAddition(): ExpressionNode {
    let left = this.parseMultiplication();

    while (this.matchesOperator("+") || this.matchesOperator("-")) {
      const operator = this.consume().text as "+" | "-";
      const right = this.parseMultiplication();
      left = { kind: "binary", operator, left, right };
    }

    return left;
  }

  private parseMultiplication(): ExpressionNode {
    let left = this.parseUnary();

    while (this.matchesOperator("*") || this.matchesOperator("/")) {
      const operator = this.consume().text as "*" | "/";
      const right = this.parseUnary();
      left = { kind: "binary", operator, left, right };
    }

    return left;
  }

  private parseUnary(): ExpressionNode {
    if (this.matchesOperator("+") || this.matchesOperator("-")) {
      const operator = this.consume().text as "+" | "-";
      return {
        kind: "unary",
        operator,
        operand: this.parseUnary()
      };
    }
    return this.parsePower();
  }

  private parsePower(): ExpressionNode {
    const left = this.parsePrimary();
    if (this.matchesOperator("^")) {
      this.consume();
      return {
        kind: "binary",
        operator: "^",
        left,
        right: this.parseUnary()
      };
    }
    return left;
  }

  private parsePrimary(): ExpressionNode {
    const token = this.consume();

    if (token.type === "number") {
      return { kind: "number", value: token.value ?? 0 };
    }

    if (token.type === "variable") {
      return { kind: "variable", name: token.text };
    }

    if (token.type === "constant") {
      return {
        kind: "constant",
        name: token.text as "pi" | "e"
      };
    }

    if (token.type === "function") {
      this.expect("left-parenthesis", "(");
      const argument = this.parseAddition();
      this.expect("right-parenthesis", ")");
      return {
        kind: "call",
        name: token.text as Extract<
          ExpressionNode,
          { kind: "call" }
        >["name"],
        argument
      };
    }

    if (token.type === "left-parenthesis") {
      const expression = this.parseAddition();
      this.expect("right-parenthesis", ")");
      return expression;
    }

    throw new FormulaSyntaxError(
      token.type === "end"
        ? "Формула неожиданно закончилась."
        : `Ожидалось число, переменная или скобка, получено «${token.text}».`
    );
  }

  private expect(type: TokenType, text: string): void {
    const token = this.consume();
    if (token.type !== type) {
      throw new FormulaSyntaxError(`Ожидался символ «${text}».`);
    }
  }

  private matchesOperator(operator: BinaryOperator): boolean {
    const token = this.peek();
    return token.type === "operator" && token.text === operator;
  }

  private peek(): Token {
    return this.tokens[this.position] ?? { type: "end", text: "" };
  }

  private consume(): Token {
    const token = this.peek();
    this.position += 1;
    return token;
  }
}

function collectVariables(
  node: ExpressionNode,
  target = new Set<string>()
): Set<string> {
  switch (node.kind) {
    case "variable":
      target.add(node.name);
      break;
    case "unary":
      collectVariables(node.operand, target);
      break;
    case "binary":
      collectVariables(node.left, target);
      collectVariables(node.right, target);
      break;
    case "call":
      collectVariables(node.argument, target);
      break;
    case "number":
    case "constant":
      break;
  }
  return target;
}

function parseRangeLine(line: string): VariableRange | null {
  const match = line.match(RANGE_PATTERN);
  if (!match) return null;

  const name = match[1].toLowerCase();
  let min = parseLocalizedNumber(match[2]);
  let max = parseLocalizedNumber(match[3]);

  if (min === max) {
    throw new FormulaSyntaxError(
      `Диапазон ${name} должен содержать разные границы.`
    );
  }

  if (min > max) {
    [min, max] = [max, min];
  }

  const requestedStep = match[4]
    ? parseLocalizedNumber(match[4])
    : undefined;
  const step =
    requestedStep && requestedStep > 0
      ? requestedStep
      : chooseStep(max - min);
  const initial = snapToStep((min + max) / 2, min, step);

  return { name, min, max, step, initial };
}

function parseLocalizedNumber(raw: string): number {
  return Number(raw.replace(",", "."));
}

function chooseStep(span: number): number {
  const rawStep = span / 100;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return nice * magnitude;
}

function snapToStep(value: number, min: number, step: number): number {
  const snapped = min + Math.round((value - min) / step) * step;
  return Number(snapped.toFixed(12));
}

function latexFor(node: ExpressionNode, parentPrecedence: number): string {
  const precedence = nodePrecedence(node);
  let result: string;

  switch (node.kind) {
    case "number":
      result = formatNumber(node.value, 8).replace(",", "{,}");
      break;
    case "variable":
      result = node.name;
      break;
    case "constant":
      result = node.name === "pi" ? "\\pi" : "e";
      break;
    case "unary":
      result = `${node.operator}${latexFor(node.operand, precedence)}`;
      break;
    case "binary":
      if (node.operator === "/") {
        result = `\\frac{${latexFor(node.left, 0)}}{${latexFor(
          node.right,
          0
        )}}`;
      } else if (node.operator === "^") {
        result = `${latexFor(node.left, precedence)}^{${latexFor(
          node.right,
          0
        )}}`;
      } else {
        const operator =
          node.operator === "*"
            ? "\\,"
            : node.operator === "-"
              ? "-"
              : "+";
        result = `${latexFor(node.left, precedence)}${operator}${latexFor(
          node.right,
          precedence + (node.operator === "-" ? 1 : 0)
        )}`;
      }
      break;
    case "call": {
      const argument = latexFor(node.argument, 0);
      if (node.name === "sqrt") {
        result = `\\sqrt{${argument}}`;
      } else if (node.name === "abs") {
        result = `\\left|${argument}\\right|`;
      } else {
        const functionName =
          node.name === "tan"
            ? "operatorname{tg}"
            : node.name === "cot"
              ? "operatorname{ctg}"
              : node.name;
        result = `\\${functionName}\\left(${argument}\\right)`;
      }
      break;
    }
  }

  return precedence < parentPrecedence ? `\\left(${result}\\right)` : result;
}

function nodePrecedence(node: ExpressionNode): number {
  if (node.kind === "binary") {
    if (node.operator === "+" || node.operator === "-") return 1;
    if (node.operator === "*" || node.operator === "/") return 2;
    return 4;
  }
  if (node.kind === "unary") return 3;
  return 5;
}
