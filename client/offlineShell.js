import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export function offlineShell() {
  return {
    name: "statesync-offline-shell",
    apply: "build",
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter(name => !name.endsWith(".map"));
      const version = createHash("sha256").update(JSON.stringify(assets)).update(readFileSync(new URL("./index.html", import.meta.url))).update(readFileSync(new URL("./service-worker.js", import.meta.url))).digest("hex").slice(0, 16);
      const source = readFileSync(new URL("./service-worker.js", import.meta.url), "utf8");
      this.emitFile({ type: "asset", fileName: "sw.js", source: `const VERSION = ${JSON.stringify(version)};\nconst ASSETS = ${JSON.stringify([...new Set(["index.html", "favicon.svg", ...assets])])};\n${source}` });
    },
  };
}
