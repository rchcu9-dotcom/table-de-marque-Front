import { test, expect, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import {
  AVANT_TOURNOI,
  WEASPORT,
  classementsLocaux,
  creneauxLocaux,
  matchsLocaux,
  structureLocale,
} from "../../src/utils/__tests__/ficheEquipe.fixture";

/**
 * Spec ux-planning-calendaire-et-timeline — critères propres à la spec (le lot C de la
 * synthèse, `passe-ux-2026-12-06.spec.ts`, couvre déjà CA1 à 390 px, CA3 et R4).
 * Ici : CA1 à 1440 px, CA2 de bout en bout (calendrier et timeline), R3 au toucher sur
 * mobile, R5 (pas de « Maintenant » hors tournoi). Formule locale 2027, horloge figée avant.
 */
const MOCK_PORT = 4000;

async function preparer(page: Page) {
  await page.clock.setFixedTime(AVANT_TOURNOI);
  await page.route("**/partenaires", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([WEASPORT]) }),
  );
}

/** Première heure pleine dont le repère est visible à droite de la colonne collante des équipes. */
async function premiereHeureVisible(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const zone = document.querySelector('[data-testid="calendrier-defilement"]') as HTMLElement;
    const colonne = zone.querySelector('[style*="sticky"]') as HTMLElement;
    const gauche = colonne.getBoundingClientRect().right;
    const droite = zone.getBoundingClientRect().right;
    return (
      Array.from(zone.querySelectorAll("svg text"))
        .filter((t) => /^\d{2}:00$/.test(t.textContent ?? ""))
        .map((t) => {
          const r = t.getBoundingClientRect();
          return { texte: t.textContent, centre: r.left + r.width / 2 };
        })
        .filter((h) => h.centre >= gauche && h.centre <= droite)
        .sort((a, b) => a.centre - b.centre)[0]?.texte ?? null
    );
  });
}

test.describe("Planning calendaire et timeline — formule locale 2027", () => {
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
      challenge: {},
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

  test("CA1 — 1440 px, samedi hors jour de tournoi : le calendrier s'ouvre sur 09:00, matchs de 09:00 visibles", async ({ page }) => {
    await preparer(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/planning/calendaire");
    await expect(page.getByTestId("barre-calendrier").first()).toBeVisible();

    expect(await premiereHeureVisible(page)).toBe("09:00");
    // Le bloc du match de 09:00 de Champigny est dans le champ, pas coupé à gauche.
    const premier = page.locator('[data-testid="barre-calendrier"]:has(title:text-is("Match 5v5 · 09:00–09:27 · vs Rennes"))').first();
    const zone = await page.getByTestId("calendrier-defilement").boundingBox();
    const bloc = await premier.boundingBox();
    expect(bloc!.x).toBeGreaterThanOrEqual(zone!.x + 120);
  });

  test("CA2 — 5v5 en vert émeraude dans le calendrier (#059669) et la timeline (bg-emerald-600), activités d'une autre teinte", async ({ page }) => {
    await preparer(page);
    await page.goto("/planning/calendaire");
    await expect(page.getByTestId("barre-calendrier").first()).toBeVisible();
    const remplissages = await page
      .getByTestId("barre-calendrier")
      .evaluateAll((gs) =>
        gs.map((g) => ({ titre: g.querySelector("title")?.textContent ?? "", fill: g.querySelector("rect")?.getAttribute("fill") })),
      );
    const matchs = remplissages.filter((r) => r.titre.startsWith("Match 5v5"));
    const activites = remplissages.filter((r) => !r.titre.startsWith("Match"));
    expect(matchs.length).toBeGreaterThan(0);
    expect(new Set(matchs.map((m) => m.fill))).toEqual(new Set(["#059669"]));
    expect(activites.length).toBeGreaterThan(0);
    for (const a of activites) expect(a.fill).not.toBe("#059669");

    await page.goto("/planning/live");
    // Pastille de compétition des cartes de match (pas l'onglet « 5v5 » de la navigation).
    const pastilles = page.locator('a[href^="/matches/"] span', { hasText: /^5v5$/ });
    await expect(pastilles.first()).toBeVisible();
    for (const classe of await pastilles.evaluateAll((els) => els.map((e) => e.className))) {
      expect(classe).toContain("bg-emerald-600");
    }
  });

  test("R3 — mobile : toucher un bloc affiche « Repas · 12:40–13:25 », toucher à nouveau le masque", async ({ page }) => {
    await preparer(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/planning/calendaire");

    const repas = page.locator('[data-testid="barre-calendrier"]:has(title:text-is("Repas · 12:40–13:25"))');
    await repas.scrollIntoViewIfNeeded();
    await repas.click();
    await expect(page.getByText("12:40–13:25", { exact: true })).toBeVisible();
    await repas.click();
    await expect(page.getByText("12:40–13:25", { exact: true })).toHaveCount(0);
  });

  test("R5 — hors tournoi : ni ligne ni légende « Maintenant »", async ({ page }) => {
    await preparer(page);
    await page.goto("/planning/calendaire");
    await expect(page.getByTestId("barre-calendrier").first()).toBeVisible();

    await expect(page.getByTestId("ligne-maintenant")).toHaveCount(0);
    await expect(page.getByTestId("legende-maintenant")).toHaveCount(0);
  });

  test("R4 — timeline : filtre Repas masque les repas ; équipe dimanche : « Brassage » puis « Phases finales »", async ({ page }) => {
    await preparer(page);
    await page.goto("/planning/live");

    const cartes = page.getByTestId("carte-activite");
    await expect(cartes.filter({ hasText: "Repas" })).toHaveCount(2);
    await page.getByTestId("badges-type-planning").getByRole("button", { name: "Repas" }).click();
    await expect(cartes.filter({ hasText: "Repas" })).toHaveCount(0);
    await expect(cartes.filter({ hasText: "Challenge" })).toHaveCount(1);

    await page.getByTestId("timeline-onglet-J2").click();
    await expect(page.getByTestId("timeline-phase")).toHaveText(["Brassage", "Phases finales"]);
  });
});
