import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import AlerteCoherencePresentation from "../AlerteCoherencePresentation";
import type { Incoherence } from "../../../utils/coherencePresentation";

/** Spec ux-infos-coherence-avec-formule R2 (Arch D4) : bandeau non bloquant de l'admin. */

const HEURES: Incoherence = {
  type: "HEURES",
  articleId: 7,
  articleTitre: "Présentation / Informations",
  champ: "description",
  langue: "fr",
  extrait: "Le tournoi se déroulera du Samedi 29 mai 2027 de 9:00 à 21:00",
  message: "21:00 ≠ 21:35 (fin du samedi)",
};

const JOUR_EN: Incoherence = {
  ...HEURES,
  type: "JOUR_INEXISTANT",
  champ: "faitsEn",
  langue: "en",
  extrait: "Day 3",
  message: "Jour 3 annoncé, le tournoi compte 2 jours",
};

const JETONS = [
  { jeton: "{{jour1.heureFin}}", valeur: "21:35" },
  { jeton: "{{nbMatchsMin}}", valeur: "" },
];

describe("AlerteCoherencePresentation", () => {
  it("structure indisponible : rien n'est rendu", () => {
    const { container } = render(
      <AlerteCoherencePresentation
        incoherences={[HEURES]}
        structureDisponible={false}
        jetons={JETONS}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("CA2 : une incohérence, avec message, article, champ, langue et extrait", () => {
    render(
      <AlerteCoherencePresentation
        incoherences={[HEURES]}
        structureDisponible
        jetons={[]}
      />,
    );
    const bandeau = screen.getByTestId("alerte-coherence");
    expect(bandeau).toHaveAttribute("role", "status");
    expect(bandeau).toHaveTextContent(
      "1 incohérence avec la formule du tournoi",
    );
    expect(bandeau).toHaveTextContent("Rien n'est bloqué");
    const item = screen.getByTestId("alerte-coherence-item");
    expect(item).toHaveTextContent("21:00 ≠ 21:35 (fin du samedi)");
    expect(item).toHaveTextContent(
      "Présentation / Informations · description (FR)",
    );
    expect(item).toHaveTextContent(
      "« Le tournoi se déroulera du Samedi 29 mai 2027 de 9:00 à 21:00 »",
    );
    expect(
      screen.queryByTestId("alerte-coherence-jetons"),
    ).not.toBeInTheDocument();
  });

  it("pluriel et libellé de champ anglais", () => {
    render(
      <AlerteCoherencePresentation
        incoherences={[HEURES, JOUR_EN]}
        structureDisponible
        jetons={[]}
      />,
    );
    expect(screen.getByTestId("alerte-coherence")).toHaveTextContent(
      "2 incohérences avec la formule du tournoi",
    );
    const items = screen.getAllByTestId("alerte-coherence-item");
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent("chiffres clés (EN)");
  });

  it("aucune incohérence : message de confirmation, pas de bandeau", () => {
    render(
      <AlerteCoherencePresentation
        incoherences={[]}
        structureDisponible
        jetons={JETONS}
      />,
    );
    expect(screen.getByTestId("alerte-coherence-ok")).toHaveTextContent(
      "Texte cohérent avec la formule du tournoi.",
    );
    expect(screen.queryByTestId("alerte-coherence")).not.toBeInTheDocument();
  });

  it("aide repliable : jetons et valeur actuelle (tiret si vide)", () => {
    render(
      <AlerteCoherencePresentation
        incoherences={[HEURES]}
        structureDisponible
        jetons={JETONS}
      />,
    );
    const aide = screen.getByTestId("alerte-coherence-jetons");
    expect(aide.tagName).toBe("DETAILS");
    fireEvent.click(within(aide).getByText(/Jetons disponibles/));
    const lignes = within(aide).getAllByRole("listitem");
    expect(lignes[0]).toHaveTextContent("{{jour1.heureFin}}21:35");
    expect(lignes[1]).toHaveTextContent("{{nbMatchsMin}}—");
  });
});
