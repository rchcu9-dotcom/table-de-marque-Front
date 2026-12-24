import { test, expect, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import type { Match } from "../../src/api/match";
import type { CreneauActivitePublic } from "../../src/api/tournoi";
import { classementsGraphe, matchsGraphe, structureGraphe } from "../../src/utils/__tests__/tournoi5v5.fixture";

/**
 * Spec ux-libelles-placeholders-groupes-statuts — D12 (Arch 2026-12-08), garde-fou sur les **données** :
 * un match et un créneau d'activité du dimanche portent des libellés d'attente à l'ancien format
 * (« 1er Groupe Poule A », « Vainqueur Groupe Demi 1 »). Le texte rendu de `/`, `/planning` et
 * `/planning/live` ne doit contenir ni « Groupe Poule » ni « Groupe Demi » (CA1, R1, D10 G1/G2).
 * Fichier séparé de `libelles-placeholders-groupes-statuts.spec.ts` : jeu de données différent
 * (créneaux d'activité) et mock-back sur le port fixe, démarré une fois par fichier.
 */
const MOCK_PORT = 4000;

const STRUCTURE = {
  ...structureGraphe(),
  activites: [{ id: 2, label: "Repas", dureeParEquipeMin: 40, jours: ["J2"] }],
};

/** Le premier match du dimanche (prochain match du hero) passe à l'ancien format. */
function matchsDimanche(): Match[] {
  return matchsGraphe().map((m) => {
    if (m.id === "11") return { ...m, teamA: "1er Groupe Poule A", teamB: "Vainqueur Groupe Demi 1" };
    return m;
  });
}

const CRENEAUX: CreneauActivitePublic[] = [
  {
    id: 301,
    activiteId: 2,
    activiteLabel: "Repas",
    jour: "J2",
    debut: "2027-05-16T10:00:00+00:00",
    fin: "2027-05-16T10:40:00+00:00",
    equipeId: null,
    equipeNom: "1er Groupe Poule A",
  },
  {
    id: 302,
    activiteId: 2,
    activiteLabel: "Repas",
    jour: "J2",
    debut: "2027-05-16T10:40:00+00:00",
    fin: "2027-05-16T11:20:00+00:00",
    equipeId: null,
    equipeNom: "Perdant Groupe Demi 2",
  },
];

const CA1 = /Groupe Poule|Groupe Demi|POULE POULE|POULE FINALE|Poule Poule|Poule Finale/i;
/** Texte rendu (innerText applique `text-transform`, comme ce que lit le public). */
const texteVisible = (page: Page) => page.locator("body").innerText();

let handle: { close: () => Promise<void> } | null = null;
test.beforeAll(async () => {
  handle = await startMockBack(MOCK_PORT, {
    editionEtape: "TOURNOI_DEMARRE",
    planningPublie: true,
    edition: { nom: "RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
    tournoi5v5: {
      structure: STRUCTURE,
      matches: matchsDimanche(),
      classementsGroupes: classementsGraphe(),
      creneauxActivite: CRENEAUX,
    },
  });
});
test.afterAll(async () => {
  if (handle) await handle.close();
});
test.beforeEach(async ({ page }) => {
  // Dimanche 16/05/2027, 08:00 à Paris : poules jouées, phase finale non résolue.
  await page.clock.setFixedTime(new Date("2027-05-16T06:00:00.000Z"));
});

test("D12 / G2 — accueil : le sous-titre du hero nettoie les libellés d'attente", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-hero-title")).toBeVisible();
  await expect(page.getByText("Prochain match : 1er Poule A vs Vainqueur Demi 1")).toBeVisible();
  expect(await texteVisible(page)).not.toMatch(CA1);
});

/** `/planning` n'affiche que le 5v5 par défaut : on active le badge « Repas ». */
async function ouvrirPlanningAvecRepas(page: Page) {
  await page.goto("/planning");
  const repas = page.getByRole("button", { name: "Repas", exact: true });
  await repas.click();
  await expect(repas).toHaveAttribute("aria-pressed", "true");
}

test("D12 / G1 — /planning : carte d'activité d'un placeholder nettoyée, sans lien", async ({ page }) => {
  await ouvrirPlanningAvecRepas(page);
  const cartes = page.getByTestId("carte-activite");
  await expect(cartes.filter({ hasText: "1er Poule A" })).toHaveCount(1);
  await expect(cartes.filter({ hasText: "Perdant Demi 2" })).toHaveCount(1);
  await expect(page.locator('a[data-testid="carte-activite"]')).toHaveCount(0);
  expect(await texteVisible(page)).not.toMatch(CA1);
});

test("D12 / G1 bis — /planning : la recherche « 1er poule a » trouve le créneau à l'ancien format", async ({ page }) => {
  await ouvrirPlanningAvecRepas(page);
  await expect(page.getByTestId("carte-activite").first()).toBeVisible();
  await page.getByRole("textbox", { name: "Équipe, poule, activité..." }).fill("1er poule a");
  await expect(page.getByTestId("carte-activite")).toHaveCount(1);
  await expect(page.getByTestId("carte-activite")).toContainText("1er Poule A");
});

test("D12 / G1 — /planning/live : timeline sans « Groupe Poule » ni « Groupe Demi »", async ({ page }) => {
  await page.goto("/planning/live");
  const cartes = page.getByTestId("carte-activite");
  await expect(cartes.filter({ hasText: "1er Poule A" })).toHaveCount(1);
  await expect(cartes.filter({ hasText: "Perdant Demi 2" })).toHaveCount(1);
  expect(await texteVisible(page)).not.toMatch(CA1);
});
