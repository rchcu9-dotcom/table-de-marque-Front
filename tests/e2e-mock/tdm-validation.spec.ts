import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

// docs/specs/tdm-validation-resultat-et-impact.md — parcours E2E (track A7) :
// terminer, valider (initiales), onglet Impact puis bascule ; demi-finale à égalité (tirs au
// but obligatoires) ; rouvrir avec motif, 409 si un match dépendant a commencé ; 360 px.
// Faux back : N°30 Angers (équipe 301 : n° 4, 9, 12, 17) – Cholet (302 : n° 5, 7, 11).

const MOCK_PORT = 4000;
const ANGERS = 301;
const CHOLET = 302;
const joueur = (equipe: number, numero: number) => equipe * 100 + numero;

/** N°30 terminé 2–1 (ou à égalité) : journal valide, chrono à 27:00 (pas d'alerte de fin). */
function journal30(egalite = false) {
  const buts = [
    { id: 1, numMatch: 30, equipeId: ANGERS, buteurId: joueur(ANGERS, 9), assist1Id: null, assist2Id: null, tempsJeuSecondes: 300 },
    { id: 2, numMatch: 30, equipeId: CHOLET, buteurId: joueur(CHOLET, 5), assist1Id: null, assist2Id: null, tempsJeuSecondes: 900 },
  ];
  if (!egalite) {
    buts.push({ id: 3, numMatch: 30, equipeId: ANGERS, buteurId: joueur(ANGERS, 12), assist1Id: null, assist2Id: null, tempsJeuSecondes: 1200 });
  }
  return { feuilles: true, chrono: { 30: 1620 }, buts };
}

const IMPACT_30 = {
  numMatch: 30,
  pouleCode: "A",
  classement: [
    { equipeNom: "Angers", rangAvant: 2, rangApres: 1, joues: 3, points: 6, diff: 3, variation: "monte" },
    { equipeNom: "Brest", rangAvant: 1, rangApres: 2, joues: 3, points: 4, diff: 2, variation: "descend" },
    { equipeNom: "Cholet", rangAvant: 3, rangApres: 3, joues: 3, points: 2, diff: -1, variation: "stable" },
  ],
  placesAttribuees: [{ slotId: 7, numMatch: 31, cote: 2, libellePlaceholder: "1er Poule A", equipeNom: "Angers" }],
  placesEnAttente: [{ slotId: 8, numMatch: 33, cote: 1, libellePlaceholder: "2e Poule A", equipeNom: null, raison: "Égalité de classement non départagée" }],
  erreurResolution: null,
};

async function ouvrirEcran(page: Page, chemin = "/table-de-marque") {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto(chemin);
  await expect(page.getByTestId("ecran-operateur")).toBeVisible({ timeout: 15_000 });
}

const ecran = (page: Page) => page.getByTestId("ecran-operateur");
const appels = (mock: MockTdm, suffixe: string) => mock.appels.filter((a) => a.url.endsWith(suffixe));

async function pasDeDebordement(page: Page) {
  const [scrollWidth, innerWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(scrollWidth, `scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

test.describe("Table de marque — validation du résultat, impact et réouverture", () => {
  let mock: MockTdm;

  test.afterEach(async () => {
    await mock.close();
  });

  test("terminer, valider avec les initiales, onglet Impact (flèches et places), puis bascule au match suivant", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 29: "VALIDE", 30: "EN_PAUSE" },
      ...journal30(),
      validation: { 30: { impact: IMPACT_30 } },
    });
    await ouvrirEcran(page);
    await expect(page.getByTestId("bandeau-en-direct")).toContainText("N°30");

    // « Terminer » arrête le chrono : le match reste en direct, à valider, journal modifiable.
    await page.getByRole("button", { name: "Terminer le match" }).click();
    const panneau = page.getByTestId("panneau-validation");
    await expect(panneau).toBeVisible();
    await expect(ecran(page)).toHaveAttribute("data-mode", "en-direct");
    await expect(page.getByTestId("bandeau-en-direct")).toContainText("match terminé · à valider");
    await expect(panneau.getByTestId("validation-score")).toHaveText("Angers 2 – 1 Cholet");
    await expect(page.getByRole("region", { name: "Journal" }).getByRole("button", { name: "Corriger" }).first()).toBeVisible();

    // Initiales obligatoires.
    const valider = panneau.getByRole("button", { name: "Valider le résultat" });
    await expect(valider).toBeDisabled();
    await panneau.getByLabel("Initiales de l'arbitre").fill("jd");
    await expect(panneau.getByLabel("Initiales de l'arbitre")).toHaveValue("JD");
    await valider.click();

    // Onglet Impact sur ce poste, malgré le SSE VALIDE.
    const impact = page.getByTestId("panneau-impact");
    await expect(impact).toBeVisible();
    expect(appels(mock, "/30/valider")[0].corps).toEqual({ initiales: "JD" });
    await expect(page.getByRole("tab", { name: /Impact/ })).toHaveAttribute("aria-selected", "true");
    await expect(ecran(page)).toHaveAttribute("data-mode", "en-direct");
    await expect(impact.getByTestId("impact-ligne-Angers")).toHaveAttribute("data-variation", "monte");
    await expect(impact.getByTestId("impact-ligne-Angers")).toContainText("▲");
    await expect(impact.getByTestId("impact-ligne-Brest")).toHaveAttribute("data-variation", "descend");
    await expect(impact.getByTestId("impact-places-attribuees")).toHaveText("N°31 : 1er Poule A → Angers");
    await expect(impact.getByTestId("impact-places-en-attente")).toContainText("N°33 : 2e Poule A · Égalité de classement non départagée");

    await impact.getByRole("button", { name: /Passer au match suivant/ }).click();

    await expect(ecran(page)).toHaveAttribute("data-mode", "entre-deux");
    await expect(page.getByTestId("bandeau-entre-deux")).toHaveText("Prochain sur la glace : N°31 à 11:45");
    await expect(page.getByTestId("dernier-resultat-30")).toContainText("2 – 1");
    await expect(page.getByTestId("dernier-resultat-30").getByRole("button", { name: "Rouvrir pour correction" })).toBeVisible();
  });

  test("un autre poste bascule dès la validation, sans onglet Impact", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "VALIDE", 30: "TERMINE" }, ...journal30() });
    await ouvrirEcran(page);
    await expect(page.getByTestId("panneau-validation")).toBeVisible();

    mock.emettreMatchLive(30, "VALIDE");

    await expect(ecran(page)).toHaveAttribute("data-mode", "entre-deux", { timeout: 5_000 });
    await expect(page.getByTestId("bandeau-entre-deux")).toContainText("N°31");
    await expect(page.getByTestId("panneau-impact")).toHaveCount(0);
  });

  test("demi-finale à égalité : vainqueur aux tirs au but obligatoire", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 29: "VALIDE", 30: "TERMINE" },
      ...journal30(true),
      validation: { 30: { aElimination: true } },
    });
    await ouvrirEcran(page);
    const panneau = page.getByTestId("panneau-validation");
    await panneau.getByLabel("Initiales de l'arbitre").fill("AB");

    const groupe = panneau.getByRole("group", { name: "Vainqueur aux tirs au but" });
    await expect(groupe).toBeVisible();
    await expect(panneau).toContainText("Égalité (1–1) dans un match à élimination");
    await expect(panneau.getByRole("button", { name: "Valider le résultat" })).toBeDisabled();
    await expect(panneau.getByTestId("validation-manque")).toContainText("désigner le vainqueur aux tirs au but");

    await groupe.getByRole("button", { name: "Cholet" }).click();
    await expect(groupe.getByRole("button", { name: "Cholet" })).toHaveAttribute("aria-pressed", "true");
    await panneau.getByRole("button", { name: "Valider le résultat" }).click();

    await expect(page.getByTestId("panneau-impact")).toBeVisible();
    expect(appels(mock, "/30/valider")[0].corps).toEqual({ initiales: "AB", vainqueurTabEquipeId: CHOLET });
  });

  test("rouvrir avec un motif : 409 si un match dépendant a commencé, puis réouverture quand il est planifié", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 30: "EN_COURS" },
      validation: { 28: { dependants: [30] } },
    });
    await ouvrirEcran(page, "/table-de-marque?match=28");
    const carte = page.getByTestId("dernier-resultat-28");
    await expect(carte).toContainText("3 – 1");

    await carte.getByRole("button", { name: "Rouvrir pour correction" }).click();
    const dialogue = page.getByRole("dialog", { name: "Rouvrir le N°28 pour correction" });
    const rouvrir = dialogue.getByRole("button", { name: "Rouvrir pour correction" });
    await dialogue.getByLabel("Motif de la réouverture").fill("abc");
    await expect(rouvrir).toBeDisabled();
    await expect(dialogue).toContainText("3 / 5 caractères minimum");
    await dialogue.getByLabel("Motif de la réouverture").fill("But attribué au mauvais joueur");
    await rouvrir.click();

    const alerte = dialogue.getByRole("alert");
    await expect(alerte).toContainText("Le N°30 a déjà commencé : la correction se fait depuis l'administration, par un organisateur.");
    await expect(alerte).toContainText("Correction depuis l'administration (organisateur).");
    expect(mock.etat(28)).toBe("VALIDE");

    // Le N°30 repasse PLANIFIE : la réouverture passe, le N°28 revient en direct, à valider.
    mock.emettreMatchLive(30, "PLANIFIE");
    await rouvrir.click();

    await expect(dialogue).toHaveCount(0);
    await expect(page.getByTestId("bandeau-en-direct")).toContainText("N°28", { timeout: 5_000 });
    await expect(page.getByTestId("panneau-validation")).toBeVisible();
    expect(mock.etat(28)).toBe("TERMINE");
    expect(mock.audit.at(-1)).toMatchObject({ numMatch: 28, action: "ROUVRIR", motif: "But attribué au mauvais joueur" });
    await expect(page.getByTestId("audit-validation")).toContainText("Rouvert à");
  });

  test("360 px : panneau de validation, onglet Impact et dialogue de réouverture sans débordement", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 29: "VALIDE", 30: "TERMINE" },
      ...journal30(true),
      validation: { 30: { aElimination: true, impact: IMPACT_30 } },
    });
    await page.setViewportSize({ width: 360, height: 800 });
    await ouvrirEcran(page);

    const panneau = page.getByTestId("panneau-validation");
    await expect(panneau.getByRole("group", { name: "Vainqueur aux tirs au but" })).toBeVisible();
    await pasDeDebordement(page);

    await panneau.getByLabel("Initiales de l'arbitre").fill("JD");
    await panneau.getByRole("button", { name: "Angers" }).click();
    await panneau.getByRole("button", { name: "Valider le résultat" }).click();
    await expect(page.getByTestId("panneau-impact")).toBeVisible();
    await pasDeDebordement(page);

    await page.getByTestId("panneau-impact").getByRole("button", { name: "Rouvrir pour correction" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await pasDeDebordement(page);
  });
});
