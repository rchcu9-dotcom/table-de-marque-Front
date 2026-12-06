import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PlanningPage from "../PlanningPage";
import type { Match } from "../../api/match";

const matches: Match[] = [
  {
    id: "m1",
    date: "2026-05-23T09:00:00.000Z",
    teamA: "Rennes",
    teamB: "Dammarie",
    status: "finished",
    scoreA: 2,
    scoreB: 1,
    competitionType: "5v5",
    surface: "GG",
    pouleName: "Tournoi Or - Alpha",
  },
  {
    id: "m2",
    date: "2026-05-23T10:00:00.000Z",
    teamA: "Meudon",
    teamB: "Rouen",
    status: "planned",
    scoreA: null,
    scoreB: null,
    competitionType: "3v3",
    surface: "PG",
    pouleName: "3v3 Round 1",
  },
];

beforeAll(() => {
  (HTMLElement.prototype as any).scrollTo = vi.fn();
});

// Doubles de la structure publique 2026 et des créneaux publics (lot 2 de la spec planning) : sans eux, ces hooks exigent un QueryClientProvider.
vi.mock("../../hooks/useCreneauxActivitePublics", async () => {
  const { useAucunCreneauPublic } = await import("../../utils/__tests__/structure2026.fixture");
  return { useCreneauxActivitePublics: useAucunCreneauPublic };
});

vi.mock("../../hooks/useStructureTournoi", async () => {
  const { useStructureTournoi2026 } = await import("../../utils/__tests__/structure2026.fixture");
  return { useStructureTournoi: useStructureTournoi2026 };
});

vi.mock("../../hooks/useMatches", () => ({
  useMatchesFiltered: () => ({ data: matches, isLoading: false, isError: false }),
}));

vi.mock("../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => ({ selectedTeam: null }),
}));

vi.mock("../../hooks/usePartenaires", () => ({
  usePartenaires: () => ({ data: [], isLoading: false }),
}));

vi.mock("../../hooks/useClassement", () => ({
  useJ3FinalSquares: () => ({ data: undefined, isLoading: false }),
}));

// PlanningPage fait défiler jusqu'au prochain match : jsdom n'implémente pas scrollIntoView.
Element.prototype.scrollIntoView = vi.fn();

describe("PlanningPage", () => {
  it("affiche le header Planning et la liste des matchs", () => {
    render(
      <MemoryRouter>
        <PlanningPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Planning/i)).toBeInTheDocument();
    expect(screen.getByText("Rennes")).toBeInTheDocument();
    expect(screen.getByText("Dammarie")).toBeInTheDocument();
  });

  it("n'affiche aucun lien vers /admin/*, quel que soit le rôle (accès admin réservé au menu Admin)", () => {
    render(
      <MemoryRouter>
        <PlanningPage />
      </MemoryRouter>,
    );

    const adminLinks = screen
      .getAllByRole("link")
      .filter((link) => (link.getAttribute("href") ?? "").startsWith("/admin"));
    expect(adminLinks).toHaveLength(0);
  });
});
