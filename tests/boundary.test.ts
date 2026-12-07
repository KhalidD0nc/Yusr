/**
 * Frontend/backend boundary (CLAUDE.md): client code talks to the backend only over HTTP
 * and imports shared types with `import type` only.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOTS = ["src/app/components", "src/app/lib"];
const FORBIDDEN = ["@/lib/agent", "@/lib/voice", "@/lib/session", "@/lib/tools/runner"];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

const clientFiles = ROOTS.flatMap(files);

describe("client code", () => {
  it("exists", () => expect(clientFiles.length).toBeGreaterThan(0));

  for (const file of clientFiles) {
    const src = readFileSync(file, "utf8");
    const imports = [...src.matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gms)].map((m) => ({
      typeOnly: Boolean(m[1]),
      path: m[2]!,
    }));

    it(`${file} never imports backend-only modules`, () => {
      for (const { path } of imports) {
        for (const bad of FORBIDDEN) expect(path.startsWith(bad), `${file} imports ${path}`).toBe(false);
      }
    });

    it(`${file} imports from @/ with import type only`, () => {
      for (const { path, typeOnly } of imports) {
        if (path.startsWith("@/")) expect(typeOnly, `${file}: ${path} must be import type`).toBe(true);
      }
    });
  }
});
