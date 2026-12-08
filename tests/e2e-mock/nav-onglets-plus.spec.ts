import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackOptions } from "../mocks/mock-back";
import { matchsFormuleLocale, structureFormuleLocale } from "../../src/utils/__tests__/formuleLocale.fixture";

/**
 * Spec ux-nav-onglets-debordement-vers-plus — CA1, CA2, CA4, CA5, R4, R7 (CA3 : organisateur à 360 px,
 * couvert par `tdm-navigation-acces-operateur.spec.ts`).
 * Visiteur non connecté, édition 2027 « Tournoi RCHC U11 2027 » démarrée, formule locale avec challenge :
 * principaux = Accueil, Planning, Tournoi 5v5, Inscription ; secondaires = Live, Challenge (pas de 3v3).
 */
const MOCK_PORT = 4000;
const PRINCIPAUX = ["Accueil", "Planning", "Tournoi 5v5", "Inscription"];

const options: MockBackOptions = {
  editionEtape: "TOURNOI_DEMARRE",
  planningPublie: true,
  edition: { nom: "Tournoi RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
  tournoi5v5: { structure: { ...structureFormuleLocale(), challenge: true }, matches: matchsFormuleLocale() },
};

let handle: { close: () => Promise<void> } | null = null;
test.beforeAll(async () => {
  handle = await startMockBack(MOCK_PORT, options);
});
test.afterAll(async () => {
  if (handle) await handle.close();
});
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-07T10:00:00.000Z"));
});

/** Éléments de la `header` qui défilent ou débordent (hors `.sr-only`, 1 px de large par construction). */
async function debordementsHeader(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const header = document.querySelector("header");
    if (!header) return ["pas de header"];
    return [header, ...Array.from(header.querySelectorAll<HTMLElement>("*"))]
      .filter((el) => !el.closest(".sr-only, [class*='sr-only']"))
      .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth)
      .map((el) => `${el.tagName}[${el.getAttribute("data-testid") ?? el.className}] ${el.scrollWidth}/${el.clientWidth}`);
  });
}

async function pageSansDebordement(page: Page) {
  const [scroll, client] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(scroll).toBe(client);
}

/** Libellés des onglets affichés dans la barre du haut (sans « Plus »). */
async function ongletsHaut(page: Page): Promise<string[]> {
  return page
    .getByTestId("nav-haut")
    .locator("[data-testid^='nav-onglet-']")
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""));
}

async function contenuPlus(page: Page): Promise<string[]> {
  await page.getByTestId("nav-plus").click();
  const menu = page.getByTestId("menu-plus");
  await expect(menu).toBeVisible();
  const items = await menu.locator("[data-testid^='menu-plus-item-']").allInnerTexts();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  return items.map((t) => t.trim());
}

async function ouvrir(page: Page, url: string, largeur: number) {
  await page.setViewportSize({ width: largeur, height: 900 });
  await page.goto(url);
  await expect(page.getByTestId("topbar-titre")).toBeVisible();
  // Les onglets du tournoi n'apparaissent qu'une fois la structure chargée.
  await expect(page.getByRole("button", { name: "Planning" })).toBeAttached();
}

for (const [largeur, url] of [
  [820, "/"],
  [820, "/matches"],
  [1024, "/"],
  [1024, "/matches"],
] as const) {
  test(`CA1 — ${largeur} px, ${url} : aucun conteneur de la header ne défile ; les onglets qui ne tiennent pas sont en tête de « Plus »`, async ({ page }) => {
    await ouvrir(page, url, largeur);
    await expect(page.getByTestId("nav-haut")).toBeVisible();

    expect(await debordementsHeader(page)).toEqual([]);
    await pageSansDebordement(page);

    const visibles = await ongletsHaut(page);
    // Priorité respectée : les visibles sont un préfixe de la liste ordonnée.
    expect(visibles).toEqual(PRINCIPAUX.slice(0, visibles.length));
    // Chaque onglet visible est entier dans la barre.
    const barre = (await page.getByTestId("nav-haut").boundingBox())!;
    for (const nom of visibles) {
      const b = (await page.getByTestId("nav-haut").getByRole("button", { name: nom, exact: true }).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(barre.x - 0.5);
      expect(b.x + b.width).toBeLessThanOrEqual(barre.x + barre.width + 0.5);
    }

    const debordants = PRINCIPAUX.slice(visibles.length);
    expect(await contenuPlus(page)).toEqual([...debordants, "Live", "Challenge"]);
  });
}

test("CA1 — 820 px : au moins un onglet passe dans « Plus », séparé des entrées secondaires", async ({ page }) => {
  await ouvrir(page, "/matches", 820);
  const visibles = await ongletsHaut(page);
  expect(visibles.length).toBeLessThan(PRINCIPAUX.length);
  await page.getByTestId("nav-plus").click();
  await expect(page.getByTestId("menu-plus-separateur")).toBeVisible();
});

test("CA2 — 1440 px, /matches : Accueil, Planning, Tournoi 5v5 et Inscription visibles en entier", async ({ page }) => {
  await ouvrir(page, "/matches", 1440);
  expect(await ongletsHaut(page)).toEqual(PRINCIPAUX);
  for (const nom of PRINCIPAUX) {
    await expect(page.getByTestId("nav-haut").getByRole("button", { name: nom, exact: true })).toBeInViewport({ ratio: 1 });
  }
  expect(await debordementsHeader(page)).toEqual([]);
});

test("CA4 — 1440 px, tout tient : « Plus » ne contient que Live et Challenge", async ({ page }) => {
  await ouvrir(page, "/", 1440);
  expect(await contenuPlus(page)).toEqual(["Live", "Challenge"]);
  await page.getByTestId("nav-plus").click();
  await expect(page.getByTestId("menu-plus-separateur")).toHaveCount(0);
});

test("CA5 — 1024 px, /live : « Plus » visuellement actif, page courante en sous-titre", async ({ page }) => {
  await ouvrir(page, "/live", 1024);
  const plus = page.getByTestId("nav-plus");
  await expect(plus).toHaveAttribute("data-actif", "true");
  await expect(plus).toHaveAttribute("aria-label", "Plus, page actuelle : Live");
  await expect(plus.getByTestId("nav-plus-sous-titre")).toHaveText("Live");
  // Même fond qu'un onglet actif (bg-slate-800 ; Tailwind 4 l'exprime en lab()).
  const fondActif = await page.evaluate(() => {
    const ref = document.createElement("div");
    ref.className = "bg-slate-800";
    document.body.appendChild(ref);
    const c = getComputedStyle(ref).backgroundColor;
    ref.remove();
    return c;
  });
  await expect(plus).toHaveCSS("background-color", fondActif);
  await expect(page.getByTestId("nav-haut").getByRole("button", { name: "Accueil", exact: true })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("CA5 — navigation par « Plus » : choisir Challenge ouvre la page, ferme le menu, « Plus » devient actif", async ({ page }) => {
  await ouvrir(page, "/", 1440);
  await page.getByTestId("nav-plus").click();
  await page.getByTestId("menu-plus-item-challenge").click();
  await expect(page).toHaveURL(/\/challenge$/);
  await expect(page.getByTestId("menu-plus")).toHaveCount(0);
  await expect(page.getByTestId("nav-plus")).toHaveAttribute("aria-label", "Plus, page actuelle : Challenge");
});

test("R2 — redimensionnement 1440 → 820 → 1440 : la répartition suit la largeur, sans défilement", async ({ page }) => {
  await ouvrir(page, "/matches", 1440);
  expect(await ongletsHaut(page)).toEqual(PRINCIPAUX);

  await page.setViewportSize({ width: 820, height: 900 });
  await expect.poll(async () => (await ongletsHaut(page)).length).toBeLessThan(PRINCIPAUX.length);
  expect(await debordementsHeader(page)).toEqual([]);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => ongletsHaut(page)).toEqual(PRINCIPAUX);
});

test.describe("mobile 390 px (R4, R7)", () => {
  test("barre du bas : 4 onglets + « Plus », sans défilement ; pas de « Plus » dans la TopBar", async ({ page }) => {
    await ouvrir(page, "/matches", 390);
    const barre = page.getByTestId("nav-bas");
    await expect(barre).toBeVisible();
    expect(
      await barre.locator(":scope > button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label"))),
    ).toEqual([...PRINCIPAUX, "Plus"]);
    expect(await barre.evaluate((n) => [n.scrollWidth, n.clientWidth])).toEqual(
      await barre.evaluate((n) => [n.clientWidth, n.clientWidth]),
    );
    await expect(barre).not.toHaveCSS("overflow-x", "auto");
    await expect(page.getByTestId("nav-haut")).toBeHidden();
    await expect(page.getByTestId("nav-plus")).toBeHidden();
    await pageSansDebordement(page);
  });

  test("feuille « Plus » : Live, Challenge ; Échap la ferme ; choisir Live → « Plus » actif", async ({ page }) => {
    await ouvrir(page, "/", 390);
    await page.getByTestId("nav-bas-plus").click();
    const feuille = page.getByTestId("feuille-plus");
    await expect(feuille).toBeVisible();
    expect((await feuille.locator("[data-testid^='menu-plus-item-']").allInnerTexts()).map((t) => t.trim())).toEqual([
      "Live",
      "Challenge",
    ]);
    // Feuille en bas d'écran, pleine largeur.
    const b = (await feuille.boundingBox())!;
    expect(Math.round(b.y + b.height)).toBe(900);
    expect(Math.round(b.width)).toBe(390);

    await page.keyboard.press("Escape");
    await expect(feuille).toHaveCount(0);

    await page.getByTestId("nav-bas-plus").click();
    await page.getByTestId("menu-plus-item-live").click();
    await expect(page).toHaveURL(/\/live$/);
    await expect(page.getByTestId("nav-bas-plus")).toHaveAttribute("data-actif", "true");
    await expect(page.getByTestId("nav-bas-plus").getByTestId("nav-plus-sous-titre")).toHaveText("Live");
  });

  test("R7 — titre « RCHC U11 2027 » sur une ligne, nom complet en title ; « Tournoi … » au-delà de 480 px", async ({ page }) => {
    await ouvrir(page, "/", 390);
    const titre = page.getByTestId("topbar-titre");
    // innerText : seul le libellé affiché (l'autre <span> est masqué par la largeur d'écran).
    expect((await titre.innerText()).trim()).toBe("RCHC U11 2027");
    await expect(titre).toHaveAttribute("title", "Tournoi RCHC U11 2027");
    const hauteurLigne = await titre.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect((await titre.boundingBox())!.height).toBeLessThanOrEqual(hauteurLigne + 1);

    await page.setViewportSize({ width: 820, height: 900 });
    await expect.poll(async () => (await titre.innerText()).trim()).toBe("Tournoi RCHC U11 2027");
  });

  test("R6 — chaque onglet du bas affiche une icône image, plus de repli « 2 lettres »", async ({ page }) => {
    await ouvrir(page, "/", 390);
    const textes = await page
      .getByTestId("nav-bas")
      .locator("[data-testid^='nav-onglet-']")
      .evaluateAll((els) =>
        els.map((e) => ({
          icone: getComputedStyle(e.querySelector("[data-testid='onglet-icone']")!).backgroundImage,
          texte: (e.textContent ?? "").trim(),
        })),
      );
    expect(textes.map((t) => t.texte)).toEqual(["Accueil", "Planning", "5v5", "Inscription"]);
    for (const t of textes) expect(t.icone).toMatch(/^url\(/);
  });
});
