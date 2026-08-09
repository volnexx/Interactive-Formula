import esbuild from "esbuild";
import process from "node:process";
import { builtinModules } from "node:module";

const banner =
  "/* Interactive Formulas for Obsidian — generated from TypeScript source. */";

const context = await esbuild.context({
  banner: { js: banner },
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    "@codemirror/state",
    "@codemirror/view",
    ...builtinModules
  ],
  format: "cjs",
  target: "es2018",
  logLevel: "info",
  sourcemap: process.argv[2] === "production" ? false : "inline",
  treeShaking: true,
  outfile: "main.js"
});

if (process.argv[2] === "production") {
  await context.rebuild();
  await context.dispose();
} else {
  await context.watch();
}
