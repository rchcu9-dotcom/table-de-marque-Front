import { test, expect, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import type { Match } from "../../src/api/match";
import {
  classementsGraphe,
  G,
  groupe,
  jour,
  match,
  matchsGraphe,
  phase,
  PHASE_FINALES,
  PHASE_POULES,
  structure,
  structureGraphe,
} from "../../src/utils/__tests__/tournoi5v5.fixture";

/**
 * Spec tournoi-5v5-selon-formule-sportive — page 5v5 pilotée par la formule (CA1, 3, 5, 6, 7, 8, 9).
 * Chaque describe démarre son propre mock-back (port fixe, un seul worker) avec l'option `tournoi5v5`.
 * L'horloge du navigateur est figée au dimanche 16/05/2027 matin : le focus momentum est la
 * première demi-finale ⇒ phase initiale = « Tableau final » (élimination à 8 : les quarts).
 */
const MOCK_PORT = 4000;
const URL_PAGE = "/tournament/5v5";

type Options = Parameters<typeof startMockBack>[1];
const base: Options = {
  editionEtape: "TOURNOI_DEMARRE",
  planningPublie: true,
  edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
};

function avecMock(options: Partial<NonNullable<Options>["tournoi5v5"]> & { tournoi5v5: NonNullable<Options>["tournoi5v5"] }) {
  let handle: { close: () => Promise<void> } | null = null;
  test.beforeAll(async () => {
    handle = await startMockBack(MOCK_PORT, { ...base, tournoi5v5: options.tournoi5v5 });
  });
  test.afterAll(async () => {
    if (handle) await handle.close();
  });
  // Dimanche 16/05/2027 au matin : poules jouées la veille, tableau final à venir.
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date("2027-05-16T06:00:00.000Z"));
  });
}

const sections = (page: Page) => page.locator('[data-testid^="phase-"]').filter({ has: page.getByRole("heading", { level: 2 }) });
const titresSections = (page: Page) => sections(page).locator("h2").allTextContents();
const badgesPhases = (page: Page) => page.getByTestId("badges-phases").getByRole("button");
const badgesJours = (page: Page) => page.getByTestId("badges-jours").getByRole("button");

async function toutes(page: Page) {
  await page.getByTestId("badges-phases").getByRole("button", { name: "Toutes" }).click();
}

test.describe("Tournoi 5v5 piloté par la formule — 4 poules → demis → finales (CA1, 5, 6, 7)", () => {
  avecMock({ tournoi5v5: { structure: structureGraphe(), matches: matchsGraphe(), classementsGroupes: classementsGraphe() } });

  test("CA1 : une section par phase (noms admin), 4 poules avec classement, demis, finale, petite finale, match de classement", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(page.getByTestId("tournoi-5v5-graphe")).toBeVisible();
    await toutes(page);

    await expect(sections(page)).toHaveCount(2);
    expect(await titresSections(page)).toEqual(["Tableau final — Dimanche", "Phase de poules — Samedi"]);

    const poules = page.getByTestId(`phase-${PHASE_POULES}`);
    await expect(poules.getByTestId("badge-nature")).toHaveText(["Poule", "Poule", "Poule", "Poule"]);
    const classement1 = poules.getByTestId(`groupe-classement-${G.POULE_1}`);
    await expect(classement1).toBeVisible();
    await expect(classement1).toContainText("Rennes");

    const finales = page.getByTestId(`phase-${PHASE_FINALES}`);
    await expect(finales.getByTestId("badge-nature")).toHaveText([
      "Demi-finale",
      "Demi-finale",
      "Match de classement",
      "Petite finale",
      "Finale",
    ]);
    await expect(page.getByTestId(`groupe-${G.FINALE}`).getByTestId("groupe-places")).toContainText("1re place");
    await expect(page.getByTestId(`groupe-${G.PETITE_FINALE}`).getByTestId("groupe-places")).toContainText("3e place");
    // Titre = nom donné par l'organisateur.
    await expect(page.getByTestId(`groupe-${G.FINALE}`)).toContainText("Grande finale");
  });

  test("CA6 : badges de phase = « Toutes » + noms de l'admin ; filtre, puis « Toutes » réaffiche tout", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(badgesPhases(page)).toHaveText(["Toutes", "Phase de poules", "Tableau final"]);
    // Sélection initiale : phase du prochain match (demi-finale).
    await expect(page.getByTestId("badges-phases").getByRole("button", { name: "Tableau final" })).toHaveAttribute("aria-pressed", "true");
    await expect(sections(page)).toHaveCount(1);

    await page.getByTestId("badges-phases").getByRole("button", { name: "Phase de poules" }).click();
    await expect(sections(page)).toHaveCount(1);
    expect(await titresSections(page)).toEqual(["Phase de poules — Samedi"]);

    await toutes(page);
    await expect(sections(page)).toHaveCount(2);
  });

  test("CA5 : édition à 2 jours → 2 badges de jour libellés par l'édition ; un clic remet « Toutes »", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(badgesJours(page)).toHaveText(["Samedi", "Dimanche"]);
    await page.getByTestId("badges-jours").getByRole("button", { name: "Samedi" }).click();
    await expect(page.getByTestId("badges-phases").getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "true");
    await expect(sections(page)).toHaveCount(2);
    await expect(page.getByTestId(`phase-${PHASE_POULES}`)).toBeInViewport();
  });

  test("CA7 : avant résolution, les demis et la finale affichent les libellés d'attente", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(page.getByTestId(`groupe-${G.DEMI_1}`)).toContainText("1er Groupe 1");
    await expect(page.getByTestId(`groupe-${G.FINALE}`)).toContainText("Vainqueur Demi 1");
  });

  test("CA8 : équipe suivie → seules ses cartes de groupe sont visibles", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("selected-team", JSON.stringify({ id: "Rennes", name: "Rennes" })));
    await page.goto(URL_PAGE);
    await expect(page.getByText("Équipe suivie : Rennes")).toBeVisible();
    await expect(page.getByTestId(`groupe-${G.POULE_1}`)).toBeVisible();
    // Rennes n'est que dans le Groupe 1 (demis non résolues) : une seule phase, pas de badges de phase.
    await expect(page.getByTestId("badges-phases")).toHaveCount(0);
    const cartes = await page
      .locator('[data-testid^="groupe-"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")).filter((id) => /^groupe-\d+$/.test(id ?? "")));
    expect(cartes).toEqual([`groupe-${G.POULE_1}`]);
  });
});

test.describe("Tournoi 5v5 piloté par la formule — résultats validés (CA7)", () => {
  avecMock({ tournoi5v5: { structure: structureGraphe(), matches: matchsGraphe({ resolus: true, finaleTerminee: true }), classementsGroupes: classementsGraphe() } });

  test("après validation, les équipes réelles remplacent les libellés et le vainqueur de la finale est mis en avant", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(page.getByTestId("tournoi-5v5-graphe")).toBeVisible();
    await toutes(page);
    const demi = page.getByTestId(`groupe-${G.DEMI_1}`);
    await expect(demi).toContainText("Rennes");
    await expect(demi).not.toContainText("1er Groupe 1");
    const finale = page.getByTestId(`groupe-${G.FINALE}`);
    await expect(finale.getByText("Rennes", { exact: true })).toHaveClass(/text-emerald-300/);
  });
});

/** CA3 : élimination directe à 8, sur 4 jours (CA5 : 4 badges). */
function structureElimination8() {
  const jours = [
    jour("J1", 1, "2027-05-15", "Samedi"),
    jour("J2", 2, "2027-05-16", "Dimanche"),
    jour("J3", 3, "2027-05-17", "Lundi"),
    jour("J4", 4, "2027-05-18", "Mardi"),
  ];
  const mu = { formule: "MATCH_UNIQUE" as const, nbPlaces: 2 };
  return structure({
    jours,
    competitions: [{ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: jours.map((j) => j.code) }],
    phases: [
      phase({
        id: 1,
        nom: "Quarts",
        ordre: 1,
        jours: ["J1", "J2"],
        groupes: [1, 2, 3, 4].map((i) => groupe({ id: 100 + i, nom: `Quart ${i}`, ordre: i, nature: "QUART", ...mu, placeMin: 1, placeMax: 8 })),
      }),
      phase({
        id: 2,
        nom: "Demis",
        ordre: 2,
        jours: ["J3"],
        groupes: [1, 2].map((i) => groupe({ id: 200 + i, nom: `Demi ${i}`, ordre: i, nature: "DEMI", ...mu, placeMin: 1, placeMax: 4 })),
      }),
      phase({
        id: 3,
        nom: "Finale",
        ordre: 3,
        jours: ["J4"],
        groupes: [groupe({ id: 301, nom: "La finale", ordre: 1, nature: "FINALE", ...mu, placeMin: 1, placeMax: 2 })],
      }),
    ],
  });
}

function matchsElimination8(): Match[] {
  const m = (id: string, date: string, a: string, b: string, groupeId: number, phaseId: number, phaseNom: string, groupeNom: string): Match => ({
    ...match({ id, date, teamA: a, teamB: b }),
    groupeId,
    groupeNom,
    phaseId,
    phaseNom,
  });
  return [
    m("1", "2027-05-15T08:00:00.000Z", "Rennes", "Nantes", 101, 1, "Quarts", "Quart 1"),
    m("2", "2027-05-15T09:00:00.000Z", "Brest", "Lorient", 102, 1, "Quarts", "Quart 2"),
    m("3", "2027-05-16T08:00:00.000Z", "Paris", "Lyon", 103, 1, "Quarts", "Quart 3"),
    m("4", "2027-05-16T09:00:00.000Z", "Lille", "Metz", 104, 1, "Quarts", "Quart 4"),
    m("5", "2027-05-17T08:00:00.000Z", "Vainqueur Quart 1", "Vainqueur Quart 2", 201, 2, "Demis", "Demi 1"),
    m("6", "2027-05-17T09:00:00.000Z", "Vainqueur Quart 3", "Vainqueur Quart 4", 202, 2, "Demis", "Demi 2"),
    m("7", "2027-05-18T10:00:00.000Z", "Vainqueur Demi 1", "Vainqueur Demi 2", 301, 3, "Finale", "La finale"),
  ];
}

test.describe("Tournoi 5v5 piloté par la formule — élimination directe à 8 (CA3, CA5)", () => {
  avecMock({ tournoi5v5: { structure: structureElimination8(), matches: matchsElimination8(), classementsGroupes: [] } });

  test("CA3 : « Quart de finale » ×4, « Demi-finale » ×2, « Finale » ; aucun tableau de classement", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(page.getByTestId("tournoi-5v5-graphe")).toBeVisible();
    await toutes(page);
    await expect(sections(page)).toHaveCount(3);
    expect(await titresSections(page)).toEqual(["Finale — Mardi", "Demis — Lundi", "Quarts — Samedi · Dimanche"]);
    await expect(page.getByTestId("phase-1").getByTestId("badge-nature")).toHaveText(Array(4).fill("Quart de finale"));
    await expect(page.getByTestId("phase-2").getByTestId("badge-nature")).toHaveText(["Demi-finale", "Demi-finale"]);
    await expect(page.getByTestId("phase-3").getByTestId("badge-nature")).toHaveText(["Finale"]);
    await expect(page.locator('[data-testid^="groupe-classement-"]')).toHaveCount(0);
  });

  test("CA5 : édition à 4 jours → 4 badges de jour", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(badgesJours(page)).toHaveText(["Samedi", "Dimanche", "Lundi", "Mardi"]);
    await expect(badgesPhases(page)).toHaveText(["Toutes", "Quarts", "Demis", "Finale"]);
  });
});

test.describe("Tournoi 5v5 — repli legacy 2026 sans rattachement (CA9)", () => {
  avecMock({
    tournoi5v5: {
      structure: structureGraphe(),
      matches: matchsGraphe().map((m) => ({ ...m, groupeId: null, groupeNom: null, phaseId: null, phaseNom: null })),
      classementsGroupes: [],
    },
  });

  test("aucun match rattaché → rendu legacy, pas de rendu graphe", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(page.getByText(/Classements .*\(Brassage\)/).first()).toBeVisible();
    await expect(page.getByTestId("tournoi-5v5-graphe")).toHaveCount(0);
  });
});
