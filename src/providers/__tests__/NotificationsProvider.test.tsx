import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServerError } from "../../api/errors";

// Vrais SelectedTeamProvider, SelectedTeamAuthSync et NotificationsProvider. Remplacés : l'API et
// l'abonnement du navigateur, tenu en mémoire.
let uid: string | null = null;
let planningPublie = true;
let support = "DISPONIBLE";
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: uid ? { uid } : null }) }));
vi.mock("../../hooks/useInscriptionSession", () => ({ useInscriptionSession: () => ({ planningPublie }) }));
vi.mock("../../push/support", () => ({ detecterSupport: () => support }));
vi.mock("../../api/notifications", () => ({
  fetchConfigurationNotifications: vi.fn(),
  enregistrerAbonnement: vi.fn(),
  fetchEquipeAbonnee: vi.fn(),
  supprimerAbonnement: vi.fn(),
}));
vi.mock("../../push/abonnementNavigateur", () => ({
  lireAbonnementNavigateur: vi.fn(),
  creerAbonnementNavigateur: vi.fn(),
  cleIdentique: vi.fn(),
  versAbonnementPush: (a: { endpoint: string }) => ({ endpoint: a.endpoint, keys: { p256dh: "p", auth: "a" } }),
}));
import * as api from "../../api/notifications";
import * as push from "../../push/abonnementNavigateur";
import { NotificationsProvider, useNotifications } from "../NotificationsProvider";
import { SelectedTeamAuthSync, SelectedTeamProvider, useSelectedTeam } from "../SelectedTeamProvider";

type Abonnement = { endpoint: string; unsubscribe: () => Promise<boolean> };
let navigateur: Abonnement | null;
let compteur: number;
let ctx: ReturnType<typeof useNotifications>;
let equipe: ReturnType<typeof useSelectedTeam>;
const Notif = { permission: "default" as NotificationPermission, requestPermission: vi.fn() };

function creer(): Abonnement {
  const a: Abonnement = {
    endpoint: `https://push/${++compteur}`,
    unsubscribe: vi.fn(async () => {
      if (navigateur === a) navigateur = null;
      return true;
    }),
  };
  navigateur = a;
  return a;
}
function repondre(reponse: NotificationPermission) {
  Notif.requestPermission.mockImplementation(async () => (Notif.permission = reponse));
}

function Sonde() {
  const notifications = useNotifications();
  const selection = useSelectedTeam();
  useLayoutEffect(() => {
    ctx = notifications;
    equipe = selection;
  });
  return <output>{JSON.stringify(notifications.notifications)}</output>;
}
const RENNES = { id: "Rennes", name: "Rennes" };
const BREST = { id: "Brest", name: "Brest" };

function monter(suivie: typeof RENNES | null = RENNES) {
  if (suivie) localStorage.setItem("selected-team", JSON.stringify(suivie));
  const client = new QueryClient();
  const arbre = () => (
    <QueryClientProvider client={client}>
      <SelectedTeamProvider>
        <SelectedTeamAuthSync />
        <NotificationsProvider>
          <Sonde />
        </NotificationsProvider>
      </SelectedTeamProvider>
    </QueryClientProvider>
  );
  const vue = render(arbre());
  return { rerendre: () => vue.rerender(arbre()) };
}
const etat = (attendu: object) =>
  waitFor(() => expect(JSON.parse(screen.getByRole("status").textContent!)).toEqual(attendu));
const ABONNE = (nom: string) => ({ etat: "ABONNE", equipe: nom });
/** Appareil déjà abonné, avec l'autorisation, connu du serveur pour `equipeServeur`. */
function dejaAbonne(equipeServeur: string | null) {
  Notif.permission = "granted";
  vi.mocked(api.fetchEquipeAbonnee).mockResolvedValue(equipeServeur);
  return creer();
}

beforeEach(() => {
  localStorage.clear();
  uid = null;
  planningPublie = true;
  support = "DISPONIBLE";
  navigateur = null;
  compteur = 0;
  Notif.permission = "default";
  Notif.requestPermission.mockReset();
  repondre("granted");
  vi.stubGlobal("Notification", Notif);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.mocked(api.fetchConfigurationNotifications).mockReset().mockResolvedValue({ active: true, clePublique: "CLE" });
  vi.mocked(api.enregistrerAbonnement).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.fetchEquipeAbonnee).mockReset().mockResolvedValue(null);
  vi.mocked(api.supprimerAbonnement).mockReset().mockResolvedValue(undefined);
  vi.mocked(push.lireAbonnementNavigateur).mockReset().mockImplementation(async () => navigateur as never);
  vi.mocked(push.creerAbonnementNavigateur).mockReset().mockImplementation(async () => creer() as never);
  vi.mocked(push.cleIdentique).mockReset().mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("état affiché", () => {
  it("hors provider : MASQUE, sans lever", () => {
    function Seul() {
      return <output>{useNotifications().notifications.etat}</output>;
    }
    render(<Seul />);
    expect(screen.getByRole("status")).toHaveTextContent("MASQUE");
  });

  it("fonction inactive, ou configuration injoignable : MASQUE", async () => {
    vi.mocked(api.fetchConfigurationNotifications).mockResolvedValue({ active: false, clePublique: null });
    monter();
    await waitFor(() => expect(api.fetchConfigurationNotifications).toHaveBeenCalled());
    await etat({ etat: "MASQUE" });
  });

  it("configuration en erreur : MASQUE, pas d'insistance", async () => {
    vi.mocked(api.fetchConfigurationNotifications).mockRejectedValue(new Error("réseau"));
    monter();
    await waitFor(() => expect(api.fetchConfigurationNotifications).toHaveBeenCalledTimes(1));
    await etat({ etat: "MASQUE" });
  });

  it("planning non publié : la configuration n'est pas demandée", async () => {
    planningPublie = false;
    monter();
    await etat({ etat: "MASQUE" });
    expect(api.fetchConfigurationNotifications).not.toHaveBeenCalled();
  });

  it.each(["IOS_A_INSTALLER", "IOS_TROP_ANCIEN", "INCOMPATIBLE"])("%s", async (s) => {
    support = s;
    monter();
    await etat({ etat: s });
    await act(() => ctx.activer());
    expect(Notif.requestPermission).not.toHaveBeenCalled();
  });

  it("autorisation refusée puis rétablie dans les réglages : relue au retour sur le site", async () => {
    Notif.permission = "denied";
    monter();
    await etat({ etat: "REFUSE" });
    Notif.permission = "default";
    act(() => void window.dispatchEvent(new Event("focus")));
    await etat({ etat: "PROPOSE" });
  });
});

describe("activer", () => {
  it("aucune demande d'autorisation avant l'appui, puis abonnement et confirmation du serveur", async () => {
    monter();
    await etat({ etat: "PROPOSE" });
    expect(Notif.requestPermission).not.toHaveBeenCalled();

    let confirmer!: () => void;
    vi.mocked(api.enregistrerAbonnement).mockReturnValue(new Promise((r) => (confirmer = r)));
    act(() => void ctx.activer());
    // Safari : la demande part dans l'appui même, avant toute attente.
    expect(Notif.requestPermission).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(api.enregistrerAbonnement).toHaveBeenCalled());
    await etat({ etat: "EN_COURS" });
    await act(async () => confirmer());
    await etat(ABONNE("Rennes"));
    expect(push.creerAbonnementNavigateur).toHaveBeenCalledWith("CLE");
    expect(api.enregistrerAbonnement).toHaveBeenCalledWith({
      equipeId: "Rennes",
      langue: "en", // langue de jsdom : en-US
      abonnement: { endpoint: "https://push/1", keys: { p256dh: "p", auth: "a" } },
    });
  });

  it.each([
    ["fr-CA", "fr"],
    ["FR", "fr"],
    ["en-GB", "en"],
    ["de-DE", "en"],
  ])("langue du navigateur %s : messages en %s", async (langue, attendue) => {
    vi.spyOn(navigator, "language", "get").mockReturnValue(langue);
    monter();
    await etat({ etat: "PROPOSE" });
    await act(() => ctx.activer());
    expect(vi.mocked(api.enregistrerAbonnement).mock.calls[0][0].langue).toBe(attendue);
  });

  it.each([
    ["denied", "REFUSE"],
    ["default", "PROPOSE"],
  ] as const)("réponse « %s » → %s, sans abonnement", async (reponse, attendu) => {
    repondre(reponse);
    monter();
    await etat({ etat: "PROPOSE" });
    await act(() => ctx.activer());
    await etat({ etat: attendu });
    expect(push.creerAbonnementNavigateur).not.toHaveBeenCalled();
  });

  it.each([
    ["429", new ServerError(429, "x"), "DEBIT"],
    ["500", new ServerError(500, "x"), "AUTRE"],
    ["réseau", new Error("x"), "AUTRE"],
  ])("échec du serveur (%s) : abonnement du navigateur annulé, puis « Réessayer » fonctionne", async (_cas, erreur, motif) => {
    vi.mocked(api.enregistrerAbonnement).mockRejectedValueOnce(erreur);
    monter();
    await etat({ etat: "PROPOSE" });
    await act(() => ctx.activer());
    await etat({ etat: "ERREUR", motif });
    expect(navigateur).toBeNull();
    await act(() => ctx.activer());
    await etat(ABONNE("Rennes"));
  });

  it("503 : la fonction vient d'être coupée, l'entrée disparaît", async () => {
    vi.mocked(api.enregistrerAbonnement).mockRejectedValue(new ServerError(503, "x"));
    monter();
    await etat({ etat: "PROPOSE" });
    vi.mocked(api.fetchConfigurationNotifications).mockResolvedValue({ active: false, clePublique: null });
    await act(() => ctx.activer());
    await etat({ etat: "MASQUE" });
  });

  it("échec du navigateur : ERREUR, rien n'est envoyé", async () => {
    vi.mocked(push.creerAbonnementNavigateur).mockRejectedValue(new Error("AbortError"));
    monter();
    await etat({ etat: "PROPOSE" });
    await act(() => ctx.activer());
    await etat({ etat: "ERREUR", motif: "AUTRE" });
    expect(api.enregistrerAbonnement).not.toHaveBeenCalled();
  });

  it("retour du focus à la fermeture de la demande : le message d'erreur n'est pas effacé", async () => {
    // Le navigateur rend le focus à la page quand la fenêtre d'autorisation se ferme.
    Notif.requestPermission.mockImplementation(async () => {
      Notif.permission = "granted";
      window.dispatchEvent(new Event("focus"));
      return "granted";
    });
    vi.mocked(api.enregistrerAbonnement).mockRejectedValue(new ServerError(500, "x"));
    monter();
    await etat({ etat: "PROPOSE" });
    await act(() => ctx.activer());
    act(() => void window.dispatchEvent(new Event("focus")));
    await act(() => new Promise((f) => setTimeout(f, 20)));
    await etat({ etat: "ERREUR", motif: "AUTRE" });
  });

  it("double appui : une seule demande", async () => {
    monter();
    await etat({ etat: "PROPOSE" });
    await act(async () => {
      await Promise.all([ctx.activer(), ctx.activer()]);
    });
    expect(Notif.requestPermission).toHaveBeenCalledTimes(1);
    expect(api.enregistrerAbonnement).toHaveBeenCalledTimes(1);
  });

  it("équipe changée pendant l'activation : l'abonnement finit sur la dernière", async () => {
    let confirmer!: () => void;
    vi.mocked(api.enregistrerAbonnement).mockReturnValueOnce(new Promise((r) => (confirmer = r)));
    monter();
    await etat({ etat: "PROPOSE" });
    act(() => void ctx.activer());
    await waitFor(() => expect(api.enregistrerAbonnement).toHaveBeenCalledTimes(1));
    act(() => equipe.setSelectedTeam(BREST));
    await act(async () => confirmer());
    await etat(ABONNE("Brest"));
    expect(vi.mocked(api.enregistrerAbonnement).mock.calls.map(([d]) => d.equipeId)).toEqual(["Rennes", "Brest"]);
  });
});

describe("synchronisation", () => {
  it("à l'ouverture, tout concorde : une lecture, aucune écriture", async () => {
    dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    expect(api.fetchEquipeAbonnee).toHaveBeenCalledWith("https://push/1");
    expect(api.enregistrerAbonnement).not.toHaveBeenCalled();
  });

  it.each([null, "Brest"])("à l'ouverture, le serveur connaît « %s » : corrigé", async (serveur) => {
    dejaAbonne(serveur);
    monter();
    await etat(ABONNE("Rennes"));
    expect(api.enregistrerAbonnement).toHaveBeenCalledTimes(1);
  });

  it("à l'ouverture, clé VAPID changée : abonnement recréé sans redemander l'autorisation", async () => {
    const ancien = dejaAbonne("Rennes");
    vi.mocked(push.cleIdentique).mockImplementation((a) => a.endpoint !== ancien.endpoint);
    monter();
    await etat(ABONNE("Rennes"));
    expect(ancien.unsubscribe).toHaveBeenCalled();
    expect(api.supprimerAbonnement).toHaveBeenCalledWith("https://push/1");
    expect(vi.mocked(api.enregistrerAbonnement).mock.calls[0][0].abonnement.endpoint).toBe("https://push/2");
    expect(Notif.requestPermission).not.toHaveBeenCalled();
  });

  it("à l'ouverture sans équipe suivie : l'appareil est désabonné", async () => {
    dejaAbonne("Rennes");
    monter(null);
    await waitFor(() => expect(api.supprimerAbonnement).toHaveBeenCalledWith("https://push/1"));
    expect(navigateur).toBeNull();
  });

  it("changer d'équipe : même appareil, sans nouvelle autorisation ni relecture du serveur", async () => {
    dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    act(() => equipe.setSelectedTeam(BREST));
    await etat(ABONNE("Brest"));
    expect(api.fetchEquipeAbonnee).toHaveBeenCalledTimes(1);
    expect(Notif.requestPermission).not.toHaveBeenCalled();
  });

  it("changement d'équipe en échec : pas « activées », abonnement gardé, « Réessayer » corrige", async () => {
    dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    vi.mocked(api.enregistrerAbonnement).mockRejectedValueOnce(new Error("réseau"));
    act(() => equipe.setSelectedTeam(BREST));
    await etat({ etat: "ERREUR", motif: "AUTRE" });
    expect(navigateur).not.toBeNull();
    await act(() => ctx.activer());
    await etat(ABONNE("Brest"));
  });

  it("changer d'équipe sans être abonné : aucun appel au serveur", async () => {
    monter();
    await etat({ etat: "PROPOSE" });
    act(() => equipe.setSelectedTeam(BREST));
    await etat({ etat: "PROPOSE" });
    expect(api.enregistrerAbonnement).not.toHaveBeenCalled();
    expect(api.fetchEquipeAbonnee).not.toHaveBeenCalled();
  });

  it("ne plus suivre : désabonné, même si le serveur est injoignable", async () => {
    dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    vi.mocked(api.supprimerAbonnement).mockRejectedValue(new Error("réseau"));
    act(() => equipe.setSelectedTeam(null));
    await waitFor(() => expect(navigateur).toBeNull());
  });

  it("ne plus suivre fonctionne aussi quand la fonction est inactive", async () => {
    dejaAbonne("Rennes");
    vi.mocked(api.fetchConfigurationNotifications).mockResolvedValue({ active: false, clePublique: null });
    monter();
    await etat({ etat: "MASQUE" });
    expect(navigateur).not.toBeNull();
    act(() => equipe.setSelectedTeam(null));
    await waitFor(() => expect(api.supprimerAbonnement).toHaveBeenCalled());
  });

  it.each([
    ["connexion", null, "u1"],
    ["déconnexion", "u1", null],
    ["changement de compte", "u1", "u2"],
  ])("%s : équipe et abonnement supprimés", async (_cas, avant, apres) => {
    uid = avant;
    dejaAbonne("Rennes");
    const { rerendre } = monter();
    await etat(ABONNE("Rennes"));
    uid = apres;
    rerendre();
    await waitFor(() => expect(api.supprimerAbonnement).toHaveBeenCalledWith("https://push/1"));
    expect(navigateur).toBeNull();
    expect(localStorage.getItem("selected-team")).toBeNull();
  });

  it("autorisation retirée : plus « activées »", async () => {
    dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    Notif.permission = "denied";
    act(() => void window.dispatchEvent(new Event("focus")));
    await etat({ etat: "REFUSE" });
  });
});

describe("désactiver", () => {
  it("supprime l'abonnement, garde l'équipe", async () => {
    dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    await act(() => ctx.desactiver());
    await etat({ etat: "PROPOSE" });
    expect(navigateur).toBeNull();
    expect(api.supprimerAbonnement).toHaveBeenCalledWith("https://push/1");
    expect(equipe.selectedTeam).toMatchObject(RENNES);
  });

  it("navigateur et serveur en échec : reste « activées »", async () => {
    const a = dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    vi.mocked(a.unsubscribe).mockRejectedValue(new Error("x"));
    vi.mocked(api.supprimerAbonnement).mockRejectedValue(new Error("x"));
    await act(() => ctx.desactiver());
    await etat(ABONNE("Rennes"));
  });
});

describe("suppressions en attente", () => {
  const ADRESSE = "https://push/1";
  const enAttente = () => JSON.parse(localStorage.getItem("push-suppressions") ?? "[]") as string[];
  const mettreEnAttente = (...e: string[]) => localStorage.setItem("push-suppressions", JSON.stringify(e));
  const signaler = (type: string) => act(() => void window.dispatchEvent(new Event(type)));
  const laisserFinir = () => act(() => new Promise((f) => setTimeout(f, 20)));
  const appelsSuppression = () => vi.mocked(api.supprimerAbonnement).mock.calls.map(([e]) => e);
  async function abonne() {
    const a = dejaAbonne("Rennes");
    monter();
    await etat(ABONNE("Rennes"));
    return a;
  }

  it("ne plus suivre, serveur en échec : adresse gardée, supprimée à la réouverture", async () => {
    await abonne();
    vi.mocked(api.supprimerAbonnement).mockRejectedValueOnce(new Error("réseau"));
    act(() => equipe.setSelectedTeam(null));
    await waitFor(() => expect(api.supprimerAbonnement).toHaveBeenCalledTimes(1));
    await laisserFinir();
    expect(navigateur).toBeNull();
    expect(enAttente()).toEqual([ADRESSE]);

    cleanup();
    monter(null);
    await waitFor(() => expect(enAttente()).toEqual([]));
    expect(appelsSuppression()).toEqual([ADRESSE, ADRESSE]);
  });

  it.each(["online", "focus"])("reprise sans rechargement (%s), puis plus aucune requête", async (evenement) => {
    await abonne();
    vi.mocked(api.supprimerAbonnement).mockRejectedValueOnce(new Error("réseau"));
    act(() => equipe.setSelectedTeam(null));
    await waitFor(() => expect(api.supprimerAbonnement).toHaveBeenCalledTimes(1));
    signaler(evenement);
    await waitFor(() => expect(enAttente()).toEqual([]));
    signaler(evenement);
    await laisserFinir();
    expect(api.supprimerAbonnement).toHaveBeenCalledTimes(2);
  });

  it("rien à corriger : le retour sur le site n'envoie rien", async () => {
    await abonne();
    signaler("focus");
    signaler("online");
    await laisserFinir();
    expect(api.fetchEquipeAbonnee).toHaveBeenCalledTimes(1);
    expect(api.enregistrerAbonnement).not.toHaveBeenCalled();
    expect(api.supprimerAbonnement).not.toHaveBeenCalled();
  });

  it("onglet fermé avant la réponse : l'adresse est déjà notée quand le navigateur est désabonné", async () => {
    const a = await abonne();
    let notee: string[] = [];
    vi.mocked(a.unsubscribe).mockImplementation(async () => {
      notee = enAttente();
      navigateur = null;
      return true;
    });
    await act(() => ctx.desactiver());
    expect(notee).toEqual([ADRESSE]);
    expect(enAttente()).toEqual([]);
  });

  it("400 : adresse abandonnée ; autre échec : la reprise s'arrête et garde le reste", async () => {
    mettreEnAttente("a", "b", "c");
    vi.mocked(api.supprimerAbonnement).mockImplementation(async (e) => {
      if (e === "c") throw new ServerError(400, "x");
      if (e === "b") throw new ServerError(429, "x");
    });
    monter(null);
    await waitFor(() => expect(appelsSuppression()).toContain("b"));
    await laisserFinir();
    expect(enAttente()).toEqual(["a", "b"]);
    // « b » est retentée quand la clé publique arrive ; « c », abandonnée, jamais ; « a » n'est pas atteinte.
    expect(appelsSuppression().filter((e) => e !== "b")).toEqual(["c"]);
  });

  it("une ancienne adresse est reprise sans toucher à l'abonnement actuel", async () => {
    mettreEnAttente("ancienne");
    await abonne();
    await waitFor(() => expect(enAttente()).toEqual([]));
    expect(appelsSuppression()).toEqual(["ancienne"]);
    expect(navigateur).not.toBeNull();
  });

  it("serveur muet : « Me prévenir » revient sans attendre la réponse", async () => {
    await abonne();
    vi.mocked(api.supprimerAbonnement).mockReturnValue(new Promise(() => {}));
    act(() => void ctx.desactiver());
    await etat({ etat: "PROPOSE" });
    expect(navigateur).toBeNull();
  });

  it.each([
    ["refuse", async () => false],
    ["lève", async () => Promise.reject(new Error("x"))],
  ])("le navigateur %s : serveur prévenu, jamais réabonné, corrigé à la réouverture", async (_cas, echec) => {
    const a = await abonne();
    const reussir = vi.mocked(a.unsubscribe).getMockImplementation()!;
    vi.mocked(a.unsubscribe).mockImplementation(echec);
    await act(() => ctx.desactiver());
    await etat({ etat: "PROPOSE" });
    expect(appelsSuppression()).toEqual([ADRESSE]);
    expect(enAttente()).toEqual([ADRESSE]);

    cleanup();
    vi.mocked(a.unsubscribe).mockImplementation(reussir);
    vi.mocked(api.fetchEquipeAbonnee).mockResolvedValue(null);
    monter();
    await waitFor(() => expect(enAttente()).toEqual([]));
    expect(navigateur).toBeNull();
    expect(api.enregistrerAbonnement).not.toHaveBeenCalled();
  });

  it("navigateur et serveur en échec : repris au retour, même fonction devenue inactive", async () => {
    const a = await abonne();
    const reussir = vi.mocked(a.unsubscribe).getMockImplementation()!;
    vi.mocked(a.unsubscribe).mockRejectedValue(new Error("x"));
    vi.mocked(api.supprimerAbonnement).mockRejectedValueOnce(new Error("x"));
    await act(() => ctx.desactiver());
    await etat(ABONNE("Rennes"));

    cleanup();
    vi.mocked(a.unsubscribe).mockImplementation(reussir);
    vi.mocked(api.fetchConfigurationNotifications).mockResolvedValue({ active: false, clePublique: null });
    monter();
    await waitFor(() => expect(enAttente()).toEqual([]));
    expect(navigateur).toBeNull();
  });

  it("« Me prévenir » annule une suppression en attente", async () => {
    const a = await abonne();
    vi.mocked(a.unsubscribe).mockResolvedValue(false);
    await act(() => ctx.desactiver());
    await etat({ etat: "PROPOSE" });
    await act(() => ctx.activer());
    await etat(ABONNE("Rennes"));
    expect(enAttente()).toEqual([]);
    signaler("focus");
    await laisserFinir();
    await etat(ABONNE("Rennes"));
  });

  it("activation ratée : l'adresse créée est supprimée au retour, le message reste", async () => {
    vi.mocked(api.enregistrerAbonnement).mockRejectedValue(new Error("réponse perdue"));
    monter();
    await etat({ etat: "PROPOSE" });
    await act(() => ctx.activer());
    await etat({ etat: "ERREUR", motif: "AUTRE" });
    expect(enAttente()).toEqual([ADRESSE]);
    signaler("focus");
    await waitFor(() => expect(enAttente()).toEqual([]));
    await laisserFinir();
    await etat({ etat: "ERREUR", motif: "AUTRE" });
  });

  it("changement d'équipe raté : corrigé au retour du réseau, sans rechargement ni appui", async () => {
    await abonne();
    vi.mocked(api.enregistrerAbonnement).mockRejectedValueOnce(new Error("réseau"));
    act(() => equipe.setSelectedTeam(BREST));
    await etat({ etat: "ERREUR", motif: "AUTRE" });
    signaler("online");
    await etat(ABONNE("Brest"));
  });

  it("clé VAPID changée et ancien abonnement impossible à retirer : ERREUR, aucune suppression notée", async () => {
    const a = dejaAbonne("Rennes");
    vi.mocked(a.unsubscribe).mockResolvedValue(false);
    vi.mocked(push.cleIdentique).mockReturnValue(false);
    monter();
    await etat({ etat: "ERREUR", motif: "AUTRE" });
    expect(push.creerAbonnementNavigateur).not.toHaveBeenCalled();
    expect(enAttente()).toEqual([]);
  });
});

it("SelectedTeamProvider : une ancienne valeur `muted` est ignorée sans perdre l'équipe", () => {
  localStorage.setItem("selected-team", JSON.stringify({ ...RENNES, logoUrl: "l", muted: true }));
  monter(null);
  expect(equipe.selectedTeam).toEqual({ ...RENNES, logoUrl: "l" });
});
