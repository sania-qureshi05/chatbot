import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next", "lib/generated"],
    // Integration tests share one Postgres test DB and reset it via TRUNCATE between
    // tests; running test files in parallel races that truncate against tests still
    // reading/writing in another file's connection.
    fileParallelism: false,
  },
});
