import { execSync } from "node:child_process";

/** Re-seeds the dev database (the one `pnpm dev` — and therefore this E2E run — points
 * at) before the suite runs, so the critical path always starts from the same known
 * state: no leftover active orders, every table AVAILABLE. Mirrors the exact command
 * used throughout manual smoke testing of this build. */
export default function globalSetup() {
  execSync("pnpm db:seed", { cwd: __dirname + "/..", stdio: "inherit" });
}
