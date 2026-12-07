import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}", "bin/**/*.test.mjs"],
    environment: "node",
    testTimeout: 30000,
    setupFiles: ["./src/react/test-setup.ts"],
  },
});
