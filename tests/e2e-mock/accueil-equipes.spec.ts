import { test, expect } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import {
  EQUIPES_2027_LIGNES,
  EQUIPES_2027_ORDRE_ATTENDU,
} from "../../src/utils/__tests__/fixtures/equipes2027.fixture";

/**
 * Spec accueil-equipes-selon-formule : /equipes renvoie 20 lignes (une par équipe et
 * par poule) pour 12 équipes, l'édition annonce nbPlacesMax = 12.
 * L'accueil, le sélecteur d'équipe et /teams affichent 12 équipes distinctes.
 */
const MOCK_PORT = 4000;

test.describe("Accueil — équipes dédoublonnées et bornées par la formule", () => {
  let mockHandle: { close: () => Promise<void> } | null = null;

  test.beforeAll(async () => {
    mockHandle = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
      teams: EQUIPES_2027_LIGNES,
    });
  });

  test.afterAll(async () => {
    if (mockHandle) await mockHandle.close();
  });

  test("l'accueil affiche 12 cartes d'équipe distinctes, poule A puis poule B (CA1, CA7)", async ({ page }) => {
    await page.goto("/");

    const cartes = page.getByTestId("home-teams-grid").locator('[data-testid^="home-teams-card-"]');
    await expect(cartes).toHaveCount(12);

    const ids = await cartes.evaluateAll((els) =>
      els.map((el) => (el.getAttribute("data-testid") ?? "").replace("home-teams-card-", "")),
    );
    expect(ids).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
  });

  test("le sélecteur d'équipe suivie propose 12 équipes (CA2)", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Suivre une équipe" }).click();
    const grille = page.getByText("Quelle équipe suivre ?").locator("xpath=following-sibling::div[1]");
    const entrees = grille.locator('button:not([title="Aucune sélection"])');
    await expect(entrees).toHaveCount(12);
    const noms = await entrees.evaluateAll((els) => els.map((el) => el.getAttribute("title")));
    expect(noms).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
  });

  test("/teams affiche 12 liens d'équipe distincts", async ({ page }) => {
    await page.goto("/teams");

    const liens = page.locator('a[href^="/teams/"]');
    await expect(liens).toHaveCount(12);
  });
});
