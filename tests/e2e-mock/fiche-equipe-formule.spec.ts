import { test, expect, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import {
  AVANT_TOURNOI,
  FE,
  WEASPORT,
  classementsLocaux,
  creneauxLocaux,
  matchsLocaux,
  structureLocale,
} from "../../src/utils/__tests__/ficheEquipe.fixture";

/**
 * Spec ux-fiche-equipe-selon-formule — /teams/Champigny sur la formule locale
 * (samedi 29 / dimanche 30 mai 2027, poules A et B de 6, phases finales le dimanche).
 * CA1 : aucun résultat de challenge inventé ; CA2 : carte « Brassage · Poule A » + parcours ;
 * CA3 : fil unique 5 matchs + 3 activités avec intercalaires. Horloge figée avant le tournoi.
 */
const MOCK_PORT = 4000;

const EFFECTIF = Array.from({ length: 10 }, (_, i) => ({
  id: String(i + 1),
  prenom: `Joueur${i + 1}`,
  nom: "Champigny",
  numero: i + 1,
  poste: "Attaquant",
}));

async function preparer(page: Page) {
  await page.clock.setFixedTime(AVANT_TOURNOI);
  await page.route("**/partenaires", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([WEASPORT]) }));
  await page.route("**/joueurs?**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(EFFECTIF) }));
}

test.describe("Fiche équipe — formule locale (Champigny)", () => {
  let mockHandle: { close: () => Promise<void> } | null = null;

  test.beforeAll(async () => {
    mockHandle = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      planningPublie: true,
      edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
      teams: [
        { id: "Champigny", name: "Champigny", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
        { id: "Rennes", name: "Rennes", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
      ],
      challenge: { equipes: { champigny: { equipeId: "Champigny", equipeName: "Champigny", jour1: [], jour3: [], autres: [] } } },
      tournoi5v5: {
        structure: structureLocale(),
        matches: matchsLocaux(),
        classementsGroupes: classementsLocaux(),
        creneauxActivite: creneauxLocaux(),
      },
    });
  });

  test.afterAll(async () => {
    if (mockHandle) await mockHandle.close();
  });

  test("CA2 — carte « Brassage · Poule A » avec les 6 équipes et le parcours du dimanche", async ({ page }) => {
    await preparer(page);
    await page.goto("/teams/Champigny");

    const carte = page.getByTestId(`team-groupe-${FE.POULE_A}`);
    await expect(carte.getByRole("heading", { name: "Brassage · Poule A (Weasport) — samedi et dimanche" })).toBeVisible();
    await expect(carte.getByTestId(`team-groupe-classement-${FE.POULE_A}`).locator("tbody tr")).toHaveCount(6);

    const etapes = page.getByTestId("team-parcours-etape");
    await expect(etapes).toHaveCount(3);
    await expect(etapes.nth(0)).toContainText("1er–2e");
    await expect(etapes.nth(0)).toContainText("Demi-finale (Dim. 11:02 / Dim. 11:35)");
    await expect(etapes.nth(1)).toContainText("Match pour la 5e place (Dim. 12:28)");
    await expect(etapes.nth(1)).toHaveAttribute("aria-current", "true");

    await expect(page.getByText(/^Jour \d/)).toHaveCount(0);
  });

  test("CA3 — 5 matchs + 3 activités dans l'ordre, intercalaires « Samedi 29 mai » / « Dimanche 30 mai »", async ({ page }) => {
    await preparer(page);
    await page.goto("/teams/Champigny");

    const fil = page.getByTestId("team-prochains");
    await expect(fil.getByTestId("team-fil-activite")).toHaveCount(3);
    await expect(fil.getByTestId("intercalaire-jour")).toHaveText(["Samedi 29 mai", "Dimanche 30 mai"]);

    // textContent : les intercalaires sont en CSS uppercase (innerText renverrait « SAMEDI 29 MAI »).
    const lignes = await fil.locator(':scope > *').evaluateAll((els) => els.map((e) => e.textContent ?? ""));
    const sequence = lignes
      .map((t) => t.match(/Samedi 29 mai|Dimanche 30 mai|Challenge|Repas|Rennes|Paris|Brest|Nantes|Caen/)?.[0])
      .filter(Boolean);
    expect(sequence).toEqual([
      "Samedi 29 mai",
      "Rennes",
      "Challenge",
      "Paris",
      "Repas",
      "Brest",
      "Dimanche 30 mai",
      "Nantes",
      "Caen",
      "Repas",
    ]);
    await expect(page.getByTestId("team-meals")).toHaveCount(0);
  });

  test("CA1 — effectif chargé sans résultat de challenge : aucun temps ni point affiché", async ({ page }) => {
    await preparer(page);
    await page.goto("/teams/Champigny");

    await expect(page.getByText("Joueur10 Champigny")).toBeVisible();
    await expect(page.getByTestId("team-challenge")).toHaveCount(0);
    await expect(page.getByText(/2 meilleurs/)).toHaveCount(0);
    await expect(page.getByText(/^\d+(\.\d+)?\s?s$/)).toHaveCount(0);
    await expect(page.getByText(/^\d+\s?pts$/)).toHaveCount(0);
  });
});
