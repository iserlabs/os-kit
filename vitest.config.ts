import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}", "bin/**/*.test.mjs"],
    environment: "node",
    setupFiles: ["./src/react/test-setup.ts"],
  },
});
