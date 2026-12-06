import { test, expect } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";

/**
 * Spec challenge-joueurs-sans-saisie-affiches-comme-resultats.
 * Équipe 2027 vierge (joueurs générés avant le challenge) : la page challenge de l'équipe
 * n'affiche aucun 0 s / 0 pt, chaque joueur apparaît « Non saisi » sur les ateliers de son poste.
 */
const MOCK_PORT = 4000;

const nonSaisi = (joueurId: string, joueurName: string, atelierId: string) => ({ joueurId, joueurName, atelierId });

const EQUIPE_VIERGE = {
  equipeId: "Rennes",
  equipeName: "Rennes",
  jour1: [],
  jour3: [],
  autres: [],
  nonSaisis: [
    nonSaisi("1", "Alice Martin", "atelier-vitesse"),
    nonSaisi("1", "Alice Martin", "atelier-tir"),
    nonSaisi("1", "Alice Martin", "atelier-glisse"),
    nonSaisi("3", "Gaby Leroy", "atelier-gardien-vitesse"),
    nonSaisi("3", "Gaby Leroy", "atelier-gardien-arret"),
  ],
};

const EQUIPE_PARTIELLE = {
  equipeId: "Brest",
  equipeName: "Brest",
  jour1: [
    {
      joueurId: "10",
      joueurName: "Victor Vite",
      atelierId: "atelier-vitesse",
      atelierLabel: "Vitesse (qualifs)",
      atelierType: "vitesse",
      phase: "Jour 1 - PG",
      metrics: { type: "vitesse", tempsMs: 7123 },
      attemptDate: "2027-05-15T08:00:00.000Z",
    },
  ],
  jour3: [],
  autres: [],
  nonSaisis: [nonSaisi("10", "Victor Vite", "atelier-tir"), nonSaisi("10", "Victor Vite", "atelier-glisse")],
};

test.describe("Challenge — joueurs non passés affichés « Non saisi »", () => {
  let mockHandle: { close: () => Promise<void> } | null = null;

  test.beforeAll(async () => {
    mockHandle = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      teams: [
        { id: "Rennes", name: "Rennes", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
        { id: "Brest", name: "Brest", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
      ],
      challenge: { equipes: { rennes: EQUIPE_VIERGE, brest: EQUIPE_PARTIELLE } },
    });
  });

  test.afterAll(async () => {
    if (mockHandle) await mockHandle.close();
  });

  test("équipe vierge : aucun résultat à 0, tous les joueurs « Non saisi » (CA1)", async ({ page }) => {
    await page.goto("/challenge/equipe/Rennes");

    await expect(page.getByTestId("challenge-non-saisi-atelier-vitesse-1")).toBeVisible();
    await expect(page.getByText("Non saisi")).toHaveCount(5);
    await expect(page.locator('[data-testid^="challenge-attempt-"]')).toHaveCount(0);
    await expect(page.getByText(/0\.00 s/)).toHaveCount(0);
    await expect(page.getByText(/Bonus/)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Gardiens" })).toBeVisible();
    await expect(page.getByTestId("challenge-non-saisi-atelier-gardien-arret-3")).toContainText("Non saisi");
  });

  test("vitesse seule saisie : résultat en vitesse, « Non saisi » en tir et agilité (CA2)", async ({ page }) => {
    await page.goto("/challenge/equipe/Brest");

    await expect(page.getByTestId("challenge-attempt-atelier-vitesse-10-0")).toContainText("7.12 s");
    await expect(page.getByTestId("challenge-non-saisi-atelier-tir-10")).toContainText("Non saisi");
    await expect(page.getByTestId("challenge-non-saisi-atelier-glisse-10")).toContainText("Non saisi");
    await expect(page.getByTestId("challenge-non-saisi-atelier-vitesse-10")).toHaveCount(0);
  });
});
