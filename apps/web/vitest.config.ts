import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["tests/**/*.test.ts"],
    // Les fichiers partagent la base, Redis et WORKER_ID : en parallèle, les identifiants
    // Snowflake entrent en collision et les compteurs attendus sont faussés.
    fileParallelism: false,
  },
});
