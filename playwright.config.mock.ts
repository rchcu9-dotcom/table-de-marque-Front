import { defineConfig } from "@playwright/test";

process.env.VITE_API_BASE_URL = process.env.VITE_API_BASE_URL ?? "http://localhost:4000";

export default defineConfig({
  testDir: "tests/e2e-mock",
  // Chaque spec démarre son propre mock backend sur le même port fixe
  // (VITE_API_BASE_URL est figé au build du front, cf. webServer.env
  // ci-dessous) : un seul worker évite les conflits de port entre fichiers.
  workers: 1,
  use: {
    baseURL: "http://localhost:4174",
    // Le service worker (public/sw.js) pourrait perturber les suites qui interceptent le réseau.
    // Une suite qui en a besoin l'autorise avec `test.use({ serviceWorkers: "allow" })`.
    serviceWorkers: "block",
  },
  webServer: {
    command: "pnpm build && pnpm preview --port 4174",
    url: "http://localhost:4174",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      VITE_API_BASE_URL: "http://localhost:4000",
      // Infos statiques des tokens de présentation : figées ici plutôt que lues dans
      // .env.production, pour que les E2E ne dépendent pas des valeurs de prod.
      VITE_TOURNOI_VILLE: "Rennes",
      VITE_TOURNOI_LIEU: "Le Blizz",
      VITE_TOURNOI_CLUB_NOM: "RCHC",
      VITE_TOURNOI_FRAIS_CAUTION: "",
      VITE_TOURNOI_FORMAT_MATCH: "",
      VITE_TOURNOI_LIEU_URL: "https://www.leblizz.com",
    },
  },
});
