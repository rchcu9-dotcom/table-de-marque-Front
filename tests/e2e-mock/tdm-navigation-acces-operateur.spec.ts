import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

// docs/specs/tdm-navigation-acces-operateur.md — accès depuis la navigation pour l'organisateur
// et ouverture directe sur le bon match. Faux back : agenda 2027 (N°28 acquis, N°29 prochain…).

const MOCK_PORT = 4000;

async function connecter(page: Page) {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
}

/** Onglet « Table de marque » de la barre visible (haut sur ordinateur, bas sur mobile). */
const ongletTable = (page: Page) => page.getByRole("button", { name: "Table de marque" });

async function pasDeDebordement(page: Page) {
  const [scrollWidth, innerWidth] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    window.innerWidth,
  ]);
  expect(scrollWidth, `scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

test.describe("Table de marque — accès organisateur et ouverture directe", () => {
  let mock: MockTdm;

  test.afterEach(async () => {
    await mock.close();
  });

  test("critère 4 : organisateur → onglet Table de marque → écran ouvert sur le prochain match (N°29)", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "ORGANISATEUR", etape: "TOURNOI_DEMARRE" });
    await connecter(page);
    await page.goto("/");

    await expect(ongletTable(page)).toBeVisible({ timeout: 15_000 });
    await ongletTable(page).click();

    await expect(page).toHaveURL(/\/table-de-marque$/);
    const ecran = page.getByTestId("ecran-operateur");
    await expect(ecran).toHaveAttribute("data-mode", "entre-deux", { timeout: 15_000 });
    await expect(page.getByTestId("bandeau-entre-deux")).toHaveText("Prochain sur la glace : N°29 à 10:08");
    await expect(page.getByTestId("fil-carte-29")).toHaveAttribute("data-role", "ancre");
    await expect(page.getByRole("combobox", { name: "Changer de match" })).toHaveValue("29");
  });

  test("critère 2 : organisateur, tournoi démarré, match en cours → l'onglet ouvre le N°29 en direct", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "ORGANISATEUR", etats: { 29: "EN_COURS" } });
    await connecter(page);
    await page.goto("/");

    await ongletTable(page).click();

    await expect(page.getByTestId("ecran-operateur")).toHaveAttribute("data-mode", "en-direct", { timeout: 15_000 });
    await expect(page.getByTestId("bandeau-en-direct")).toContainText("En direct · N°29");
  });

  test("lien profond : /table-de-marque?match=31 ouvre le N°31, puis l'onglet revient à l'ouverture automatique", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "ORGANISATEUR" });
    await connecter(page);
    await page.goto("/table-de-marque?match=31");

    await expect(page.getByTestId("fil-carte-31")).toHaveAttribute("data-role", "ancre", { timeout: 15_000 });
    await expect(page.getByTestId("bandeau-entre-deux")).toHaveText("Prochain sur la glace : N°31 à 11:45");

    await ongletTable(page).click();
    await expect(page).toHaveURL(/\/table-de-marque$/);
    await expect(page.getByTestId("fil-carte-29")).toHaveAttribute("data-role", "ancre");
  });

  test("lien profond invalide : /table-de-marque?match=abc s'ouvre automatiquement sur le N°29", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "ORGANISATEUR" });
    await connecter(page);
    await page.goto("/table-de-marque?match=abc");

    await expect(page.getByTestId("fil-carte-29")).toHaveAttribute("data-role", "ancre", { timeout: 15_000 });
  });

  // Spec ux-nav-onglets-debordement-vers-plus, CA3 : à 360 px la barre du bas ne défile plus ;
  // « Table de marque » (comme Admin) passe dans « Plus » et y reste atteignable.
  test("mobile 360 px : « Table de marque » est dans « Plus », la barre du bas ne défile pas, la page ne déborde pas", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    mock = await startMockTdm(MOCK_PORT, { role: "ORGANISATEUR" });
    await connecter(page);
    await page.goto("/");

    const barre = page.getByTestId("nav-bas");
    const plus = page.getByTestId("nav-bas-plus");
    await expect(plus).toBeVisible({ timeout: 15_000 });
    await expect(barre).not.toHaveCSS("overflow-x", "auto");
    await expect(barre.getByRole("button", { name: "Table de marque" })).toHaveCount(0);
    expect(await barre.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
    await pasDeDebordement(page);

    await plus.click();
    const entree = page.getByTestId("feuille-plus").getByTestId("menu-plus-item-table-de-marque");
    await expect(entree).toBeInViewport();
    await entree.click();

    await expect(page).toHaveURL(/\/table-de-marque$/);
    await expect(page.getByTestId("fil-carte-29")).toHaveAttribute("data-role", "ancre", { timeout: 15_000 });
    // CA5 : la page courante est dans « Plus » → l'onglet « Plus » est actif.
    await expect(plus).toHaveAttribute("data-actif", "true");
    await expect(plus).toHaveAttribute("aria-label", "Plus, page actuelle : Table de marque");
    await pasDeDebordement(page);
  });

  test("organisateur, inscriptions ouvertes : pas d'onglet Table de marque", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "ORGANISATEUR", etape: "INSCRIPTIONS_OUVERTES" });
    await connecter(page);
    await page.goto("/");

    await expect(page.getByRole("button", { name: "Admin" })).toBeVisible({ timeout: 15_000 });
    await expect(ongletTable(page)).toHaveCount(0);
  });

  test("critère 3 : un responsable d'équipe n'a ni onglet ni écran opérateur", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "RESPONSABLE_EQUIPE", etape: "TOURNOI_DEMARRE" });
    await connecter(page);
    const appelsAgenda: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/table-de-marque/agenda")) appelsAgenda.push(r.url());
    });
    await page.goto("/table-de-marque?match=29");

    await expect(page.getByRole("option", { name: "— Choisir un match —" })).toBeAttached({ timeout: 15_000 });
    await expect(page.getByTestId("ecran-operateur")).toHaveCount(0);
    await expect(ongletTable(page)).toHaveCount(0);
    expect(appelsAgenda).toHaveLength(0);
  });

  test("critère 3 : un visiteur non connecté n'a ni onglet ni écran opérateur", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT);
    await page.goto("/table-de-marque");

    await expect(page.getByRole("option", { name: "— Choisir un match —" })).toBeAttached({ timeout: 15_000 });
    await expect(page.getByTestId("ecran-operateur")).toHaveCount(0);
    await expect(ongletTable(page)).toHaveCount(0);
  });
});
