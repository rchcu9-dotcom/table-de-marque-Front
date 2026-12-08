import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import HorizontalMatchSlider from "../HorizontalMatchSlider";
import type { Match } from "../../../api/match";

/**
 * Spec ux-liste-matchs-mobile — R1 (Dev) : la piste ne déborde pas de son parent et,
 * en mode `centered`, centre par marges automatiques (plus de `justify-center`, qui
 * rendait la 1re carte inatteignable à 390 px).
 */
const m = (id: string): Match => ({
  id,
  date: "2027-05-29T07:00:00.000Z",
  teamA: "Rennes",
  teamB: "Les Comètes de Meudon-la-Forêt",
  status: "planned",
  scoreA: null,
  scoreB: null,
});

describe("HorizontalMatchSlider — largeur (R1)", () => {
  it("racine contrainte (min-w-0 max-w-full), piste qui défile en interne", () => {
    render(<HorizontalMatchSlider matches={[m("1"), m("2"), m("3")]} testIdPrefix="t" />);
    const piste = screen.getByTestId("t-track");
    expect(piste.parentElement).toHaveClass("min-w-0", "max-w-full");
    expect(piste).toHaveClass("overflow-x-auto");
  });

  it("centered : marges automatiques, jamais justify-center", () => {
    render(<HorizontalMatchSlider matches={[m("1"), m("2"), m("3")]} testIdPrefix="t" centered />);
    const piste = screen.getByTestId("t-track");
    expect(piste.className).not.toMatch(/justify-center/);
    expect(piste.className).toContain("[&>*:first-child]:ml-auto");
    expect(piste.className).toContain("[&>*:last-child]:mr-auto");
  });

  it("sans centered : pas de marges automatiques (autres usages inchangés)", () => {
    render(<HorizontalMatchSlider matches={[m("1")]} testIdPrefix="t" />);
    const piste = screen.getByTestId("t-track");
    expect(piste.className).not.toMatch(/ml-auto|mr-auto|justify-center/);
  });

  it("aucun match : rien n'est rendu", () => {
    const { container } = render(<HorizontalMatchSlider matches={[]} testIdPrefix="t" />);
    expect(container).toBeEmptyDOMElement();
  });
});
