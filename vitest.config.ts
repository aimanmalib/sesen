import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/*/test/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
    reporters: ["default"],
  },
});
