import { test, expect } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import type { Match } from "../../src/api/match";
import { classementsGraphe, G, matchsGraphe, structureGraphe } from "../../src/utils/__tests__/tournoi5v5.fixture";

/**
 * Spec ux-libelles-placeholders-groupes-statuts — CA1, CA2, R2, R5, R6.
 * Dimanche 16/05/2027 matin : poules jouées la veille, phase finale non résolue. Une partie des
 * libellés d'attente est au format d'avant la spec (« Groupe ») pour vérifier le nettoyage côté front.
 */
const MOCK_PORT = 4000;

/** Formats mélangés : nouveaux (« 1er Poule … ») et anciens (« … Groupe Poule … »). */
function matchsDimanche(): Match[] {
  return matchsGraphe().map((m) => {
    if (m.id === "13") return { ...m, teamA: "2e Groupe Poule A", teamB: "2e Groupe Poule B" };
    if (m.id === "14") return { ...m, teamA: "Perdant Groupe Demi 1", teamB: "Perdant Groupe Demi 2" };
    return m;
  });
}

let handle: { close: () => Promise<void> } | null = null;
test.beforeAll(async () => {
  handle = await startMockBack(MOCK_PORT, {
    editionEtape: "TOURNOI_DEMARRE",
    planningPublie: true,
    edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
    tournoi5v5: { structure: structureGraphe(), matches: matchsDimanche(), classementsGroupes: classementsGraphe() },
  });
});
test.afterAll(async () => {
  if (handle) await handle.close();
});
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-05-16T06:00:00.000Z"));
});

/** Texte rendu (innerText applique `text-transform`, comme ce que lit le public). */
const texteVisible = (page: import("@playwright/test").Page) => page.locator("body").innerText();
const CA1 = /Groupe Poule|Groupe Demi|POULE POULE|POULE FINALE|Poule Poule|Poule Finale/;

test.describe("/matches", () => {
  test("CA1 : aucun « Groupe Poule », « Groupe Demi », « POULE POULE », « POULE FINALE »", async ({ page }) => {
    await page.goto("/matches");
    await expect(page.getByTestId("planning-list")).toBeVisible();
    await expect(page.getByTestId("match-groupe-11")).toHaveText(/Demi-finale 1/i);
    await expect(page.getByTestId("match-groupe-15")).toHaveText(/^Grande finale$/i);
    expect(await texteVisible(page)).not.toMatch(CA1);
    await expect(page.getByTestId("match-line-14")).toContainText("Perdant Demi 1");
  });

  test("R5 / CA3 : statuts accentués, filtre « Les équipes »", async ({ page }) => {
    await page.goto("/matches");
    await expect(page.getByTestId("planning-list").getByText("À venir").first()).toBeVisible();
    await expect(page.getByTestId("planning-list").getByText("Terminé").first()).toBeVisible();
    await expect(page.getByRole("option", { name: "Les équipes" })).toBeAttached();
    expect(await texteVisible(page)).not.toMatch(/Planifie\b|A venir|Termine\b/);
  });

  test("R2 : pastilles neutres pour les équipes à déterminer", async ({ page }) => {
    await page.goto("/matches");
    const ligne = page.getByTestId("match-line-11");
    await expect(ligne.getByRole("img", { name: "Équipe à déterminer" })).toHaveCount(2);
  });
});

test.describe("/tournament/5v5", () => {
  test("R2 : pastilles « ? » sur la phase finale, jamais « 1E », « VA », « PE »", async ({ page }) => {
    await page.goto("/tournament/5v5");
    // Spec ux-page-tournoi-5v5-ergonomie R2 : le jour filtre ; la phase finale est le dimanche.
    const dimanche = page.getByTestId("badges-jours").getByRole("button", { name: "Dimanche" });
    await dimanche.click();
    await expect(dimanche).toHaveAttribute("aria-pressed", "true");
    for (const id of [G.DEMI_1, G.DEMI_2, G.MATCH_5, G.PETITE_FINALE, G.FINALE]) {
      const carte = page.getByTestId(`groupe-${id}`);
      await expect(carte.getByTestId("pastille-attente")).toHaveCount(2);
      expect(await carte.innerText()).not.toMatch(/\b(1E|2E|VA|PE)\b/);
    }
    expect(await texteVisible(page)).not.toMatch(CA1);
  });
});

test.describe("/planning/calendaire", () => {
  test("CA2 : dimanche → au plus une ligne par groupe de phase finale, aucune ligne au nom d'un libellé d'attente", async ({ page }) => {
    await page.goto("/planning/calendaire");
    await page.getByRole("button", { name: "Dimanche" }).click();
    const groupes = page.getByTestId("ligne-calendrier-groupe");
    await expect(groupes).toHaveCount(5);
    const libelles = await groupes.allInnerTexts();
    expect(libelles.map((l) => l.trim())).toEqual([
      "Demi-finale 1",
      "Demi-finale 2",
      "Match 5e place", // R4 : groupe MATCH_CLASSEMENT « Classement 5-6 », places 5-6
      "Match pour le bronze",
      "Grande finale",
    ]);
    // Aucune équipe réelle ne joue le dimanche dans ce jeu de données (phase finale non résolue).
    await expect(page.getByTestId("ligne-calendrier-equipe")).toHaveCount(0);
    expect(await texteVisible(page)).not.toMatch(/^\d+(er|e) |Vainqueur|Perdant|Groupe Poule/m);
  });
});

test.describe("/matches/:id", () => {
  test("R6 : grilles titrées par équipe sur un match de poule", async ({ page }) => {
    await page.goto("/matches/1");
    await expect(page.getByTestId("summary-grid-teamA").getByTestId("summary-grid-titre")).toHaveText("Matchs de Rennes");
    await expect(page.getByTestId("summary-grid-teamB").getByTestId("summary-grid-titre")).toHaveText("Matchs de Nantes");
  });

  test("R6 / R2 : match à équipes à déterminer → pas de grille, pastilles neutres, libellé de groupe propre", async ({ page }) => {
    await page.goto("/matches/14");
    await expect(page.getByTestId("classement-section")).toBeVisible();
    await expect(page.getByTestId("summary-section")).toHaveCount(0);
    await expect(page.getByRole("img", { name: "Équipe à déterminer" }).first()).toBeVisible();
    expect(await texteVisible(page)).not.toMatch(CA1);
    await expect(page.getByText("Perdant Demi 1").first()).toBeVisible();
  });
});
