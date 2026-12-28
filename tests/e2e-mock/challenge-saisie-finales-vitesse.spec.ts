import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";
import { startMockBack } from "../mocks/mock-back";
import { coureursParDefaut } from "../mocks/mock-challenge-finales";

// docs/specs/challenge-saisie-j2-finales-vitesse-joueurs.md — finales vitesse du J2 à la table de marque.
// Faux back : 24 qualifiés, n° = rang J1 ; quart k = rangs k, 8 + k et 25 − k.

const MOCK_PORT = 4000;

async function ouvrir(page: Page) {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque?onglet=challenge");
  await page.getByTestId("vue-challenge-finales-vitesse").click();
  await expect(page).toHaveURL(/vue=finales-vitesse/);
}
const titre = (page: Page) => page.getByTestId("fiche-course").getByRole("heading");
/** Donne une place (ou « AB ») à chaque couloir, puis valide. */
async function courir(page: Page, course: string, choix: (number | "AB")[]) {
  await expect(titre(page)).toHaveText(course);
  for (const [i, c] of choix.entries()) await page.getByTestId(`couloir-${i + 1}-${c}`).click();
  await page.getByTestId("valider-course").click();
}

test.describe("Challenge — finales vitesse joueurs du J2", () => {
  let mock: MockTdm;
  test.beforeEach(async () => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE" });
  });
  test.afterEach(async () => {
    await mock.close();
  });

  test("critère 4 : un tour complet jusqu'au vainqueur, puis réouverture d'un quart (critère 3)", async ({ page }) => {
    await ouvrir(page);
    await expect(page.getByTestId("tableau-qualifies")).toContainText("Qualifiés (24)");
    await expect(page.getByTestId("tableau-qualifies")).toContainText("Provisoire");

    // Quart 1 : le rang 24 crée la surprise, le rang 1 abandonne ; les autres sont gagnés par le favori.
    await courir(page, "Quart 1", ["AB", 2, 1]);
    await expect(page.getByTestId("resultat-QF1")).toContainText("Qualifié : #24 Joueur RANG24");
    await expect(page.getByTestId("tableau-qualifies")).toContainText("Figé le");
    for (let q = 2; q <= 8; q++) {
      await expect(page.getByTestId("tour-QF")).toContainText(`${q - 1}/8`);
      await courir(page, `Quart ${q}`, [1, 2, 3]);
    }

    // Vainqueurs triés : 2, 3, 4, 5, 6, 7, 8, 24 → demie 1 = 2, 5, 6, 24 ; demie 2 = 3, 4, 7, 8.
    await expect(titre(page)).toHaveText("Demie 1");
    await expect(page.getByTestId("couloir-4")).toContainText("#24");
    await courir(page, "Demie 1", [3, 2, 4, 1]);
    await expect(page.getByTestId("resultat-DF1")).toContainText("Qualifiés : #24 Joueur RANG24, #5 Joueur RANG5");
    await courir(page, "Demie 2", [1, 2, 3, 4]);

    await expect(titre(page)).toHaveText("Finale");
    await expect(page.getByTestId("fiche-course").getByRole("listitem")).toHaveCount(4);
    await courir(page, "Finale", [2, 3, "AB", 1]);
    await expect(page.getByTestId("vainqueur-finale")).toHaveText("Vainqueur : #24 Joueur RANG24 · Équipe 1");
    await expect(page.getByTestId("tour-F")).toContainText("1/1");
    expect(mock.challenge.finales.ecritures).toHaveLength(11);

    // Rouvrir le quart 1 efface les demies et la finale.
    await page.getByTestId("tour-QF").click();
    await page.getByTestId("course-QF1").click();
    await page.getByTestId("rouvrir-course").click();
    await expect(page.getByTestId("rouvrir-course-dialog")).toContainText("Demie 1, Demie 2, Finale");
    await page.getByTestId("confirmer-rouvrir-course").click();
    await expect(page.getByTestId("tour-QF")).toContainText("7/8");
    await expect(page.getByTestId("vainqueur-finale")).toBeHidden();
    await page.getByTestId("tour-DF").click();
    await expect(page.getByTestId("course-DF1")).toContainText("En attente du tour précédent");

    // Le favori gagne cette fois : les demies sont recomposées.
    await page.getByTestId("tour-QF").click();
    await courir(page, "Quart 1", [1, 2, 3]);
    await expect(titre(page)).toHaveText("Demie 1");
    await expect(page.getByTestId("couloir-1")).toContainText("#1 Joueur RANG1");
    await expect(page.getByTestId("couloir-4")).toContainText("#8 Joueur RANG8");
  });

  test("contrôles de la fiche : rien n'est envoyé tant que l'ordre est invalide", async ({ page }) => {
    await ouvrir(page);
    await page.getByTestId("couloir-1-1").click();
    await page.getByTestId("couloir-2-1").click();
    await page.getByTestId("couloir-3-3").click();
    await expect(page.getByTestId("controle-course")).toHaveText("La place 1 est donnée deux fois.");
    await expect(page.getByTestId("valider-course")).toBeDisabled();
    await page.getByTestId("couloir-2-2").click();
    await expect(page.getByTestId("valider-course")).toBeEnabled();
    expect(mock.challenge.finales.ecritures).toEqual([]);
  });

  test("course déjà validée sur une autre tablette : refus affiché, écran relu", async ({ page }) => {
    await ouvrir(page);
    await expect(titre(page)).toHaveText("Quart 1");
    mock.challenge.finales.valider(
      { tour: "QF", numero: 1 },
      [1001, 1009, 1024].map((taJoueurId, i) => ({ taJoueurId, place: i + 1, abandon: false })),
    );
    await courir(page, "Quart 1", [3, 2, 1]);
    await expect(page.getByTestId("finales-refus")).toContainText("Cette course est déjà validée");
    await expect(page.getByTestId("resultat-QF1")).toContainText("#1 Joueur RANG1");
  });

  test("mobile 375 px : la fiche se saisit sans débordement horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await ouvrir(page);
    await expect(page.getByTestId("couloir-3-AB")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await courir(page, "Quart 1", [1, 2, 3]);
    await expect(page.getByTestId("tour-QF")).toContainText("1/8");
  });

  test("moins de 8 qualifiés, puis tournoi non démarré", async ({ page }) => {
    await mock.close();
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE", challenge: { finales: coureursParDefaut(7) } });
    await ouvrir(page);
    await expect(page.getByTestId("finales-erreur")).toContainText("Finales impossibles pour l’instant : 7 qualifié(s)", { timeout: 15_000 });

    await mock.close();
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE", etape: "INSCRIPTIONS_CLOTUREES" });
    await page.reload();
    await expect(page.getByTestId("challenge-saisie-fermee")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("couloir-1-1")).toBeDisabled();
  });
});

test("page publique /challenge : quarts de 3 en cours, demies et finale en attente, libellés J2", async ({ page }) => {
  const joueur = (id: number, p: object = {}) => ({ id: String(id), name: `Joueur ${id}`, teamId: "1", teamName: "Rennes", ...p });
  const phase = (label: string, scheduledAt: string | null) => ({ label, scheduledAt, status: "planned", visible: true, homeVisible: false });
  const quarts = [2, 3, 4, 5, 6, 7, 8];
  const mock = await startMockBack(MOCK_PORT, {
    editionEtape: "TOURNOI_DEMARRE",
    teams: [{ id: "Rennes", name: "Rennes", logoUrl: null, pouleCode: "A", pouleName: "Poule A" }],
    challenge: {
      vitesse: {
        format: "J2_2027",
        fige: true,
        winnerId: null,
        slots: {
          QF1: [joueur(9, { place: 1, abandon: false, status: "qualified" }), joueur(24, { place: 2, abandon: false }), joueur(1, { place: null, abandon: true })],
          ...Object.fromEntries(quarts.map((q) => [`QF${q}`, [joueur(q), joueur(8 + q), joueur(25 - q)]])),
          DF1: [],
          DF2: [],
          F1: [],
        },
        courses: {
          QF1: { statut: "VALIDEE" },
          ...Object.fromEntries(quarts.map((q) => [`QF${q}`, { statut: "A_COURIR" }])),
          DF1: { statut: "EN_ATTENTE" },
          DF2: { statut: "EN_ATTENTE" },
          F1: { statut: "EN_ATTENTE" },
        },
        phases: { QF: phase("Quarts de finale", "2027-05-23T09:48:00+02:00"), DF: phase("Demi-finales", null), F: phase("Finale", null) },
      },
    },
  });
  try {
    await page.goto("/challenge");
    const bloc = page.locator("section").filter({ has: page.getByRole("heading", { name: /Finales Challenge Joueur - J2, dim/ }) });
    await expect(bloc).toBeVisible({ timeout: 15_000 });
    await expect(bloc.getByText(/^Quart de Finale \d$/)).toHaveCount(8);
    await expect(bloc.getByText("En attente")).toHaveCount(3);
    await expect(bloc.getByRole("listitem").filter({ hasText: /^Joueur 9/ })).toContainText("1er");
    await expect(bloc.getByRole("listitem").filter({ hasText: /^Joueur 1Rennes/ })).toContainText("Ab.");
  } finally {
    await mock.close();
  }
});
