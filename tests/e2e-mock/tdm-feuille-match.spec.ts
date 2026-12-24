import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

/**
 * Feuille de match imprimable (avant / après).
 * Spec : docs/specs/prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap.md — CA1, CA2, CA3, CA5, CA7,
 * CA8, CA9, CA10. Faux back : N°30 Angers (équipe 301) – Cholet (302), joueur d'id `équipe * 100 + numéro`.
 */

const MOCK_PORT = 4000;
const MOCK_URL = `http://localhost:${MOCK_PORT}`;
const ANGERS = 301;
const CHOLET = 302;
const joueur = (equipe: number, numero: number) => equipe * 100 + numero;

/** Journal du N°30 : 2–1, buts saisis dans le désordre (20:00, 05:00, 15:00), une pénalité. */
const JOURNAL_30 = {
  feuilles: true,
  chrono: { 30: 1620 },
  buts: [
    { id: 3, numMatch: 30, equipeId: ANGERS, buteurId: joueur(ANGERS, 12), assist1Id: joueur(ANGERS, 9), assist2Id: null, tempsJeuSecondes: 1200 },
    { id: 1, numMatch: 30, equipeId: ANGERS, buteurId: joueur(ANGERS, 9), assist1Id: null, assist2Id: null, tempsJeuSecondes: 300 },
    { id: 2, numMatch: 30, equipeId: CHOLET, buteurId: joueur(CHOLET, 5), assist1Id: null, assist2Id: null, tempsJeuSecondes: 900 },
  ],
  penalites: [
    { id: 10, numMatch: 30, equipeId: CHOLET, joueurId: joueur(CHOLET, 7), typePenaliteCode: "mineure", dureeSecondes: 60, tempsJeuDebut: 450 },
  ],
};

async function connecter(page: Page) {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
}

async function ouvrirFeuille(page: Page, chemin: string) {
  await connecter(page);
  await page.goto(chemin);
}

const feuille = (page: Page) => page.getByTestId("feuille-match");
const imprimer = (page: Page) => page.getByTestId("feuille-imprimer");

/** Pages du PDF (même méthode que tournoi-infos-pdf.spec.ts) : objets `/Type /Page`. */
function compterPages(pdf: Buffer): number {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
}

async function posterMock(chemin: string, corps: unknown) {
  const res = await fetch(`${MOCK_URL}${chemin}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN_TDM}`, "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  expect(res.ok, `${chemin} → ${res.status}`).toBe(true);
}

test.describe("Table de marque — feuille de match imprimable", () => {
  let mock: MockTdm;

  test.afterEach(async () => {
    await mock.close();
  });

  test("CA1 · avant match : en-tête, effectifs triés, coachs, zones vierges ; Imprimer actif", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      effectifs: { 30: { numeros1: [17, 4, 12, 9], numeros2: [11, 5, 7], coachs: true } },
    });
    await ouvrirFeuille(page, "/table-de-marque/feuille/30?version=avant");

    await expect(feuille(page)).toBeVisible({ timeout: 15_000 });
    await expect(feuille(page)).toHaveAttribute("data-version", "avant");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Feuille de match N°30");
    const entete = page.getByTestId("feuille-entete");
    await expect(entete).toContainText("Angers – Cholet");
    await expect(entete).toContainText("22 mai 2027");
    await expect(entete).toContainText("10:35");
    await expect(entete).toContainText("Grande glace");
    await expect(entete).toContainText("Brassage · Poule A");
    await expect(entete).toContainText("27 min");
    await expect(page.getByTestId("feuille-provisoire")).toHaveCount(0);

    const e1 = page.getByTestId("feuille-effectif-1");
    await expect(e1.getByTestId("feuille-joueur").locator("td:first-child")).toHaveText(["4", "9", "12", "17"]);
    await expect(e1.locator("tr[data-vierge]")).toHaveCount(3);
    await expect(e1.getByRole("columnheader", { name: "Présent" })).toBeVisible();
    await expect(e1).toContainText("Alex COACH301");
    await expect(page.getByTestId("feuille-effectif-2").getByTestId("feuille-joueur").locator("td:first-child")).toHaveText(["5", "7", "11"]);

    for (const cote of [1, 2]) {
      await expect(page.getByTestId(`feuille-buts-vierges-${cote}`).locator("tbody tr")).toHaveCount(12);
      await expect(page.getByTestId(`feuille-penalites-vierges-${cote}`).locator("tbody tr")).toHaveCount(8);
    }
    await expect(page.getByTestId("feuille-score")).toContainText("Vainqueur aux tirs au but");
    await expect(page.getByTestId("feuille-pied")).toContainText("Document interne au tournoi");
    await expect(imprimer(page)).toBeEnabled();
    await expect(page).toHaveTitle("Feuille de match N°30 – Angers - Cholet – avant match");
  });

  test("CA2 · après match validé : score, journal dans l'ordre du temps de jeu, score cumulé, validation", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      ...JOURNAL_30,
      etats: { 30: "VALIDE" },
      validationsInitiales: { 30: { initiales: "JD", valideAt: "2027-05-22T09:05:00.000Z", vainqueurTabEquipeId: null } },
    });
    // Sans version : « après », le match étant validé.
    await ouvrirFeuille(page, "/table-de-marque/feuille/30");

    await expect(feuille(page)).toHaveAttribute("data-version", "apres", { timeout: 15_000 });
    await expect(page.getByTestId("feuille-provisoire")).toHaveCount(0);
    await expect(page.getByTestId("feuille-score-valeur")).toHaveText("2 – 1");
    const buts = page.getByTestId("feuille-but");
    await expect(buts.locator("td:first-child")).toHaveText(["05:00", "15:00", "20:00"]);
    await expect(page.getByTestId("feuille-but-score")).toHaveText(["1 – 0", "1 – 1", "2 – 1"]);
    await expect(buts.nth(2)).toContainText("12");
    await expect(buts.nth(2)).toContainText("9");
    const penalite = page.getByTestId("feuille-penalite");
    await expect(penalite).toHaveCount(1);
    await expect(penalite).toContainText("07:30");
    await expect(penalite).toContainText("Mineure");
    await expect(penalite).toContainText("01:00");
    await expect(page.getByTestId("feuille-validation")).toContainText("Résultat validé par JD le 22/05/2027");
    await expect(page.getByTestId("feuille-effectif-1").locator("tr[data-vierge]")).toHaveCount(0);
    await expect(imprimer(page)).toBeEnabled();
    await expect(page).toHaveTitle("Feuille de match N°30 – Angers - Cholet – après match");
  });

  test("CA3 · PROVISOIRE pour TERMINE, disparaît après validation, revient après réouverture", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { ...JOURNAL_30, etats: { 30: "TERMINE" } });
    await ouvrirFeuille(page, "/table-de-marque/feuille/30?version=apres");
    await expect(page.getByTestId("feuille-provisoire")).toHaveText("PROVISOIRE – résultat non validé", { timeout: 15_000 });
    await expect(page.getByTestId("feuille-validation")).toHaveCount(0);

    await posterMock("/table-de-marque/matches/30/valider", { initiales: "JD" });
    await page.reload();
    await expect(page.getByTestId("feuille-validation")).toContainText("JD", { timeout: 15_000 });
    await expect(page.getByTestId("feuille-provisoire")).toHaveCount(0);

    await posterMock("/table-de-marque/matches/30/rouvrir", { motif: "Erreur de buteur" });
    await page.reload();
    await expect(page.getByTestId("feuille-provisoire")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("feuille-validation")).toHaveCount(0);
  });

  test("CA4 · vainqueur aux tirs au but sous le score", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      feuilles: true,
      etats: { 30: "VALIDE" },
      buts: [
        { id: 1, numMatch: 30, equipeId: ANGERS, buteurId: joueur(ANGERS, 9), assist1Id: null, assist2Id: null, tempsJeuSecondes: 300 },
        { id: 2, numMatch: 30, equipeId: CHOLET, buteurId: joueur(CHOLET, 5), assist1Id: null, assist2Id: null, tempsJeuSecondes: 900 },
      ],
      validationsInitiales: { 30: { initiales: "AB", valideAt: "2027-05-22T09:05:00.000Z", vainqueurTabEquipeId: CHOLET } },
    });
    await ouvrirFeuille(page, "/table-de-marque/feuille/30?version=apres");
    await expect(page.getByTestId("feuille-score-valeur")).toHaveText("1 – 1", { timeout: 15_000 });
    await expect(page.getByTestId("feuille-vainqueur-tab")).toHaveText("Vainqueur aux tirs au but : Cholet");
  });

  test("CA5 · version après d'un match EN_COURS : rien d'imprimable, version avant proposée", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { feuilles: true, etats: { 30: "EN_COURS" } });
    await ouvrirFeuille(page, "/table-de-marque/feuille/30?version=apres");

    await expect(page.getByTestId("feuille-non-terminee")).toContainText("Match non terminé", { timeout: 15_000 });
    await expect(feuille(page)).toHaveCount(0);
    await expect(imprimer(page)).toBeDisabled();
    await expect(page.getByRole("button", { name: "Après match" })).toBeDisabled();

    await page.getByRole("button", { name: "Voir la version avant match" }).click();
    await expect(feuille(page)).toHaveAttribute("data-version", "avant");
    await expect(page).toHaveURL(/\/table-de-marque\/feuille\/30\?version=avant$/);
    await expect(imprimer(page)).toBeEnabled();
  });

  test("CA6 · équipe pas encore connue et match introuvable", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { feuilles: true });
    await ouvrirFeuille(page, "/table-de-marque/feuille/31?version=avant");
    const e2 = page.getByTestId("feuille-effectif-2");
    await expect(e2.getByRole("heading")).toHaveText("1er Poule A", { timeout: 15_000 });
    await expect(e2.locator("tbody tr")).toHaveCount(20);
    await expect(e2.getByTestId("feuille-joueur")).toHaveCount(0);

    await page.goto("/table-de-marque/feuille/1029");
    await expect(page.getByTestId("feuille-introuvable")).toHaveText("Match introuvable", { timeout: 15_000 });
    await expect(imprimer(page)).toBeDisabled();
  });

  test("CA7 · rôle non opérateur : ni lien ni feuille, aucune donnée de match demandée", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { feuilles: true, role: "RESPONSABLE_EQUIPE" });
    await ouvrirFeuille(page, "/table-de-marque/feuille/30?version=avant");
    await expect(page.getByTestId("feuille-reservee")).toHaveText("Réservé à la table de marque", { timeout: 15_000 });
    await expect(feuille(page)).toHaveCount(0);
    await expect(imprimer(page)).toHaveCount(0);
    // Laisse le temps à une requête éventuelle de partir.
    await page.waitForTimeout(500);
    expect(mock.requetes.filter((r) => r.includes("/table-de-marque/"))).toEqual([]);

    // Vue lecture seule de la table de marque : aucun lien vers une feuille.
    await page.goto("/table-de-marque");
    await expect(page.getByRole("combobox")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('a[href*="/table-de-marque/feuille/"]')).toHaveCount(0);
  });

  test("CA7 · visiteur non connecté : « Réservé à la table de marque », aucun appel", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { feuilles: true, role: null });
    await page.goto("/table-de-marque/feuille/30");
    await expect(page.getByTestId("feuille-reservee")).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(500);
    expect(mock.requetes.filter((r) => r.includes("/table-de-marque/"))).toEqual([]);
  });

  test("CA8 · but ajouté puis feuille rouverte : il apparaît malgré le cache persisté", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { ...JOURNAL_30, etats: { 30: "TERMINE" } });
    await ouvrirFeuille(page, "/table-de-marque/feuille/30?version=apres");
    await expect(page.getByTestId("feuille-but")).toHaveCount(3, { timeout: 15_000 });

    // Ajout côté back sans événement SSE (autre onglet fermé, réseau coupé…).
    mock.buts.push({
      id: 4, numMatch: 30, equipeId: CHOLET, buteurId: joueur(CHOLET, 11), assist1Id: null, assist2Id: null,
      tempsJeuSecondes: 1500, createdAt: "2027-05-22T08:00:00.000Z",
    });
    await page.reload();
    await expect(page.getByTestId("feuille-but")).toHaveCount(4, { timeout: 15_000 });
    await expect(page.getByTestId("feuille-but-score").last()).toHaveText("2 – 2");
  });

  test("CA9 · impression : navigation et boutons masqués, A4 d'une page avec 17 joueurs + 3 lignes vierges", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "page.pdf() n'existe qu'avec Chromium headless");
    const dixSept = Array.from({ length: 17 }, (_, i) => i + 1);
    mock = await startMockTdm(MOCK_PORT, { effectifs: { 30: { numeros1: dixSept, numeros2: dixSept, coachs: true } } });
    await ouvrirFeuille(page, "/table-de-marque/feuille/30?version=avant");
    await expect(feuille(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("feuille-effectif-1").locator("tbody tr")).toHaveCount(20);
    await expect(page.getByTestId("feuille-effectif-2").locator("tbody tr")).toHaveCount(20);

    await page.emulateMedia({ media: "print" });
    await expect(page.getByTestId("feuille-actions")).toBeHidden();
    await expect(imprimer(page)).toBeHidden();
    await expect(page.getByRole("navigation").first()).toBeHidden();
    await expect(feuille(page)).toBeVisible();

    const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: false });
    expect(compterPages(pdf)).toBe(1);
  });

  test("CA10 · ouvrir la feuille depuis l'écran opérateur : nouvel onglet, écran inchangé", async ({ page, context }) => {
    mock = await startMockTdm(MOCK_PORT, { feuilles: true, etats: { 28: "VALIDE" } });
    await connecter(page);
    await page.goto("/table-de-marque");
    // N°28 validé, N°29 planifié : l'écran s'ouvre sur « Prochain sur la glace : N°29 ».
    const ecran = page.getByTestId("ecran-operateur");
    await expect(ecran).toHaveAttribute("data-mode", "entre-deux", { timeout: 15_000 });
    const bandeau = page.getByTestId("bandeau-entre-deux");
    await expect(bandeau).toContainText("N°29");
    const bandeauAvant = await bandeau.textContent();

    const lien = page.getByTestId("prochain-match-29").getByTestId("lien-feuille-29-avant");
    await expect(lien).toHaveAttribute("target", "_blank");
    const [onglet] = await Promise.all([context.waitForEvent("page"), lien.click()]);
    await onglet.waitForLoadState();
    await expect(onglet).toHaveURL(/\/table-de-marque\/feuille\/29\?version=avant$/);
    await expect(onglet.getByTestId("feuille-match")).toHaveAttribute("data-version", "avant", { timeout: 15_000 });

    // L'écran opérateur n'a pas bougé : même URL, même mode, même match.
    await expect(page).toHaveURL(/\/table-de-marque$/);
    await expect(ecran).toHaveAttribute("data-mode", "entre-deux");
    await expect(bandeau).toHaveText(bandeauAvant ?? "");
    await expect(page.getByTestId("prochain-match-29")).toBeVisible();
  });

  test("dernier résultat : lien vers la version après", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { feuilles: true, etats: { 28: "VALIDE" } });
    await connecter(page);
    await page.goto("/table-de-marque");
    const carte = page.getByTestId("dernier-resultat-28");
    await expect(carte).toBeVisible({ timeout: 15_000 });
    await expect(carte.getByRole("link", { name: /Imprimer la feuille \(après match\)/ })).toHaveAttribute(
      "href",
      "/table-de-marque/feuille/28?version=apres",
    );
  });
});
