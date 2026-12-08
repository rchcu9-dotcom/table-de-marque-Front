import { test, expect, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import type { Match } from "../../src/api/match";
import type { CreneauActivitePublic } from "../../src/api/tournoi";
import { jour, match, structure } from "../../src/utils/__tests__/tournoi5v5.fixture";

/**
 * Spec ux-accueil-blocs-selon-formule — accueil construit depuis la formule locale :
 * 2 jours (sam. 29/05, dim. 30/05/2027), pas de 3v3, Challenge le samedi, Repas les deux jours.
 * Horloge du navigateur figée (page.clock) ; un seul mock-back (port fixe, un worker).
 */
const MOCK_PORT = 4000;

const STRUCTURE_LOCALE = structure({
  challenge: true,
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
  competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J1", "J2"] }],
  activites: [
    { id: 1, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] },
    { id: 2, label: "Repas", dureeParEquipeMin: 45, jours: ["J1", "J2"] },
  ],
});

const MATCHS: Match[] = [
  match({ id: "1", date: "2027-05-29T07:00:00.000Z", teamA: "Champigny", teamB: "La Roche" }),
  match({ id: "2", date: "2027-05-29T08:00:00.000Z", teamA: "Rennes", teamB: "Paris" }),
  match({ id: "3", date: "2027-05-30T06:00:00.000Z", teamA: "Champigny", teamB: "Rennes" }),
  match({ id: "4", date: "2027-05-30T09:00:00.000Z", teamA: "La Roche", teamB: "Paris" }),
];

function creneau(id: number, activiteId: number, label: string, jourCode: string, debut: string, fin: string, equipeNom: string): CreneauActivitePublic {
  return { id, activiteId, activiteLabel: label, jour: jourCode, debut, fin, equipeId: id, equipeNom };
}

const CRENEAUX: CreneauActivitePublic[] = [
  creneau(101, 1, "Challenge", "J1", "2027-05-29T07:30:00+00:00", "2027-05-29T08:10:00+00:00", "Champigny"),
  creneau(102, 1, "Challenge", "J1", "2027-05-29T08:10:00+00:00", "2027-05-29T08:50:00+00:00", "La Roche"),
  creneau(201, 2, "Repas", "J1", "2027-05-29T10:00:00+00:00", "2027-05-29T10:45:00+00:00", "Rennes"),
  creneau(202, 2, "Repas", "J2", "2027-05-30T10:00:00+00:00", "2027-05-30T10:45:00+00:00", "Rennes"),
];

/** Enregistre les appels aux routes challenge pour vérifier R2. */
function suivreAppelsChallenge(page: Page): string[] {
  const appels: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname === "/challenge/j1/momentum" || url.pathname === "/challenge/vitesse/j3") appels.push(url.pathname);
  });
  return appels;
}

test.describe("Accueil — blocs et bandeau construits depuis la formule sportive", () => {
  let mockHandle: { close: () => Promise<void> } | null = null;

  test.beforeAll(async () => {
    mockHandle = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      planningPublie: true,
      edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
      challenge: {},
      tournoi5v5: { structure: STRUCTURE_LOCALE, matches: MATCHS, creneauxActivite: CRENEAUX },
    });
  });

  test.afterAll(async () => {
    if (mockHandle) await mockHandle.close();
  });

  test("CA1 — dimanche 30/05 10:00 : bloc 5v5, ni 3v3 ni Challenge, aucune route challenge appelée", async ({ page }) => {
    const appels = suivreAppelsChallenge(page);
    await page.clock.setFixedTime(new Date("2027-05-30T08:00:00.000Z"));
    await page.goto("/");

    await expect(page.getByTestId("home-bloc-5v5")).toBeVisible();
    await expect(page.getByTestId("home-bloc-3v3")).toHaveCount(0);
    await expect(page.getByTestId("home-bloc-challenge")).toHaveCount(0);
    await expect(page.getByTestId("home-now")).not.toContainText("3v3");
    expect(appels).toEqual([]);
  });

  test("CA2 — samedi 29/05 09:10 : blocs 5v5 et Challenge, passages du samedi listés", async ({ page }) => {
    const appels = suivreAppelsChallenge(page);
    await page.clock.setFixedTime(new Date("2027-05-29T07:10:00.000Z"));
    await page.goto("/");

    const challenge = page.getByTestId("home-bloc-challenge");
    await expect(challenge).toBeVisible();
    await expect(page.locator('[data-testid^="home-bloc-"]')).toHaveCount(2);
    await expect(page.locator('[data-testid^="home-bloc-"]').first()).toHaveAttribute("data-testid", "home-bloc-5v5");
    await expect(challenge).toContainText("Champigny");
    await expect(challenge).toContainText("La Roche");
    await expect(page.getByTestId("home-momentum-center-challenge-101")).toContainText("09:30");
    // R2 : momentum demandé (bloc challenge du jour), finales vitesse jamais (pas de 3v3).
    expect(appels).toContain("/challenge/j1/momentum");
    expect(appels).not.toContain("/challenge/vitesse/j3");
  });

  test("CA4 — bandeau public : « À suivre » avec le jour, jamais « Focus » ni « Précédent »", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2027-05-29T06:00:00.000Z"));
    await page.goto("/");

    const ticker = page.getByTestId("home-focus-ticker");
    await expect(ticker).toContainText("À suivre : Champigny – La Roche, samedi 09:00");
    await expect(ticker).not.toContainText("Dernier résultat");
    const texte = await page.getByTestId("home-page").innerText();
    expect(texte).not.toMatch(/Focus|avant focus|Précédent/);
  });
});
