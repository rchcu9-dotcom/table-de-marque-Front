import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";
import { startMockBack } from "../mocks/mock-back";

// docs/specs/challenge-saisie-j2-gardiens-vitesse-et-mitraillette.md — gardiens du J2 à la table de marque.
// Faux back : 12 gardiens en finale vitesse (n° = rang J1) ; mitraillette à 5 gardiens, ordre 5, 4, 3, 2, 1.

const MOCK_PORT = 4000;

async function ouvrir(page: Page, vue: "finales-vitesse-gardiens" | "mitraillette") {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque?onglet=challenge");
  await page.getByTestId(`vue-challenge-${vue}`).click();
  await expect(page).toHaveURL(new RegExp(`vue=${vue}`));
}

test.describe("Challenge — gardiens du J2", () => {
  let mock: MockTdm;
  test.beforeEach(async () => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE" });
  });
  test.afterEach(async () => {
    await mock.close();
  });

  /** Vérifie le gardien en piste, saisit ses buts et enregistre. */
  async function passer(page: Page, nom: string, buts: number) {
    await expect(page.getByTestId("gardien-en-piste")).toContainText(nom);
    await expect(page.getByTestId("buts-valeur")).toHaveText("0");
    for (let i = 0; i < buts; i++) await page.getByTestId("buts-plus").click();
    await page.getByTestId("enregistrer-mitraillette").click();
  }

  test("critère 4 : la mitraillette jusqu'au dernier gardien, avec un absent, un « Repasser » et la pénalité à 4 s", async ({ page }) => {
    await ouvrir(page, "mitraillette");
    await expect(page.getByTestId("gardien-en-piste")).toContainText("Gammes J1 : non saisi");
    await passer(page, "#5 Gardien MITRAILLE5", 3);
    await expect(page.getByTestId("gardien-en-piste")).toContainText("#4 Gardien MITRAILLE4");
    await page.getByTestId("gardien-absent").click();
    await passer(page, "#3 Gardien MITRAILLE3", 0);
    await passer(page, "#2 Gardien MITRAILLE2", 3);
    await passer(page, "#1 Gardien MITRAILLE1", 6);
    await expect(page.getByTestId("mitraillette-terminee")).toHaveText("Mitraillette terminée (1 absent).");
    await expect(page.getByTestId("mitraillette-avancement")).toHaveText("4/5");

    const classement = page.getByTestId("classement-mitraillette").getByRole("listitem");
    await expect(classement).toHaveText([/MITRAILLE3.*0 but0 s/, /MITRAILLE2.*15 s/, /MITRAILLE5.*15 s/, /MITRAILLE1.*30 s/]);

    // Le gardien 1 repasse : seul le dernier résultat compte.
    await page.getByTestId("repasser-3001").click();
    await expect(page.getByTestId("gardien-en-piste")).toContainText("Résultat remplacé : 6 buts");
    await passer(page, "#1 Gardien MITRAILLE1", 1);
    await expect(classement).toHaveText([/MITRAILLE3/, /MITRAILLE1.*1 but5 s/, /MITRAILLE2/, /MITRAILLE5/]);

    // Critère 3 : la pénalité passe de 5 à 4 s.
    await page.getByTestId("mitraillette-parametres").click();
    await page.getByTestId("penalite-but").fill("4");
    await page.getByTestId("parametres-enregistrer").click();
    await expect(classement).toHaveText([/0 s$/, /1 but4 s$/, /3 buts12 s$/, /3 buts12 s$/]);

    // L'absent finit par passer.
    await page.getByTestId("faire-passer-3004").click();
    await passer(page, "#4 Gardien MITRAILLE4", 0);
    await expect(page.getByTestId("mitraillette-terminee")).toHaveText("Mitraillette terminée.");
    await expect(page.getByTestId("mitraillette-avancement")).toHaveText("5/5");
    expect(mock.challenge.mitraillette.ecritures.filter((e) => e.action === "resultat")).toHaveLength(6);
  });

  test("mitraillette : annuler une saisie remet le gardien en piste", async ({ page }) => {
    await ouvrir(page, "mitraillette");
    await passer(page, "#5 Gardien MITRAILLE5", 2);
    await expect(page.getByTestId("gardien-en-piste")).toContainText("MITRAILLE4");
    await page.getByTestId("bandeau-annuler").click();
    await expect(page.getByTestId("gardien-en-piste")).toContainText("MITRAILLE5");
    await expect(page.getByTestId("classement-mitraillette")).toContainText("Aucun résultat");
  });

  test("critère 1 : finale vitesse, 4 demies de 3 puis finale à 4 jusqu'au vainqueur", async ({ page }) => {
    await ouvrir(page, "finales-vitesse-gardiens");
    const titre = page.getByTestId("fiche-course").getByRole("heading");
    const courir = async (course: string, choix: (number | "AB")[]) => {
      await expect(titre).toHaveText(course);
      for (const [i, c] of choix.entries()) await page.getByTestId(`couloir-${i + 1}-${c}`).click();
      await page.getByTestId("valider-course").click();
    };
    await expect(page.getByTestId("tableau-qualifies")).toContainText("Qualifiés (12)");
    await expect(page.getByTestId("tour-QF")).toHaveCount(0);
    await courir("Demie 1", ["AB", 2, 1]); // le rang 9 passe
    await courir("Demie 2", [1, 2, 3]);
    await courir("Demie 3", [1, 2, 3]);
    await courir("Demie 4", [1, 2, 3]);
    await expect(titre).toHaveText("Finale");
    await expect(page.getByTestId("couloir-4")).toContainText("#9 Gardien RANG9");
    await courir("Finale", [2, 3, 4, 1]);
    await expect(page.getByTestId("vainqueur-finale")).toHaveText("Vainqueur : #9 Gardien RANG9 · Équipe 9");
    expect(mock.challenge.finalesGardiens.ecritures).toHaveLength(5);
    expect(mock.challenge.finales.ecritures).toEqual([]); // les courses des joueurs ne bougent pas
  });

  test("mobile 375 px : la mitraillette se saisit sans débordement horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await ouvrir(page, "mitraillette");
    await expect(page.getByTestId("ordre-mitraillette")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const cible = await page.getByTestId("buts-plus").boundingBox();
    expect(Math.min(cible!.width, cible!.height)).toBeGreaterThanOrEqual(48);
    await passer(page, "#5 Gardien MITRAILLE5", 1);
    await expect(page.getByTestId("mitraillette-avancement")).toHaveText("1/5");
  });

  test("tournoi non démarré : consultation seule", async ({ page }) => {
    await mock.close();
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE", etape: "INSCRIPTIONS_CLOTUREES" });
    await ouvrir(page, "mitraillette");
    await expect(page.getByTestId("challenge-saisie-fermee")).toBeVisible();
    await expect(page.getByTestId("enregistrer-mitraillette")).toBeDisabled();
  });
});

test("pages publiques : demies des gardiens et mitraillette, puis classement complet", async ({ page }) => {
  const joueur = (r: number) => ({ id: String(r), name: `Gardien ${r}`, teamId: "1", teamName: "Rennes" });
  const phase = (scheduledAt: string | null) => ({ label: "", scheduledAt, status: "planned", visible: true, homeVisible: false });
  const demies = { DF1: [1, 8, 9], DF2: [2, 7, 10], DF3: [3, 6, 11], DF4: [4, 5, 12] };
  const mock = await startMockBack(MOCK_PORT, {
    editionEtape: "TOURNOI_DEMARRE",
    teams: [{ id: "Rennes", name: "Rennes", logoUrl: null, pouleCode: "A", pouleName: "Poule A" }],
    challenge: {
      gardien: {
        format: "J2_2027",
        fige: false,
        winnerId: null,
        slots: { ...Object.fromEntries(Object.entries(demies).map(([k, r]) => [k, r.map(joueur)])), F1: [] },
        courses: { ...Object.fromEntries(Object.keys(demies).map((k) => [k, { statut: "A_COURIR" }])), F1: { statut: "EN_ATTENTE" } },
        phases: { DF: phase("2027-05-23T11:00:00+02:00"), F: phase(null) },
      },
      mitraillette: {
        disponible: true,
        penaliteButS: 5,
        scheduledAt: null,
        passes: 4,
        total: 12,
        classement: [1, 2, 3, 4].map((rang) => ({ rang, id: String(rang), name: `Tireur ${rang}`, teamId: "1", teamName: "Rennes", buts: rang, resultatMs: rang * 5000, tempsGammesMs: 20_000 })),
      },
    },
  });
  try {
    await page.goto("/challenge");
    const bloc = page.locator("section").filter({ has: page.getByRole("heading", { name: /Finales Challenge Gardien - J2, dim/ }) });
    await expect(bloc).toBeVisible({ timeout: 15_000 });
    await expect(bloc.getByText(/^Demi-finale \d$/)).toHaveCount(4);
    await expect(bloc.getByText("En attente")).toHaveCount(1);
    await expect(bloc.getByTestId("table-mitraillette").locator("tbody tr")).toHaveCount(3);
    await bloc.getByRole("link", { name: "Voir tout" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mitraillette des gardiens");
    await expect(page.getByTestId("table-mitraillette").locator("tbody tr")).toHaveCount(4);
  } finally {
    await mock.close();
  }
});
