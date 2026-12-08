import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import HexBadge from "../HexBadge";
import PastilleAttente from "../PastilleAttente";
import { Logo } from "../../tournoi5v5/PetiteCarteMatch";

// Spec ux-libelles-placeholders-groupes-statuts — R2 (Arch D4) : icône neutre, jamais d'initiales.

describe("PastilleAttente", () => {
  it("rôle image, nom accessible « Équipe à déterminer », titre facultatif", () => {
    render(<PastilleAttente size={24} titre="1er Poule A" />);
    const p = screen.getByRole("img", { name: "Équipe à déterminer" });
    expect(p).toHaveAttribute("title", "1er Poule A");
    expect(p).toHaveStyle({ width: "24px", height: "24px" });
    expect(p.querySelector("polygon")).not.toBeNull();
  });
});

describe("HexBadge (R2)", () => {
  it.each(["1er Groupe Poule A", "2e Poule B", "Vainqueur Demi-finale 1", "Perdant Groupe Demi 2"])(
    "« %s » : pastille neutre, aucune image ni initiale",
    (nom) => {
      const { container } = render(<HexBadge name={nom} imageUrl="http://x/logos/1er-groupe-poule-a.png" size={40} />);
      expect(screen.getByTestId("pastille-attente")).toBeInTheDocument();
      expect(container.querySelector("img")).toBeNull();
      expect(container.textContent).not.toMatch(/1E|2E|VA|PE/);
    },
  );

  it("titre de la pastille = libellé nettoyé", () => {
    render(<HexBadge name="1er Groupe Poule A" />);
    expect(screen.getByTestId("pastille-attente")).toHaveAttribute("title", "1er Poule A");
  });

  it("équipe réelle : logo, pas de pastille", () => {
    const { container } = render(<HexBadge name="Rennes" imageUrl="http://x/logos/rennes.png" />);
    expect(screen.queryByTestId("pastille-attente")).not.toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute("alt", "Rennes");
  });

  it("prop placeholder explicite : pastille même pour un nom ordinaire (ex. « A1 » legacy)", () => {
    render(<HexBadge name="A1" placeholder />);
    expect(screen.getByTestId("pastille-attente")).toBeInTheDocument();
  });

  it("placeholder={false} : force le rendu d'équipe", () => {
    render(<HexBadge name="1er Poule A" placeholder={false} />);
    expect(screen.queryByTestId("pastille-attente")).not.toBeInTheDocument();
  });
});

describe("Logo de la page Tournoi 5v5 (R2)", () => {
  it("libellé d'attente : pastille, pas d'initiales « VA »", () => {
    const { container } = render(<Logo name="Vainqueur Groupe Demi 1" url="http://x/vainqueur.png" size={20} />);
    expect(screen.getByTestId("pastille-attente")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).not.toContain("VA");
  });

  it("équipe réelle sans logo : initiales conservées", () => {
    render(<Logo name="Rennes" size={20} />);
    expect(screen.getByText("RE")).toBeInTheDocument();
  });
});
