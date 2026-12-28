import "@testing-library/jest-dom/vitest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ChallengeAttempt, ChallengeVitesseFinalesResponse, VitesseFinalesPlayer } from "../../api/challenge";
import ChallengePage from "../ChallengePage";
import ChallengeFinaleCombiPage from "../ChallengeFinaleCombiPage";

// docs/specs/challenge-saisie-j2-finales-vitesse-joueurs.md — pages publiques (spec §3, Arch A6).
let finales: ChallengeVitesseFinalesResponse;
let jour1: ChallengeAttempt[] = [];
vi.mock("../../hooks/useChallengeVitesseFinales", () => ({ useChallengeVitesseFinales: () => ({ data: finales }) }));
vi.mock("../../hooks/useChallengeAll", () => ({
  useChallengeAll: () => ({ data: { jour1, jour3: [], autres: [] }, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeJ1Momentum", () => ({ useChallengeJ1Momentum: () => ({ data: [] }) }));
vi.mock("../../hooks/useChallengeMitraillette", () => ({ useChallengeMitraillette: () => ({ data: undefined }) }));
vi.mock("../../hooks/useChallengeGardienFinales", () => ({ useChallengeGardienFinales: () => ({ data: undefined }) }));
vi.mock("../../hooks/useTeams", () => ({ useTeams: () => ({ data: [] }) }));
vi.mock("../../hooks/useStructureTournoi", async () => {
  const { useStructureTournoi2026 } = await import("../../utils/__tests__/structure2026.fixture");
  return { useStructureTournoi: useStructureTournoi2026 };
});
vi.mock("../../hooks/useCreneauxActivitePublics", async () => {
  const { useAucunCreneauPublic } = await import("../../utils/__tests__/structure2026.fixture");
  return { useCreneauxActivitePublics: useAucunCreneauPublic };
});
vi.mock("../../providers/SelectedTeamProvider", () => ({ useSelectedTeam: () => ({ selectedTeam: null }) }));

const joueur = (id: string, p: Partial<VitesseFinalesPlayer> = {}): VitesseFinalesPlayer => ({ id, name: `Joueur ${id}`, teamId: "10", teamName: "Rennes", ...p });
const phase = (scheduledAt: string | null) => ({ label: "", scheduledAt, status: "planned" as const, visible: true, homeVisible: false });

function donnees(p: Partial<ChallengeVitesseFinalesResponse> = {}): ChallengeVitesseFinalesResponse {
  const slots: Record<string, VitesseFinalesPlayer[]> = { DF1: [], DF2: [], F1: [] };
  const courses: NonNullable<ChallengeVitesseFinalesResponse["courses"]> = { DF1: { statut: "EN_ATTENTE" }, DF2: { statut: "EN_ATTENTE" }, F1: { statut: "EN_ATTENTE" } };
  for (let q = 1; q <= 8; q++) {
    slots[`QF${q}`] = [q, 8 + q, 25 - q].map((r) => joueur(String(r)));
    courses[`QF${q}`] = { statut: "A_COURIR" };
  }
  return { format: "J2_2027", fige: false, winnerId: null, slots, courses, phases: { QF: phase(null), DF: phase(null), F: phase(null) }, ...p };
}
const page = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>);
const bloc = () => screen.getByText(/Finales Challenge Joueur/).closest("section")!;
const carte = (titre: string) => within(bloc()).getByText(titre).closest(".rounded-lg") as HTMLElement;

beforeAll(() => {
  (HTMLElement.prototype as { scrollTo?: () => void }).scrollTo = vi.fn();
});
beforeEach(() => {
  finales = donnees();
  jour1 = [];
});

describe("ChallengePage : finales du J2", () => {
  it("avant les courses : 8 quarts de 3, composition provisoire, demies et finale en attente, titre J2", () => {
    page(<ChallengePage />);
    expect(within(bloc()).getByRole("heading", { level: 2 })).toHaveTextContent("Finales Challenge Joueur - J2");
    expect(within(bloc()).queryByText(/J3/)).toBeNull();
    expect(within(bloc()).getAllByText(/^Quart de Finale \d$/)).toHaveLength(8);
    expect(within(carte("Quart de Finale 1")).getAllByRole("listitem").map((l) => l.querySelector("p")!.textContent)).toEqual(["Joueur 1", "Joueur 9", "Joueur 24"]);
    expect(within(bloc()).getByText("Composition provisoire, d'après les temps du J1.")).toBeInTheDocument();
    expect(within(bloc()).getAllByText("En attente")).toHaveLength(3);
  });

  it("tirage figé et phase à l'agenda : plus de mention provisoire, date dans le titre", () => {
    finales = donnees({ fige: true, phases: { QF: phase("2027-05-23T09:48:00+02:00"), DF: phase(null), F: phase(null) } });
    page(<ChallengePage />);
    expect(within(bloc()).getByRole("heading", { level: 2 }).textContent).toMatch(/- J2, dim\.? 23 mai/);
    expect(within(bloc()).queryByText(/Composition provisoire/)).toBeNull();
  });

  it("course validée : places, « Ab. » et qualifié ; finale classée de 1 à 4", () => {
    const d = donnees({ fige: true, winnerId: "3" });
    d.slots.QF1 = [joueur("24", { place: 1, abandon: false, status: "qualified" }), joueur("1", { place: 2, abandon: false }), joueur("9", { place: null, abandon: true })];
    d.slots.F1 = [
      joueur("2", { place: null, abandon: true, status: "finalist" }),
      joueur("4", { place: 3, abandon: false, status: "finalist" }),
      joueur("3", { place: 1, abandon: false, status: "winner" }),
      joueur("1", { place: 2, abandon: false, status: "finalist" }),
    ];
    finales = d;
    page(<ChallengePage />);
    const lignes = (el: HTMLElement) => within(el).getAllByRole("listitem").map((l) => l.textContent);
    expect(lignes(carte("Quart de Finale 1"))).toEqual(["Joueur 24Rennes1erQualifie", "Joueur 1Rennes2e", "Joueur 9RennesAb."]);
    expect(lignes(within(bloc()).getByText("Finale Vitesse").parentElement!)).toEqual([
      "Joueur 3Rennes1erVainqueur", "Joueur 1Rennes2eFinale", "Joueur 4Rennes3eFinale", "Joueur 2RennesAb.Finale",
    ]);
  });
});

describe("ChallengeFinaleCombiPage : qualifiés des finales vitesse", () => {
  const essai = (joueurId: string, tempsTotal: number): ChallengeAttempt => ({
    joueurId, joueurName: `Joueur ${joueurId}`, equipeId: "10", equipeName: "Rennes", equipeLogoUrl: null, atelierId: "v", atelierLabel: "Vitesse",
    atelierType: "vitesse", phase: "evaluation", attemptDate: "2027-05-22T09:00:00.000Z", metrics: { type: "vitesse", tempsMs: 12_000, tempsTotal },
  });
  const qualifie = { id: "2", name: "Joueur 2", teamId: "10", teamName: "Rennes", rangJ1: 2, tempsJ1Ms: 12_000, quart: 2 };
  beforeEach(() => {
    jour1 = [essai("1", 40_000), essai("2", 41_000)];
  });

  it("badge « Q · quart n » et filtre « Qualifiés seulement »", () => {
    finales = donnees({ qualifies: [qualifie] });
    page(<ChallengeFinaleCombiPage />);
    expect(screen.getByText("Joueur 2").closest("tr")).toHaveTextContent("Q · quart 2");
    expect(screen.getByText("Joueur 1").closest("tr")).not.toHaveTextContent("Q · quart");
    fireEvent.click(screen.getByLabelText("Qualifiés seulement"));
    expect(screen.queryByText("Joueur 1")).toBeNull();
    expect(screen.getByText("Joueur 2")).toBeInTheDocument();
  });

  it("sans qualifié connu : ni badge ni filtre", () => {
    page(<ChallengeFinaleCombiPage />);
    expect(screen.queryByLabelText("Qualifiés seulement")).toBeNull();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });
});
