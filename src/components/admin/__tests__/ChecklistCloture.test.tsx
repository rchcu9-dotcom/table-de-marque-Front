import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import ChecklistCloture from "../ChecklistCloture";
import { ServerError } from "../../../api/errors";
import type { CleLigneCloture, EtatCloture, LigneCloture } from "../../../api/cloture";

const mockFetchEtat = vi.fn();
const mockPublier = vi.fn();
const mockDepublier = vi.fn();
vi.mock("../../../api/cloture", () => ({
  fetchEtatCloture: (...a: unknown[]) => mockFetchEtat(...a),
  publierPlanning: (...a: unknown[]) => mockPublier(...a),
  depublierPlanning: (...a: unknown[]) => mockDepublier(...a),
}));

const mockSynchroniser = vi.fn();
vi.mock("../../../api/saisonTa", () => ({
  synchroniserEquipes: (...a: unknown[]) => mockSynchroniser(...a),
  abandonnerBascule: vi.fn(),
  demarrerBascule: vi.fn(),
  fetchEtatSaison: vi.fn(),
  fetchJournalBascules: vi.fn(),
  purgerSaison: vi.fn(),
  synchroniserEquipesBascule: vi.fn(),
  telechargerDumpBascule: vi.fn(),
}));

const CLES: CleLigneCloture[] = [
  "EQUIPES_INSCRITES",
  "FORMULE_POULES",
  "SAISON_ARCHIVEE",
  "EQUIPES_JOUEURS_SITE",
  "PLANNING_CONFIRME",
  "PLANNING_PUBLIE",
];

const DETAILS: Record<CleLigneCloture, LigneCloture["details"]> = {
  EQUIPES_INSCRITES: { retenues: 12, nbPlacesMax: 12, dossiersComplets: 12, paiementsAttendus: 0 },
  FORMULE_POULES: { parametresSportifsRemplis: true, avecGraphe: true, places: 12, affectees: 12, fictives: 0 },
  SAISON_ARCHIVEE: { statutBascule: "TERMINEE" },
  EQUIPES_JOUEURS_SITE: { nbEquipes: 12, nbJoueurs: 180, synchroLe: "2027-04-01T10:00:00.000Z" },
  PLANNING_CONFIRME: {
    nbMatchs: 66,
    confirmeLe: "2027-04-02T09:00:00.000Z",
    forcageEquipesFictives: false,
    du: "2027-05-15",
    au: "2027-05-17",
  },
  PLANNING_PUBLIE: {},
};

/** `faites` = nombre de lignes 1 à 5 faites, dans l'ordre. */
function etat({
  faites = 5,
  publie = false,
  avertissements = [] as CleLigneCloture[],
} = {}): EtatCloture {
  const lignes = CLES.map((cle, i) => ({
    cle,
    fait: cle === "PLANNING_PUBLIE" ? publie : i < faites,
    avertissement: avertissements.includes(cle),
    details: DETAILS[cle],
    motifBlocage: null as string | null,
  }));
  const manquantes = CLES.slice(1, 5).filter((_, i) => i + 1 >= faites);
  const publiable = !publie && manquantes.length === 0;
  if (!publie && !publiable) {
    lignes[5].motifBlocage = "À faire d'abord : Planning confirmé.";
  }
  return {
    editionId: 1,
    etape: "CLOTUREE",
    affichagePlanningPublic: publie,
    lignes,
    publiable,
    manquantes,
  };
}

let qc: QueryClient;

function rendre() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  vi.spyOn(qc, "invalidateQueries");
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <ChecklistCloture editionId={1} token="tok" />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const liste = () => screen.findByRole("list", { name: "Check-list de clôture" });
const ligneDe = async (titre: RegExp) =>
  within(await liste())
    .getAllByRole("listitem")
    .find((li) => titre.test(li.textContent ?? ""))!;

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchEtat.mockResolvedValue(etat());
});

describe("ChecklistCloture — affichage (spec cloture-2 §3, CA2)", () => {
  it("6 lignes dans l'ordre, chacune numérotée avec sa phrase d'état", async () => {
    rendre();
    const items = within(await liste()).getAllByRole("listitem");

    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^✓Fait : 1\. Équipes inscrites — Retenues 12\/12 · dossiers complets 12\/12 · paiements en attente 0/),
      expect.stringMatching(/2\. Formule sportive et poules — Paramètres remplis · 12 places de phase 1 affectées/),
      expect.stringMatching(/3\. Saison précédente archivée — Sauvegardée puis retirée du site/),
      expect.stringMatching(/4\. Équipes et joueurs du site — 12 équipes, 180 joueurs, synchronisés le 01\/04\/2027/),
      expect.stringMatching(/5\. Planning confirmé — 66 matchs, le 02\/04\/2027/),
      expect.stringMatching(/^!À faire : 6\. Publier le planning/),
    ]);
    expect(mockFetchEtat).toHaveBeenCalledWith(1, "tok");
  });

  it("chaque ligne non faite propose son lien (assistant, simulateur)", async () => {
    mockFetchEtat.mockResolvedValue(etat({ faites: 2 }));
    rendre();

    expect(await screen.findByRole("link", { name: "Gérer les candidatures →" })).toHaveAttribute("href", "/inscription");
    expect(screen.getByRole("link", { name: "Paramètres sportifs →" })).toHaveAttribute("href", "/admin/parametres-sportifs");
    expect(screen.getByRole("link", { name: "Archiver la saison précédente →" })).toHaveAttribute(
      "href",
      "/admin/nouvelle-saison",
    );
    expect(screen.getByRole("link", { name: "Synchroniser les équipes et les joueurs →" })).toHaveAttribute(
      "href",
      "/admin/nouvelle-saison",
    );
    expect(screen.getByRole("link", { name: "Ouvrir le simulateur →" })).toHaveAttribute(
      "href",
      "/admin/planning/simulation",
    );
    expect(screen.queryByRole("button", { name: "Resynchroniser" })).not.toBeInTheDocument();
  });

  it("une seule action par ligne", async () => {
    rendre();
    for (const li of within(await liste()).getAllByRole("listitem")) {
      const actions = [...within(li).queryAllByRole("link"), ...within(li).queryAllByRole("button")];
      expect(actions.length).toBeLessThanOrEqual(1);
    }
  });

  it("ligne 3 faite : aucune action", async () => {
    rendre();
    const l3 = await ligneDe(/Saison précédente archivée/);
    expect(within(l3).queryByRole("link")).not.toBeInTheDocument();
  });

  it("avertissements : dossiers incomplets (non bloquant) et confirmation forcée", async () => {
    mockFetchEtat.mockResolvedValue(etat({ avertissements: ["EQUIPES_INSCRITES", "PLANNING_CONFIRME"] }));
    rendre();

    const l1 = await ligneDe(/Équipes inscrites/);
    expect(l1).toHaveTextContent("Des dossiers sont incomplets ou des paiements sont en attente (non bloquant).");
    expect(l1).toHaveTextContent("!");
    expect(await ligneDe(/Planning confirmé/)).toHaveTextContent("Confirmation forcée avec des équipes fictives.");
  });

  it("erreur de chargement : message et bouton Réessayer", async () => {
    mockFetchEtat.mockRejectedValueOnce(new ServerError(500, "x"));
    rendre();

    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de charger la check-list de clôture.");
    mockFetchEtat.mockResolvedValue(etat());
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await liste()).toBeInTheDocument();
  });

  it("pendant le chargement : message d'attente", () => {
    mockFetchEtat.mockReturnValue(new Promise(() => {}));
    rendre();
    expect(screen.getByText("Chargement de la check-list…")).toBeInTheDocument();
  });
});

describe("ChecklistCloture — publier (CA3, CA4)", () => {
  it("« Publier » grisé avec la raison tant qu'une ligne de 2 à 5 manque", async () => {
    mockFetchEtat.mockResolvedValue(etat({ faites: 4 }));
    rendre();

    const bouton = await screen.findByRole("button", { name: "Publier le planning" });
    expect(bouton).toBeDisabled();
    expect(bouton).toHaveAccessibleDescription("À faire d'abord : Planning confirmé.");
  });

  it("publiable : fenêtre de confirmation avec les 3 phrases, puis appel et rafraîchissement", async () => {
    mockPublier.mockResolvedValue(etat({ publie: true }));
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Publier le planning" }));
    const dialog = screen.getByRole("dialog", { name: "Publier le planning ?" });
    expect(dialog).toHaveTextContent(
      "Le site public affichera le planning (66 matchs du 15/05/2027 au 17/05/2027), les équipes et les challenges de l'édition.",
    );
    expect(dialog).toHaveTextContent("La formule sportive et le planning ne seront plus modifiables tant que le planning est publié.");
    expect(dialog).toHaveTextContent(
      "Les joueurs ajoutés dans les dossiers d'ici le lancement seront repris à la prochaine synchronisation, automatique au lancement.",
    );
    expect(mockPublier).not.toHaveBeenCalled();

    mockFetchEtat.mockResolvedValue(etat({ publie: true }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmer" }));

    await waitFor(() => expect(mockPublier).toHaveBeenCalledWith(1, "tok"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(qc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["inscription", "cloture", 1] });
    expect(qc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["inscription", "edition-courante"] });
    expect(await screen.findByText("Publié")).toBeInTheDocument();
  });

  it("annuler la confirmation n'appelle rien", async () => {
    rendre();
    fireEvent.click(await screen.findByRole("button", { name: "Publier le planning" }));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockPublier).not.toHaveBeenCalled();
  });

  it("409 PUBLICATION_IMPOSSIBLE : message du serveur et check-list relue", async () => {
    mockPublier.mockRejectedValue(new ServerError(409, "Publication impossible : la check-list n'est pas terminée."));
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Publier le planning" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Publication impossible : la check-list n'est pas terminée.");
    expect(qc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["inscription", "cloture", 1] });
  });
});

describe("ChecklistCloture — publié (CA5)", () => {
  it("« Publié · Dépublier » : dépublier appelle le serveur sans confirmation", async () => {
    mockFetchEtat.mockResolvedValue(etat({ publie: true }));
    mockDepublier.mockResolvedValue(etat());
    rendre();

    expect(await screen.findByText("Publié")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publier le planning" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dépublier" }));

    await waitFor(() => expect(mockDepublier).toHaveBeenCalledWith(1, "tok"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("ChecklistCloture — resynchroniser (ligne 4)", () => {
  it("ligne 4 faite : « Resynchroniser » appelle la synchronisation rejouable puis relit la check-list", async () => {
    mockSynchroniser.mockResolvedValue({ editionId: 1 });
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Resynchroniser" }));

    await waitFor(() => expect(mockSynchroniser).toHaveBeenCalledWith(1, "tok"));
    await waitFor(() =>
      expect(qc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["inscription", "cloture", 1] }),
    );
  });

  it("erreur sans message : texte de repli « Action impossible. »", async () => {
    mockSynchroniser.mockRejectedValue(new Error(""));
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Resynchroniser" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Action impossible.");
  });

  it("échec de la resynchronisation : message du serveur", async () => {
    mockSynchroniser.mockRejectedValue(new ServerError(409, "Les tables du tournoi appartiennent à une autre édition."));
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Resynchroniser" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Les tables du tournoi appartiennent à une autre édition.");
  });
});

describe("ChecklistCloture — actions longues (synchronisation en cours)", () => {
  it("resynchronisation en cours : libellé d'attente et « Publier » verrouillé (pas de double action)", async () => {
    let terminer: (v: unknown) => void = () => {};
    mockSynchroniser.mockReturnValue(new Promise((r) => (terminer = r)));
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Resynchroniser" }));

    const enCours = await screen.findByRole("button", { name: "Resynchronisation…" });
    expect(enCours).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publier le planning" })).toBeDisabled();

    terminer({ editionId: 1 });
    expect(await screen.findByRole("button", { name: "Resynchroniser" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Publier le planning" })).toBeEnabled();
  });

  it("dépublication en cours : libellé « Dépublication… », bouton verrouillé", async () => {
    mockFetchEtat.mockResolvedValue(etat({ publie: true }));
    let terminer: (v: unknown) => void = () => {};
    mockDepublier.mockReturnValue(new Promise((r) => (terminer = r)));
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Dépublier" }));

    expect(await screen.findByRole("button", { name: "Dépublication…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Resynchroniser" })).toBeDisabled();
    expect(mockDepublier).toHaveBeenCalledTimes(1);

    mockFetchEtat.mockResolvedValue(etat());
    terminer(etat());
    expect(await screen.findByRole("button", { name: "Publier le planning" })).toBeInTheDocument();
  });

  it("publication en cours : la fenêtre reste ouverte en attente, un seul appel", async () => {
    let terminer: (v: unknown) => void = () => {};
    mockPublier.mockReturnValue(new Promise((r) => (terminer = r)));
    rendre();

    fireEvent.click(await screen.findByRole("button", { name: "Publier le planning" }));
    const dialog = screen.getByRole("dialog", { name: "Publier le planning ?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmer" }));

    await waitFor(() => expect(mockPublier).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("dialog", { name: "Publier le planning ?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resynchroniser" })).toBeDisabled();

    mockFetchEtat.mockResolvedValue(etat({ publie: true }));
    terminer(etat({ publie: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Publié")).toBeInTheDocument();
  });
});
