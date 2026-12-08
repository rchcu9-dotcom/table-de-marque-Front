import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackOptions } from "../mocks/mock-back";
import {
  classementsFormuleLocale,
  FL,
  FL_SEPAREES,
  matchsFormuleLocale,
  structureFormuleLocale,
} from "../../src/utils/__tests__/formuleLocale.fixture";

/**
 * Spec ux-page-tournoi-5v5-ergonomie — CA1 à CA4 (+ R2, R5) sur la formule locale :
 * 2 poules de 6 (samedi + dimanche matin), phase finale le dimanche.
 * Chaque describe démarre son mock-back (port fixe, un seul worker).
 */
const MOCK_PORT = 4000;
const URL_PAGE = "/tournament/5v5";
const SAMEDI_MATIN = new Date("2027-05-29T05:00:00.000Z");
const DIMANCHE_MATIN = new Date("2027-05-30T05:00:00.000Z");

const base: MockBackOptions = {
  editionEtape: "TOURNOI_DEMARRE",
  planningPublie: true,
  edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
};

function avecMock(tournoi5v5: NonNullable<MockBackOptions>["tournoi5v5"], horloge: Date) {
  let handle: { close: () => Promise<void> } | null = null;
  test.beforeAll(async () => {
    handle = await startMockBack(MOCK_PORT, { ...base, tournoi5v5 });
  });
  test.afterAll(async () => {
    if (handle) await handle.close();
  });
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(horloge);
  });
}

const titresSections = (page: Page) =>
  page.locator('[data-testid^="phase-"]').filter({ has: page.getByRole("heading", { level: 2 }) }).locator("h2").allTextContents();
/** Panneau de filtres (bloc haut fixe) : la carte qui contient les badges. */
const panneau = (page: Page) => page.getByTestId("badges-jours").locator("xpath=ancestor::section[1]");
/** Zone défilante sous le panneau (parent du bloc momentum). */
const zoneDefilante = (page: Page) => page.getByTestId("tournament-momentum").locator("xpath=..");
const cartesMomentum = (page: Page) => page.locator('[data-testid^="tournament-momentum-card"]');
/** Petites cartes de match d'un groupe. */
const cartesMatch = (page: Page, groupeId: number) => page.getByTestId(`groupe-${groupeId}`).locator("div.cursor-pointer");

async function jourClic(page: Page, libelle: string) {
  const bouton = page.getByTestId("badges-jours").getByRole("button", { name: libelle });
  await bouton.click();
  await expect(bouton).toHaveAttribute("aria-pressed", "true");
}

async function boite(locator: ReturnType<Page["locator"]>) {
  const b = await locator.boundingBox();
  expect(b, "élément sans boîte (non affiché)").not.toBeNull();
  return b!;
}

/** CA1 : bas du panneau ≤ haut de la zone défilante et de chaque carte du carrousel (zone remise en haut). */
async function verifierPasDeChevauchement(page: Page) {
  await expect(cartesMomentum(page).first()).toBeVisible();
  await zoneDefilante(page).evaluate((el) => el.scrollTo({ top: 0 }));
  // Le placement se stabilise (ResizeObserver, polices) : on attend que la zone soit sous le panneau.
  await expect
    .poll(async () => (await boite(zoneDefilante(page))).y - ((await boite(panneau(page))).y + (await boite(panneau(page))).height))
    .toBeGreaterThanOrEqual(0);
  const bas = (await boite(panneau(page))).y + (await boite(panneau(page))).height;
  const n = await cartesMomentum(page).count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const carte = await boite(cartesMomentum(page).nth(i));
    expect(carte.y, `carte ${i} recouverte par le panneau`).toBeGreaterThanOrEqual(bas);
  }
}

test.describe("Ergonomie page 5v5 — avant tout résultat (samedi matin)", () => {
  avecMock(
    { structure: structureFormuleLocale(), matches: matchsFormuleLocale(), classementsGroupes: classementsFormuleLocale() },
    SAMEDI_MATIN,
  );

  for (const [largeur, hauteur] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    test(`CA1 : à ${largeur} px, aucune carte du carrousel n'est recouverte par le panneau`, async ({ page }) => {
      await page.setViewportSize({ width: largeur, height: hauteur });
      await page.goto(URL_PAGE);
      await expect(page.getByTestId("tournoi-5v5-graphe")).toBeVisible();
      await verifierPasDeChevauchement(page);
    });
  }

  test("CA1 / R1 : passage de 1440 à 390 px puis panneau agrandi → la zone suit la hauteur réelle", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(URL_PAGE);
    await verifierPasDeChevauchement(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await verifierPasDeChevauchement(page);
    // Le panneau grandit sans redimensionnement de fenêtre (ex. badges sur deux lignes) : ResizeObserver.
    const avant = (await boite(zoneDefilante(page))).y;
    await panneau(page).evaluate((el) => {
      const extra = document.createElement("div");
      extra.style.height = "80px";
      el.appendChild(extra);
    });
    await expect.poll(async () => (await boite(zoneDefilante(page))).y).toBeGreaterThanOrEqual(avant + 79);
    await verifierPasDeChevauchement(page);
  });

  test("CA2 / R2 : Samedi → seuls les matchs du samedi, titre « Phase de poules — Samedi · suite dimanche »", async ({ page }) => {
    await page.goto(URL_PAGE);
    // Jour initial = jour du premier match à venir (samedi).
    await expect(page.getByTestId("badges-jours").getByRole("button", { name: "Samedi" })).toHaveAttribute("aria-pressed", "true");
    expect(await titresSections(page)).toEqual(["Phase de poules — Samedi · suite dimanche"]);
    // Une seule phase le samedi : pas de rangée « Phase : ».
    await expect(page.getByTestId("badges-phases")).toHaveCount(0);
    await expect(cartesMatch(page, FL.POULE_A)).toHaveCount(12);
    await expect(cartesMatch(page, FL.POULE_B)).toHaveCount(12);
    // Heures seules (plus de « Sam. » / « Dim. » : un seul jour listé).
    expect(await page.getByTestId(`phase-${FL.PHASE_POULES}`).innerText()).not.toMatch(/\b(Sam|Dim)\.?\s\d{2}/);

    await jourClic(page, "Dimanche");
    expect(await titresSections(page)).toEqual(["Phase de poules — Dimanche", "Phase finale — Dimanche"]);
    await expect(cartesMatch(page, FL.POULE_A)).toHaveCount(3);
    await expect(cartesMatch(page, FL.POULE_B)).toHaveCount(3);
  });

  test("CA4 : avant tout résultat, aucune ligne de classement n'affiche « 1 » pour plus d'une équipe", async ({ page }) => {
    await page.goto(URL_PAGE);
    for (const id of [FL.POULE_A, FL.POULE_B]) {
      const table = page.getByTestId(`groupe-classement-${id}`);
      // Les classements arrivent après les matchs : attendre les 6 lignes avant de lire.
      await expect(table.locator("tbody tr")).toHaveCount(6);
      const rangs = (await table.locator("tbody tr td:first-child").allTextContents()).map((t) => t.trim());
      expect(rangs).toHaveLength(6);
      expect(rangs.filter((r) => r === "1").length).toBeLessThanOrEqual(1);
      expect(rangs).toEqual(Array(6).fill("–"));
      await expect(table.getByTestId("classement-vierge-mention")).toHaveText("Classement après le premier match");
    }
    // R4 : ordre alphabétique.
    const noms = await page.getByTestId(`groupe-classement-${FL.POULE_A}`).locator("tbody tr td:nth-child(2) a > span:last-child").allTextContents();
    expect(noms).toEqual(["Brest", "Lorient", "Nantes", "Quimper", "Rennes", "Vannes"]);
  });

  test("R5 : rangées libellées « Jour : »", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(page.getByRole("group", { name: "Jour" })).toContainText("Jour :");
    await expect(page.getByRole("group", { name: "Jour" }).getByRole("button")).toHaveText(["Samedi", "Dimanche"]);
  });
});

test.describe("Ergonomie page 5v5 — samedi joué (dimanche matin)", () => {
  avecMock(
    {
      structure: structureFormuleLocale(),
      matches: matchsFormuleLocale({ samediJoue: true }),
      classementsGroupes: classementsFormuleLocale({ samediJoue: true }),
    },
    DIMANCHE_MATIN,
  );

  test("CA4 : après les premiers résultats, rangs du back et plus de mention", async ({ page }) => {
    await page.goto(URL_PAGE);
    const table = page.getByTestId(`groupe-classement-${FL.POULE_A}`);
    await expect(table.locator("tbody tr td:first-child")).toHaveText(["1", "2", "3", "4", "5", "6"]);
    await expect(page.getByTestId("classement-vierge-mention")).toHaveCount(0);
  });

  test("R2 / R5 : Dimanche → phases du jour libellées « Phase : » ; un changement de jour remet « Toutes »", async ({ page }) => {
    await page.goto(URL_PAGE);
    await expect(page.getByTestId("badges-jours").getByRole("button", { name: "Dimanche" })).toHaveAttribute("aria-pressed", "true");
    const phases = page.getByRole("group", { name: "Phase" });
    await expect(phases).toContainText("Phase :");
    await expect(phases.getByRole("button")).toHaveText(["Toutes", "Phase de poules", "Phase finale"]);
    await phases.getByRole("button", { name: "Phase finale" }).click();
    expect(await titresSections(page)).toEqual(["Phase finale — Dimanche"]);
    await jourClic(page, "Samedi");
    expect(await titresSections(page)).toEqual(["Phase de poules — Samedi · suite dimanche"]);
    await jourClic(page, "Dimanche");
    await expect(phases.getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "true");
    expect(await titresSections(page)).toEqual(["Phase de poules — Dimanche", "Phase finale — Dimanche"]);
  });
});

test.describe("Ergonomie page 5v5 — phase finale scindée (CA3)", () => {
  avecMock(
    {
      structure: structureFormuleLocale({ finalesSeparees: true }),
      matches: matchsFormuleLocale({ samediJoue: true }),
      classementsGroupes: classementsFormuleLocale({ samediJoue: true }),
    },
    DIMANCHE_MATIN,
  );

  test("CA3 : Dimanche + Toutes → « Demi-finales et classement » avant « Finales »", async ({ page }) => {
    await page.goto(URL_PAGE);
    await jourClic(page, "Dimanche");
    await page.getByRole("group", { name: "Phase" }).getByRole("button", { name: "Toutes" }).click();
    expect(await titresSections(page)).toEqual([
      "Phase de poules — Dimanche",
      "Demi-finales et classement — Dimanche",
      "Finales — Dimanche",
    ]);
    const demis = await boite(page.getByTestId(`phase-${FL_SEPAREES.PHASE_DEMIS}`));
    const finales = await boite(page.getByTestId(`phase-${FL_SEPAREES.PHASE_FINALES}`));
    expect(demis.y).toBeLessThan(finales.y);
  });
});
