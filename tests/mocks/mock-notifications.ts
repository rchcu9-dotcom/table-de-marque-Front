import type { Page } from "@playwright/test";

/**
 * Faux back et faux navigateur pour les notifications push (ADR-010) : le service push réel n'est pas
 * joignable en E2E. L'abonnement et l'autorisation survivent aux rechargements, comme en vrai.
 */
export type MockNotifications = {
  /** Équipe connue du « serveur » pour cet appareil. */
  serveur: string | null;
  /** Statut forcé de POST /notifications/abonnement (200 par défaut). */
  statut: number;
  /** Suppression en échec (500) : l'abonnement reste sur le « serveur ». */
  suppressionEnEchec: boolean;
  active: boolean;
  /** Appels reçus : « abonnement Rennes », « desabonnement »… */
  appels: string[];
  nbDemandes: () => Promise<number>;
};

type Options = {
  active?: boolean;
  /** Réponse à la demande d'autorisation. */
  reponse?: NotificationPermission;
  /** false : navigateur sans Web Push. */
  push?: boolean;
};

const CLE = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";

export async function installerMockNotifications(page: Page, options: Options = {}): Promise<MockNotifications> {
  const mock: MockNotifications = {
    serveur: null,
    statut: 200,
    suppressionEnEchec: false,
    active: options.active ?? true,
    appels: [],
    nbDemandes: () => page.evaluate(() => Number(localStorage.getItem("e2e-demandes") ?? 0)),
  };

  await page.route("**/notifications/**", async (route) => {
    const requete = route.request();
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type" };
    const json = (status: number, corps: unknown) => route.fulfill({ status, headers, json: corps });
    if (requete.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const chemin = new URL(requete.url()).pathname.replace("/notifications/", "");
    if (chemin === "configuration") {
      return json(200, { active: mock.active, clePublique: mock.active ? CLE : null });
    }
    const corps = requete.postDataJSON() as { equipeId?: string };
    mock.appels.push([chemin, corps.equipeId].filter(Boolean).join(" "));
    if (chemin === "abonnement/etat") return json(200, { equipeId: mock.serveur });
    if (chemin === "desabonnement") {
      if (mock.suppressionEnEchec) return json(500, { message: "panne simulée" });
      mock.serveur = null;
      return route.fulfill({ status: 204, headers });
    }
    if (mock.statut !== 200) return json(mock.statut, { message: "refus simulé" });
    mock.serveur = corps.equipeId ?? null;
    return json(200, { equipeId: mock.serveur });
  });

  await page.addInitScript(
    ({ reponse, push }) => {
      const definir = (cible: object, nom: string, valeur: unknown) =>
        Object.defineProperty(cible, nom, { configurable: true, value: valeur });
      if (!push) {
        delete (window as { PushManager?: unknown }).PushManager;
        return;
      }
      const lire = (cle: string) => localStorage.getItem(`e2e-${cle}`);
      const Faux = {
        get permission() {
          return lire("autorisation") ?? "default";
        },
        requestPermission: async () => {
          localStorage.setItem("e2e-demandes", String(Number(lire("demandes") ?? 0) + 1));
          localStorage.setItem("e2e-autorisation", reponse);
          return reponse;
        },
      };
      definir(window, "Notification", Faux);
      definir(window, "PushManager", class {});
      const abonnement = () => ({
        endpoint: "https://fcm.googleapis.com/fcm/send/e2e",
        options: { applicationServerKey: null },
        toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/e2e", expirationTime: null, keys: { p256dh: "p", auth: "a" } }),
        unsubscribe: async () => {
          localStorage.removeItem("e2e-abonnement");
          return true;
        },
      });
      const enregistrement = {
        pushManager: {
          getSubscription: async () => (lire("abonnement") ? abonnement() : null),
          subscribe: async () => {
            localStorage.setItem("e2e-abonnement", "1");
            return abonnement();
          },
        },
      };
      definir(navigator, "serviceWorker", {
        register: async () => enregistrement,
        getRegistration: async () => enregistrement,
        ready: Promise.resolve(enregistrement),
      });
    },
    { reponse: options.reponse ?? "granted", push: options.push ?? true },
  );
  return mock;
}
