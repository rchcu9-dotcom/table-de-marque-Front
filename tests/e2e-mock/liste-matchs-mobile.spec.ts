import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackOptions } from "../mocks/mock-back";
import type { Match } from "../../src/api/match";
import { FL, matchsFormuleLocale, structureFormuleLocale } from "../../src/utils/__tests__/formuleLocale.fixture";

/**
 * Spec ux-liste-matchs-mobile — CA1 (pas de débordement à 390 px), CA2 (« Dimanche » = 14 matchs),
 * R2 (recherche dans la page, plus dans la TopBar), Arch D4 (filtres dans l'URL, conservés au
 * retour depuis une fiche match).
 * Formule locale : 2 poules de 6 (30 matchs, 24 le samedi 29/05/2027, 6 le dimanche) + 8 matchs
 * de phase finale le dimanche. Un seul mock-back (port fixe, un worker) dont le jeu de matchs
 * change selon le groupe de tests (`options.tournoi5v5` est relu à chaque requête).
 */
const MOCK_PORT = 4000;
const STRUCTURE = structureFormuleLocale();

/** Pendant le tournoi : samedi joué, 1er match du dimanche en cours. */
function matchsPendant(): Match[] {
  return matchsFormuleLocale({ samediJoue: true }).map((m) =>
    m.id === "A13" ? { ...m, status: "ongoing", scoreA: 1, scoreB: 1 } : m,
  );
}

/** Noms d'équipes et libellés d'attente longs (anciens formats « Groupe » compris). */
function matchsNomsLongs(): Match[] {
  const LONG = "Association Sportive des Patineurs de Boulogne-Billancourt";
  return matchsFormuleLocale().map((m) => {
    const r = { ...m };
    if (r.teamA === "Rennes") r.teamA = LONG;
    if (r.teamB === "Rennes") r.teamB = LONG;
    if (r.id === "F6") return { ...r, teamA: "3e Groupe Poule A", teamB: "Perdant Groupe Match de classement 5e place" };
    return r;
  });
}

const options: MockBackOptions = {
  editionEtape: "TOURNOI_DEMARRE",
  planningPublie: true,
  edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
  tournoi5v5: { structure: STRUCTURE, matches: matchsFormuleLocale() },
};

let handle: { close: () => Promise<void> } | null = null;
test.beforeAll(async () => {
  handle = await startMockBack(MOCK_PORT, options);
});
test.afterAll(async () => {
  if (handle) await handle.close();
});

const MOBILE = { width: 390, height: 844 };

/** CA1 : la page ne glisse pas latéralement. */
async function verifierPasDeDebordement(page: Page) {
  const mesure = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
    body: document.body.scrollWidth,
  }));
  expect(mesure.client).toBe(390);
  expect(mesure.scroll).toBe(mesure.client);
  expect(mesure.body).toBeLessThanOrEqual(mesure.client);
}

const lignes = (page: Page) => page.getByTestId("planning-list").getByTestId(/^match-line-/);

async function ouvrirListe(page: Page, url = "/matches") {
  await page.goto(url);
  await expect(page.getByTestId("planning-list")).toBeVisible();
}

test.describe("avant le tournoi (7 décembre 2026)", () => {
  test.use({ viewport: MOBILE });
  test.beforeEach(async ({ page }) => {
    options.tournoi5v5 = { structure: STRUCTURE, matches: matchsFormuleLocale() };
    await page.clock.setFixedTime(new Date("2026-12-07T10:00:00.000Z"));
  });

  test("CA1 : à 390 px, scrollWidth === clientWidth (liste complète, puis filtrée)", async ({ page }) => {
    await ouvrirListe(page);
    await expect(page.getByText(/^Début du tournoi dans \d+ jours$/)).toBeVisible();
    await expect(lignes(page)).toHaveCount(38);
    await verifierPasDeDebordement(page);

    await page.getByTestId("filtre-groupe").selectOption(`groupe:${FL.FINALE}`);
    await expect(lignes(page)).toHaveCount(1);
    await verifierPasDeDebordement(page);
  });

  test("R2 : la TopBar de /matches ne contient plus de recherche ; la recherche est dans la page", async ({ page }) => {
    await ouvrirListe(page);
    const header = page.locator("header").first();
    await expect(header.getByRole("searchbox")).toHaveCount(0);
    await expect(header.getByTestId("topbar-titre")).toBeVisible();
    await expect(page.getByRole("searchbox")).toHaveCount(1);
    await expect(page.getByTestId("recherche-matchs").getByRole("searchbox")).toHaveAttribute(
      "placeholder",
      "Équipe, numéro ou jour",
    );
  });

  test("CA2 : filtre « Dimanche » → 14 matchs (6 de poule + 8 de phase finale)", async ({ page }) => {
    await ouvrirListe(page);
    await expect(page.getByTestId("compteur-matchs")).toHaveText("38 matchs");

    await page.getByTestId("filtre-jour").selectOption({ label: "Dimanche" });
    await expect(lignes(page)).toHaveCount(14);
    await expect(page.getByTestId("compteur-matchs")).toHaveText("14 matchs");
    await expect(page.getByTestId("planning-list").getByTestId(/^match-line-F\d$/)).toHaveCount(8);
    await expect(page.getByTestId("planning-list").getByTestId(/^match-line-[AB]\d+$/)).toHaveCount(6);
    expect(new URL(page.url()).searchParams.get("jour")).toBe("J2");
    await verifierPasDeDebordement(page);
  });

  test("R3 : libellés accentués et filtres jour / phase-groupe / équipe dans cet ordre", async ({ page }) => {
    await ouvrirListe(page);
    const selects = page.getByTestId("filtres-matchs").locator("select");
    await expect(selects).toHaveCount(3);
    expect(await selects.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")))).toEqual([
      "filtre-jour",
      "filtre-groupe",
      "filtre-equipe",
    ]);
    await expect(page.getByTestId("filtre-jour").locator("option").first()).toHaveText("Tous les jours");
    await expect(page.getByTestId("filtre-groupe").locator("option").first()).toHaveText("Toutes les phases");
    await expect(page.getByTestId("filtre-groupe").locator("optgroup")).toHaveCount(2);
    await expect(page.getByTestId("filtre-equipe").locator("option").first()).toHaveText("Les équipes");
    await expect(page.getByTestId("lien-planning-complet")).toHaveAttribute("href", "/planning");
  });

  test("recherche sans accent dans la page, puis « Effacer les filtres »", async ({ page }) => {
    await ouvrirListe(page);
    await page.getByTestId("recherche-matchs").getByRole("searchbox").fill("cometes");
    await expect(lignes(page)).toHaveCount(5);
    expect(new URL(page.url()).searchParams.get("q")).toBe("cometes");

    await page.getByTestId("filtres-reset").click();
    await expect(lignes(page)).toHaveCount(38);
    await expect(page.getByTestId("filtres-reset")).toHaveCount(0);
    expect(new URL(page.url()).search).toBe("");
  });

  test("Arch D4 : filtre conservé après aller-retour sur /matches/:id, et au rechargement", async ({ page }) => {
    await ouvrirListe(page);
    await page.getByTestId("filtre-jour").selectOption("J2");
    await page.getByTestId("filtre-groupe").selectOption(`phase:${FL.PHASE_FINALES}`);
    await expect(lignes(page)).toHaveCount(8);

    await page.getByTestId("match-line-F1").click();
    await expect(page).toHaveURL(/\/matches\/F1$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/matches\?/);
    await expect(lignes(page)).toHaveCount(8);
    await expect(page.getByTestId("filtre-jour")).toHaveValue("J2");
    await expect(page.getByTestId("filtre-groupe")).toHaveValue(`phase:${FL.PHASE_FINALES}`);

    await page.reload();
    await expect(lignes(page)).toHaveCount(8);
  });

  test("lien filtré partageable : ?jour=J2&equipe=champigny", async ({ page }) => {
    // Champigny joue deux matchs de poule le dimanche matin (B13, B14).
    await ouvrirListe(page, "/matches?jour=J2&equipe=champigny");
    await expect(page.getByTestId("filtre-jour")).toHaveValue("J2");
    await expect(page.getByTestId("filtre-equipe")).toHaveValue("champigny");
    await expect(lignes(page)).toHaveCount(2);
    for (const texte of await lignes(page).allInnerTexts()) expect(texte).toContain("Champigny");
  });

  test("lien obsolète (?jour=J9) : message « Aucun match ne correspond », filtres défaisables", async ({ page }) => {
    await page.goto("/matches?jour=J9");
    await expect(page.getByTestId("matchs-aucun-resultat")).toBeVisible();
    await page.getByTestId("filtres-reset").click();
    await expect(lignes(page)).toHaveCount(38);
  });
});

test.describe("pendant le tournoi (dimanche 30 mai 2027, match en cours)", () => {
  test.use({ viewport: MOBILE });
  test.beforeEach(async ({ page }) => {
    options.tournoi5v5 = { structure: STRUCTURE, matches: matchsPendant() };
    await page.clock.setFixedTime(new Date("2027-05-30T06:10:00.000Z"));
  });

  test("CA1 : pas de débordement ; R4 : « En direct » ; carrousel atteignable dès la 1re carte", async ({ page }) => {
    await ouvrirListe(page);
    await expect(page.getByText("En direct").first()).toBeVisible();
    await verifierPasDeDebordement(page);

    // Le carrousel défile en interne ; sa 1re carte n'est jamais hors d'atteinte à gauche.
    // (Avec l'ancien `justify-center`, la 1re carte restait à gauche de la piste même à scrollLeft = 0.)
    const piste = page.getByTestId("momentum-match-track");
    await expect(piste.locator(":scope > *")).toHaveCount(3);
    await expect
      .poll(() =>
        piste.evaluate((el) => {
          el.style.scrollBehavior = "auto";
          el.scrollLeft = 0;
          const premiere = el.firstElementChild as HTMLElement;
          return Math.round(premiere.getBoundingClientRect().left - el.getBoundingClientRect().left);
        }),
      )
      .toBeGreaterThanOrEqual(0);
    expect(await piste.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  });

  test("CA2 pendant le tournoi : « Dimanche » → 14 matchs, dont celui en cours", async ({ page }) => {
    await ouvrirListe(page, "/matches?jour=J2");
    await expect(lignes(page)).toHaveCount(14);
    await expect(page.getByTestId("match-line-A13")).toBeVisible();
    await verifierPasDeDebordement(page);
  });
});

test.describe("noms d'équipes et libellés d'attente longs", () => {
  test.use({ viewport: MOBILE });
  test.beforeEach(async ({ page }) => {
    options.tournoi5v5 = { structure: STRUCTURE, matches: matchsNomsLongs() };
    await page.clock.setFixedTime(new Date("2026-12-07T10:00:00.000Z"));
  });

  test("CA1 : les noms longs passent à la ligne, la page ne déborde pas", async ({ page }) => {
    await ouvrirListe(page);
    await expect(page.getByTestId("match-line-A1")).toContainText("Association Sportive des Patineurs");
    await verifierPasDeDebordement(page);

    await page.getByTestId("filtre-equipe").selectOption({ label: "Association Sportive des Patineurs de Boulogne-Billancourt" });
    await expect(lignes(page)).toHaveCount(5);
    await verifierPasDeDebordement(page);

    const ligne = await page.getByTestId("match-line-A1").boundingBox();
    expect(ligne!.x + ligne!.width).toBeLessThanOrEqual(390);
  });
});
