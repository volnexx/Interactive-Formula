import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateExpression,
  expressionToLatex,
  normalizeFormulaSignature,
  parseExpression,
  parseFormulaBlock
} from "../src/parser.ts";
import {
  findFormulaBlocks,
  selectionTouchesBlock
} from "../src/formula-blocks.ts";
import {
  findFormulaPresentation,
  scalePhysicalDimensions
} from "../src/visualizations.ts";

function range(name: string, min: number, max: number) {
  return { name, min, max, step: 0.1, initial: min };
}

test("p is pi and adjacent letters are multiplied", () => {
  const expression = parseExpression("pdh");
  const value = evaluateExpression(expression, { d: 2, h: 3 });
  assert.ok(Math.abs(value - 6 * Math.PI) < 1e-10);
  assert.equal(expressionToLatex(expression), "\\pi\\,d\\,h");
});

test("numbers, division, powers and implicit multiplication work together", () => {
  const expression = parseExpression("4/3pr^3");
  const value = evaluateExpression(expression, { r: 3 });
  assert.ok(Math.abs(value - 36 * Math.PI) < 1e-10);
});

test("common range formats are accepted", () => {
  const parsed = parseFormulaBlock(`
    pdh
    d: 1-10
    h2-20
  `);
  assert.deepEqual(parsed.variables, ["d", "h"]);
  assert.equal(parsed.ranges.get("d")?.min, 1);
  assert.equal(parsed.ranges.get("d")?.max, 10);
  assert.equal(parsed.ranges.get("h")?.min, 2);
  assert.equal(parsed.ranges.get("h")?.max, 20);
});

test("negative range boundaries are accepted", () => {
  const parsed = parseFormulaBlock(`
    x^2
    x: -10-10
  `);
  assert.equal(parsed.ranges.get("x")?.min, -10);
  assert.equal(parsed.ranges.get("x")?.max, 10);
});

test("missing ranges produce an explicit error", () => {
  assert.throws(
    () => parseFormulaBlock("pdh\nd: 1-10"),
    /Не заданы диапазоны.*h/
  );
});

test("formula signatures ignore visual multiplication characters", () => {
  assert.equal(normalizeFormulaSignature("π · d · h"), "pdh");
  assert.equal(normalizeFormulaSignature("4πr²"), "4pr^2");
});

test("known formulas select their geometric visualizations", () => {
  assert.equal(
    findFormulaPresentation("pdh").kind,
    "cylinder-lateral-diameter"
  );
  assert.equal(findFormulaPresentation("πr^2").kind, "circle-area");
  assert.equal(findFormulaPresentation("4/3πr^3").kind, "sphere-volume");
  assert.equal(findFormulaPresentation("x^3+7xy").kind, null);
});

test("changing cylinder diameter never changes its rendered height", () => {
  const diameterRange = range("d", 1, 20.5);
  const heightRange = range("h", 1, 20);
  const narrow = scalePhysicalDimensions(
    1.46,
    10.6,
    diameterRange,
    heightRange,
    220,
    165
  );
  const wide = scalePhysicalDimensions(
    20.5,
    10.6,
    diameterRange,
    heightRange,
    220,
    165
  );

  assert.ok(Math.abs(narrow.width / narrow.height - 1.46 / 10.6) < 1e-10);
  assert.ok(Math.abs(wide.width / wide.height - 20.5 / 10.6) < 1e-10);
  assert.ok(wide.width > narrow.width * 9);
  assert.equal(wide.height, narrow.height);
});

test("changing cylinder height never changes its rendered diameter", () => {
  const diameterRange = range("d", 1, 20.5);
  const heightRange = range("h", 1, 20);
  const low = scalePhysicalDimensions(
    10.6,
    1,
    diameterRange,
    heightRange,
    220,
    165
  );
  const high = scalePhysicalDimensions(
    10.6,
    20,
    diameterRange,
    heightRange,
    220,
    165
  );

  assert.equal(high.width, low.width);
  assert.ok(high.height > low.height * 10);
});

test("radius-based cylinders compare diameter with height", () => {
  const dimensions = scalePhysicalDimensions(
    2 * 5,
    10,
    range("r", 1, 10),
    range("h", 1, 20),
    220,
    165,
    2
  );
  assert.ok(Math.abs(dimensions.width / dimensions.height - 1) < 1e-10);
});

test("formula blocks keep exact document positions", () => {
  const text = [
    "Текст до блока",
    "",
    "fff",
    "pdh",
    "d: 1-10",
    "h: 2-20",
    "",
    "Текст между блоками",
    "",
    "fff",
    "pr^2",
    "r: 1-5",
    "",
    "Текст после блока"
  ].join("\n");
  const blocks = findFormulaBlocks(text);

  assert.equal(blocks.length, 2);
  assert.equal(text.slice(blocks[0].from, blocks[0].to), [
    "fff",
    "pdh",
    "d: 1-10",
    "h: 2-20"
  ].join("\n"));
  assert.equal(blocks[0].source, "pdh\nd: 1-10\nh: 2-20");
  assert.equal(text[blocks[0].sourceFrom], "p");
  assert.equal(text.slice(blocks[1].from, blocks[1].to), [
    "fff",
    "pr^2",
    "r: 1-5"
  ].join("\n"));
});

test("a selection touching any part of a formula block opens its source", () => {
  const block = findFormulaBlocks("fff\npdh\nd: 1-10\nh: 1-10")[0];
  assert.ok(block);

  assert.equal(
    selectionTouchesBlock({ from: block.sourceFrom, to: block.sourceFrom }, block),
    true
  );
  assert.equal(
    selectionTouchesBlock({ from: 0, to: block.to }, block),
    true
  );
  assert.equal(
    selectionTouchesBlock({ from: block.to + 1, to: block.to + 1 }, block),
    false
  );
});

test("fff block ends at the first empty line", () => {
  const text = "fff\npdh\nd 1-10\nh 1-20\n\nОбычный текст";
  const block = findFormulaBlocks(text)[0];
  assert.ok(block);
  assert.equal(block.source, "pdh\nd 1-10\nh 1-20");
  assert.equal(text.slice(block.to), "\n\nОбычный текст");
});

test("old fenced formula syntax is no longer treated as an fff block", () => {
  assert.deepEqual(
    findFormulaBlocks("```formula\npdh\nd 1-10\nh 1-20\n```"),
    []
  );
});
