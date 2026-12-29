import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// public/sw.js et le manifeste ne passent pas par Vite. Le service worker est exécuté ici dans un faux `self`.
const PUBLIC = resolve(__dirname, "../../public");
const lire = (f: string) => readFileSync(resolve(PUBLIC, f));
const NORMAL = "sw.js";
const SECOURS = "../secours/sw-neutre.js";
const ORIGINE = "https://site.test";

type Ecouteur = (e: Record<string, unknown>) => void;
let ecouteurs: Record<string, Ecouteur> = {};
const cache = { add: vi.fn(async () => {}) };
const caches = {
  open: vi.fn(async () => cache),
  keys: vi.fn(async () => ["hors-ligne-v0", "hors-ligne-v1"]),
  delete: vi.fn(async () => true),
  match: vi.fn(async (): Promise<unknown> => "page hors ligne"),
};
const fetchFaux = vi.fn();
const self = {
  location: { origin: ORIGINE },
  addEventListener: (type: string, f: Ecouteur) => (ecouteurs[type] = f),
  skipWaiting: vi.fn(async () => {}),
  registration: { showNotification: vi.fn(async () => {}) },
  clients: { claim: vi.fn(async () => {}), matchAll: vi.fn(async (): Promise<unknown[]> => []), openWindow: vi.fn(async () => {}) },
};
const RequestFaux = class {
  constructor(public url: string, public options: unknown) {}
};
function charger(fichier: string) {
  ecouteurs = {};
  new Function("self", "caches", "fetch", "Request", "Response", lire(fichier).toString())(
    self, caches, fetchFaux, RequestFaux, { error: () => "erreur réseau" },
  );
}

async function emettre(type: string, event: Record<string, unknown> = {}) {
  let attente: unknown;
  ecouteurs[type]({ waitUntil: (p: unknown) => (attente = p), respondWith: (p: unknown) => (attente = p), ...event });
  return attente;
}
beforeEach(() => {
  vi.clearAllMocks();
  self.clients.matchAll.mockResolvedValue([]);
});

// Ignorés si la version de secours a pris la place de sw.js.
describe.skipIf(!lire(NORMAL).includes('addEventListener("fetch"'))("cache", () => {
  beforeAll(() => charger(NORMAL));

  it("installation : la seule page hors ligne est mise en cache, activation immédiate", async () => {
    await emettre("install");
    expect(cache.add.mock.calls).toEqual([[expect.objectContaining({ url: "/hors-ligne.html", options: { cache: "reload" } })]]);
    expect(self.skipWaiting).toHaveBeenCalled();
  });

  it("activation : anciens caches supprimés, onglets ouverts pris en charge", async () => {
    await emettre("activate");
    expect(caches.delete.mock.calls).toEqual([["hors-ligne-v0"]]);
    expect(self.clients.claim).toHaveBeenCalled();
  });

  it.each(["cors", "no-cors", "same-origin"])("requête %s (API, image, code) : jamais interceptée", async (mode) => {
    const respondWith = vi.fn();
    await emettre("fetch", { request: { mode }, respondWith });
    expect(respondWith).not.toHaveBeenCalled();
  });

  it("page : le réseau d'abord, la page hors ligne seulement en cas d'échec", async () => {
    const request = { mode: "navigate" };
    fetchFaux.mockResolvedValueOnce("page du réseau");
    expect(await emettre("fetch", { request })).toBe("page du réseau");
    expect(caches.match).not.toHaveBeenCalled();
    fetchFaux.mockRejectedValue(new TypeError("hors ligne"));
    expect(await emettre("fetch", { request })).toBe("page hors ligne");
    caches.match.mockResolvedValueOnce(undefined);
    expect(await emettre("fetch", { request })).toBe("erreur réseau");
  });
});

// Livrée en urgence, elle remplace public/sw.js (docs/guides/service-worker-secours.md) : ces tests doivent
// passer dans les deux cas, sinon la CI bloquerait la livraison.
describe("version de secours", () => {
  beforeAll(() => charger(SECOURS));

  it("n'intercepte rien et ne met rien en cache", async () => {
    expect(Object.keys(ecouteurs).sort()).toEqual(["activate", "install", "notificationclick", "push"]);
    await emettre("install");
    expect(self.skipWaiting).toHaveBeenCalled();
    expect(caches.open).not.toHaveBeenCalled();
  });

  it("vide tous les caches, sans se désenregistrer", async () => {
    await emettre("activate");
    expect(caches.delete.mock.calls).toEqual([["hors-ligne-v0"], ["hors-ligne-v1"]]);
    expect(self.clients.claim).toHaveBeenCalled();
    expect(lire(SECOURS).toString()).not.toContain("unregister");
  });

  it("sa partie notifications est la copie exacte de celle de sw.js", () => {
    const partie = (f: string) => {
      const [, suite] = lire(f).toString().replace(/\r\n/g, "\n").split(/^\/\/ --- Notifications.*$/m);
      return suite;
    };
    expect(partie(SECOURS)).toContain("notificationclick");
    expect(partie(SECOURS)).toBe(partie(NORMAL));
  });
});

describe.each([NORMAL, SECOURS])("%s", (fichier) => {
  beforeAll(() => charger(fichier));

  describe("notification reçue", () => {
    const recevoir = async (data: unknown) => {
      await emettre("push", { data });
      return self.registration.showNotification.mock.calls[0] as unknown as [string, Record<string, unknown>];
    };

    it("affiche le message du back", async () => {
      const message = { version: 1, titre: "Rennes : appel au vestiaire", texte: "Match n° 12", url: "/matches/12", tag: "t" };
      expect(await recevoir({ json: () => message })).toEqual([
        "Rennes : appel au vestiaire",
        { body: "Match n° 12", icon: "/icones/icone-192.png", tag: "t", renotify: true, data: { url: `${ORIGINE}/matches/12` } },
      ]);
    });

    it.each([
      ["sans contenu", null],
      ["illisible", { json: () => { throw new SyntaxError(); } }],
      ["null", { json: () => null }],
      ["champs du mauvais type", { json: () => ({ titre: 3, texte: {}, tag: "" }) }],
    ])("%s : message de secours, toujours visible", async (_cas, data) => {
      const [titre, options] = await recevoir(data);
      expect(titre).toBe("Des nouvelles de votre équipe");
      expect(options).toEqual({ body: "", icon: "/icones/icone-192.png", data: { url: `${ORIGINE}/` } });
    });
  });

  describe("appui sur la notification", () => {
    const appuyer = async (url: unknown) => {
      const close = vi.fn();
      await emettre("notificationclick", { notification: { close, data: { url } } });
      expect(close).toHaveBeenCalled();
    };

    it("aucun onglet : ouvre la page", async () => {
      await appuyer("/matches/12");
      expect(self.clients.openWindow).toHaveBeenCalledWith(`${ORIGINE}/matches/12`);
    });

    it.each(["https://exemple.fr/x", "//exemple.fr/x", "javascript:alert(1)", "http://[", undefined, 3])(
      "adresse %s : accueil du site",
      async (url) => {
        await appuyer(url);
        expect(self.clients.openWindow).toHaveBeenCalledWith(`${ORIGINE}/`);
      },
    );

    it("onglet déjà sur la page : seulement montré", async () => {
      const navigate = vi.fn();
      const autre = { url: `${ORIGINE}/`, focus: vi.fn() };
      const bon = { url: `${ORIGINE}/matches/12`, navigate, focus: vi.fn(async () => bon) };
      self.clients.matchAll.mockResolvedValue([autre, bon]);
      await appuyer("/matches/12");
      expect(bon.focus).toHaveBeenCalled();
      expect(autre.focus).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(self.clients.openWindow).not.toHaveBeenCalled();
    });

    it("autre onglet du site : réutilisé, ou nouvel onglet si c'est impossible", async () => {
      const navigate = vi.fn(async (): Promise<unknown> => ({}));
      const onglet = { url: `${ORIGINE}/`, navigate, focus: vi.fn(async () => onglet) };
      self.clients.matchAll.mockResolvedValue([onglet]);
      await appuyer("/challenge");
      expect(navigate).toHaveBeenCalledWith(`${ORIGINE}/challenge`);
      expect(self.clients.openWindow).not.toHaveBeenCalled();
      navigate.mockRejectedValue(new TypeError("onglet non contrôlé"));
      await appuyer("/challenge");
      expect(self.clients.openWindow).toHaveBeenCalledWith(`${ORIGINE}/challenge`);
    });

    const onglet = (chemin: string) => {
      const o = { url: ORIGINE + chemin, focus: vi.fn(async () => o), navigate: vi.fn(async (): Promise<unknown> => o) };
      return o;
    };

    it.each(["/inscription", "/admin", "/admin/equipes", "/table-de-marque", "/table-de-marque/feuille/3?x=1"])(
      "saisie possible sur %s : onglet laissé intact, nouvel onglet",
      async (chemin) => {
        const saisie = onglet(chemin);
        self.clients.matchAll.mockResolvedValue([saisie]);
        await appuyer("/challenge");
        expect(saisie.focus).not.toHaveBeenCalled();
        expect(saisie.navigate).not.toHaveBeenCalled();
        expect(self.clients.openWindow).toHaveBeenCalledWith(`${ORIGINE}/challenge`);
      },
    );

    it("onglet de saisie et autre onglet : seul l'autre est réutilisé", async () => {
      const [saisie, autre] = [onglet("/inscription"), onglet("/planning")];
      self.clients.matchAll.mockResolvedValue([saisie, autre]);
      await appuyer("/challenge");
      expect(autre.navigate).toHaveBeenCalledWith(`${ORIGINE}/challenge`);
      expect(saisie.navigate).not.toHaveBeenCalled();
      expect(self.clients.openWindow).not.toHaveBeenCalled();
    });
  });
});

describe("site installable", () => {
  const manifeste = JSON.parse(lire("manifest.json").toString());
  const dimensions = (f: string) => {
    const png = lire(f);
    // En-tête PNG : largeur, hauteur, puis type de couleur (2 = RVB, sans transparence).
    return [png.readUInt32BE(16), png.readUInt32BE(20), png[25]];
  };

  it("manifeste : nom sans année, plein écran, icônes 192, 512 et maskable", () => {
    expect(manifeste).toMatchObject({ name: "Tournoi RCHC U11", start_url: "/", scope: "/", display: "standalone" });
    expect(manifeste.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`)).toEqual([
      "192x192 any", "512x512 any", "512x512 maskable",
    ]);
  });

  it("icônes : dimensions annoncées, fond opaque, hors de /assets (cache d'un an)", () => {
    for (const { src, sizes } of manifeste.icons) {
      const cote = Number(sizes.split("x")[0]);
      expect([src, ...dimensions(`.${src}`)]).toEqual([src, cote, cote, 2]);
      expect(src).not.toMatch(/^\/assets/);
    }
    expect(dimensions("icones/apple-touch-icon.png")).toEqual([180, 180, 2]);
  });

  it("index.html déclare le manifeste et l'icône Apple", () => {
    const html = readFileSync(resolve(PUBLIC, "../index.html"), "utf8");
    expect(html).toContain('<link rel="manifest" href="/manifest.json" />');
    expect(html).toContain('<link rel="apple-touch-icon" href="/icones/apple-touch-icon.png" />');
  });

  it("page hors ligne : autonome, avec « Réessayer »", () => {
    const html = lire("hors-ligne.html").toString();
    expect(html).toContain("Réessayer");
    expect(html).not.toMatch(/(src|href)="/);
  });

  it("confidentialité : données, services tiers et désabonnement", () => {
    const html = lire("confidentialite.html").toString().replace(/\s+/g, " ");
    for (const t of ["adresse de notification", "Google, Apple, Mozilla ou Microsoft", "Désactiver", "après le tournoi"]) {
      expect(html).toContain(t);
    }
  });
});
