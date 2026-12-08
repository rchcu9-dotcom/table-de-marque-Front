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
