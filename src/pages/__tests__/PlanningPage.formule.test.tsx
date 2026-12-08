import "@testing-library/jest-dom/vitest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PlanningPage from "../PlanningPage";
import type { Match } from "../../api/match";
import type { StructureTournoi } from "../../api/tournoi";
import { jour, phase, structure, structure2026Legacy } from "../../utils/__tests__/tournoi5v5.fixture";

/**
 * Spec ux-pages-et-liens-selon-formule R6 (Arch A6) : le libellé « carré J3 » et la requête
 * des carrés finaux ne valent que pour l'archive 2026 (phases legacy du back, ids négatifs).
 */

let mockStructure: StructureTournoi | undefined;
let mockMatches: Match[] = [];
const useJ3FinalSquaresSpy = vi.fn();

const CARRES = {
  jour: "J3",
  computedAt: "2026-05-25T10:00:00.000Z",
  carres: [
    {
      dbCode: "I",
      label: "Carré Or 1",
      placeRange: "1..4",
      matches: [
        {
          id: "m1",
          date: "2026-05-25T08:00:00.000Z",
          status: "planned",
          teamA: { id: "rennes", name: "Rennes", logoUrl: null },
          teamB: { id: "meudon", name: "Meudon", logoUrl: null },
          scoreA: null,
          scoreB: null,
          winnerTeamId: null,
        },
      ],
      ranking: [],
    },
  ],
};

vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useCreneauxActivitePublics", async () => {
  const { useAucunCreneauPublic } = await import("../../utils/__tests__/structure2026.fixture");
  return { useCreneauxActivitePublics: useAucunCreneauPublic };
});
vi.mock("../../hooks/useMatches", () => ({
  useMatchesFiltered: () => ({ data: mockMatches, isLoading: false, isError: false }),
}));
vi.mock("../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => ({ selectedTeam: null }),
}));
vi.mock("../../hooks/usePartenaires", () => ({
  usePartenaires: () => ({ data: [], isLoading: false }),
}));
vi.mock("../../hooks/useClassement", () => ({
  useJ3FinalSquares: (options?: { enabled?: boolean }) => {
    useJ3FinalSquaresSpy(options);
    return options?.enabled === false ? { data: undefined, isLoading: false } : { data: CARRES, isLoading: false };
  },
}));

beforeAll(() => {
  (HTMLElement.prototype as unknown as { scrollTo: unknown }).scrollTo = vi.fn();
  (HTMLElement.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = vi.fn();
});

function matchJ3(date: string): Match {
  return {
    id: "m1",
    date,
    teamA: "Rennes",
    teamB: "Meudon",
    status: "planned",
    scoreA: null,
    scoreB: null,
    competitionType: "5v5",
    surface: "GG",
    jour: "J3",
    pouleCode: "X",
    pouleName: "Poule X",
    groupeId: null,
  };
}

/** Édition 2027 à graphe, réduite à un jour « J3 » (jour affiché par défaut). */
function structureGrapheJ3(): StructureTournoi {
  return structure({
    jours: [jour("J3", 3, "2027-05-17", "Lundi")],
    competitions: [{ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: ["J3"] }],
    phases: [phase({ id: 1, nom: "Phase de poules", ordre: 1, jours: ["J3"] })],
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <PlanningPage />
    </MemoryRouter>,
  );
}

describe("PlanningPage — héritage 2026 « carrés J3 » (R6)", () => {
  beforeEach(() => {
    useJ3FinalSquaresSpy.mockClear();
  });

  it("édition à graphe : match 5v5 J3 sans groupe → libellé de poule, pas de carré, carrés non demandés", () => {
    mockStructure = structureGrapheJ3();
    mockMatches = [matchJ3("2027-05-17T08:00:00.000Z")];
    renderPage();

    expect(screen.getByText("Poule X")).toBeInTheDocument();
    expect(screen.queryByText("Carré Or 1")).not.toBeInTheDocument();
    expect(useJ3FinalSquaresSpy).toHaveBeenCalled();
    for (const [options] of useJ3FinalSquaresSpy.mock.calls) {
      expect(options).toEqual({ enabled: false });
    }
  });

  it("archive 2026 (phases legacy) : libellé du carré J3, carrés demandés", () => {
    mockStructure = structure2026Legacy();
    mockMatches = [matchJ3("2026-05-25T08:00:00.000Z")];
    renderPage();

    expect(useJ3FinalSquaresSpy).toHaveBeenLastCalledWith({ enabled: true });
    expect(screen.getByText("Carré Or 1")).toBeInTheDocument();
    expect(screen.queryByText("Poule X")).not.toBeInTheDocument();
  });

  it("structure non chargée : aucune requête des carrés J3", () => {
    mockStructure = undefined;
    mockMatches = [matchJ3("2026-05-25T08:00:00.000Z")];
    renderPage();

    for (const [options] of useJ3FinalSquaresSpy.mock.calls) {
      expect(options).toEqual({ enabled: false });
    }
    expect(screen.queryByText("Carré Or 1")).not.toBeInTheDocument();
  });
});
