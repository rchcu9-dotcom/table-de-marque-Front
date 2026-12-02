import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

// docs/specs/tdm-ecran-operateur-modes-et-fil-de-glace.md — critères 1 à 4, sur l'agenda
// 2027 du faux back (N°28 acquis, surfaçage 09:48, N°29, N°30, surfaçage 11:02, N°31…).

const MOCK_PORT = 4000;

async function ouvrirEcran(page: Page) {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque");
  await expect(page.getByTestId("fil-de-glace")).toBeVisible({ timeout: 15_000 });
}

const ecran = (page: Page) => page.getByTestId("ecran-operateur");

async function filDeLaGlace(page: Page): Promise<string[]> {
  return page
    .getByTestId("fil-de-glace")
    .locator(":scope > li")
    .evaluateAll((els) =>
      els.map((e) =>
        e.getAttribute("data-testid") === "fil-surfacage"
          ? `surfaçage ${e.textContent?.match(/\d{2}:\d{2}/)?.[0]}`
          : `N°${e.getAttribute("data-testid")!.replace("fil-carte-", "")}:${e.getAttribute("data-role")}`,
      ),
    );
}

async function pasDeDebordement(page: Page) {
  const [scrollWidth, innerWidth] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    window.innerWidth,
  ]);
  expect(scrollWidth, `scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

test.describe("Table de marque — écran opérateur à deux modes et fil de la glace", () => {
  let mock: MockTdm;

  test.afterEach(async () => {
    await mock.close();
  });

  test("critère 1 : N°29 ouvert → N°28 (résultat), surfaçage 09:48, N°29 (en cours), N°30, surfaçage 11:02, N°31", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_COURS" } });
    await ouvrirEcran(page);

    await expect(ecran(page)).toHaveAttribute("data-mode", "en-direct");
    expect(await filDeLaGlace(page)).toEqual([
      "N°28:precedent",
      "surfaçage 09:48",
      "N°29:ancre",
      "N°30:suivant",
      "surfaçage 11:02",
      "N°31:suivant",
    ]);
    await expect(page.getByTestId("fil-carte-28")).toContainText("3");
    await expect(page.getByTestId("fil-surfacage").first()).toContainText("Glace fermée");
    await expect(page.getByTestId("bandeau-en-direct")).toContainText("En direct · N°29 · Poule A · Rennes – Nantes");
    // Le 3v3 de la petite glace n'apparaît pas.
    await expect(page.getByTestId("fil-carte-120")).toHaveCount(0);
  });

  test("critère 2 : validation du N°30 → bascule « Pas de match en cours » sur le N°31 à 11:45, précédé du surfaçage de 11:02", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "VALIDE", 30: "EN_PAUSE" } });
    await ouvrirEcran(page);
    await expect(page.getByTestId("bandeau-en-direct")).toContainText("N°30");

    // Feature 4 : la bascule part sur VALIDE (validation depuis un autre poste).
    mock.emettreMatchLive(30, "VALIDE", 2, 1);

    await expect(ecran(page)).toHaveAttribute("data-mode", "entre-deux", { timeout: 5_000 });
    await expect(page.getByTestId("bandeau-entre-deux")).toHaveText("Prochain sur la glace : N°31 à 11:45");
    await expect(page.getByTestId("prochain-match-31")).toBeVisible();
    await expect(page.getByTestId("prochain-surfacage")).toContainText("Après le surfaçage de 11:02");
    await expect(page.getByTestId("dernier-resultat-30")).toContainText("2 – 1");
    expect(await filDeLaGlace(page)).toEqual(["N°30:precedent", "surfaçage 11:02", "N°31:ancre", "N°32:suivant"]);
  });

  test("critère 3 : aucun bouton de saisie dans le mode « Pas de match en cours »", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT);
    await ouvrirEcran(page);

    await expect(ecran(page)).toHaveAttribute("data-mode", "entre-deux");
    await expect(page.getByTestId("mode-entre-deux")).toBeVisible();
    await expect(page.locator('[data-testid^="saisie-"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^(But|Pénalité) / })).toHaveCount(0);
    // Le contenu attendu est bien là.
    await expect(page.getByTestId("bandeau-entre-deux")).toHaveText("Prochain sur la glace : N°29 à 10:08");
    await expect(page.getByTestId("preparation-29")).toBeVisible();
    await expect(page.getByTestId("dernier-resultat-28")).toContainText("3 – 1");
    await expect(page.getByTestId("classement-poule")).toContainText("Brest");
  });

  test("en direct : la grille 2×2 But A, But B, Pénalité A, Pénalité B est présente", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_PAUSE" } });
    await ouvrirEcran(page);

    for (const id of ["saisie-but-1", "saisie-but-2", "saisie-penalite-1", "saisie-penalite-2"]) {
      await expect(page.getByTestId(id)).toBeEnabled();
    }
    const [b1, b2, p1, p2] = await Promise.all(
      ["saisie-but-1", "saisie-but-2", "saisie-penalite-1", "saisie-penalite-2"].map((id) => page.getByTestId(id).boundingBox()),
    );
    // Deux colonnes, deux lignes.
    expect(Math.round(b1!.y)).toBe(Math.round(b2!.y));
    expect(Math.round(p1!.y)).toBe(Math.round(p2!.y));
    expect(p1!.y).toBeGreaterThan(b1!.y);
    expect(Math.round(b1!.x)).toBe(Math.round(p1!.x));
  });

  for (const largeur of [360, 768, 1280]) {
    test(`critère 4 : aucun débordement horizontal à ${largeur} px, dans les deux modes`, async ({ page }) => {
      mock = await startMockTdm(MOCK_PORT, { etats: { 29: "EN_PAUSE" } });
      await page.setViewportSize({ width: largeur, height: 900 });
      await ouvrirEcran(page);

      await expect(ecran(page)).toHaveAttribute("data-mode", "en-direct");
      await expect(page.getByTestId("saisie-but-1")).toBeVisible();
      await pasDeDebordement(page);

      mock.emettreMatchLive(29, "VALIDE", 1, 0);
      await expect(ecran(page)).toHaveAttribute("data-mode", "entre-deux", { timeout: 5_000 });
      await expect(page.getByTestId("preparation-30")).toBeVisible();
      await pasDeDebordement(page);

      // Le fil défile À L'INTÉRIEUR de l'écran.
      const fil = await page.getByTestId("fil-de-glace").evaluate((el) => ({
        overflowX: getComputedStyle(el).overflowX,
        right: el.getBoundingClientRect().right,
      }));
      expect(fil.overflowX).toBe("auto");
      expect(fil.right).toBeLessThanOrEqual(largeur);
    });
  }

  test("thème clair et thème sombre, choix mémorisé", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT);
    await page.emulateMedia({ colorScheme: "dark" });
    await ouvrirEcran(page);

    await expect(ecran(page)).toHaveAttribute("data-theme", "sombre");
    const fondSombre = await ecran(page).evaluate((el) => getComputedStyle(el).backgroundColor);

    await page.getByRole("button", { name: "Passer au thème clair" }).click();
    await expect(ecran(page)).toHaveAttribute("data-theme", "clair");
    const fondClair = await ecran(page).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(fondClair).not.toBe(fondSombre);

    await page.reload();
    await expect(ecran(page)).toHaveAttribute("data-theme", "clair", { timeout: 15_000 });
  });

  test("« Changer de match » : ouvrir le N°31 depuis le sélecteur", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT);
    await ouvrirEcran(page);

    await page.getByRole("combobox", { name: "Changer de match" }).selectOption("31");

    await expect(page.getByTestId("fil-carte-31")).toHaveAttribute("data-role", "ancre");
    await expect(page.getByTestId("bandeau-entre-deux")).toHaveText("Prochain sur la glace : N°31 à 11:45");
    await expect(page.getByTestId("fil-carte-31").getByText("1er Poule A")).toHaveClass(/italic/);
  });
});
