import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import CarteActivite from "../CarteActivite";
import type { CreneauActivitePublic } from "../../../api/tournoi";

const REPAS: CreneauActivitePublic = {
  id: 1,
  activiteId: 7,
  activiteLabel: "Repas",
  jour: "J2",
  debut: "2027-05-30T11:20:00+02:00",
  fin: "2027-05-30T12:00:00+02:00",
  equipeId: 3,
  equipeNom: "Champigny",
};

function rendre(creneau: CreneauActivitePublic) {
  render(
    <MemoryRouter>
      <CarteActivite creneau={creneau} />
    </MemoryRouter>,
  );
}

// Spec planning-repas-j2-conflits-phases-finales, R2.
describe("CarteActivite — horaire incertain", () => {
  it("affiche la mention quand l'horaire dépend du classement", () => {
    rendre({ ...REPAS, horaireIncertain: true });
    expect(screen.getByTestId("horaire-incertain")).toHaveTextContent(
      "Horaire susceptible de changer selon le classement",
    );
  });

  it("n'affiche rien sinon", () => {
    rendre(REPAS);
    expect(screen.queryByTestId("horaire-incertain")).not.toBeInTheDocument();
  });
});

// Spec ux-libelles-placeholders-groupes-statuts, D10 / G1 : nom d'équipe nettoyé (R1, CA1).
describe("CarteActivite — libellé d'équipe", () => {
  it("affiche un placeholder à l'ancien format sans « Groupe », sans lien", () => {
    rendre({ ...REPAS, equipeId: null, equipeNom: "1er Groupe Poule A" });
    const carte = screen.getByTestId("carte-activite");
    expect(carte).toHaveTextContent("1er Poule A");
    expect(carte.textContent).not.toMatch(/Groupe Poule/);
    expect(carte.tagName).toBe("DIV");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("nettoie aussi « Vainqueur Groupe Demi-finale 1 »", () => {
    rendre({ ...REPAS, equipeId: null, equipeNom: "Vainqueur Groupe Demi-finale 1" });
    expect(screen.getByTestId("carte-activite")).toHaveTextContent("Vainqueur Demi-finale 1");
  });

  it("laisse un placeholder au nouveau format inchangé", () => {
    rendre({ ...REPAS, equipeId: null, equipeNom: "2e Poule B" });
    expect(screen.getByText("2e Poule B")).toBeInTheDocument();
  });

  it("garde le nom et le lien vers la fiche d'une équipe réelle", () => {
    rendre(REPAS);
    expect(screen.getByText("Champigny")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/teams/Champigny");
  });
});
