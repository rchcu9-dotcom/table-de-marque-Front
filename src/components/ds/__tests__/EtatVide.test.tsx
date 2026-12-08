import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import EtatVide from "../EtatVide";

// Spec ux-etats-vides-et-microcopie — R1 (composant d'état vide de page).
describe("EtatVide", () => {
  it("rend le message dans une région role=status, testid par défaut « etat-vide »", () => {
    render(<EtatVide message="Le challenge commence samedi 29 mai à 09:30" />);

    const etat = screen.getByRole("status");
    expect(etat).toHaveAttribute("data-testid", "etat-vide");
    expect(etat).toHaveTextContent("Le challenge commence samedi 29 mai à 09:30");
  });

  it("affiche le détail optionnel", () => {
    render(<EtatVide message="Message" detail="Revenez plus tard" />);
    expect(screen.getByText("Revenez plus tard")).toBeInTheDocument();
  });

  it("sans détail, un seul paragraphe", () => {
    render(<EtatVide message="Message" />);
    expect(screen.getByRole("status").querySelectorAll("p")).toHaveLength(1);
  });

  it("accepte un testId personnalisé", () => {
    render(<EtatVide message="Message" testId="live-vide" />);
    expect(screen.getByTestId("live-vide")).toBeInTheDocument();
  });
});
