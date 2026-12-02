/**
 * E2E local — page « Génération du planning » (/admin/planning/simulation).
 *
 * Front Vite (localhost:5173) + back Nest local réel (base *_test). Le bouton
 * « Confirmer » n'est JAMAIS cliqué : rien n'est écrit dans TA_*. « Simuler »
 * ne fait qu'un calcul (résultat gardé en mémoire côté back).
 *
 * Les cas d'erreur interceptent uniquement POST /planning/:id/simuler
 * (page.route) : le reste (session, édition, diagnostic) vient du vrai back.
 */
import { test, expect, type Page } from "@playwright/test";

const TOKEN = process.env.E2E_ORGANISATEUR_TOKEN;
const ROUTE_SIMULER = "**/planning/*/simuler";

test.skip(!TOKEN, "E2E_ORGANISATEUR_TOKEN absent : jeton d'un compte ORGANISATEUR local requis");

async function ouvrirPage(page: Page) {
  await page.addInitScript((t) => localStorage.setItem("auth_token", t), TOKEN!);
  await page.goto("/admin/planning/simulation");
  await expect(page.getByRole("heading", { name: "Génération du planning" })).toBeVisible({
    timeout: 30_000,
  });
}

test("Simuler affiche le planning généré par le back local", async ({ page }) => {
  await ouvrirPage(page);

  const reponse = page.waitForResponse(
    (r) => r.url().includes("/simuler") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Simuler" }).click();
  const res = await reponse;
  expect(res.status()).toBe(201);
  const simulation = await res.json();
  expect(simulation.matches.length).toBeGreaterThan(0);

  // Score, bandeau de violations et Gantt affichés ; aucune erreur.
  await expect(page.getByText(/Score : penalty=/)).toBeVisible();
  const violations = simulation.violations.length;
  await expect(
    page.getByText(violations === 0 ? "Aucune violation de contrainte." : `${violations} violation(s)`),
  ).toBeVisible();
  await expect(page.getByRole("img").first()).toBeVisible();
  // Chaque match du back a son bloc dans le Gantt (infobulle SVG « Match n°… »).
  const premier = simulation.matches[0];
  await expect(
    page.locator("svg title", { hasText: `Match n°${premier.numMatch} :` }),
  ).toHaveCount(1);
  await expect(page.locator("svg title", { hasText: /^Match n°/ })).toHaveCount(
    simulation.matches.length,
  );
  await expect(page.getByTestId("simulation-erreur")).toHaveCount(0);
});

test("Nb équipes cible invalide : message affiché, aucun appel au back", async ({ page }) => {
  await ouvrirPage(page);
  let appels = 0;
  await page.route(ROUTE_SIMULER, (route) => {
    appels++;
    return route.continue();
  });

  await page.getByLabel(/Nb équipes cible/).fill("-4");
  await page.getByRole("button", { name: "Simuler" }).click();

  await expect(page.getByText("Saisir un nombre entier supérieur à 0, ou laisser vide.")).toBeVisible();
  expect(appels).toBe(0);
});

test("Nb équipes cible différent du format : avertissement visible", async ({ page }) => {
  await ouvrirPage(page);
  await page.getByLabel(/Nb équipes cible/).fill("40");
  const reponse = page.waitForResponse((r) => r.url().includes("/simuler"));
  await page.getByRole("button", { name: "Simuler" }).click();
  const simulation = await (await reponse).json();

  if (simulation.mode.nbEquipesCibleIgnore) {
    await expect(page.getByTestId("nb-equipes-cible-ignore")).toContainText(
      "Nb équipes cible (40) non appliqué",
    );
  } else {
    // Édition sans format de compétition : la cible est appliquée par le moteur legacy.
    expect(simulation.equipes.length).toBeGreaterThanOrEqual(40);
  }
});

const CAS_ERREUR_HTTP = [
  { status: 400, message: "Graphe de compétition invalide pour la génération :\nPhase \"Brassage\" : tours incohérents" },
  { status: 401, message: "Token invalide ou expiré" },
  { status: 403, message: "Vous n'avez pas les droits nécessaires pour effectuer cette action" },
  { status: 500, message: "Internal server error" },
];

for (const { status, message } of CAS_ERREUR_HTTP) {
  test(`erreur HTTP ${status} du back : code et message affichés`, async ({ page }) => {
    await ouvrirPage(page);
    await page.route(ROUTE_SIMULER, (route) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ statusCode: status, message }),
      }),
    );

    await page.getByRole("button", { name: "Simuler" }).click();

    const alerte = page.getByTestId("simulation-erreur");
    await expect(alerte).toBeVisible();
    await expect(alerte).toContainText(`Échec de la simulation (HTTP ${status})`);
    await expect(alerte).toContainText(message.split("\n")[0]);
    await expect(page.getByText(/Aucune simulation générée/)).toHaveCount(0);
  });
}

test("back injoignable : message explicite", async ({ page }) => {
  await ouvrirPage(page);
  await page.route(ROUTE_SIMULER, (route) => route.abort("connectionrefused"));

  await page.getByRole("button", { name: "Simuler" }).click();

  await expect(page.getByTestId("simulation-erreur")).toContainText("serveur injoignable");
});

test("pendant l'appel : indicateur de chargement visible", async ({ page }) => {
  await ouvrirPage(page);
  let liberer!: () => void;
  const attente = new Promise<void>((r) => (liberer = r));
  await page.route(ROUTE_SIMULER, async (route) => {
    await attente;
    await route.continue();
  });

  await page.getByRole("button", { name: "Simuler" }).click();
  await expect(page.getByText("Simulation du planning en cours…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Simulation en cours…" })).toBeDisabled();

  liberer();
  await expect(page.getByText(/Score : penalty=/)).toBeVisible();
  await expect(page.getByText("Simulation du planning en cours…")).toHaveCount(0);
});
