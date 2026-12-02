import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import FormatCompetitionBuilderPage from "../FormatCompetitionBuilderPage";
import type { FormatGraphe } from "../../api/formatGraphe";
import type { EditionJour } from "../../api/parametresSportifs";
import { ServerError } from "../../api/errors";
import { MESSAGE_FORMULE_FIGEE } from "../../utils/editionRegles";

/**
 * Constructeur × panneau « Jours des phases » (spec planning-phase-sur-plusieurs-
 * jours, P11) : jours de l'édition, 3 mutations, verrou 409, lecture seule.
 */

const mockUseInscriptionSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({
  EDITION_QUERY_KEY: ["inscription", "edition-courante"],
  useInscriptionSession: () => mockUseInscriptionSession(),
}));

vi.mock("../../hooks/useEditionEnPreparation", () => ({
  EDITION_EN_PREPARATION_QUERY_KEY: ["inscription", "edition-en-preparation"],
  useEditionEnPreparation: () => ({ data: null }),
}));

vi.mock("../../api/formatGraphe", () => ({
  fetchFormatGraphe: vi.fn(),
  fetchEquipesCandidates: vi.fn().mockResolvedValue([]),
  associerPhaseJour: vi.fn(),
  dissocierPhaseJour: vi.fn(),
  modifierToursPhaseJour: vi.fn(),
}));

vi.mock("../../api/parametresSportifs", () => ({
  fetchEditionJours: vi.fn(),
}));

import * as api from "../../api/formatGraphe";
import * as apiParametres from "../../api/parametresSportifs";

const JOURS: EditionJour[] = [
  { id: 11, editionId: 1, numeroJour: 1, date: "2027-05-29", heureDebut: "", heureFin: "", typeJournee: "5V5" },
  { id: 12, editionId: 1, numeroJour: 2, date: "2027-05-30", heureDebut: "", heureFin: "", typeJournee: "5V5" },
];

const places = (groupeId: number, n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: groupeId * 10 + i,
    groupeId,
    position: i + 1,
    origine: "ALIAS" as const,
    aliasLabel: `Équipe ${i + 1}`,
    lienEntrantId: null,
  }));

const GRAPHE: FormatGraphe = {
  editionId: 1,
  phases: [{ id: 5, editionId: 1, nom: "Brassage", ordre: 1, joursIds: [11], jours: [{ editionJourId: 11, nbTours: null }] }],
  groupes: [{ id: 12, phaseId: 5, nom: "Poule A", ordre: 1, places: places(12, 6), liens: [] }],
  liens: [],
  modifieManuellement: false,
  genereDepuisPreset: null,
};

let qc: QueryClient;

function renderPage(path = "/admin/format-competition") {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  vi.spyOn(qc, "invalidateQueries");
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={qc}>
        <FormatCompetitionBuilderPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const session = (etape: string) =>
  mockUseInscriptionSession.mockReturnValue({
    role: "ORGANISATEUR",
    token: "tok",
    edition: { id: 1, etape },
    isLoading: false,
  });

const panneau = () => screen.findByRole("region", { name: "Jours de la phase Brassage" });

describe("FormatCompetitionBuilderPage — jours des phases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.fetchFormatGraphe).mockResolvedValue(GRAPHE);
    vi.mocked(apiParametres.fetchEditionJours).mockResolvedValue(JOURS);
  });

  it("affiche le panneau avec les jours de l'édition, hors du canevas gelable", async () => {
    session("CLOTUREE");
    renderPage();
    const section = await panneau();
    await within(section).findByRole("checkbox", { name: "J2 — dim. 30/05" });
    expect(within(section).getByRole("checkbox", { name: "J1 — sam. 29/05" })).toBeChecked();
    expect(within(section).getByText("Poule A : 6 équipes → 5 tours")).toBeInTheDocument();
    expect(apiParametres.fetchEditionJours).toHaveBeenCalledWith(1, "tok");
    expect(section.closest("[aria-disabled]")).toBeNull();
  });

  it("cocher J2 associe le jour ; décocher J1 le dissocie", async () => {
    vi.mocked(api.associerPhaseJour).mockResolvedValue(undefined);
    vi.mocked(api.dissocierPhaseJour).mockResolvedValue(undefined);
    session("CLOTUREE");
    renderPage();
    const section = await panneau();
    fireEvent.click(await within(section).findByRole("checkbox", { name: "J2 — dim. 30/05" }));
    await waitFor(() => expect(api.associerPhaseJour).toHaveBeenCalledWith(1, 5, 12, "tok", undefined));
    fireEvent.click(within(section).getByRole("checkbox", { name: "J1 — sam. 29/05" }));
    await waitFor(() => expect(api.dissocierPhaseJour).toHaveBeenCalledWith(1, 5, 11, "tok"));
  });

  it("saisir des tours appelle le PATCH puis recharge le graphe", async () => {
    vi.mocked(api.modifierToursPhaseJour).mockResolvedValue(undefined);
    session("CLOTUREE");
    renderPage();
    const champ = await within(await panneau()).findByRole("spinbutton", { name: "Tours le J1" });
    fireEvent.change(champ, { target: { value: "5" } });
    fireEvent.blur(champ);
    await waitFor(() => expect(api.modifierToursPhaseJour).toHaveBeenCalledWith(1, 5, 11, 5, "tok"));
    await waitFor(() => expect(qc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["format-graphe", 1] }));
  });

  it("409 sur le PATCH (formule figée entre-temps) : message du back affiché", async () => {
    vi.mocked(api.modifierToursPhaseJour).mockRejectedValue(new ServerError(409, MESSAGE_FORMULE_FIGEE));
    session("CLOTUREE");
    renderPage();
    const champ = await within(await panneau()).findByRole("spinbutton", { name: "Tours le J1" });
    fireEvent.change(champ, { target: { value: "4" } });
    fireEvent.blur(champ);
    expect(await screen.findByRole("alert")).toHaveTextContent(MESSAGE_FORMULE_FIGEE);
  });

  it("TOURNOI_DEMARRE : cases et champs désactivés", async () => {
    session("TOURNOI_DEMARRE");
    renderPage();
    const section = await panneau();
    await within(section).findByRole("checkbox", { name: "J2 — dim. 30/05" });
    for (const c of within(section).getAllByRole("checkbox")) expect(c).toBeDisabled();
    expect(within(section).getByRole("spinbutton", { name: "Tours le J1" })).toBeDisabled();
  });
});
