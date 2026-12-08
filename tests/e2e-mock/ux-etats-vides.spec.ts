import { test, expect, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import type { Match } from "../../src/api/match";
import type { CreneauActivitePublic } from "../../src/api/tournoi";
import { jour, match, structure } from "../../src/utils/__tests__/tournoi5v5.fixture";

/**
 * Spec ux-etats-vides-et-microcopie — parcours mobile 390 × 844.
 * CA1 : /challenge avant le début → un seul état vide daté depuis la formule.
 * CA3 : l'en-tête tient sur une ligne (menu, titre tronqué, sélecteur icône, compte).
 * R3/R4 : /live sans direct ni chaîne → ni carte « Diffusion » ni lien YouTube.
 * Horloge figée (page.clock) ; un seul mock-back (port fixe, un worker).
 */
const MOCK_PORT = 4000;

const STRUCTURE = structure({
  challenge: true,
  planningPublie: true,
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
  competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J1", "J2"] }],
  activites: [
    { id: 1, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] },
    { id: 2, label: "Repas", dureeParEquipeMin: 45, jours: ["J1", "J2"] },
  ],
});

const MATCHS: Match[] = [
  match({ id: "1", date: "2027-05-29T07:00:00.000Z", teamA: "Rennes", teamB: "Paris" }),
  match({ id: "2", date: "2027-05-29T08:00:00.000Z", teamA: "Brest", teamB: "Nantes" }),
];

function creneau(id: number, activiteId: number, label: string, debut: string, fin: string): CreneauActivitePublic {
  return { id, activiteId, activiteLabel: label, jour: "J1", debut, fin, equipeId: id, equipeNom: "Rennes" };
}

const CRENEAUX: CreneauActivitePublic[] = [
  creneau(201, 2, "Repas", "2027-05-29T06:00:00+00:00", "2027-05-29T06:45:00+00:00"),
  // 07:30 UTC = 09:30 à Paris.
  creneau(101, 1, "Challenge", "2027-05-29T07:30:00+00:00", "2027-05-29T08:10:00+00:00"),
  creneau(102, 1, "Challenge", "2027-05-29T08:10:00+00:00", "2027-05-29T08:50:00+00:00"),
];

const AVANT_TOURNOI = new Date("2027-05-20T08:00:00.000Z");

async function mobile(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(AVANT_TOURNOI);
}

test.describe("États vides et textes — mobile 390 px", () => {
  let mockHandle: { close: () => Promise<void> } | null = null;

  test.beforeAll(async () => {
    mockHandle = await startMockBack(MOCK_PORT, {
      editionEtape: "TOURNOI_DEMARRE",
      planningPublie: true,
      edition: { nom: "Tournoi RCHC U11 Rennes 2027 — édition du printemps", annee: 2027, nbPlacesMax: 12 },
      teams: [
        { id: "Rennes", name: "Rennes", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
        { id: "Paris", name: "Paris", logoUrl: null, pouleCode: "A", pouleName: "Poule A" },
      ],
      challenge: {},
      tournoi5v5: { structure: STRUCTURE, matches: MATCHS, creneauxActivite: CRENEAUX },
    });
  });

  test.afterAll(async () => {
    if (mockHandle) await mockHandle.close();
  });

  test("CA1 — /challenge avant le début : un seul message, daté depuis la formule", async ({ page }) => {
    await mobile(page);
    await page.goto("/challenge");

    const etat = page.getByTestId("etat-vide");
    await expect(etat).toHaveCount(1);
    await expect(etat).toHaveText("Le challenge commence samedi 29 mai à 09:30");
    await expect(page.getByText(/Aucune donn/i)).toHaveCount(0);
    await expect(page.getByText(/Aucun événement/i)).toHaveCount(0);
    await expect(page.getByText(/Momentum/)).toHaveCount(0);
  });

  test("R5 — /challenge : aucune image Google Drive", async ({ page }) => {
    await mobile(page);
    await page.goto("/challenge");
    await expect(page.getByTestId("etat-vide")).toBeVisible();

    await expect(page.locator('img[src*="drive.google.com/thumbnail"]')).toHaveCount(0);
  });

  test("CA3 — en-tête sur une ligne : menu, titre tronqué, sélecteur icône, compte", async ({ page }) => {
    await mobile(page);
    await page.goto("/");

    const entete = page.locator("header").first();
    const bouton = page.getByRole("button", { name: "Suivre une équipe" });
    const titre = page.getByTestId("topbar-titre");
    await expect(bouton).toBeVisible();
    await expect(titre).toBeVisible();

    const hEntete = await entete.boundingBox();
    expect(hEntete?.height).toBe(56);

    // Le libellé texte est masqué visuellement (sr-only) : bouton rond de 40 px.
    const bBouton = await bouton.boundingBox();
    expect(bBouton?.width).toBeLessThanOrEqual(42);
    expect(bBouton?.height).toBeLessThanOrEqual(42);

    // Titre et bouton dans la même bande verticale, à l'intérieur de l'en-tête.
    const bTitre = await titre.boundingBox();
    expect(bTitre && bBouton && hEntete).toBeTruthy();
    if (bTitre && bBouton && hEntete) {
      const centreTitre = bTitre.y + bTitre.height / 2;
      const centreBouton = bBouton.y + bBouton.height / 2;
      expect(Math.abs(centreTitre - centreBouton)).toBeLessThan(8);
      expect(bTitre.y + bTitre.height).toBeLessThanOrEqual(hEntete.y + hEntete.height);
      expect(bTitre.x + bTitre.width).toBeLessThanOrEqual(bBouton.x);
    }

    // Titre long tronqué plutôt que renvoyé à la ligne.
    const tronque = await titre.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(tronque).toBe(true);

    // Pas de débordement horizontal de la page.
    const deborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(deborde).toBe(false);
  });

  test("R3/R4 — /live hors direct et sans chaîne : ni « Diffusion » ni lien YouTube", async ({ page }) => {
    await mobile(page);
    await page.route("**/live/status", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          isLive: false,
          mode: "fallback",
          channelUrl: null,
          fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
          sourceState: "ok",
        }),
      }),
    );
    await page.route("**/live/stream", (route) => route.abort());
    await page.route(/facebook\.(net|com)/, (route) => route.abort());

    const statut = page.waitForResponse("**/live/status");
    await page.goto("/live");
    await statut;

    await expect(page.getByRole("heading", { name: "Facebook" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Diffusion" })).toHaveCount(0);
    await expect(page.getByTestId("youtube-channel-link")).toHaveCount(0);
    await expect(page.getByText(/titouankerogues/)).toHaveCount(0);
  });

  test("R4 — /live avec une chaîne configurée : lien vers cette chaîne", async ({ page }) => {
    await mobile(page);
    await page.route("**/live/status", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          isLive: false,
          mode: "fallback",
          channelUrl: "https://www.youtube.com/@rchc-officiel",
          fallbackEmbedUrl: "https://www.youtube.com/embed/fallback-id",
          sourceState: "ok",
        }),
      }),
    );
    await page.route("**/live/stream", (route) => route.abort());
    await page.route(/facebook\.(net|com)/, (route) => route.abort());

    await page.goto("/live");

    const lien = page.getByTestId("youtube-channel-link");
    await expect(lien).toBeVisible();
    await expect(lien).toHaveAttribute("href", "https://www.youtube.com/@rchc-officiel");
    await expect(lien).toContainText("@rchc-officiel");
  });
});
