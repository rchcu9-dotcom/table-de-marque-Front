import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import MatchSummaryGrid from "../MatchSummaryGrid";
import type { Match } from "../../../api/match";
import { jour, structure } from "../../../utils/__tests__/tournoi5v5.fixture";

// Spec ux-etats-vides-et-microcopie — D7 : plus de « A venir » répété sur chaque vignette ;
// une vignette planifiée affiche l'heure (Paris).

function match(partial: Partial<Match> & Pick<Match, "id">): Match {
  return {
    date: "2027-05-29T09:30:00+02:00",
    teamA: "Rennes",
    teamB: "Paris",
    status: "planned",
    scoreA: null,
    scoreB: null,
    ...partial,
  };
}

describe("MatchSummaryGrid — vignettes (D7)", () => {
  it("vignette planifiée : l'heure du match au lieu de « A venir »", () => {
    render(<MatchSummaryGrid matches={[match({ id: "1" })]} />);

    expect(screen.getByTestId("summary-heure-1")).toHaveTextContent("09:30");
    expect(screen.queryByText(/A venir|À venir/)).not.toBeInTheDocument();
  });

  it("l'heure est celle de Paris, quel que soit le format ISO reçu", () => {
    render(<MatchSummaryGrid matches={[match({ id: "1", date: "2027-05-29T12:05:00.000Z" })]} />);

    expect(screen.getByTestId("summary-heure-1")).toHaveTextContent("14:05");
  });

  it("10 vignettes planifiées : 10 heures, aucune mention « venir »", () => {
    const matchs = Array.from({ length: 10 }, (_, i) =>
      match({ id: String(i + 1), date: `2027-05-29T${String(8 + i).padStart(2, "0")}:00:00+02:00` }),
    );
    const { container } = render(<MatchSummaryGrid matches={matchs} />);

    expect(screen.getAllByTestId(/^summary-heure-/)).toHaveLength(10);
    expect(screen.getByTestId("summary-heure-10")).toHaveTextContent("17:00");
    expect(container.textContent).not.toMatch(/venir/i);
  });

  it("match terminé avec score : score affiché, pas d'heure", () => {
    render(<MatchSummaryGrid matches={[match({ id: "1", status: "finished", scoreA: 3, scoreB: 1 })]} />);

    expect(screen.getByTestId("summary-score-1")).toHaveTextContent("3-1");
    expect(screen.queryByTestId("summary-heure-1")).not.toBeInTheDocument();
  });

  it("match en cours sans score : « En direct » (table de statuts unique, R5)", () => {
    render(<MatchSummaryGrid matches={[match({ id: "1", status: "ongoing" })]} />);

    expect(screen.getByText("En direct")).toBeInTheDocument();
    expect(screen.queryByText("En cours")).not.toBeInTheDocument();
    expect(screen.queryByTestId("summary-heure-1")).not.toBeInTheDocument();
  });

  it("match terminé sans score : « Terminé » conservé", () => {
    render(<MatchSummaryGrid matches={[match({ id: "1", status: "finished" })]} />);

    expect(screen.getByText("Terminé")).toBeInTheDocument();
  });

  it("liste vide : rien n'est rendu", () => {
    const { container } = render(<MatchSummaryGrid matches={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  // Spec ux-libelles-placeholders-groupes-statuts — R6 (Arch D8) et R2.
  it("R6 : titre de la grille affiché quand fourni", () => {
    render(<MatchSummaryGrid matches={[match({ id: "1" })]} titre="Matchs de Rennes" />);
    expect(screen.getByTestId("summary-grid-titre")).toHaveTextContent("Matchs de Rennes");
  });

  it("R6 : sans titre, aucun en-tête", () => {
    render(<MatchSummaryGrid matches={[match({ id: "1" })]} />);
    expect(screen.queryByTestId("summary-grid-titre")).not.toBeInTheDocument();
  });

  it("R6 : grille sur deux jours → jour abrégé + heure sur chaque vignette planifiée", () => {
    const s = structure({ jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")] });
    render(
      <MatchSummaryGrid
        structure={s}
        matches={[
          match({ id: "1", date: "2027-05-29T07:00:00.000Z" }),
          match({ id: "2", date: "2027-05-30T08:30:00.000Z" }),
        ]}
      />,
    );
    expect(screen.getByTestId("summary-heure-1")).toHaveTextContent("Sam. 09:00");
    expect(screen.getByTestId("summary-heure-2")).toHaveTextContent("Dim. 10:30");
  });

  it("R6 : grille sur un seul jour → heure seule", () => {
    const s = structure({ jours: [jour("J1", 1, "2027-05-29", "Samedi")] });
    render(<MatchSummaryGrid structure={s} matches={[match({ id: "1", date: "2027-05-29T07:00:00.000Z" })]} />);
    expect(screen.getByTestId("summary-heure-1").textContent).toBe("09:00");
  });

  it("R2 : équipe à déterminer → pastille neutre, jamais d'initiales", () => {
    const { container } = render(
      <MatchSummaryGrid matches={[match({ id: "1", teamA: "1er Groupe Poule A", teamB: "Vainqueur Demi-finale 1" })]} />,
    );
    expect(screen.getAllByTestId("pastille-attente")).toHaveLength(2);
    expect(container.textContent).not.toMatch(/\b(1E|VA|1P)\b/);
  });

  it("le clic sur une vignette transmet l'id", () => {
    const onSelect = vi.fn();
    render(<MatchSummaryGrid matches={[match({ id: "42" })]} onSelect={onSelect} />);

    fireEvent.click(screen.getByTestId("summary-card-42"));
    expect(onSelect).toHaveBeenCalledWith("42");
  });
});
