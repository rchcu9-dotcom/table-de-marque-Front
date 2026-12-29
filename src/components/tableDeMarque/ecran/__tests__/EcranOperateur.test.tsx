import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../../../api/tableDeMarqueAgenda", () => ({ fetchAgendaGlace: vi.fn() }));
vi.mock("../../../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  fetchEffectifsMatch: vi.fn(),
  annoncerMatch: vi.fn(),
  demarrerMatch: vi.fn(),
  pauserMatch: vi.fn(),
  terminerMatch: vi.fn(),
  supprimerBut: vi.fn(),
  fetchReglesMatch: vi.fn(),
}));
vi.mock("../../../../api/tableDeMarquePreparation", () => ({
  fetchMatchPreparation: vi.fn(),
  mettreAJourPreparation: vi.fn(),
}));
vi.mock("../../../../api/classement", () => ({
  fetchClassementByMatch: vi.fn(),
  fetchClassementByPoule: vi.fn(),
  fetchJ3FinalSquares: vi.fn(),
}));

import * as agendaApi from "../../../../api/tableDeMarqueAgenda";
import * as tdm from "../../../../api/tableDeMarque";
import * as prepApi from "../../../../api/tableDeMarquePreparation";
import * as classementApi from "../../../../api/classement";
import type { MatchLiveDetail } from "../../../../api/tableDeMarque";
import type { AgendaGlaceItem } from "../../../../api/tableDeMarqueAgenda";
import EcranOperateur from "../EcranOperateur";
import { AGENDA_GLACE_QUERY_KEY } from "../../../../hooks/useAgendaGlace";
import { matchLiveQueryKey } from "../../../../hooks/useMatchLive";
import { statutChrono } from "../../../../utils/statutChrono";
import { REGLES } from "../../../../utils/__tests__/saisie.fixture";
import { agenda2027 } from "../../../../utils/__tests__/agenda-2027.fixture";

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

function live(numMatch: number, etat: string, extra: Partial<MatchLiveDetail["matchLive"]> = {}): MatchLiveDetail {
  return {
    matchLive: {
      numMatch,
      etat: etat as MatchLiveDetail["matchLive"]["etat"],
      tempsEcouleSecondes: 0,
      chronoEnCours: false,
      chronoDerniereMajAt: null,
      score1Cache: 0,
      score2Cache: 0,
      createdAt: "2027-05-22T08:00:00.000Z",
      updatedAt: "2027-05-22T08:00:00.000Z",
      ...extra,
    },
    buts: [],
    penalites: [],
  };
}

/** États live servis par fetchMatchLive (par défaut : PLANIFIE, comme le back sans ligne). */
let etats: Record<number, string>;

function renderEcran(agenda: AgendaGlaceItem[], matchInitial?: number | null) {
  mocked(agendaApi.fetchAgendaGlace).mockResolvedValue(agenda);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <EcranOperateur token="tok" matchInitial={matchInitial} />
    </QueryClientProvider>,
  );
  return qc;
}

/** Ce que fait MatchStreamListener à la réception d'un match-live. */
function simulerMatchLive(qc: QueryClient, numMatch: number, etat: string) {
  act(() => {
    qc.setQueryData(matchLiveQueryKey(numMatch), live(numMatch, etat));
    qc.setQueryData<AgendaGlaceItem[]>(AGENDA_GLACE_QUERY_KEY, (prev) =>
      prev?.map((i) =>
        i.type === "match" && i.numMatch === numMatch
          ? { ...i, etat, resultatAcquis: etat === "VALIDE" }
          : i,
      ),
    );
  });
}

const ecran = () => screen.getByTestId("ecran-operateur");

describe("EcranOperateur", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    etats = {};
    mocked(tdm.fetchMatchLive).mockImplementation(async (n: number) => live(n, etats[n] ?? "PLANIFIE"));
    mocked(tdm.fetchEffectifsMatch).mockImplementation(async (n: number) => ({
      equipe1: { equipeId: n * 10 + 1, nom: `E${n}A`, joueurs: [], coachs: [] },
      equipe2: { equipeId: n * 10 + 2, nom: `E${n}B`, joueurs: [], coachs: [] },
    }));
    mocked(tdm.fetchReglesMatch).mockImplementation(async (n: number) => ({ ...REGLES, numMatch: n }));
    mocked(tdm.supprimerBut).mockResolvedValue({});
    mocked(prepApi.fetchMatchPreparation).mockImplementation(async (n: number) => ({
      numMatch: n,
      equipe1: { connue: true, appeleeAt: null },
      equipe2: { connue: n !== 31, appeleeAt: null },
      feuillesVerifiees: false,
      arbitresPresents: false,
      complete: false,
      updatedAt: null,
    }));
    mocked(classementApi.fetchClassementByMatch).mockResolvedValue({
      pouleCode: "A",
      pouleName: "Poule A",
      equipes: [{ id: "1", name: "Brest", rang: 1, joues: 1, victoires: 1, nuls: 0, defaites: 0, points: 3, bp: 3, bc: 1, diff: 2 }],
    });
  });

  it("charge l'agenda avec le token", async () => {
    renderEcran(agenda2027());
    await screen.findByTestId("fil-de-glace");
    expect(agendaApi.fetchAgendaGlace).toHaveBeenCalledWith("tok");
  });

  it("s'ouvre sur le match en cours, en mode « En direct », avec le fil du critère 1", async () => {
    etats[29] = "EN_COURS";
    renderEcran(agenda2027({ 29: { etat: "EN_COURS" } }));

    await waitFor(() => expect(ecran()).toHaveAttribute("data-mode", "en-direct"));
    expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("En direct · N°29 · Poule A · Rennes – Nantes");
    const fil = within(screen.getByTestId("fil-de-glace"));
    expect(fil.getAllByRole("listitem").map((li) => li.getAttribute("data-testid"))).toEqual([
      "fil-carte-28",
      "fil-surfacage",
      "fil-carte-29",
      "fil-carte-30",
      "fil-surfacage",
      "fil-carte-31",
    ]);
    expect(fil.getAllByTestId("fil-surfacage")[0]).toHaveTextContent("Surfaçage 09:48 – 10:08");
    expect(fil.getByTestId("fil-carte-28")).toHaveTextContent("3");
    expect(screen.getByTestId("mode-en-direct")).toBeInTheDocument();
  });

  it("sans match en cours : s'ouvre sur le prochain non acquis, mode « Pas de match en cours »", async () => {
    renderEcran(agenda2027());

    await screen.findByTestId("prochain-match-29");
    expect(ecran()).toHaveAttribute("data-mode", "entre-deux");
    expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("Prochain sur la glace : N°29 à 10:08");
    expect(screen.getByTestId("dernier-resultat-28")).toHaveTextContent("3 – 1");
    expect(await screen.findByTestId("classement-poule")).toHaveTextContent("Brest");
    expect(screen.getByTestId("preparation-29")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ouvrir le match" })).toBeInTheDocument();
  });

  it("critère 3 : aucun bouton de saisie en mode « Pas de match en cours »", async () => {
    renderEcran(agenda2027());
    await screen.findByTestId("mode-entre-deux");

    expect(screen.queryByTestId(/^saisie-/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^But /i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Pénalité /i })).not.toBeInTheDocument();
    expect(screen.queryByTestId("mode-en-direct")).not.toBeInTheDocument();
  });

  it("en direct : pavé 2×2 But A, But B, Pénalité A, Pénalité B, actif chrono en marche", async () => {
    etats[29] = "EN_COURS";
    renderEcran(agenda2027({ 29: { etat: "EN_COURS" } }));

    await screen.findByTestId("saisie-but-1");
    for (const id of ["saisie-but-1", "saisie-but-2", "saisie-penalite-1", "saisie-penalite-2"]) {
      await waitFor(() => expect(screen.getByTestId(id)).toBeEnabled());
    }
    expect(screen.getByTestId("saisie-but-1")).toHaveTextContent("But E29A");
  });

  // docs/specs/tdm-saisie-chrono-en-marche-et-couleurs-statut.md §2.3.
  it.each([
    ["ANNONCE", "arret", "Démarrer"],
    ["EN_COURS", "marche", "Pause"],
    ["EN_PAUSE", "arret", "Reprendre"],
    ["TERMINE", "neutre", null],
  ])("critère 8 : %s, même ton « %s » sur le bandeau, le bouton, les chiffres et la carte", async (etat, ton, libelle) => {
    etats[29] = etat;
    // Agenda en retard sur le live (SSE coupé) : la carte suit quand même le bandeau.
    renderEcran(agenda2027({ 29: { etat: etat === "EN_PAUSE" ? "EN_COURS" : "EN_PAUSE" } }));
    // Le texte de l'état, et non le ton : l'état provisoire de l'agenda peut avoir le même ton.
    await waitFor(() => expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent(statutChrono(etat).texte));
    expect(screen.getByTestId("bandeau-en-direct")).toHaveAttribute("data-ton", ton);
    expect(screen.getByTestId("chrono")).toHaveAttribute("data-ton", ton);
    expect(screen.getByTestId("fil-carte-29")).toHaveAttribute("data-ton", ton);
    if (libelle) {
      expect(screen.getByTestId("bouton-chrono")).toHaveAttribute("data-ton", ton);
      expect(screen.getByTestId("bouton-chrono")).toHaveTextContent(libelle);
    } else {
      expect(screen.queryByTestId("bouton-chrono")).not.toBeInTheDocument();
    }
  });

  it("changer de match : saisie refermée, suppression en attente envoyée au match quitté", async () => {
    etats[29] = "EN_PAUSE";
    etats[30] = "EN_COURS";
    mocked(tdm.fetchMatchLive).mockImplementation(async (n: number) => ({
      ...live(n, etats[n] ?? "PLANIFIE"),
      buts:
        n === 29
          ? [{ id: 5, numMatch: 29, equipeId: 291, buteurId: 1, assist1Id: null, assist2Id: null, tempsJeuSecondes: 60, createdAt: "" }]
          : [],
    }));
    renderEcran(agenda2027({ 29: { etat: "EN_PAUSE" }, 30: { etat: "EN_COURS" } }), 29);
    fireEvent.click(within(await screen.findByTestId("journal-but-5")).getByRole("button", { name: "Supprimer" }));
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    expect(await screen.findByTestId("panneau-but")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Changer de match" }), { target: { value: "30" } });

    await waitFor(() => expect(tdm.supprimerBut).toHaveBeenCalledTimes(1));
    expect(tdm.supprimerBut).toHaveBeenCalledWith(29, 5, "tok");
    await waitFor(() => expect(screen.getByTestId("saisie-but-1")).toHaveTextContent("But E30A"));
    expect(screen.queryByTestId("panneau-but")).not.toBeInTheDocument();
    expect(screen.queryByTestId("toast-but-5")).not.toBeInTheDocument();
  });

  it("en pause : le pavé est actif et ouvre le formulaire de l'équipe", async () => {
    etats[29] = "EN_PAUSE";
    renderEcran(agenda2027({ 29: { etat: "EN_PAUSE" } }));

    const bouton = await screen.findByTestId("saisie-but-2");
    await waitFor(() => expect(bouton).toBeEnabled());
    fireEvent.click(bouton);
    expect(bouton).toHaveAttribute("aria-pressed", "true");
  });

  it("ANNONCE : mode « En direct », chrono à 00:00", async () => {
    etats[29] = "ANNONCE";
    renderEcran(agenda2027({ 29: { etat: "ANNONCE" } }));

    await waitFor(() => expect(ecran()).toHaveAttribute("data-mode", "en-direct"));
    expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("chrono à 0");
    expect(within(screen.getByTestId("chrono")).getByText("00:00")).toBeInTheDocument();
  });

  it("critère 2 : quand le N°30 devient acquis (VALIDE), bascule sur le N°31 précédé du surfaçage de 11:02", async () => {
    etats[30] = "EN_PAUSE";
    const qc = renderEcran(
      agenda2027({ 29: { etat: "VALIDE", resultatAcquis: true }, 30: { etat: "EN_PAUSE" } }),
    );
    await waitFor(() => expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("N°30"));

    etats[30] = "VALIDE";
    simulerMatchLive(qc, 30, "VALIDE");

    await waitFor(() => expect(ecran()).toHaveAttribute("data-mode", "entre-deux"));
    expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("Prochain sur la glace : N°31 à 11:45");
    expect(screen.getByTestId("prochain-surfacage")).toHaveTextContent("Après le surfaçage de 11:02");
    expect(screen.getByTestId("fil-carte-31")).toHaveAttribute("data-role", "ancre");
    expect(screen.queryByTestId(/^saisie-/)).not.toBeInTheDocument();
  });

  it("bascule aussi quand le match avait été choisi à la main", async () => {
    const qc = renderEcran(agenda2027());
    await screen.findByTestId("prochain-match-29");

    fireEvent.change(screen.getByRole("combobox", { name: "Changer de match" }), { target: { value: "30" } });
    await screen.findByTestId("prochain-match-30");
    etats[30] = "EN_COURS";
    simulerMatchLive(qc, 30, "EN_COURS");
    await waitFor(() => expect(ecran()).toHaveAttribute("data-mode", "en-direct"));

    simulerMatchLive(qc, 30, "VALIDE");

    await waitFor(() => expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("N°31"));
  });

  it("ouvrir volontairement un match déjà acquis ne déclenche pas de bascule", async () => {
    renderEcran(agenda2027());
    await screen.findByTestId("prochain-match-29");

    fireEvent.change(screen.getByRole("combobox", { name: "Changer de match" }), { target: { value: "28" } });

    await waitFor(() => expect(screen.getByTestId("fil-carte-28")).toHaveAttribute("data-role", "ancre"));
    expect(screen.getByRole("combobox", { name: "Changer de match" })).toHaveValue("28");
    // Entre-deux : on y voit son résultat et le match suivant à jouer.
    expect(screen.getByTestId("dernier-resultat-28")).toBeInTheDocument();
    expect(screen.getByTestId("prochain-match-29")).toBeInTheDocument();
  });

  it("« Changer de match » vers un 3v3 passe sur la petite glace", async () => {
    renderEcran(agenda2027());
    await screen.findByTestId("prochain-match-29");

    fireEvent.change(screen.getByRole("combobox", { name: "Changer de match" }), { target: { value: "120" } });

    await waitFor(() => expect(screen.getByTestId("fil-carte-120")).toHaveAttribute("data-role", "ancre"));
    expect(within(screen.getByTestId("fil-de-glace")).queryByTestId("fil-carte-29")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("fil-de-glace")).queryByTestId("fil-surfacage")).not.toBeInTheDocument();
  });

  it("le sélecteur affiche N°, jour, heure, poule et équipes", async () => {
    renderEcran(agenda2027());
    await screen.findByTestId("prochain-match-29");

    expect(screen.getByRole("option", { name: "N°31 · J1 11:45 · Poule B · Meudon – 1er Poule A" })).toBeInTheDocument();
  });

  it("fil : boutons « Appeler » sur les matchs à venir seulement, jamais pour une place non résolue", async () => {
    renderEcran(agenda2027());
    await screen.findByTestId("prochain-match-29");
    const fil = within(screen.getByTestId("fil-de-glace"));

    await waitFor(() => expect(fil.getByTestId("fil-carte-30").querySelectorAll("[data-testid^='appel-equipe-30-']")).toHaveLength(2));
    expect(fil.getByTestId("fil-carte-28").querySelector("[data-testid^='appel-equipe']")).toBeNull();
    await waitFor(() => expect(fil.getByTestId("fil-carte-29").querySelectorAll("[data-testid^='appel-equipe-29-']")).toHaveLength(2));
  });

  it("une place non résolue est affichée en italique dans le fil", async () => {
    renderEcran(agenda2027({ 29: { etat: "EN_COURS" } }));
    const carte = await screen.findByTestId("fil-carte-31");

    expect(within(carte).getByText("1er Poule A")).toHaveClass("italic");
    expect(within(carte).getByText("Meudon")).not.toHaveClass("italic");
  });

  it("Ouvrir le match : annonce le N°29 et passe en direct", async () => {
    mocked(tdm.annoncerMatch).mockImplementation(async () => {
      etats[29] = "ANNONCE";
      return live(29, "ANNONCE").matchLive;
    });
    renderEcran(agenda2027());

    fireEvent.click(await screen.findByRole("button", { name: "Ouvrir le match" }));

    await waitFor(() => expect(tdm.annoncerMatch).toHaveBeenCalledWith(29, "tok"));
    await waitFor(() => expect(ecran()).toHaveAttribute("data-mode", "en-direct"));
    expect(screen.getByRole("button", { name: "Démarrer" })).toBeInTheDocument();
  });

  it("match hérité (sans ligne live, ETAT x) : acquis d'après l'agenda", async () => {
    // Le back renvoie PLANIFIE par défaut pour /live ; l'agenda dit acquis.
    renderEcran(agenda2027());
    await screen.findByTestId("prochain-match-29");
    fireEvent.change(screen.getByRole("combobox", { name: "Changer de match" }), { target: { value: "28" } });

    await waitFor(() => expect(screen.getByTestId("dernier-resultat-28")).toBeInTheDocument());
    expect(ecran()).toHaveAttribute("data-mode", "entre-deux");
  });

  it("tout est joué sur la glace : message explicite, sans prochain match", async () => {
    const tout = agenda2027().map((i) =>
      i.type === "match" ? { ...i, etat: "VALIDE", resultatAcquis: true, score1: 1, score2: 0 } : i,
    );
    renderEcran(tout);

    expect(await screen.findByText("Tous les matchs de cette glace sont joués.")).toBeInTheDocument();
    expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("Plus aucun match à venir");
    // Le dernier match de la grande glace (N°40, J2) reste consultable.
    expect(screen.getByTestId("dernier-resultat-40")).toHaveTextContent("1 – 0");
    expect(screen.queryByText("Aucun match dans l'agenda.")).not.toBeInTheDocument();
  });

  it("agenda vide : message", async () => {
    renderEcran([]);
    expect(await screen.findByText("Aucun match dans l'agenda.")).toBeInTheDocument();
  });

  it("agenda en erreur : message", async () => {
    mocked(agendaApi.fetchAgendaGlace).mockRejectedValue(new Error("500"));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <EcranOperateur token="tok" />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Agenda de la glace indisponible.")).toBeInTheDocument();
  });

  it("thème : bascule clair/sombre sur l'écran uniquement", async () => {
    renderEcran(agenda2027());
    await screen.findByTestId("fil-de-glace");
    const avant = ecran().getAttribute("data-theme");

    fireEvent.click(screen.getByRole("button", { name: /Passer au thème/ }));

    expect(ecran().getAttribute("data-theme")).not.toBe(avant);
    expect(["clair", "sombre"]).toContain(ecran().getAttribute("data-theme"));
    expect(document.body.getAttribute("data-theme")).toBeNull();
  });

  // docs/specs/tdm-navigation-acces-operateur.md §2.4 — lien profond (matchInitial).
  describe("matchInitial (lien ?match=)", () => {
    it("ouvre le match demandé plutôt que le match en cours", async () => {
      etats[29] = "EN_COURS";
      renderEcran(agenda2027({ 29: { etat: "EN_COURS" } }), 31);

      await waitFor(() => expect(screen.getByTestId("fil-carte-31")).toHaveAttribute("data-role", "ancre"));
      expect(screen.getByRole("combobox", { name: "Changer de match" })).toHaveValue("31");
      expect(ecran()).toHaveAttribute("data-mode", "entre-deux");
      expect(screen.getByTestId("prochain-match-31")).toBeInTheDocument();
    });

    it("match en cours demandé : mode « En direct »", async () => {
      etats[30] = "EN_COURS";
      renderEcran(agenda2027({ 30: { etat: "EN_COURS" } }), 30);

      await waitFor(() => expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("N°30"));
    });

    it.each([
      [999, "inconnu"],
      [1029, "ligne de surfaçage"],
    ])("numéro %s (%s) : ouverture automatique sur le prochain non acquis", async (n) => {
      renderEcran(agenda2027(), n);

      await waitFor(() => expect(screen.getByTestId("fil-carte-29")).toHaveAttribute("data-role", "ancre"));
      expect(screen.getByRole("combobox", { name: "Changer de match" })).toHaveValue("29");
    });

    it("null : ouverture automatique (comportement par défaut)", async () => {
      renderEcran(agenda2027(), null);
      await waitFor(() => expect(screen.getByTestId("fil-carte-29")).toHaveAttribute("data-role", "ancre"));
    });

    it("match 3v3 demandé : fil de la petite glace", async () => {
      renderEcran(agenda2027(), 120);

      await waitFor(() => expect(screen.getByTestId("fil-carte-120")).toHaveAttribute("data-role", "ancre"));
      expect(screen.queryByTestId("fil-carte-29")).not.toBeInTheDocument();
      expect(screen.queryByTestId("fil-surfacage")).not.toBeInTheDocument();
    });

    it("match déjà acquis demandé : entre-deux sur ce match, sans bascule", async () => {
      renderEcran(agenda2027(), 28);

      await waitFor(() => expect(screen.getByTestId("fil-carte-28")).toHaveAttribute("data-role", "ancre"));
      expect(screen.getByRole("combobox", { name: "Changer de match" })).toHaveValue("28");
      expect(screen.getByTestId("dernier-resultat-28")).toBeInTheDocument();
    });

    it("la bascule après résultat reste active sur un match ouvert par lien", async () => {
      etats[30] = "EN_PAUSE";
      const qc = renderEcran(agenda2027({ 30: { etat: "EN_PAUSE" } }), 30);
      await waitFor(() => expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("N°30"));

      etats[30] = "VALIDE";
      simulerMatchLive(qc, 30, "VALIDE");

      await waitFor(() => expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("N°31 à 11:45"));
    });

    it("« Changer de match » reste possible après un lien", async () => {
      renderEcran(agenda2027(), 31);
      await waitFor(() => expect(screen.getByTestId("fil-carte-31")).toHaveAttribute("data-role", "ancre"));

      fireEvent.change(screen.getByRole("combobox", { name: "Changer de match" }), { target: { value: "30" } });

      await waitFor(() => expect(screen.getByTestId("fil-carte-30")).toHaveAttribute("data-role", "ancre"));
    });
  });
});
