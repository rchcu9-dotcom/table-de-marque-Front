import { expect, test } from "@playwright/test";
import { startMockBack } from "../mocks/mock-back";

/**
 * Affichage réel des notifications (ADR-010) : vrai service worker, messages push livrés par le protocole
 * de débogage de Chromium. Fichier à part, car le navigateur se choisit pour un fichier entier : le
 * Chromium réduit, utilisé par défaut, refuse toujours les notifications.
 */
let handle: { close: () => Promise<void> } | null = null;
test.beforeAll(async () => {
  handle = await startMockBack(4000, { editionEtape: "TOURNOI_DEMARRE", planningPublie: true });
});
test.afterAll(async () => {
  await handle?.close();
});
test.use({ channel: "chromium", serviceWorkers: "allow" });

test("buts : le dernier remplace le précédent, sans toucher à l'appel ni au repas", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  const cdp = await context.newCDPSession(page);
  let registrationId = "";
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
    registrationId = registrations.at(-1)?.registrationId ?? registrationId;
  });
  await cdp.send("ServiceWorker.enable");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => registrationId).not.toBe("");

  // Messages tels que le back les construit (back/src/notifications/domain/message-push.ts).
  const recevoir = (message: object) =>
    cdp.send("ServiceWorker.deliverPushMessage", {
      origin: new URL(page.url()).origin,
      registrationId,
      data: JSON.stringify({ version: 1, ...message }),
    });
  const affichees = () =>
    page.evaluate(async () => {
      const enregistrement = await navigator.serviceWorker.ready;
      const liste = await enregistrement.getNotifications();
      return liste.map((n) => `${n.title} | ${n.body} | ${new URL(n.data.url).pathname}`).sort();
    });
  const appel = "Rennes : appel au vestiaire | Match n° 12, 14:30, contre Brest | /matches/12";
  const repas = "Rennes : repas à 12:00 | Le repas de l'équipe commence bientôt. | /planning";
  await recevoir({ titre: "Rennes : appel au vestiaire", texte: "Match n° 12, 14:30, contre Brest", url: "/matches/12", tag: "vestiaire-3-11-12" });
  await recevoir({ titre: "Rennes : repas à 12:00", texte: "Le repas de l'équipe commence bientôt.", url: "/planning", tag: "repas-3-11-40" });
  await recevoir({ titre: "But pour Rennes !", texte: "Rennes 1 - 0 Brest", url: "/matches/12", tag: "but-3-12" });
  await expect.poll(affichees).toEqual(["But pour Rennes ! | Rennes 1 - 0 Brest | /matches/12", appel, repas]);

  await recevoir({ titre: "But de Brest", texte: "Rennes 1 - 1 Brest", url: "/matches/12", tag: "but-3-12" });
  await expect.poll(affichees).toEqual(["But de Brest | Rennes 1 - 1 Brest | /matches/12", appel, repas]);
});
