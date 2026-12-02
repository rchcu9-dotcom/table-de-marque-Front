import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import DureesPenaliteForm from "../DureesPenaliteForm";
import type { ParametresSportifs } from "../../../api/parametresSportifs";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.3 : durée par défaut du type, réglable par édition.

const PARAMETRES: ParametresSportifs = {
  editionId: 2027,
  dureeSurfacageMin: 20,
  dureeMatchPouleMin: 27,
  dureeMatchFinalMin: 33,
  dureeInterMatchMin: null,
  delaiMinActivite: null,
  nbPatinoires: null,
  nbPoules: null,
  nbEquipesParPoule: null,
  nbEquipesQualifieesParPoule: null,
  formatPhaseFinale: null,
  reglesTieBreak: null,
  nbPlacesMax: 16,
  dureesPenaliteSecondes: { mineure: 120, majeure: 300, meconduite: 600, autre: 90 },
};

const champ = (libelle: string) => screen.getByLabelText(libelle) as HTMLInputElement;

describe("DureesPenaliteForm", () => {
  it("un champ par type, en minutes (pas de 0,5, 0,5 à 20), libellés connus sinon code", () => {
    render(<DureesPenaliteForm parametres={PARAMETRES} onSave={vi.fn()} isSaving={false} />);
    expect(screen.getByRole("form", { name: "Durées des pénalités" })).toBeInTheDocument();
    expect(champ("Mineure (min)")).toHaveValue(2);
    expect(champ("Majeure (min)")).toHaveValue(5);
    expect(champ("Méconduite (min)")).toHaveValue(10);
    expect(champ("autre (min)")).toHaveValue(1.5);
    expect(champ("Mineure (min)")).toHaveAttribute("step", "0.5");
    expect(champ("Mineure (min)")).toHaveAttribute("min", "0.5");
    expect(champ("Mineure (min)")).toHaveAttribute("max", "20");
  });

  it("mineure U11 = 1 min : enregistre toutes les durées en secondes", () => {
    const onSave = vi.fn();
    render(<DureesPenaliteForm parametres={PARAMETRES} onSave={onSave} isSaving={false} />);
    fireEvent.change(champ("Mineure (min)"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(onSave).toHaveBeenCalledWith({
      dureesPenaliteSecondes: { mineure: 60, majeure: 300, meconduite: 600, autre: 90 },
    });
  });

  it.each(["0.25", "21", "1.2", ""])("valeur %s : message, bouton désactivé, aucun envoi", (valeur) => {
    const onSave = vi.fn();
    render(<DureesPenaliteForm parametres={PARAMETRES} onSave={onSave} isSaving={false} />);
    fireEvent.change(champ("Majeure (min)"), { target: { value: valeur } });
    expect(screen.getByRole("alert")).toHaveTextContent("Durée invalide : de 0,5 à 20 min, par pas de 0,5 min.");
    expect(champ("Majeure (min)")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("form", { name: "Durées des pénalités" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("enregistrement en cours : bouton désactivé", () => {
    render(<DureesPenaliteForm parametres={PARAMETRES} onSave={vi.fn()} isSaving />);
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  });

  it("lecture seule (formule figée) : champs désactivés, pas de bouton", () => {
    render(<DureesPenaliteForm parametres={PARAMETRES} onSave={vi.fn()} isSaving={false} readOnly />);
    expect(champ("Mineure (min)")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Enregistrer" })).not.toBeInTheDocument();
  });

  it("aucun type (back antérieur) : rien n'est rendu", () => {
    const { container, rerender } = render(
      <DureesPenaliteForm parametres={{ ...PARAMETRES, dureesPenaliteSecondes: undefined }} onSave={vi.fn()} isSaving={false} />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<DureesPenaliteForm parametres={{ ...PARAMETRES, dureesPenaliteSecondes: {} }} onSave={vi.fn()} isSaving={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
