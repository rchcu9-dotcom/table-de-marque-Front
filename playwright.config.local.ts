import { defineConfig } from "@playwright/test";

/**
 * E2E contre l'environnement de dev LOCAL déjà démarré : front Vite sur
 * http://localhost:5173 (pnpm run dev) et back Nest sur http://localhost:3000
 * (pnpm run start:dev, base *_test). Aucun webServer lancé ici.
 *
 * Usage : E2E_ORGANISATEUR_TOKEN=<jeton> pnpm exec playwright test -c playwright.config.local.ts
 * (jeton = valeur de localStorage « auth_token » d'un compte ORGANISATEUR connecté en local).
 */
export default defineConfig({
  testDir: "tests/e2e-local",
  workers: 1,
  timeout: 60_000,
  // Artefacts (traces, captures) hors du dépôt si E2E_OUTPUT_DIR est fourni.
  outputDir: process.env.E2E_OUTPUT_DIR ?? "test-results",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
  },
});
