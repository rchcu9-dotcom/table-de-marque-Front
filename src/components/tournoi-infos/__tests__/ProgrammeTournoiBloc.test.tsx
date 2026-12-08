import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ProgrammeTournoiBloc from "../ProgrammeTournoiBloc";

/** Spec ux-infos-coherence-avec-formule R1 (Arch D3) : bloc Programme, composant pur. */

const PROGRAMME = {
  jours: "Samedi 29 mai 09:00–21:35 · Dimanche 30 mai 08:00–17:00",
  lignes: [
    {
      cle: "competition-5v5",
      libelle: "5v5",
      valeur: "Matchs de 13 min (finales 15 min) — samedi, dimanche",
    },
    {
      cle: "matchs-par-equipe",
      libelle: "Matchs par équipe",
      valeur: "6 à 7 matchs garantis",
    },
  ],
};

describe("ProgrammeTournoiBloc", () => {
  it("section nommée par son titre h2, ligne des jours, liste de définitions", () => {
    render(
      <ProgrammeTournoiBloc
        programme={PROGRAMME}
        titre="Programme"
        variante="document"
      />,
    );
    const section = screen.getByRole("region", { name: "Programme" });
    expect(section).toHaveAttribute("data-testid", "programme-tournoi");
    expect(section).toHaveClass(
      "programme-tournoi",
      "programme-tournoi--document",
    );
    expect(
      within(section).getByRole("heading", { level: 2 }),
    ).toHaveTextContent("Programme");
    expect(screen.getByTestId("programme-jours")).toHaveTextContent(
      PROGRAMME.jours,
    );

    const ligne = screen.getByTestId("programme-ligne-competition-5v5");
    expect(within(ligne).getByRole("term")).toHaveTextContent("5v5");
    expect(within(ligne).getByRole("definition")).toHaveTextContent(
      "Matchs de 13 min (finales 15 min) — samedi, dimanche",
    );
    expect(
      screen.getByTestId("programme-ligne-matchs-par-equipe"),
    ).toHaveTextContent("6 à 7 matchs garantis");
  });

  it("variante présentation", () => {
    render(
      <ProgrammeTournoiBloc
        programme={PROGRAMME}
        titre="Schedule"
        variante="presentation"
      />,
    );
    expect(screen.getByRole("region", { name: "Schedule" })).toHaveClass(
      "programme-tournoi--presentation",
    );
  });

  it("sans ligne : pas de liste", () => {
    const { container } = render(
      <ProgrammeTournoiBloc
        programme={{ ...PROGRAMME, lignes: [] }}
        titre="Programme"
        variante="document"
      />,
    );
    expect(container.querySelector("dl")).toBeNull();
    expect(screen.getByTestId("programme-jours")).toBeInTheDocument();
  });

  it("deux blocs : identifiants de titre distincts", () => {
    render(
      <>
        <ProgrammeTournoiBloc
          programme={PROGRAMME}
          titre="Programme"
          variante="document"
        />
        <ProgrammeTournoiBloc
          programme={PROGRAMME}
          titre="Programme bis"
          variante="presentation"
        />
      </>,
    );
    const [a, b] = screen.getAllByTestId("programme-tournoi");
    expect(a.getAttribute("aria-labelledby")).not.toBe(
      b.getAttribute("aria-labelledby"),
    );
  });
});
