import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleIdentique,
  creerAbonnementNavigateur,
  lireAbonnementNavigateur,
  versAbonnementPush,
} from "../abonnementNavigateur";
import { attendreServiceWorker, enregistrerServiceWorker } from "../serviceWorker";

const CLE = "-_8B"; // base64url de [251, 255, 1]
const OCTETS = [251, 255, 1];
const abonnement = (o: object) => o as unknown as PushSubscription;

function poserServiceWorker(enregistrement: unknown, ready: Promise<unknown> = Promise.resolve(enregistrement)) {
  const sw = {
    register: vi.fn().mockResolvedValue(undefined),
    getRegistration: vi.fn().mockResolvedValue(enregistrement),
    ready,
  };
  vi.stubGlobal("navigator", { serviceWorker: sw });
  return sw;
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("service worker", () => {
  it("enregistré à la racine en version construite, jamais avec le serveur de dev", async () => {
    const sw = poserServiceWorker(undefined);
    vi.stubEnv("PROD", false);
    await enregistrerServiceWorker();
    expect(sw.register).not.toHaveBeenCalled();
    vi.stubEnv("PROD", true);
    await enregistrerServiceWorker();
    expect(sw.register).toHaveBeenCalledWith("/sw.js", { updateViaCache: "none" });
  });

  it("un échec d'enregistrement est ignoré", async () => {
    vi.stubEnv("PROD", true);
    poserServiceWorker(undefined).register.mockRejectedValue(new Error("refus"));
    await expect(enregistrerServiceWorker()).resolves.toBeUndefined();
    vi.stubGlobal("navigator", {});
    await expect(enregistrerServiceWorker()).resolves.toBeUndefined();
  });

  it("attendreServiceWorker : lève s'il est absent, ou pas prêt en 10 s", async () => {
    poserServiceWorker(undefined);
    await expect(attendreServiceWorker()).rejects.toThrow("Service worker absent");
    vi.useFakeTimers();
    poserServiceWorker({}, new Promise(() => {}));
    const attente = expect(attendreServiceWorker()).rejects.toThrow("Service worker pas prêt");
    await vi.advanceTimersByTimeAsync(10_000);
    await attente;
  });
});

describe("abonnement du navigateur", () => {
  it("lecture : null sans service worker ni abonnement", async () => {
    vi.stubGlobal("navigator", {});
    await expect(lireAbonnementNavigateur()).resolves.toBeNull();
    poserServiceWorker(undefined);
    await expect(lireAbonnementNavigateur()).resolves.toBeNull();
    poserServiceWorker({ pushManager: { getSubscription: async () => null } });
    await expect(lireAbonnementNavigateur()).resolves.toBeNull();
  });

  it("création : notification toujours visible, clé décodée", async () => {
    const subscribe = vi.fn().mockResolvedValue("abonnement");
    poserServiceWorker({ pushManager: { subscribe } });
    await expect(creerAbonnementNavigateur(CLE)).resolves.toBe("abonnement");
    const options = subscribe.mock.calls[0][0];
    expect(options.userVisibleOnly).toBe(true);
    expect([...options.applicationServerKey]).toEqual(OCTETS);
  });

  it.each([
    ["même clé", OCTETS, true],
    ["autre clé", [251, 255, 2], false],
    ["longueur différente", [251, 255], false],
    ["clé non fournie par le navigateur", null, true],
  ])("cleIdentique : %s", (_cas, octets, attendu) => {
    const applicationServerKey = octets && new Uint8Array(octets).buffer;
    expect(cleIdentique(abonnement({ options: { applicationServerKey } }), CLE)).toBe(attendu);
  });

  it("versAbonnementPush : seulement l'adresse et les deux clés", () => {
    const json = { endpoint: "https://x", expirationTime: null, keys: { p256dh: "p", auth: "a" } };
    expect(versAbonnementPush(abonnement({ toJSON: () => json }))).toEqual({
      endpoint: "https://x",
      keys: { p256dh: "p", auth: "a" },
    });
    expect(() => versAbonnementPush(abonnement({ toJSON: () => ({ endpoint: "https://x" }) }))).toThrow("incomplet");
  });
});
