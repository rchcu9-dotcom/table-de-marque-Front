import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ChampTempsJeu from "../ChampTempsJeu";
import { but, penalite } from "../../../../../utils/__tests__/saisie.fixture";
import { tempsDepart } from "../evenements";

// docs/specs/tdm-saisie-chrono-en-marche-et-couleurs-statut.md §2.2.
const champ = () => screen.getByLabelText("Temps de jeu");
const rendre = (initial: number | null, fige: number | null = null) => {
  const onChange = vi.fn();
  render(<ChampTempsJeu initial={initial} fige={fige} max={1620} onChange={onChange} />);
  return onChange;
};

describe("ChampTempsJeu", () => {
  it("chrono arrêté : pré-rempli, sans bouton de reprise", () => {
    rendre(300);
    expect(champ()).toHaveValue("05:00");
    expect(screen.queryByTestId("reprendre-temps")).not.toBeInTheDocument();
  });

  it("chrono en marche : vide et obligatoire, sans erreur avant la première frappe", () => {
    rendre(null, 725);
    expect(champ()).toHaveValue("");
    expect(champ()).toHaveAttribute("aria-required", "true");
    expect(champ()).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText(/Format attendu/)).not.toBeInTheDocument();
  });

  it("« Reprendre 12:05 » remplit le champ en un appui", () => {
    const onChange = rendre(null, 725);
    fireEvent.click(screen.getByRole("button", { name: "Reprendre 12:05" }));
    expect(champ()).toHaveValue("12:05");
    expect(onChange).toHaveBeenLastCalledWith(725);
  });

  it("frappe incomplète, puis champ vidé : erreur de format", () => {
    const onChange = rendre(null, 725);
    fireEvent.change(champ(), { target: { value: "4:5" } });
    expect(screen.getByText(/Format attendu/)).toBeInTheDocument();
    fireEvent.change(champ(), { target: { value: "" } });
    expect(screen.getByText(/Format attendu/)).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith(null);
    fireEvent.change(champ(), { target: { value: "4:58" } });
    expect(screen.queryByText(/Format attendu/)).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith(298);
  });

  it("après la fin du temps réglementaire : message explicite", () => {
    rendre(null, 1700);
    fireEvent.click(screen.getByTestId("reprendre-temps"));
    expect(screen.getByText("Après la fin du temps réglementaire (27:00).")).toBeInTheDocument();
  });
});

describe("tempsDepart", () => {
  const ouverture = (chronoEnMarche: boolean) => ({ tempsSecondes: 725, chronoEnMarche });
  it.each(["but", "penalite"] as const)("ajout (%s) : pré-rempli à l'arrêt, figé en marche", (type) => {
    expect(tempsDepart({ type, equipeId: 10, ouverture: ouverture(false) })).toEqual({ initial: 725, fige: null });
    expect(tempsDepart({ type, equipeId: 10, ouverture: ouverture(true) })).toEqual({ initial: null, fige: 725 });
  });

  it("correction : temps de l'événement, même chrono en marche et même à 0", () => {
    expect(tempsDepart({ type: "but", equipeId: 10, but: but(1, { tempsJeuSecondes: 0 }), ouverture: ouverture(true) })).toEqual({
      initial: 0,
      fige: null,
    });
    expect(tempsDepart({ type: "penalite", equipeId: 10, penalite: penalite(1) })).toEqual({ initial: 200, fige: null });
  });

  it("sans chrono connu : champ vide, rien à reprendre", () => {
    expect(tempsDepart({ type: "but", equipeId: 10 })).toEqual({ initial: null, fige: null });
  });
});
