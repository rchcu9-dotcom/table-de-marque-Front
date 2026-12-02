import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import PlanningSimulationPage from "../PlanningSimulationPage";
import type { SimulationResult } from "../../api/planning";

const mockUseInscriptionSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => mockUseInscriptionSession(),
}));

vi.mock("../../api/planning", () => ({
  simulerPlanning: vi.fn(),
  confirmerPlanning: vi.fn(),
  ajusterSimulation: vi.fn(),
  ajusterActiviteSimulation: vi.fn(),
  annulerAjustementSimulation: vi.fn(),
  exporterSimulation: vi.fn(),
  // Feature 5 : le panneau ouvert par « Corriger » charge les suggestions.
  fetchSuggestionsCorrection: vi.fn(() => Promise.resolve([])),
  replacerActivitesEquipe: vi.fn(),
}));

import * as api from "../../api/planning";
import { NetworkError, ServerError, TimeoutError } from "../../api/errors";

const SIMULATION_MOCK: SimulationResult = {
  id: "sim-1",
  editionId: 1,
  generatedAt: "2026-09-05T10:00:00.000Z",
  score: { penalty: 0, slack: 10 },
  violations: [],
  equipes: [
    { ref: "real:1", nom: "Les Aigles", fictive: false, equipeId: 1 },
    { ref: "real:2", nom: "Les Loups", fictive: false, equipeId: 2 },
  ],
  matches: [
    {
      numMatch: 1,
      jour: 1,
      matchCase: 1,
      equipe1Ref: "real:1",
      equipe1Nom: "Les Aigles",
      equipe2Ref: "real:2",
      equipe2Nom: "Les Loups",
      dateHeure: "2026-05-23T09:00:00.000Z",
      dureeMin: 27,
      is3v3: false,
      poule: "A",
      phase: "BRASSAGE",
    },
  ],
  activites: [],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PlanningSimulationPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("PlanningSimulationPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("affiche un spinner pendant le chargement de la session", () => {
    mockUseInscriptionSession.mockReturnValue({
      role: null,
      token: null,
      edition: null,
      isLoading: true,
    });
    const { container } = renderPage();
    expect(container.querySelector(".animate-spin")).toBeTruthy();
  });

  it("réserve l'accès à l'organisateur", () => {
    mockUseInscriptionSession.mockReturnValue({
      role: "TABLE_DE_MARQUE",
      token: "test-token",
      edition: { id: 1 },
      isLoading: false,
    });
    renderPage();
    expect(screen.getByText("Réservé à l'organisateur.")).toBeInTheDocument();
  });

  it("affiche un message d'invite tant qu'aucune simulation n'a été générée", () => {
    mockUseInscriptionSession.mockReturnValue({
      role: "ORGANISATEUR",
      token: "test-token",
      edition: { id: 1 },
      isLoading: false,
    });
    renderPage();
    expect(
      screen.getByText(/Aucune simulation générée/),
    ).toBeInTheDocument();
  });

  it("affiche le fil d'ariane Accueil > Admin > Simulation de planning pour un organisateur", () => {
    mockUseInscriptionSession.mockReturnValue({
      role: "ORGANISATEUR",
      token: "test-token",
      edition: { id: 1 },
      isLoading: false,
    });
    renderPage();

    expect(screen.getByText("Accueil")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Simulation de planning")).toBeInTheDocument();
  });

  it("lance une simulation et affiche le Gantt, le score et les violations", async () => {
    mockUseInscriptionSession.mockReturnValue({
      role: "ORGANISATEUR",
      token: "test-token",
      edition: { id: 1 },
      isLoading: false,
    });
    (api.simulerPlanning as ReturnType<typeof vi.fn>).mockResolvedValue(SIMULATION_MOCK);
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Simuler" }));

    await waitFor(() => expect(api.simulerPlanning).toHaveBeenCalledWith(1, undefined, "test-token"));
    expect(await screen.findByText("Les Aigles")).toBeInTheDocument();
    expect(screen.getByText("Aucune violation de contrainte.")).toBeInTheDocument();
  });

  it("confirme le planning et affiche le récapitulatif de confirmation", async () => {
    mockUseInscriptionSession.mockReturnValue({
      role: "ORGANISATEUR",
      token: "test-token",
      edition: { id: 1 },
      isLoading: false,
    });
    (api.simulerPlanning as ReturnType<typeof vi.fn>).mockResolvedValue(SIMULATION_MOCK);
    (api.confirmerPlanning as ReturnType<typeof vi.fn>).mockResolvedValue({
      nbMatchsCrees: 2,
      nbActivitesCrees: 4,
    });
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
    await screen.findByText("Les Aigles");

    fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));

    await waitFor(() =>
      expect(api.confirmerPlanning).toHaveBeenCalledWith(1, false, "test-token"),
    );
    expect(
      await screen.findByText(/Planning confirmé : 2 match\(s\), 4 activité\(s\) créée\(s\)\./),
    ).toBeInTheDocument();
  });

  describe("état de l'appel de simulation (jamais d'écran vide)", () => {
    beforeEach(() => {
      mockUseInscriptionSession.mockReturnValue({
        role: "ORGANISATEUR",
        token: "test-token",
        edition: { id: 1 },
        isLoading: false,
      });
    });

    it("affiche un indicateur de chargement pendant la simulation", async () => {
      (api.simulerPlanning as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(() => {}));
      renderPage();

      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));

      expect(await screen.findByRole("status")).toHaveTextContent(
        "Simulation du planning en cours…",
      );
      expect(screen.queryByText(/Aucune simulation générée/)).toBeNull();
    });

    it.each([
      [400, "Graphe de compétition invalide pour la génération :\nPhase \"Poule\" : 4 tours", /formule ou les paramètres sont incohérents/],
      [401, "Token invalide ou expiré", /session a expiré/],
      [403, "Vous n'avez pas les droits nécessaires pour effectuer cette action", /rôle ORGANISATEUR/],
      [500, "Internal server error", /Erreur interne du serveur/],
    ])(
      "affiche le code HTTP %i, le message du back et un conseil",
      async (status, message, conseil) => {
        (api.simulerPlanning as ReturnType<typeof vi.fn>).mockRejectedValue(
          new ServerError(status, message),
        );
        renderPage();

        fireEvent.click(screen.getByRole("button", { name: "Simuler" }));

        const alerte = await screen.findByTestId("simulation-erreur");
        expect(alerte).toHaveAttribute("role", "alert");
        expect(alerte).toHaveTextContent(`Échec de la simulation (HTTP ${status})`);
        expect(alerte).toHaveTextContent(message.split("\n")[0]);
        expect(alerte).toHaveTextContent(conseil);
        expect(screen.queryByText(/Aucune simulation générée/)).toBeNull();
      },
    );

    it("affiche « délai dépassé » quand le back ne répond pas à temps", async () => {
      (api.simulerPlanning as ReturnType<typeof vi.fn>).mockRejectedValue(new TimeoutError());
      renderPage();
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      expect(await screen.findByTestId("simulation-erreur")).toHaveTextContent(
        /délai dépassé.*n’a pas répondu en 30 s/,
      );
    });

    it("affiche « serveur injoignable » quand le back est arrêté", async () => {
      (api.simulerPlanning as ReturnType<typeof vi.fn>).mockRejectedValue(
        new NetworkError("Failed to fetch"),
      );
      renderPage();
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      expect(await screen.findByTestId("simulation-erreur")).toHaveTextContent(
        /serveur injoignable.*Failed to fetch/,
      );
    });

    it("garde la simulation précédente affichée et le signale si une relance échoue", async () => {
      (api.simulerPlanning as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce(SIMULATION_MOCK)
        .mockRejectedValueOnce(new ServerError(500, "boom"));
      renderPage();

      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      await screen.findByText("Les Aigles");
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));

      const alerte = await screen.findByTestId("simulation-erreur");
      expect(alerte).toHaveTextContent("simulation précédente");
      expect(screen.getByText("Les Aigles")).toBeInTheDocument();
    });

    it("efface l'erreur quand une nouvelle simulation réussit", async () => {
      (api.simulerPlanning as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(new ServerError(500, "boom"))
        .mockResolvedValueOnce(SIMULATION_MOCK);
      renderPage();

      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      await screen.findByTestId("simulation-erreur");
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));

      await screen.findByText("Les Aigles");
      expect(screen.queryByTestId("simulation-erreur")).toBeNull();
    });

    it("signale qu'un nb d'équipes cible n'a pas été appliqué par le format", async () => {
      (api.simulerPlanning as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...SIMULATION_MOCK,
        mode: {
          ...SIMULATION_MOCK.mode,
          nbEquipesCibleIgnore: { demande: 40, nbPlacesFormat: 12 },
        },
      });
      renderPage();

      fireEvent.change(screen.getByLabelText(/Nb équipes cible/), { target: { value: "40" } });
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));

      await waitFor(() => expect(api.simulerPlanning).toHaveBeenCalledWith(1, 40, "test-token"));
      expect(await screen.findByTestId("nb-equipes-cible-ignore")).toHaveTextContent(
        "Nb équipes cible (40) non appliqué : le format de compétition fixe l'effectif à 12 équipes",
      );
    });

    it("n'appelle pas le back si le nb d'équipes cible est invalide", () => {
      renderPage();
      fireEvent.change(screen.getByLabelText(/Nb équipes cible/), { target: { value: "-2" } });
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      expect(api.simulerPlanning).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toHaveTextContent("entier supérieur à 0");
    });
  });

  describe("sélection d'une violation (spec planning-violations-3, S9)", () => {
    const MESSAGE = "Les Aigles — J1 : match n°1 chevauche Repas de 10 min";
    const AVEC_VIOLATION: SimulationResult = {
      ...SIMULATION_MOCK,
      activites: [
        {
          creneauId: 7,
          activiteId: 10,
          activiteLabel: "Repas",
          equipeRef: "real:1",
          equipeNom: "Les Aigles",
          debut: "2026-05-23T09:17:00.000Z",
          fin: "2026-05-23T09:57:00.000Z",
        },
      ],
      violations: [MESSAGE],
      violationsDetail: [
        {
          id: "CHEVAUCHEMENT:real:1:m:1+a:7:real:1",
          type: "CHEVAUCHEMENT",
          gravite: "bloquante",
          jour: 1,
          equipe: { ref: "real:1", nom: "Les Aigles" },
          elements: [
            {
              kind: "match",
              numMatch: 1,
              debut: "2026-05-23T09:00:00.000Z",
              fin: "2026-05-23T09:27:00.000Z",
              patinoire: null,
            },
            {
              kind: "activite",
              activiteId: 10,
              label: "Repas",
              creneauId: 7,
              equipeRef: "real:1",
              debut: "2026-05-23T09:17:00.000Z",
              fin: "2026-05-23T09:57:00.000Z",
            },
          ],
          exigeMin: null,
          constateMin: 10,
          manqueMin: 10,
          message: MESSAGE,
        },
      ],
    };
    const surlignees = (container: HTMLElement) =>
      Array.from(container.querySelectorAll("rect[data-surbrillance='true']")).map((r) =>
        r.getAttribute("data-cle"),
      );

    beforeEach(() => {
      mockUseInscriptionSession.mockReturnValue({
        role: "ORGANISATEUR",
        token: "test-token",
        edition: { id: 1 },
        isLoading: false,
      });
    });

    async function simulerAvec(...resultats: SimulationResult[]) {
      const simuler = api.simulerPlanning as ReturnType<typeof vi.fn>;
      for (const r of resultats) simuler.mockResolvedValueOnce(r);
      const rendu = renderPage();
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      await screen.findByRole("button", { name: MESSAGE });
      return rendu;
    }

    it("clic : bandeau et Gantt partagent la sélection ; second clic désélectionne", async () => {
      const { container } = await simulerAvec(AVEC_VIOLATION);
      const ligne = screen.getByRole("button", { name: MESSAGE });

      fireEvent.click(ligne);
      expect(ligne).toHaveAttribute("aria-pressed", "true");
      expect(surlignees(container).sort()).toEqual(["a:7:real:1", "m:1", "m:1"]);

      fireEvent.click(ligne);
      expect(ligne).toHaveAttribute("aria-pressed", "false");
      expect(surlignees(container)).toEqual([]);
    });

    it("Échap annule la sélection", async () => {
      const { container } = await simulerAvec(AVEC_VIOLATION);
      const ligne = screen.getByRole("button", { name: MESSAGE });
      fireEvent.click(ligne);
      expect(surlignees(container)).toHaveLength(3);

      fireEvent.keyDown(document, { key: "Escape" });
      expect(ligne).toHaveAttribute("aria-pressed", "false");
      expect(surlignees(container)).toEqual([]);
    });

    it("une autre touche ne change rien", async () => {
      const { container } = await simulerAvec(AVEC_VIOLATION);
      fireEvent.click(screen.getByRole("button", { name: MESSAGE }));
      fireEvent.keyDown(document, { key: "Enter" });
      expect(surlignees(container)).toHaveLength(3);
    });

    it("une simulation relancée sans cette violation annule la sélection", async () => {
      const { container } = await simulerAvec(AVEC_VIOLATION, SIMULATION_MOCK);
      fireEvent.click(screen.getByRole("button", { name: MESSAGE }));
      expect(surlignees(container)).toHaveLength(3);

      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      expect(await screen.findByText("Aucune violation de contrainte.")).toBeInTheDocument();
      expect(surlignees(container)).toEqual([]);
      expect(container.querySelectorAll("rect[opacity='0.3']")).toHaveLength(0);
    });

    it("back sans violationsDetail : bandeau texte, aucun bouton de violation", async () => {
      (api.simulerPlanning as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...AVEC_VIOLATION,
        violationsDetail: undefined,
      });
      renderPage();
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      expect(await screen.findByText("1 violation(s)")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: MESSAGE })).not.toBeInTheDocument();
    });
  });

  describe("ajustement depuis l'écran (spec planning-violations-4, J12)", () => {
    // Heures construites en local : le panneau raisonne dans le fuseau du navigateur.
    const local = (h: number, m: number) => new Date(2026, 4, 23, h, m).toISOString();
    const MSG_DELAI = "Les Aigles — J1 : Repas (11:15–11:47) puis match n°1 contre Les Loups (12:00) : 13 min d'écart, 45 min exigées (il manque 32 min)";
    const MSG_HORS = "Match n°1 (jour 1) hors horaires : fin 12:27 après la fin de la journée";
    const REPAS = {
      creneauId: 3,
      activiteId: 10,
      activiteLabel: "Repas",
      equipeRef: "real:1",
      equipeNom: "Les Aigles",
      debut: local(11, 15),
      fin: local(11, 47),
    };
    const violationDelai = {
      id: "DELAI:real:1:a:3:real:1+m:1",
      type: "DELAI" as const,
      gravite: "avertissement" as const,
      jour: 1,
      equipe: { ref: "real:1", nom: "Les Aigles" },
      elements: [
        { kind: "activite" as const, activiteId: 10, label: "Repas", creneauId: 3, equipeRef: "real:1", debut: local(11, 15), fin: local(11, 47) },
        { kind: "match" as const, numMatch: 1, debut: local(12, 0), fin: local(12, 27), patinoire: null },
      ],
      exigeMin: 45,
      constateMin: 13,
      manqueMin: 32,
      message: MSG_DELAI,
    };
    const violationHors = {
      ...violationDelai,
      id: "HORS_HORAIRES:-:m:1:fin",
      type: "HORS_HORAIRES" as const,
      equipe: null,
      elements: [violationDelai.elements[1]],
      exigeMin: null,
      constateMin: null,
      manqueMin: 27,
      message: MSG_HORS,
    };
    const AVANT: SimulationResult = {
      ...SIMULATION_MOCK,
      matches: [{ ...SIMULATION_MOCK.matches[0], dateHeure: local(12, 0) }],
      activites: [REPAS],
      violations: [MSG_DELAI, MSG_HORS],
      violationsDetail: [violationDelai, violationHors],
    };
    const APRES: SimulationResult = {
      ...AVANT,
      activites: [{ ...REPAS, debut: local(10, 40), fin: local(11, 12) }],
      violations: [MSG_HORS],
      violationsDetail: [violationHors],
    };

    beforeEach(() => {
      mockUseInscriptionSession.mockReturnValue({
        role: "ORGANISATEUR",
        token: "test-token",
        edition: { id: 1 },
        isLoading: false,
      });
    });

    async function simuler(...resultats: SimulationResult[]) {
      for (const r of resultats) (api.simulerPlanning as ReturnType<typeof vi.fn>).mockResolvedValueOnce(r);
      const rendu = renderPage();
      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
      await screen.findByRole("button", { name: MSG_DELAI });
      return rendu;
    }
    const panneau = () => screen.queryByRole("dialog", { name: /^Ajuster / });
    const annulerBouton = () => screen.queryByRole("button", { name: "Annuler le dernier ajustement" });

    it("violation → Corriger → décaler de 35 min → Appliquer → compteur → Annuler le dernier ajustement", async () => {
      (api.ajusterActiviteSimulation as ReturnType<typeof vi.fn>).mockResolvedValue(APRES);
      (api.annulerAjustementSimulation as ReturnType<typeof vi.fn>).mockResolvedValue(AVANT);
      await simuler(AVANT);

      fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_DELAI}` }));

      // « Corriger » sélectionne la violation et ouvre le panneau sur le repas (J8).
      expect(screen.getByRole("button", { name: MSG_DELAI })).toHaveAttribute("aria-pressed", "true");
      expect(panneau()).toHaveAccessibleName("Ajuster Repas — Les Aigles");
      expect(screen.getByLabelText("Élément à déplacer")).toBeInTheDocument();
      expect(annulerBouton()).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Avancer de 15 min" }));
      fireEvent.click(screen.getByRole("button", { name: "Avancer de 15 min" }));
      fireEvent.click(screen.getByRole("button", { name: "Avancer de 5 min" }));
      fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));

      expect(await screen.findByTestId("evolution-violations")).toHaveTextContent(
        "Violations : 2 → 1 (−1) — Délais insuffisants : 1 → 0",
      );
      expect(screen.getByTestId("evolution-violations")).toHaveAttribute("role", "status");
      expect(api.ajusterActiviteSimulation).toHaveBeenCalledWith(1, "sim-1", 3, "real:1", { debut: local(10, 40) }, "test-token");
      expect(screen.queryByRole("button", { name: MSG_DELAI })).not.toBeInTheDocument();
      // Le panneau reste ouvert, réinitialisé sur la nouvelle heure.
      expect((screen.getByLabelText("Heure de début") as HTMLInputElement).value).toBe("10:40");

      fireEvent.click(annulerBouton()!);

      expect(await screen.findByRole("button", { name: MSG_DELAI })).toBeInTheDocument();
      expect(api.annulerAjustementSimulation).toHaveBeenCalledWith(1, "sim-1", "test-token");
      expect(screen.getByTestId("evolution-violations")).toHaveTextContent(
        "Ajustement annulé. Violations : 1 → 2 (+1)",
      );
      await waitFor(() => expect(annulerBouton()).not.toBeInTheDocument());
    });

    it("clic sur une barre du Gantt : panneau sur ce match, ajustement via la route des matchs", async () => {
      (api.ajusterSimulation as ReturnType<typeof vi.fn>).mockResolvedValue(AVANT);
      await simuler(AVANT);

      fireEvent.click(screen.getAllByRole("button", { name: "Ajuster Match n°1 — Les Aigles / Les Loups" })[0]);

      expect(panneau()).toHaveAccessibleName("Ajuster Match n°1 — Les Aigles / Les Loups");
      expect(screen.queryByLabelText("Élément à déplacer")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Avancer de 15 min" }));
      fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));

      await waitFor(() =>
        expect(api.ajusterSimulation).toHaveBeenCalledWith(1, "sim-1", 1, { dateHeure: local(11, 45) }, "test-token"),
      );
      expect(await screen.findByTestId("evolution-violations")).toHaveTextContent("Violations : 2 → 2 (±0)");
    });

    it("404 : invite à relancer la simulation, la simulation affichée reste la même", async () => {
      (api.ajusterActiviteSimulation as ReturnType<typeof vi.fn>).mockRejectedValue(new ServerError(404, "introuvable"));
      await simuler(AVANT);
      fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_DELAI}` }));
      fireEvent.click(screen.getByRole("button", { name: "Avancer de 5 min" }));
      fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));

      expect(await screen.findByTestId("ajustement-erreur")).toHaveTextContent("relancez la simulation");
      expect(screen.getByRole("button", { name: MSG_DELAI })).toBeInTheDocument();
      expect(annulerBouton()).not.toBeInTheDocument();
    });

    it("Échap dans le panneau le ferme sans annuler la sélection ; Fermer aussi", async () => {
      await simuler(AVANT);
      fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_DELAI}` }));

      fireEvent.keyDown(screen.getByLabelText("Heure de début"), { key: "Escape" });

      expect(panneau()).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: MSG_DELAI })).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_DELAI}` }));
      fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
      expect(panneau()).not.toBeInTheDocument();
    });

    it("sélecteur : choisir le match à la place du repas", async () => {
      await simuler(AVANT);
      fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_DELAI}` }));

      fireEvent.change(screen.getByLabelText("Élément à déplacer"), { target: { value: "m:1" } });

      expect(panneau()).toHaveAccessibleName("Ajuster Match n°1 — Les Aigles / Les Loups");
      expect((screen.getByLabelText("Heure de début") as HTMLInputElement).value).toBe("12:00");
    });

    it("une nouvelle simulation masque le compteur, le bouton d'annulation et le panneau dont la cible a disparu", async () => {
      (api.ajusterActiviteSimulation as ReturnType<typeof vi.fn>).mockResolvedValue(APRES);
      const NOUVELLE: SimulationResult = { ...AVANT, id: "sim-2", activites: [] , violations: [MSG_HORS], violationsDetail: [violationHors] };
      await simuler(AVANT, NOUVELLE);
      fireEvent.click(screen.getByRole("button", { name: `Corriger : ${MSG_DELAI}` }));
      fireEvent.click(screen.getByRole("button", { name: "Avancer de 5 min" }));
      fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));
      await screen.findByTestId("evolution-violations");
      expect(annulerBouton()).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Simuler" }));

      await waitFor(() => expect(screen.queryByTestId("evolution-violations")).not.toBeInTheDocument());
      expect(annulerBouton()).not.toBeInTheDocument();
      expect(panneau()).not.toBeInTheDocument();
    });
  });

  it("exporte la simulation affichée et déclenche le téléchargement du fichier HTML", async () => {
    mockUseInscriptionSession.mockReturnValue({
      role: "ORGANISATEUR",
      token: "test-token",
      edition: { id: 1 },
      isLoading: false,
    });
    (api.simulerPlanning as ReturnType<typeof vi.fn>).mockResolvedValue(SIMULATION_MOCK);
    (api.exporterSimulation as ReturnType<typeof vi.fn>).mockResolvedValue("<html></html>");

    const createObjectURL = vi.fn().mockReturnValue("blob:test");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.fn();
    const realCreateElement = document.createElement.bind(document);
    const createElementSpy = vi
      .spyOn(document, "createElement")
      .mockImplementation((tag: string) => {
        const el = realCreateElement(tag);
        if (tag === "a") el.click = clickSpy;
        return el;
      });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Simuler" }));
    await screen.findByText("Les Aigles");

    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));

    await waitFor(() =>
      expect(api.exporterSimulation).toHaveBeenCalledWith(1, "sim-1", "test-token"),
    );
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    expect(clickSpy).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");

    createElementSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
