import { copyFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";
import { installerMockNotifications } from "../mocks/mock-notifications";

/**
 * Notifications push (ADR-010) : parcours du visiteur sur téléphone (375 px).
 * API push du navigateur et routes /notifications/* simulées ; le vrai service worker n'est
 * utilisé que par le dernier bloc.
 */
const MOCK_PORT = 4000;
let handle: { close: () => Promise<void> } | null = null;
test.beforeAll(async () => {
  handle = await startMockBack(MOCK_PORT, {
    editionEtape: "TOURNOI_DEMARRE",
    planningPublie: true,
    edition: { nom: "Tournoi RCHC U11 2027", annee: 2027, nbPlacesMax: 12 },
    teams: [
      { id: "Rennes", name: "Rennes", logoUrl: null },
      { id: "Brest", name: "Brest", logoUrl: null },
    ],
  });
});
test.afterAll(async () => {
  await handle?.close();
});
test.use({ viewport: { width: 375, height: 740 } });

/** Jeton lisible par le site ; le mock n'en vérifie pas la signature. */
const JETON = `e30.${Buffer.from(JSON.stringify({ sub: "42", email: "parent@example.test" })).toString("base64url")}.x`;

const menu = (page: Page) => page.getByTestId("menu-equipe-suivie");
const bloc = (page: Page) => page.getByTestId("bloc-notifications");
const logo = (page: Page) => page.getByTestId("topbar-equipe-suivie");
const bouton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function choisir(page: Page, equipe: string) {
  await page.getByTitle(equipe, { exact: true }).click();
}
async function suivreRennes(page: Page) {
  await page.goto("/");
  await page.getByTestId("topbar-suivre-equipe").click();
  await choisir(page, "Rennes");
}

test("choisir, s'abonner, changer d'équipe, recharger, désactiver, ne plus suivre", async ({ page }) => {
  const mock = await installerMockNotifications(page);
  await suivreRennes(page);

  // « Me prévenir » sans autre clic, et aucune demande d'autorisation avant l'appui.
  await expect(bouton(page, "Me prévenir")).toBeVisible();
  await expect(bloc(page)).toContainText("est appelée, 15 minutes avant son repas et à chaque but de ses matchs.");
  expect(await mock.nbDemandes()).toBe(0);
  const boite = (await menu(page).boundingBox())!;
  expect(boite.x).toBeGreaterThanOrEqual(0);
  expect(boite.x + boite.width).toBeLessThanOrEqual(375);

  await bouton(page, "Me prévenir").click();
  await expect(bloc(page)).toContainText("Notifications activées pour Rennes");
  expect(mock.appels).toEqual(["abonnement Rennes"]);

  await bouton(page, "Changer d'équipe").click();
  await choisir(page, "Brest");
  await expect(bloc(page)).toContainText("Notifications activées pour Brest");
  expect(mock.serveur).toBe("Brest");
  expect(await mock.nbDemandes()).toBe(1);

  await page.reload();
  await logo(page).click();
  await expect(bloc(page)).toContainText("Notifications activées pour Brest");

  await bouton(page, "Désactiver").click();
  await expect(bouton(page, "Me prévenir")).toBeVisible();
  expect(mock.serveur).toBeNull();
  await expect(logo(page)).toBeVisible();

  await bouton(page, "Me prévenir").click();
  await expect.poll(() => mock.serveur).toBe("Brest");
  await bouton(page, "Ne plus suivre").click();
  await expect(page.getByTestId("topbar-suivre-equipe")).toBeVisible();
  await expect.poll(() => mock.serveur).toBeNull();
});

test("changement d'équipe raté : « Réessayer », ou corrigé à l'ouverture suivante", async ({ page }) => {
  const mock = await installerMockNotifications(page);
  await suivreRennes(page);
  await bouton(page, "Me prévenir").click();
  await expect(bloc(page)).toContainText("activées pour Rennes");
  mock.statut = 500;
  await bouton(page, "Changer d'équipe").click();
  await choisir(page, "Brest");
  await expect(bloc(page)).toContainText("L'activation a échoué.");
  await expect(bouton(page, "Réessayer")).toBeVisible();

  mock.statut = 200;
  await page.reload();
  await logo(page).click();
  await expect(bloc(page)).toContainText("activées pour Brest");
  expect(mock.serveur).toBe("Brest");
});

test("« Ne plus suivre » avec le serveur en échec : abonnement supprimé à l'ouverture suivante", async ({ page }) => {
  const mock = await installerMockNotifications(page);
  await suivreRennes(page);
  await bouton(page, "Me prévenir").click();
  await expect(bloc(page)).toContainText("activées pour Rennes");
  mock.suppressionEnEchec = true;
  await bouton(page, "Ne plus suivre").click();
  await expect(page.getByTestId("topbar-suivre-equipe")).toBeFocused();
  await expect.poll(() => mock.appels.filter((a) => a === "desabonnement").length).toBe(1);
  expect(mock.serveur).toBe("Rennes");

  mock.suppressionEnEchec = false;
  await page.reload();
  await expect.poll(() => mock.serveur).toBeNull();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("push-suppressions"))).toBeNull();
});

test("se déconnecter : équipe et abonnement supprimés", async ({ page }) => {
  const mock = await installerMockNotifications(page);
  await page.goto("/");
  await page.evaluate((jeton) => localStorage.setItem("auth_token", jeton), JETON);
  await suivreRennes(page);
  await bouton(page, "Me prévenir").click();
  await expect(bloc(page)).toContainText("activées pour Rennes");

  await page.goto("/profil");
  await expect(logo(page)).toBeVisible();
  expect(mock.serveur).toBe("Rennes");
  await bouton(page, "Se déconnecter").click();
  await expect(page.getByTestId("topbar-suivre-equipe")).toBeVisible();
  await expect.poll(() => mock.serveur).toBeNull();
  await page.reload();
  await expect(page.getByTestId("topbar-suivre-equipe")).toBeVisible();
});

for (const [statut, texte] of [
  [429, "Trop de demandes. Réessayez dans une minute."],
  [500, "L'activation a échoué."],
] as const) {
  test(`première activation refusée par le serveur (${statut}) : le message reste affiché`, async ({ page }) => {
    const mock = await installerMockNotifications(page);
    mock.statut = statut;
    await suivreRennes(page);
    await bouton(page, "Me prévenir").click();
    await expect(bloc(page)).toContainText(texte);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(bouton(page, "Réessayer")).toBeVisible();
    mock.statut = 200;
    await bouton(page, "Réessayer").click();
    await expect(bloc(page)).toContainText("activées pour Rennes");
  });
}

test("autorisation refusée : consigne, sans nouvelle demande", async ({ page }) => {
  const mock = await installerMockNotifications(page, { reponse: "denied" });
  await suivreRennes(page);
  await bouton(page, "Me prévenir").click();
  await expect(bloc(page)).toContainText("Les notifications sont bloquées pour ce site.");
  await expect(bloc(page).getByRole("button")).toHaveCount(0);
  expect(mock.appels).toEqual([]);
});

test("demande fermée sans réponse : retour à « Me prévenir », sans erreur", async ({ page }) => {
  const mock = await installerMockNotifications(page, { reponse: "default" });
  await suivreRennes(page);
  await bouton(page, "Me prévenir").click();
  await expect.poll(mock.nbDemandes).toBe(1);
  await expect(bloc(page)).toHaveAttribute("data-etat", "PROPOSE");
});

test("navigateur sans Web Push : invitation à en changer", async ({ page }) => {
  await installerMockNotifications(page, { push: false });
  await suivreRennes(page);
  await expect(bloc(page)).toContainText("Essayez avec Chrome ou Firefox.");
});

test("fonction inactive : pas d'entrée, le menu fonctionne ; un ancien `muted` est ignoré", async ({ page }) => {
  await installerMockNotifications(page, { active: false });
  await suivreRennes(page);
  await expect(logo(page)).toBeVisible();
  await expect(menu(page)).toHaveCount(0);
  await page.evaluate(() =>
    localStorage.setItem("selected-team", JSON.stringify({ id: "Rennes", name: "Rennes", muted: true })),
  );
  await page.reload();
  await logo(page).click();
  await expect(menu(page)).toBeVisible();
  await expect(bloc(page)).toHaveCount(0);
  await bouton(page, "Ne plus suivre").click();
  await expect(page.getByTestId("topbar-suivre-equipe")).toBeVisible();
});

test("au clavier : ouvrir, activer, fermer avec Échap", async ({ page }) => {
  await installerMockNotifications(page);
  await page.route("**/notifications/abonnement", async (route) => {
    await new Promise((f) => setTimeout(f, 300));
    await route.fallback();
  });
  await suivreRennes(page);
  await expect(bouton(page, "Me prévenir")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await expect(logo(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(bouton(page, "Activation…")).toBeFocused();
  await expect(bloc(page)).toContainText("activées pour Rennes");
  await expect(bouton(page, "Désactiver")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(bouton(page, "Changer d'équipe")).toBeFocused();
});

test.describe("iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1" });
  test("site non installé : l'aide remplace « Me prévenir »", async ({ page }) => {
    await installerMockNotifications(page);
    await suivreRennes(page);
    await expect(page.getByTestId("notifications-aide-ios")).toContainText("Sur l'écran d'accueil");
    await expect(bouton(page, "Me prévenir")).toHaveCount(0);
  });
});

test.describe("vrai service worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("version de secours : remplace sw.js, vide le cache et garde l'enregistrement", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    const etat = () =>
      page.evaluate(async () => ({
        caches: await caches.keys(),
        enregistre: (await navigator.serviceWorker.getRegistration())?.active?.state,
      }));
    await expect.poll(etat).toEqual({ caches: ["hors-ligne-v1"], enregistre: "activated" });

    // Fichier servi réellement remplacé, comme par une livraison : Playwright n'intercepte pas les mises
    // à jour de service worker.
    copyFileSync("secours/sw-neutre.js", "dist/sw.js");
    try {
      // Une simple visite suffit, comme sur les téléphones.
      await page.reload();
      await expect.poll(etat).toEqual({ caches: [], enregistre: "activated" });
    } finally {
      copyFileSync("public/sw.js", "dist/sw.js");
    }
  });

  test("sans réseau : « Pas de connexion », et rien d'autre en cache", async ({ page, context }) => {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true);
    const enCache = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const nom of await caches.keys()) {
        for (const r of await (await caches.open(nom)).keys()) urls.push(new URL(r.url).pathname);
      }
      return urls;
    });
    expect(enCache).toEqual(["/hors-ligne.html"]);

    // Les requêtes du service worker passent par le contexte : `setOffline` ne les coupe pas.
    await context.route("**/*", (route) => route.abort());
    await page.goto("/challenge");
    await expect(page.getByRole("heading", { name: "Pas de connexion" })).toBeVisible();
    await context.unroute("**/*");
    await bouton(page, "Réessayer").click();
    await expect(page.getByTestId("topbar-titre")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/challenge");
  });
});
