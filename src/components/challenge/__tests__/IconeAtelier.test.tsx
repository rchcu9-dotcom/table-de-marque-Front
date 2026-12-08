import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import IconeAtelier, { type AtelierIcone } from "../IconeAtelier";
import vitesseIcon from "../../../assets/icons/nav/vitesse.png";
import tirIcon from "../../../assets/icons/nav/tir.png";
import agiliteIcon from "../../../assets/icons/nav/agilite.png";

// Spec ux-etats-vides-et-microcopie — R5 (Arch D5).
describe("IconeAtelier", () => {
  it.each<[AtelierIcone, string]>([
    ["vitesse", vitesseIcon],
    ["tir", tirIcon],
    ["agilite", agiliteIcon],
  ])("%s : PNG importé du bundle, jamais Google Drive", (atelier, attendu) => {
    render(<IconeAtelier atelier={atelier} />);

    const img = screen.getByTestId(`icone-atelier-${atelier}`);
    expect(img).toHaveAttribute("src", attendu);
    expect(img.getAttribute("src")).not.toContain("drive.google.com");
  });

  it("décorative : alt vide, aria-hidden, absente de l'arbre d'accessibilité, pas de lazy loading", () => {
    render(<IconeAtelier atelier="tir" />);

    const img = screen.getByTestId("icone-atelier-tir");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).not.toHaveAttribute("loading");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("taille 20 px par défaut, className surchargeable", () => {
    const { rerender } = render(<IconeAtelier atelier="vitesse" />);
    expect(screen.getByTestId("icone-atelier-vitesse")).toHaveClass("h-5", "w-5", "object-contain");

    rerender(<IconeAtelier atelier="vitesse" className="h-4 w-4" />);
    expect(screen.getByTestId("icone-atelier-vitesse")).toHaveClass("h-4", "w-4");
    expect(screen.getByTestId("icone-atelier-vitesse")).not.toHaveClass("h-5");
  });
});
