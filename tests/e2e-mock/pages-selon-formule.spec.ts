import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle } from "../mocks/mock-back";
import {
  AVANT_TOURNOI,
  classementsLocaux,
  creneauxLocaux,
  matchsLocaux,
  structureLocale,
} from "../../src/utils/__tests__/ficheEquipe.fixture";

/**
 * Spec ux-pages-et-liens-selon-formule — formule locale (5v5 seul, Repas + Challenge),
 * édition 2027, horloge figée avant le tournoi. Un seul mock-back par describe (port fixe).
 * CA1 : aucun lien ni texte 3v3 sur les pages publiques ; CA2 : /challenge sans challenge ;
 * CA3 : un seul état d'attente daté ; CA4 : pages prototypes réservées à l'organisateur ;
 * R4 : titre de la barre jamais « 2026 ».
 */
const MOCK_PORT = 4000;

const EDITION_2027 = { nom: "Tournoi RCHC U11 2027", annee: 2027, nbPlacesMax: 12 };

const TEAMS = [
  { id: "Champigny", name: "Champigny", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
  { id: "Rennes", name: "Rennes", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
];

/** JWT non signé : le front n'en décode que le payload (cf. AuthContext.tokenToUser). */
function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

async function preparer(page: Page) {
  await page.clock.setFixedTime(AVANT_TOURNOI);
  // /live : ni direct ni chaîne, aucun appel externe.
  await page.route("**/live/status", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ isLive: false, mode: "fallback", channelUrl: null, fallbackEmbedUrl: null, sourceState: "ok" }),
    }),
  );
  await page.route("**/live/stream", (route) => route.abort());
  await page.route(/facebook\.(net|com)|youtube\.com/, (route) => route.abort());
}

/** Pages publiques parcourues pour CA1, avec un repère de contenu chargé quand il existe. */
const PAGES_PUBLIQUES: Array<{ url: string; repere?: (page: Page) => ReturnType<Page["getByTestId"]> }> = [
  { url: "/" },
  { url: "/planning", repere: (p) => p.getByText("Champigny").first() },
  { url: "/matches", repere: (p) => p.getByText("Champigny").first() },
  { url: "/tournament/5v5", repere: (p) => p.getByTestId("tournoi-5v5-graphe") },
  { url: "/challenge", repere: (p) => p.getByTestId("etat-vide") },
  { url: "/live", repere: (p) => p.getByRole("heading", { name: "Facebook" }) },
  { url: "/teams", repere: (p) => p.getByText("Champigny").first() },
  { url: "/teams/Champigny", repere: (p) => p.getByTestId("team-prochains") },
  // Match à venir : pas de bloc score, on attend le fil d'Ariane.
  { url: "/matches/1", repere: (p) => p.getByText("Champigny vs Rennes").first() },
  { url: "/tournoi/infos" },
];

test.describe("Formule locale sans 3v3 (challenge présent)", () => {
  let mock: MockBackHandle | null = null;

  test.beforeAll(async () => {
    mock = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      planningPublie: true,
      edition: EDITION_2027,
      teams: TEAMS,
      challenge: {},
      tournoi5v5: {
        structure: structureLocale(),
        matches: matchsLocaux(),
        classementsGroupes: classementsLocaux(),
        creneauxActivite: creneauxLocaux(),
      },
    });
  });

  test.afterAll(async () => {
    if (mock) await mock.close();
  });

  for (const { url, repere } of PAGES_PUBLIQUES) {
    test(`CA1 — ${url} : aucun lien ni texte « 3v3 »`, async ({ page }) => {
      await preparer(page);
      await page.goto(url);
      await expect(page.getByTestId("topbar-titre")).toBeVisible();
      if (repere) await expect(repere(page)).toBeVisible();
      // Laisse les blocs secondaires (requêtes parallèles) se rendre avant de vérifier l'absence.
      await page.waitForTimeout(500);

      await expect(page.locator('a[href*="3v3"]')).toHaveCount(0);
      const texte = await page.locator("body").innerText();
      expect(texte).not.toMatch(/3v3/i);
    });
  }

  test("CA1 — /tournament/3v3 en accès direct : « Pas de tournoi 3v3 dans cette édition »", async ({ page }) => {
    await preparer(page);
    await page.goto("/tournament/3v3");
    await expect(page.getByTestId("competition-absente")).toHaveText(/Pas de tournoi 3v3 dans cette édition/);
    await expect(page.getByRole("link", { name: "Voir le planning" })).toHaveAttribute("href", "/planning");
  });

  test("CA3 — /challenge avant le premier créneau : un seul état d'attente daté, aucune « Aucune donnée »", async ({ page }) => {
    await preparer(page);
    await page.goto("/challenge");

    const etat = page.getByTestId("etat-vide");
    await expect(etat).toHaveCount(1);
    await expect(etat).toHaveText("Le challenge commence samedi 29 mai à 10:10");
    await expect(page.getByText(/Aucune donn/i)).toHaveCount(0);
    await expect(page.getByTestId("competition-absente")).toHaveCount(0);
  });

  test("R4 — titre de la barre : édition 2027, jamais « 2026 »", async ({ page }) => {
    await preparer(page);
    await page.goto("/planning");
    const titre = page.getByTestId("topbar-titre");
    await expect(titre).toHaveAttribute("title", "Tournoi RCHC U11 2027");
    await expect(titre).not.toContainText("2026");
  });

  test("CA4 — visiteur non connecté : /accueil-2 et /accueil-2-kiosque renvoient vers l'accueil", async ({ page }) => {
    await preparer(page);
    for (const url of ["/accueil-2", "/accueil-2-kiosque", "/accueil-2-broadcast", "/accueil-2-premium"]) {
      await page.goto(url);
      await expect(page).toHaveURL(/\/$/);
    }
  });
});

test.describe("Formule sans challenge", () => {
  let mock: MockBackHandle | null = null;

  test.beforeAll(async () => {
    mock = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      planningPublie: true,
      edition: EDITION_2027,
      teams: TEAMS,
      challenge: {},
      tournoi5v5: {
        structure: { ...structureLocale(), challenge: false },
        matches: matchsLocaux(),
        classementsGroupes: classementsLocaux(),
        creneauxActivite: [],
      },
    });
  });

  test.afterAll(async () => {
    if (mock) await mock.close();
  });

  for (const url of ["/challenge", "/challenge/atelier/vitesse"]) {
    test(`CA2 — ${url} : « Pas de challenge dans cette édition »`, async ({ page }) => {
      await preparer(page);
      await page.goto(url);
      await expect(page.getByTestId("competition-absente")).toHaveText(/Pas de challenge dans cette édition/);
      await expect(page.getByTestId("etat-vide")).toHaveCount(0);
    });
  }
});

test.describe("Pages prototypes — organisateur connecté (CA4)", () => {
  let mock: MockBackHandle;

  test.beforeEach(async ({ page }) => {
    mock = await startMockBack(MOCK_PORT, {
      organisateur: true,
      editionEtape: "TOURNOI_DEMARRE",
      planningPublie: true,
      edition: EDITION_2027,
      teams: TEAMS,
      challenge: {},
      tournoi5v5: {
        structure: structureLocale(),
        matches: matchsLocaux(),
        classementsGroupes: classementsLocaux(),
        creneauxActivite: creneauxLocaux(),
      },
    });
    await page.addInitScript((token) => localStorage.setItem("auth_token", token), fakeJwt("organisateur-1"));
  });

  test.afterEach(async () => {
    await mock.close();
  });

  for (const url of ["/accueil-2", "/accueil-2-kiosque"]) {
    test(`${url} : la page s'affiche pour l'organisateur`, async ({ page }) => {
      await preparer(page);
      const profil = page.waitForResponse((r) => r.url().endsWith("/inscription/auth/me"));
      await page.goto(url);
      await profil;
      // Rôle connu : la garde a tranché (rendu de la page, pas de redirection).
      await expect(page.locator("main, [data-testid='layout-root'], body").first()).toBeVisible();
      await page.waitForTimeout(500);
      await expect(page).toHaveURL(new RegExp(`${url}$`));
    });
  }
});
