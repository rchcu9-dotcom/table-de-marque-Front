import { test, expect, type Locator, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

// docs/specs/tdm-saisie-chrono-en-marche-et-couleurs-statut.md, critères 2, 3, 5, 6, 8, 9 et 10.
// Faux back : N°29 Rennes (291) – Nantes (292) ; joueur = équipe × 100 + numéro.

const MOCK_PORT = 4000;

async function ouvrirEcran(page: Page) {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque");
  await expect(page.getByTestId("mode-en-direct")).toBeVisible({ timeout: 15_000 });
}

const appels = (mock: MockTdm, methode: string, motif: RegExp) =>
  mock.appels.filter((a) => a.methode === methode && motif.test(a.url));
const secondes = (mmss: string) => {
  const [, m, s] = /(\d+):(\d\d)/.exec(mmss)!;
  return Number(m) * 60 + Number(s);
};
const tempsChrono = async (page: Page) => secondes(await page.getByTestId("chrono").innerText());

const style = (l: Locator) =>
  l.evaluate((e) => {
    const c = getComputedStyle(e);
    return { fond: c.backgroundColor, texte: c.color, bordure: c.borderTopColor };
  });
/** Rapport de contraste WCAG entre deux couleurs « rgb(r, g, b) ». */
function contraste(a: string, b: string) {
  const luminance = (rgb: string) => {
    const [r, g, bl] = rgb.match(/\d+/g)!.map((v) => {
      const x = Number(v) / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [clair, fonce] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (fonce + 0.05);
}

test.describe("Table de marque — saisie chrono en marche et statut du chrono", () => {
  // Pas de transition : les couleurs lues sont les couleurs finales.
  test.use({ reducedMotion: "reduce" });
  let mock: MockTdm;

  test.afterEach(async () => {
    await mock.close();
  });

  test("critères 3 et 10 : but saisi chrono en marche, au temps figé à l'ouverture ; le chrono continue", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_COURS" }, feuilles: true, chrono: { 29: 720 } });
    await ouvrirEcran(page);

    await page.getByTestId("saisie-but-1").click();
    const panneau = page.getByTestId("panneau-but");
    await panneau.getByTestId("numero-9").click();
    await expect(panneau.getByLabel("Temps de jeu")).toHaveValue("");
    await expect(panneau.getByRole("button", { name: "Enregistrer" })).toBeDisabled();

    const reprendre = panneau.getByTestId("reprendre-temps");
    const libelle = await reprendre.innerText();
    const fige = secondes(libelle);
    expect(fige).toBeGreaterThanOrEqual(720);
    await expect.poll(() => tempsChrono(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(fige + 2);
    await expect(reprendre).toHaveText(libelle);
    await reprendre.click();
    await expect(panneau.getByLabel("Temps de jeu")).toHaveValue(libelle.replace("Reprendre ", ""));
    await panneau.getByRole("button", { name: "Enregistrer" }).click();

    await expect(panneau).toHaveCount(0);
    expect(appels(mock, "POST", /\/buts$/)[0].corps).toMatchObject({ equipeId: 291, buteurId: 29109, tempsJeuSecondes: fige });
    await expect(page.getByTestId("score-1")).toHaveText("1");
    await expect(page.getByTestId("bandeau-en-direct")).toContainText("chrono en marche");
    expect(appels(mock, "POST", /\/(pauser|demarrer)$/)).toHaveLength(0);
    expect(mock.etat(29)).toBe("EN_COURS");
  });

  test("critères 5 et 9 : démarrer, saisir, mettre en pause, reprendre : panneau et saisie conservés", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "ANNONCE" }, feuilles: true });
    await ouvrirEcran(page);
    const bouton = page.getByTestId("bouton-chrono");

    // Critère 2, côté écran : pas de saisie avant le démarrage.
    await expect(page.getByTestId("motif-saisie-fermee")).toHaveText("Saisie possible dès le démarrage du match.");
    await expect(page.getByTestId("saisie-but-1")).toBeDisabled();
    await expect(bouton).toHaveText("Démarrer");
    await bouton.click();

    await expect(bouton).toHaveText("Pause");
    await page.getByTestId("saisie-penalite-2").click();
    const panneau = page.getByTestId("panneau-penalite");
    await panneau.getByTestId("numero-7").click();
    await panneau.getByLabel("Début de la pénalité").fill("00:01");

    for (const attendu of ["Reprendre", "Pause"]) {
      await bouton.click();
      await expect(bouton).toHaveText(attendu);
      await expect(page.getByRole("button", { name: "Démarrer", exact: true })).toHaveCount(0);
      await expect(panneau.getByTestId("numero-7")).toHaveAttribute("aria-pressed", "true");
      await expect(panneau.getByLabel("Début de la pénalité")).toHaveValue("00:01");
    }
    await panneau.getByRole("button", { name: "Enregistrer" }).click();
    await expect(panneau).toHaveCount(0);
    expect(appels(mock, "POST", /\/penalites$/)[0].corps).toMatchObject({ joueurId: 29207, tempsJeuDebut: 1 });
    expect(appels(mock, "POST", /\/(pauser|demarrer)$/).map((a) => a.url.split("/").pop())).toEqual(["demarrer", "pauser", "demarrer"]);
  });

  test("critère 6 : suppression demandée en pause, chrono relancé dans les 8 s : elle aboutit", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, {
      etats: { 29: "EN_PAUSE" },
      feuilles: true,
      chrono: { 29: 600 },
      buts: [{ id: 1, numMatch: 29, equipeId: 291, buteurId: 29109, assist1Id: null, assist2Id: null, tempsJeuSecondes: 300 }],
    });
    await ouvrirEcran(page);
    await page.getByTestId("journal-but-1").getByRole("button", { name: "Supprimer" }).click();
    await page.getByTestId("bouton-chrono").click();
    await expect(page.getByTestId("bouton-chrono")).toHaveText("Pause");
    expect(appels(mock, "DELETE", /\/buts\/1$/)).toHaveLength(0);

    await expect.poll(() => appels(mock, "DELETE", /\/buts\/1$/).length, { timeout: 15_000 }).toBe(1);
    await expect(page.getByTestId("journal-but-1")).toHaveCount(0);
    await expect(page.getByTestId("score-1")).toHaveText("0");
  });

  for (const [etat, texte] of [
    ["EN_COURS", "chrono en marche"],
    ["EN_PAUSE", "chrono arrêté"],
    ["TERMINE", "match terminé · à valider"],
  ]) {
    test(`critères 8 et 10 : ${etat}, couleurs communes et lisibles, état jamais tronqué, sans débordement`, async ({ page }) => {
      mock = await startMockTdm(MOCK_PORT, { etats: { 29: etat }, feuilles: true, chrono: { 29: 725 } });
      await ouvrirEcran(page);
      await page.getByTestId("saisie-but-1").click();
      await expect(page.getByTestId("panneau-but")).toBeVisible();
      const bandeau = page.getByTestId("bandeau-en-direct");
      const themes = new Set<string>();

      for (let i = 0; i < 2; i++) {
        themes.add((await page.getByTestId("ecran-operateur").getAttribute("data-theme"))!);
        const b = await style(bandeau);
        expect(contraste(b.fond, b.texte)).toBeGreaterThanOrEqual(4.5);
        const chiffres = await style(page.getByTestId("chrono").locator("span"));
        const tableau = await style(page.getByRole("region", { name: "Tableau de score" }));
        expect(contraste(chiffres.texte, tableau.fond)).toBeGreaterThanOrEqual(4.5);
        if (etat !== "TERMINE") {
          await expect.poll(async () => (await style(page.getByTestId("bouton-chrono"))).fond).toBe(b.fond);
          expect((await style(page.getByTestId("bouton-chrono"))).texte).toBe(b.texte);
          expect((await style(page.getByTestId("fil-carte-29"))).bordure).toBe(chiffres.texte);
        }

        for (const width of [360, 768, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          const [contenu, fenetre] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
          expect(contenu, `débordement à ${width} px`).toBeLessThanOrEqual(fenetre);
          // L'état est entier et à l'intérieur du bandeau, même à 360 px.
          const statut = bandeau.getByText(`· ${texte}`, { exact: true });
          const [s, cadre] = [(await statut.boundingBox())!, (await bandeau.boundingBox())!];
          expect(s.x + s.width).toBeLessThanOrEqual(cadre.x + cadre.width);
          expect(await statut.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
        }
        await page.getByRole("button", { name: /Passer au thème/ }).click();
      }
      expect([...themes].sort()).toEqual(["clair", "sombre"]);
    });
  }
});
