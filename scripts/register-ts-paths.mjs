import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// node --test runs on the in-memory adapters unless a test sets DATA_MODE itself.
if (process.execArgv.includes("--test") || process.env.NODE_TEST_CONTEXT) {
  process.env.DATA_MODE ??= "memory";
}

const SRC_ROOT = path.resolve(process.cwd(), "src");
// Outside Next.js (tests and db:* scripts) "server-only" resolves to an empty module.
const SERVER_ONLY_STUB = "data:text/javascript,export {};";

function resolveWithExtension(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { url: SERVER_ONLY_STUB, shortCircuit: true };
    }
    if (specifier.startsWith("@/")) {
      const target = path.join(SRC_ROOT, specifier.slice(2));
      const resolvedUrl = resolveWithExtension(target);
      if (resolvedUrl) {
        return { url: resolvedUrl, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});
