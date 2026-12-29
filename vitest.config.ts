import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve("src"), "server-only": path.resolve("tests/empty.ts") } },
  test: { include: ["tests/{unit,integration}/**/*.test.ts"], globalSetup: ["tests/global-setup.ts"], testTimeout: 20000, hookTimeout: 60000 },
});
