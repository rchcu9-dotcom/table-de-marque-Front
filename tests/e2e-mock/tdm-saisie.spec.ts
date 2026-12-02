import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

// docs/specs/tdm-saisie-ergonomique-et-controles.md — critère 4 (E2E : saisir, corriger,
// supprimer puis annuler), critère 1 côté écran, critère 2 (mineure = 1 min), onglet Contrôles.
// Faux back : N°29 Rennes (équipe 291 : n° 4, 9, 12, 17) – Nantes (292 : n° 5, 7, 11) ;
// identifiant d'un joueur = équipe × 100 + numéro (n°9 de Rennes = 29109).

const MOCK_PORT = 4000;
const RENNES = 291;
const NANTES = 292;
const joueur = (equipe: number, numero: number) => equipe * 100 + numero;

async function ouvrirEcran(page: Page) {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque");
  await expect(page.getByTestId("mode-en-direct")).toBeVisible({ timeout: 15_000 });
}

const appelsJournal = (mock: MockTdm, methode: string) =>
  mock.appels.filter((a) => a.methode === methode && /\/(buts|penalites)/.test(a.url));

async function pasDeDebordement(page: Page) {
  const [scrollWidth, innerWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(scrollWidth, `scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

test.describe("Table de marque — saisie chrono arrêté, corrections et contrôles", () => {
  let mock: MockTdm;

  test.afterEach(async () => {
    await mock.close();
  });

  test("critère 1 (écran) : chrono en marche, pavé inactif et message explicite", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_COURS" }, feuilles: true, chrono: { 29: 300 } });
    await ouvrirEcran(page);

    await expect(page.getByTestId("motif-saisie-fermee")).toHaveText(
      "Chrono en marche : arrête-le pour saisir un but ou une pénalité.",
    );
    for (const id of ["saisie-but-1", "saisie-but-2", "saisie-penalite-1", "saisie-penalite-2"]) {
      await expect(page.getByTestId(id)).toBeDisabled();
    }
  });

  test("critère 4 : saisir un but, le corriger (même id), le supprimer puis annuler, puis le supprimer pour de bon", async ({ page }) => {
    test.setTimeout(60_000);
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_PAUSE" }, feuilles: true, chrono: { 29: 300 } });
    await ouvrirEcran(page);

    // Saisie : bouton de l'équipe, buteur n°9, passeur n°12, Enregistrer (temps pré-rempli 05:00).
    await page.getByTestId("saisie-but-1").click();
    const panneau = page.getByTestId("panneau-but");
    await expect(panneau.getByLabel("Temps de jeu")).toHaveValue("05:00");
    await panneau.getByTestId("numero-9").click();
    await panneau.getByTestId("numero-12").click();
    await panneau.getByRole("button", { name: "Enregistrer" }).click();

    await expect(panneau).toHaveCount(0);
    expect(appelsJournal(mock, "POST")[0].corps).toEqual({
      equipeId: RENNES,
      buteurId: joueur(RENNES, 9),
      assist1Id: joueur(RENNES, 12),
      assist2Id: null,
      tempsJeuSecondes: 300,
    });
    const id = mock.buts[0].id;
    const ligne = page.getByTestId(`journal-but-${id}`);
    await expect(ligne).toContainText("But · n°9 (passes n°12)");
    await expect(page.getByTestId("score-1")).toHaveText("1");

    // Correction : buteur n°17 → PUT sur le même id, score inchangé.
    await ligne.getByRole("button", { name: "Corriger" }).click();
    const correction = page.getByTestId("panneau-but");
    await expect(correction).toHaveAccessibleName("Correction du but");
    await correction.getByRole("button", { name: /n°9 \(changer\)/ }).click();
    await correction.getByTestId("numero-17").click();
    await correction.getByRole("button", { name: "Enregistrer la correction" }).click();

    await expect(ligne).toContainText("But · n°17");
    const put = appelsJournal(mock, "PUT");
    expect(put).toHaveLength(1);
    expect(put[0].url).toBe(`/table-de-marque/matches/29/buts/${id}`);
    expect(put[0].corps).toMatchObject({ buteurId: joueur(RENNES, 17), assist1Id: null });
    expect(mock.buts.map((b) => b.id)).toEqual([id]);
    await expect(page.getByTestId("score-1")).toHaveText("1");

    // Suppression puis « Annuler » dans le toast : aucun DELETE, même après 8 s.
    await ligne.getByRole("button", { name: "Supprimer" }).click();
    const toast = page.getByTestId(`toast-but-${id}`);
    await expect(toast).toContainText("But de Rennes (05:00) supprimé");
    await toast.getByRole("button", { name: "Annuler" }).click();
    await expect(toast).toHaveCount(0);
    await page.waitForTimeout(9_000);
    expect(appelsJournal(mock, "DELETE")).toHaveLength(0);
    await expect(ligne.getByRole("button", { name: "Supprimer" })).toBeVisible();

    // Suppression sans annuler : DELETE à l'échéance de 8 s, score recalculé depuis le journal.
    const debut = Date.now();
    await ligne.getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByTestId(`toast-but-${id}`)).toBeVisible();
    await expect.poll(() => appelsJournal(mock, "DELETE").length, { timeout: 15_000 }).toBe(1);
    expect(Date.now() - debut).toBeGreaterThanOrEqual(7_500);
    expect(appelsJournal(mock, "DELETE")[0].url).toBe(`/table-de-marque/matches/29/buts/${id}`);
    await expect(page.getByTestId("score-1")).toHaveText("0");
    await expect(page.getByRole("region", { name: "Journal" })).toContainText("Aucun événement saisi.");
  });

  test("critère 2 : pénalité mineure sans changer la durée → 60 s ; compte à rebours et supériorité numérique", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_PAUSE" }, feuilles: true, chrono: { 29: 300 } });
    await ouvrirEcran(page);

    await page.getByTestId("saisie-penalite-2").click();
    const panneau = page.getByTestId("panneau-penalite");
    await expect(panneau.getByRole("button", { name: "Mineure (1 min)" })).toHaveAttribute("aria-pressed", "true");
    await panneau.getByTestId("numero-7").click();
    await panneau.getByRole("button", { name: "Enregistrer" }).click();

    await expect(panneau).toHaveCount(0);
    expect(appelsJournal(mock, "POST")[0].corps).toEqual({
      equipeId: NANTES,
      joueurId: joueur(NANTES, 7),
      typePenaliteCode: "mineure",
      dureeSecondes: 60,
      tempsJeuDebut: 300,
    });
    await expect(page.getByRole("region", { name: "Journal" })).toContainText("Pénalité · n°7 · mineure 1 min");
    await expect(page.getByTestId(`penalites-en-cours-${NANTES}`)).toContainText("n°7 01:00");
    await expect(page.getByTestId("superiorite")).toHaveText("Supériorité numérique : Rennes (5 contre 4)");
  });

  test("durée libre 1,5 min → 90 s ; durée invalide : envoi impossible", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_PAUSE" }, feuilles: true, chrono: { 29: 300 } });
    await ouvrirEcran(page);

    await page.getByTestId("saisie-penalite-1").click();
    const panneau = page.getByTestId("panneau-penalite");
    await panneau.getByTestId("numero-4").click();
    const libre = panneau.getByLabel("Durée libre en minutes");
    await libre.fill("25");
    await expect(panneau.getByTestId("messages-controles")).toContainText("Durée de pénalité invalide");
    await expect(panneau.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    await libre.fill("1.5");
    await panneau.getByRole("button", { name: "Enregistrer" }).click();

    await expect(panneau).toHaveCount(0);
    expect(appelsJournal(mock, "POST")[0].corps).toMatchObject({ joueurId: joueur(RENNES, 4), dureeSecondes: 90 });
    await expect(page.getByRole("region", { name: "Journal" })).toContainText("mineure 1 min 30");
  });

  test("N° hors liste : message explicite, rien n'est envoyé", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_PAUSE" }, feuilles: true, chrono: { 29: 300 } });
    await ouvrirEcran(page);

    await page.getByTestId("saisie-but-2").click();
    const panneau = page.getByTestId("panneau-but");
    await panneau.getByRole("textbox", { name: /hors liste/ }).fill("23");
    await panneau.getByRole("button", { name: "OK" }).click();
    await expect(panneau.getByRole("alert")).toHaveText("Le n° 23 n'est pas sur la feuille de match de Nantes.");
    await expect(panneau.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    expect(appelsJournal(mock, "POST")).toHaveLength(0);
  });

  test("onglet Contrôles : doublon probable, pastille orange, « Aller à l'événement » ouvre la correction", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 29: "EN_PAUSE" },
      feuilles: true,
      chrono: { 29: 600 },
      buts: [
        { id: 1, numMatch: 29, equipeId: RENNES, buteurId: joueur(RENNES, 9), assist1Id: null, assist2Id: null, tempsJeuSecondes: 300 },
        { id: 2, numMatch: 29, equipeId: RENNES, buteurId: joueur(RENNES, 12), assist1Id: null, assist2Id: null, tempsJeuSecondes: 305 },
      ],
    });
    await ouvrirEcran(page);

    await expect(page.getByTestId("score-1")).toHaveText("2");
    await expect(page.getByTestId("pastille-controles")).toHaveAttribute("data-niveau", "orange");
    await expect(page.getByTestId("journal-but-2")).toHaveAttribute("data-controle", "alerte");

    await page.getByRole("tab", { name: /Contrôles/ }).click();
    const doublons = page.getByTestId("controle-DOUBLON_PROBABLE");
    await expect(doublons).toHaveCount(2);
    await expect(doublons.first()).toContainText("Doublon probable : deux buts de Rennes à 05:00 et 05:05.");
    await doublons.nth(1).getByRole("button", { name: "Aller à l'événement" }).click();

    await expect(page.getByRole("tab", { name: "Saisie" })).toHaveAttribute("aria-selected", "true");
    const correction = page.getByTestId("panneau-but");
    await expect(correction).toHaveAccessibleName("Correction du but");
    await expect(correction.getByRole("button", { name: /n°12 \(changer\)/ })).toBeVisible();

    // Corriger le temps du doublon (12:00) : la pastille repasse au vert.
    await correction.getByLabel("Temps de jeu").fill("12:00");
    await correction.getByRole("button", { name: "Enregistrer la correction" }).click();
    await expect(page.getByTestId("pastille-controles")).toHaveAttribute("data-niveau", "vert");
    expect(appelsJournal(mock, "PUT")[0].corps).toMatchObject({ tempsJeuSecondes: 720 });
  });

  // §2.1 : saisie, correction et suppression aussi en TERMINE non validé (visible depuis la feature 4).
  test("§2.1 : match terminé non validé, journal modifiable à l'écran ; le score à valider suit le journal", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 29: "TERMINE" },
      feuilles: true,
      chrono: { 29: 1620 },
      buts: [{ id: 1, numMatch: 29, equipeId: NANTES, buteurId: joueur(NANTES, 5), assist1Id: null, assist2Id: null, tempsJeuSecondes: 400 }],
    });
    await ouvrirEcran(page);

    const validation = page.getByTestId("panneau-validation");
    await expect(validation.getByTestId("validation-score")).toHaveText("Rennes 0 – 1 Nantes");
    await expect(page.getByTestId("motif-saisie-fermee")).toHaveCount(0);
    for (const id of ["saisie-but-1", "saisie-but-2", "saisie-penalite-1", "saisie-penalite-2"]) {
      await expect(page.getByTestId(id)).toBeEnabled();
    }
    await expect(page.getByTestId("journal-but-1").getByRole("button", { name: "Corriger" })).toBeEnabled();

    // Ajout d'un but de Rennes (temps pré-rempli à 27:00, fin du temps réglementaire : accepté).
    await page.getByTestId("saisie-but-1").click();
    const panneau = page.getByTestId("panneau-but");
    await expect(panneau.getByLabel("Temps de jeu")).toHaveValue("27:00");
    await panneau.getByLabel("Temps de jeu").fill("20:00");
    await panneau.getByTestId("numero-9").click();
    await panneau.getByRole("button", { name: "Enregistrer" }).click();

    await expect(panneau).toHaveCount(0);
    expect(appelsJournal(mock, "POST")[0].corps).toMatchObject({ equipeId: RENNES, buteurId: joueur(RENNES, 9), tempsJeuSecondes: 1200 });
    await expect(page.getByTestId("score-1")).toHaveText("1");
    await expect(validation.getByTestId("validation-score")).toHaveText("Rennes 1 – 1 Nantes");
    expect(mock.etat(29)).toBe("TERMINE");
  });

  test("refus du back (422) : message explicite affiché tout de suite, requête envoyée une seule fois", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_PAUSE" }, feuilles: true, chrono: { 29: 300 } });
    await ouvrirEcran(page);
    mock.refuserProchaineEcriture(422, { code: "JOUEUR_HORS_FEUILLE", message: "Le n°9 n'est pas sur la feuille de match de Rennes." });

    await page.getByTestId("saisie-but-1").click();
    const panneau = page.getByTestId("panneau-but");
    await panneau.getByTestId("numero-9").click();
    const debut = Date.now();
    await panneau.getByRole("button", { name: "Enregistrer" }).click();

    await expect(panneau.getByRole("alert")).toHaveText("Le n°9 n'est pas sur la feuille de match de Rennes.", { timeout: 2_000 });
    expect(Date.now() - debut).toBeLessThan(2_000);
    await page.waitForTimeout(1_500);
    expect(appelsJournal(mock, "POST")).toHaveLength(1);
    await expect(page.getByTestId("score-1")).toHaveText("0");
  });

  test("360 px : panneau de saisie et toast d'annulation sans débordement horizontal", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 29: "EN_PAUSE" },
      feuilles: true,
      chrono: { 29: 300 },
      penalites: [{ id: 5, numMatch: 29, equipeId: NANTES, joueurId: joueur(NANTES, 11), typePenaliteCode: "majeure", dureeSecondes: 300, tempsJeuDebut: 200 }],
    });
    await page.setViewportSize({ width: 360, height: 800 });
    await ouvrirEcran(page);

    await page.getByTestId("saisie-penalite-1").click();
    await expect(page.getByTestId("panneau-penalite")).toBeVisible();
    await pasDeDebordement(page);

    await page.getByTestId("journal-penalite-5").getByRole("button", { name: "Supprimer" }).click();
    const toast = page.getByTestId("toast-penalite-5");
    await expect(toast).toBeVisible();
    const boite = await toast.boundingBox();
    expect(boite!.x).toBeGreaterThanOrEqual(0);
    expect(boite!.x + boite!.width).toBeLessThanOrEqual(360);
    await pasDeDebordement(page);
    await toast.getByRole("button", { name: "Annuler" }).click();
  });
});
