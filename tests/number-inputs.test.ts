import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const formsDir = join(process.cwd(), "src/components/forms");

// El navegador cuenta los pasos desde `min`: con min="0.01" y step="1" solo acepta
// 0.01, 1.01, 2.01... y rechaza cualquier entero antes de que corra nuestra validación.
describe("campos numéricos de los formularios", () => {
  it("min es múltiplo de step", () => {
    const broken: string[] = [];

    for (const file of readdirSync(formsDir).filter((name) => name.endsWith(".tsx"))) {
      const source = readFileSync(join(formsDir, file), "utf8");

      for (const [, min, step] of source.matchAll(/min="([\d.]+)"\s+step="([\d.]+)"/g)) {
        const steps = Number(min) / Number(step);
        if (Math.abs(steps - Math.round(steps)) > 1e-9) broken.push(`${file}: min=${min} step=${step}`);
      }
    }

    expect(broken).toEqual([]);
  });
});
