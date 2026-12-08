import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import NamingBadge from "../NamingBadge";
import type { Partenaire } from "../../../api/partenaire";

// Spec ux-page-tournoi-5v5-ergonomie — R6 (Arch A6) : logo partenaire lisible.

const partenaire = (p: Partial<Partenaire> = {}): Partenaire => ({
  id: 1,
  nom: "Weasport",
  logoUrl: "https://example.com/weasport.png",
  urlSite: null,
  type: "naming",
  namingGroup: "A",
  ordre: 1,
  ...p,
});

const charger = (img: HTMLElement, naturalHeight: number) => {
  Object.defineProperty(img, "naturalHeight", { configurable: true, value: naturalHeight });
  fireEvent.load(img);
};

describe("NamingBadge (R6)", () => {
  it("logo sur pastille claire, hauteur mini 16 px, object-contain, sans opacité réduite", () => {
    render(<NamingBadge partner={partenaire()} />);
    const pastille = screen.getByTestId("naming-logo");
    expect(pastille.className).toContain("bg-white/90");
    const img = screen.getByRole("img", { name: "Weasport" });
    expect(pastille).toContainElement(img);
    for (const c of ["h-4", "min-h-4", "object-contain", "w-auto"]) expect(img.className).toContain(c);
    expect(img.className).not.toContain("opacity-70");
    expect(screen.getByText("Weasport")).toBeInTheDocument();
  });

  it("image chargée de moins de 8 px de haut : logo et pastille masqués, nom conservé", () => {
    render(<NamingBadge partner={partenaire()} />);
    charger(screen.getByRole("img"), 7);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByTestId("naming-logo")).not.toBeInTheDocument();
    expect(screen.getByText("Weasport")).toBeInTheDocument();
  });

  it("image de 8 px ou plus : logo conservé", () => {
    render(<NamingBadge partner={partenaire()} />);
    charger(screen.getByRole("img"), 8);
    expect(screen.getByRole("img")).toBeInTheDocument();
  });

  it("erreur de chargement : logo masqué", () => {
    render(<NamingBadge partner={partenaire()} />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByTestId("naming-logo")).not.toBeInTheDocument();
    expect(screen.getByText("Weasport")).toBeInTheDocument();
  });

  it("sans logo : nom seul ; avec site : lien externe", () => {
    render(<NamingBadge partner={partenaire({ logoUrl: null, urlSite: "https://weasport.example" })} />);
    expect(screen.queryByTestId("naming-logo")).not.toBeInTheDocument();
    const lien = screen.getByRole("link");
    expect(lien).toHaveAttribute("href", "https://weasport.example");
    expect(lien).toHaveAttribute("target", "_blank");
    expect(lien).toHaveAttribute("rel", "noopener noreferrer");
  });
});
