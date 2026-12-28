import "@testing-library/jest-dom/vitest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type {
  ChallengeAttempt,
  ChallengeGardienFinalesResponse,
  ChallengeMitrailletteResponse,
  ClasseMitraillettePublic,
  GardienFinalesPlayer,
} from "../../api/challenge";
import ChallengePage from "../ChallengePage";
import ChallengeEquipePage from "../ChallengeEquipePage";
import ChallengeFinaleAtelierGardienPage from "../ChallengeFinaleAtelierGardienPage";

// docs/specs/challenge-saisie-j2-gardiens-vitesse-et-mitraillette.md — pages publiques (Arch A6).
let gardien: ChallengeGardienFinalesResponse | undefined;
let mitraillette: ChallengeMitrailletteResponse | undefined;
let jour1: ChallengeAttempt[] = [];
let equipeChoisie: { id: string; name: string } | null = null;
vi.mock("../../hooks/useChallengeGardienFinales", () => ({ useChallengeGardienFinales: () => ({ data: gardien }) }));
vi.mock("../../hooks/useChallengeMitraillette", () => ({ useChallengeMitraillette: () => ({ data: mitraillette, isLoading: false }) }));
vi.mock("../../hooks/useChallengeVitesseFinales", () => ({ useChallengeVitesseFinales: () => ({ data: undefined }) }));
vi.mock("../../hooks/useChallengeAll", () => ({
  useChallengeAll: () => ({ data: { jour1, jour3: [], autres: [] }, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeByEquipe", () => ({
  useChallengeByEquipe: () => ({ data: { equipeId: "10", equipeName: "Rennes", jour1, jour3: [], autres: [], nonSaisis: [] }, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeJ1Momentum", () => ({ useChallengeJ1Momentum: () => ({ data: [] }) }));
vi.mock("../../hooks/useTeams", () => ({ useTeams: () => ({ data: [], refetch: vi.fn() }) }));
vi.mock("../../hooks/useStructureTournoi", async () => {
  const { useStructureTournoi2026 } = await import("../../utils/__tests__/structure2026.fixture");
  return { useStructureTournoi: useStructureTournoi2026 };
});
vi.mock("../../hooks/useCreneauxActivitePublics", async () => {
  const { useAucunCreneauPublic } = await import("../../utils/__tests__/structure2026.fixture");
  return { useCreneauxActivitePublics: useAucunCreneauPublic };
});
vi.mock("../../providers/SelectedTeamProvider", () => ({ useSelectedTeam: () => ({ selectedTeam: equipeChoisie }) }));

const joueur = (r: number, p: Partial<GardienFinalesPlayer> = {}): GardienFinalesPlayer => ({
  id: String(r), name: `Gardien ${r}`, teamId: r === 1 ? "10" : "11", teamName: r === 1 ? "Rennes" : "Brest", ...p,
});
const phase = (scheduledAt: string | null) => ({ label: "", scheduledAt, status: "planned" as const, visible: true, homeVisible: false });
const finales = (p: Partial<ChallengeGardienFinalesResponse> = {}): ChallengeGardienFinalesResponse => ({
  format: "J2_2027",
  fige: false,
  winnerId: null,
  slots: { DF1: [1, 8, 9].map((r) => joueur(r)), DF2: [2, 7, 10].map((r) => joueur(r)), DF3: [3, 6, 11].map((r) => joueur(r)), DF4: [4, 5, 12].map((r) => joueur(r)), F1: [] },
  courses: { DF1: { statut: "A_COURIR" }, DF2: { statut: "A_COURIR" }, DF3: { statut: "A_COURIR" }, DF4: { statut: "A_COURIR" }, F1: { statut: "EN_ATTENTE" } },
  phases: { DF: phase(null), F: phase(null) },
  ...p,
});
const classe = (rang: number, teamId = "11"): ClasseMitraillettePublic => ({
  rang, id: String(rang), name: `Tireur ${rang}`, teamId, teamName: teamId === "10" ? "Rennes" : "Brest", buts: rang, resultatMs: rang * 5000, tempsGammesMs: 20_000,
});
const reponse = (classement: ClasseMitraillettePublic[], disponible = true): ChallengeMitrailletteResponse => ({
  disponible, penaliteButS: 5, scheduledAt: null, passes: classement.length, total: 12, classement,
});
const gammes = (tempsTotal: number): ChallengeAttempt => ({
  joueurId: "70", joueurName: "Ancien Gardien", equipeId: "10", equipeName: "Rennes", equipeLogoUrl: null, atelierId: "atelier-gardien-arret", atelierLabel: "Gammes",
  atelierType: "gardien_arret", phase: "evaluation", attemptDate: "2027-05-22T09:00:00.000Z", metrics: { type: "gardien_arret", tempsMs: 21_340, nbButs: 3, tempsTotal },
});

beforeAll(() => {
  (HTMLElement.prototype as { scrollTo?: () => void }).scrollTo = vi.fn();
});
beforeEach(() => {
  gardien = undefined;
  mitraillette = undefined;
  jour1 = [];
  equipeChoisie = null;
});
const lignes = (el: HTMLElement) => within(el).getAllByRole("row").slice(1).map((l) => within(l).getAllByRole("cell").map((c) => c.textContent));

describe("ChallengePage : gardiens du J2", () => {
  const page = () => render(<MemoryRouter><ChallengePage /></MemoryRouter>);
  const bloc = () => screen.getByText(/Finales Challenge Gardien/).closest("section")!;

  it("avant les courses : 4 demies de 3 provisoires, finale en attente, libellé J2", () => {
    gardien = finales();
    page();
    expect(within(bloc()).getByRole("heading", { level: 2 })).toHaveTextContent("Finales Challenge Gardien - J2");
    expect(within(bloc()).getAllByText(/^Demi-finale \d$/)).toHaveLength(4);
    expect(within(bloc()).getAllByRole("listitem")).toHaveLength(12);
    expect(within(bloc()).getByText("Composition provisoire, d'après les temps du J1.")).toBeInTheDocument();
    expect(within(bloc()).getByText("En attente")).toBeInTheDocument();
  });

  it("finale validée : places, abandon, vainqueur, date de l'agenda", () => {
    gardien = finales({ fige: true, phases: { DF: phase("2027-05-23T11:00:00+02:00"), F: phase(null) } });
    gardien.slots.F1 = [joueur(2, { place: 1, abandon: false, status: "winner" }), joueur(1, { place: null, abandon: true, status: "finalist" })];
    page();
    expect(within(bloc()).getByRole("heading", { level: 2 }).textContent).toMatch(/- J2, dim\.? 23 mai/);
    expect(within(bloc()).queryByText(/Composition provisoire/)).toBeNull();
    const finale = within(bloc()).getByText("Finale", { selector: "h3" }).parentElement!;
    expect(within(finale).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Gardien 2Brest1erVainqueur", "Gardien 1RennesAb.Finale"]);
  });

  it("mitraillette seule : top 3 et lien vers le classement complet", () => {
    mitraillette = reponse([1, 2, 3, 4].map((r) => classe(r)));
    page();
    expect(lignes(within(bloc()).getByTestId("table-mitraillette"))).toEqual([
      ["1", "Tireur 1(Brest)", "1", "5 s"], ["2", "Tireur 2(Brest)", "2", "10 s"], ["3", "Tireur 3(Brest)", "3", "15 s"],
    ]);
    expect(within(bloc()).getByRole("link", { name: "Voir tout" })).toHaveAttribute("href", "/challenge/finale-atelier-gardien");
    fireEvent.click(within(bloc()).getByRole("button", { name: "Mitraillette" }));
    expect(screen.queryByTestId("table-mitraillette")).toBeNull();
  });

  it("équipe choisie : ses gardiens gardent leur rang général", () => {
    equipeChoisie = { id: "10", name: "Rennes" };
    mitraillette = reponse([classe(1), classe(2), classe(3), classe(4, "10")]);
    page();
    expect(lignes(within(bloc()).getByTestId("table-mitraillette")).map((l) => l[0])).toEqual(["4"]);
  });

  it("édition passée (format hérité) : ni « J2 » ni « En attente »", () => {
    gardien = { format: "HERITE", slots: { DF1: [joueur(1, { status: "qualified" })], F1: [] } };
    page();
    expect(within(bloc()).getByRole("heading", { level: 2 })).not.toHaveTextContent("J2");
    expect(within(bloc()).queryByText("En attente")).toBeNull();
    expect(within(bloc()).getByRole("button", { name: "Combiné" })).toBeInTheDocument();
  });
});

describe("ChallengeFinaleAtelierGardienPage", () => {
  const page = () => render(<MemoryRouter><ChallengeFinaleAtelierGardienPage /></MemoryRouter>);

  it("classement complet, règle affichée, recherche sans perdre le rang", () => {
    mitraillette = reponse([1, 2, 3, 4].map((r) => classe(r)));
    page();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Mitraillette des gardiens");
    expect(screen.getByText(/^5 s par but encaissé\./)).toBeInTheDocument();
    expect(lignes(screen.getByTestId("table-mitraillette"))).toHaveLength(4);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "tireur 3" } });
    expect(lignes(screen.getByTestId("table-mitraillette"))).toEqual([["3", "Tireur 3(Brest)", "3", "15 s"]]);
  });

  it("anciens totaux et aucun passage : ancien tableau ; dès le premier résultat, la mitraillette", () => {
    jour1 = [gammes(36_340)];
    mitraillette = reponse([]);
    const { unmount } = page();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Finale Atelier Gardien");
    expect(screen.getByText(/Ancien Gardien/)).toBeInTheDocument();
    unmount();
    mitraillette = reponse([classe(1)]);
    page();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Mitraillette des gardiens");
    expect(screen.queryByText(/Ancien Gardien/)).toBeNull();
  });

  it("personne n'est passé : vide ; back sans mitraillette : titre d'avant", () => {
    mitraillette = reponse([]);
    const { unmount } = page();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Mitraillette des gardiens");
    expect(screen.getByText("Aucune donnée disponible.")).toBeInTheDocument();
    unmount();
    mitraillette = reponse([], false);
    page();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Finale Atelier Gardien");
  });
});

describe("ChallengeEquipePage", () => {
  const page = () =>
    render(
      <MemoryRouter initialEntries={["/challenge/equipe/10"]}>
        <Routes>
          <Route path="/challenge/equipe/:teamId" element={<ChallengeEquipePage />} />
        </Routes>
      </MemoryRouter>,
    );

  it("seuls les gardiens de l'équipe : demie avec place, mitraillette au rang général", () => {
    gardien = finales({ fige: true });
    gardien.slots.DF1 = [joueur(8, { place: 1, abandon: false, status: "qualified" }), joueur(1, { place: 2, abandon: false }), joueur(9, { place: 3, abandon: false })];
    mitraillette = reponse([classe(1), classe(2, "10")]);
    page();
    const bloc = screen.getByText("Finales Gardien").closest("section")!;
    expect(within(bloc).getAllByText(/^Demi-finale \d$/).map((e) => e.textContent)).toEqual(["Demi-finale 1"]);
    expect(within(bloc).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Gardien 1Rennes2e"]);
    expect(lignes(within(bloc).getByTestId("table-mitraillette"))).toEqual([["2", "Tireur 2(Rennes)", "2", "10 s"]]);
  });

  it("les buts de la mitraillette ne s'affichent pas comme des arrêts aux gammes", () => {
    jour1 = [gammes(0)];
    page();
    expect(screen.getByText("21.34 s")).toBeInTheDocument();
    expect(screen.queryByText(/arrêts/)).toBeNull();
  });
});
