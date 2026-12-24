import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ThreeVThreePage from "../ThreeVThreePage";
import type { Match } from "../../api/match";

// Spec ux-libelles-placeholders-groupes-statuts, D10 / G3 : noms et aria-label nettoyés (R1, CA1).
const matches: Match[] = [
  {
    id: "m-ph",
    date: "2026-05-23T11:00:00.000Z",
    teamA: "1er Groupe Poule A",
    teamB: "Vainqueur Groupe Demi 1",
    status: "planned",
    scoreA: null,
    scoreB: null,
    competitionType: "3v3",
    surface: "PG",
    pouleName: "3v3 Round 2",
  },
  {
    id: "m-fini",
    date: "2026-05-23T10:00:00.000Z",
    teamA: "Rennes",
    teamB: "Le Havre",
    status: "finished",
    scoreA: 3,
    scoreB: 1,
    competitionType: "3v3",
    surface: "PG",
    pouleName: "3v3 Round 1",
  },
];

beforeAll(() => {
  (HTMLElement.prototype as any).scrollTo = vi.fn();
  (Element.prototype as any).scrollIntoView = vi.fn();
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

function rendre() {
  return render(
    <MemoryRouter>
      <ThreeVThreePage />
    </MemoryRouter>,
  );
}

describe("ThreeVThreePage — libellés de placeholder (D10/G3)", () => {
  it("affiche les placeholders sans le mot « Groupe »", () => {
    const { container } = rendre();
    expect(screen.getByText("1er Poule A")).toBeInTheDocument();
    expect(screen.getByText("Vainqueur Demi 1")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Groupe Poule|Groupe Demi/);
  });

  it("nomme le bouton d'ouverture avec les libellés nettoyés", () => {
    rendre();
    expect(screen.getByRole("button", { name: "Ouvrir le match 1er Poule A vs Vainqueur Demi 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Groupe/ })).not.toBeInTheDocument();
  });

  it("laisse les équipes réelles inchangées et garde le vainqueur en évidence", () => {
    rendre();
    expect(screen.getByRole("button", { name: "Ouvrir le match Rennes vs Le Havre" })).toBeInTheDocument();
    expect(screen.getByText("Rennes")).toHaveClass("text-emerald-300");
    expect(screen.getByText("Le Havre")).toHaveClass("text-slate-100");
  });

  it("n'affiche pas d'initiales pour une pastille de placeholder (R2)", () => {
    rendre();
    expect(screen.getAllByTestId("pastille-attente").length).toBeGreaterThanOrEqual(2);
  });
});
