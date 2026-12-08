import { test, expect, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import {
  AVANT_TOURNOI,
  WEASPORT,
  classementsLocaux,
  creneauxLocaux,
  matchsLocaux,
  structureLocale,
} from "../../src/utils/__tests__/ficheEquipe.fixture";

/**
 * Passe UX du site public — synthèse (2026-12-06), lot C : non-régression transverse sur
 * la formule locale 2027 (5v5 seul, samedi 29 / dimanche 30 mai), horloge figée avant le
 * tournoi. Invariants communs à chaque page × largeur ; cas propres au lot A (CA1, CA3, R4).
 * Les critères de chaque spec restent dans leurs propres E2E.
 */
const MOCK_PORT = 4000;

const PAGES = [
  "/",
  "/planning",
  "/planning/calendaire",
  "/planning/live",
  "/matches",
  "/matches/1",
  "/tournament/5v5",
  "/challenge",
  "/live",
  "/teams",
  "/teams/Champigny",
  "/tournoi/infos",
] as const;

const LARGEURS = [390, 820, 1024, 1440] as const;

async function preparer(page: Page) {
  await page.clock.setFixedTime(AVANT_TOURNOI);
  await page.route("**/partenaires", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([WEASPORT]) }),
  );
  await page.route("**/joueurs?**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
}

/**
 * Attend le rendu des données : page chargée, contenu principal présent, plus de texte
 * « Chargement ». Pas de `networkidle` : les flux SSE du direct restent ouverts.
 */
async function attendreRendu(page: Page) {
  await page.waitForLoadState("load");
  await expect(page.locator("main, #root").first()).not.toBeEmpty();
  await expect(page.getByText(/Chargement/)).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator(".animate-pulse.bg-slate-800, [data-testid$='skeleton']")).toHaveCount(0, { timeout: 10_000 });
}

test.describe("Passe UX 2026-12-06 — non-régression transverse (lot C)", () => {
  let mockHandle: { close: () => Promise<void> } | null = null;

  test.beforeAll(async () => {
    mockHandle = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      planningPublie: true,
      edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
      teams: [
        { id: "Champigny", name: "Champigny", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
        { id: "Rennes", name: "Rennes", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
      ],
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
    if (mockHandle) await mockHandle.close();
  });

  for (const chemin of PAGES) {
    test(`invariants ${chemin} sur 390 / 820 / 1024 / 1440 px`, async ({ page }) => {
      test.setTimeout(120_000);
      await preparer(page);
      for (const largeur of LARGEURS) {
        await test.step(`${largeur} px`, async () => {
          await page.setViewportSize({ width: largeur, height: 900 });
          await page.goto(chemin);
          await attendreRendu(page);

          const mesure = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            texte: document.body.innerText,
            liens3v3: Array.from(document.querySelectorAll("a")).filter(
              (a) => /3v3/i.test(a.textContent ?? "") || /3v3/i.test(a.getAttribute("href") ?? ""),
            ).length,
          }));

          expect.soft(mesure.scrollWidth, "pas de débordement horizontal").toBeLessThanOrEqual(mesure.innerWidth);
          expect.soft(mesure.texte, "aucun « 2026 » visible").not.toMatch(/2026/);
          expect
            .soft((mesure.texte.match(/Aucune donn[ée]e/gi) ?? []).length, "au plus un « Aucune donnée »")
            .toBeLessThanOrEqual(1);
          expect.soft(mesure.texte, "aucune heure avec secondes").not.toMatch(/\b\d{2}:\d{2}:\d{2}\b/);
          expect.soft(mesure.texte, "aucun texte « 3v3 »").not.toMatch(/3v3/i);
          expect.soft(mesure.liens3v3, "aucun lien « 3v3 »").toBe(0);
        });
      }
    });
  }

  test("CA1 — calendrier à 390 px : la première heure visible est 09:00", async ({ page }) => {
    await preparer(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/planning/calendaire");
    await expect(page.getByTestId("barre-calendrier").first()).toBeVisible();

    const premiere = await page.evaluate(() => {
      const zone = document.querySelector('[data-testid="calendrier-defilement"]') as HTMLElement;
      const colonne = zone.querySelector('[style*="sticky"]') as HTMLElement;
      const gauche = colonne.getBoundingClientRect().right;
      const droite = zone.getBoundingClientRect().right;
      const heures = Array.from(zone.querySelectorAll("svg text"))
        .filter((t) => /^\d{2}:00$/.test(t.textContent ?? ""))
        .map((t) => {
          const r = t.getBoundingClientRect();
          return { texte: t.textContent, centre: r.left + r.width / 2 };
        })
        .filter((h) => h.centre >= gauche && h.centre <= droite)
        .sort((a, b) => a.centre - b.centre);
      return heures[0]?.texte ?? null;
    });
    expect(premiere).toBe("09:00");
  });

  test("CA3 — timeline du samedi : Challenge et Repas intercalés entre les matchs", async ({ page }) => {
    await preparer(page);
    await page.goto("/planning/live");
    await expect(page.getByTestId("timeline-onglet-J1")).toHaveAttribute("aria-pressed", "true");

    const cartes = page.getByTestId("carte-activite");
    await expect(cartes.filter({ hasText: "Challenge" })).toHaveCount(1);
    await expect(cartes.filter({ hasText: "Repas" })).toHaveCount(2);

    // Ordre des éléments du fil : M = match, A = activité.
    const sequence = await page.evaluate(() =>
      Array.from(document.querySelectorAll('a[href^="/matches/"], [data-testid="carte-activite"]')).map((e) =>
        e.getAttribute("data-testid") === "carte-activite" ? (e.textContent?.includes("Challenge") ? "C" : "R") : "M",
      ),
    );
    const premierMatch = sequence.indexOf("M");
    const dernierMatch = sequence.lastIndexOf("M");
    for (const type of ["C", "R"]) {
      const i = sequence.indexOf(type);
      expect(i, `${type} après un match`).toBeGreaterThan(premierMatch);
      expect(i, `${type} avant un match`).toBeLessThan(dernierMatch);
    }
  });

  test("R4 — timeline du samedi : une seule étiquette de phase « Brassage »", async ({ page }) => {
    await preparer(page);
    await page.goto("/planning/live");
    await expect(page.getByTestId("carte-activite").first()).toBeVisible();

    await expect(page.getByTestId("timeline-phase")).toHaveText(["Brassage"]);
  });
});
