import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import ParametresTemporelsForm from "../ParametresTemporelsForm";
import type { ParametresSportifs } from "../../../api/parametresSportifs";

const PARAMETRES: ParametresSportifs = {
  editionId: 1,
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
};

describe("ParametresTemporelsForm", () => {
  it("pré-remplit les champs avec les valeurs des paramètres fournis", () => {
    render(<ParametresTemporelsForm parametres={PARAMETRES} onSave={vi.fn()} isSaving={false} />);
    expect(screen.getByDisplayValue("20")).toBeInTheDocument();
    expect(screen.getByDisplayValue("27")).toBeInTheDocument();
    expect(screen.getByDisplayValue("33")).toBeInTheDocument();
  });

  it("soumet les valeurs modifiées, avec null pour les champs optionnels laissés vides", () => {
    const onSave = vi.fn();
    render(<ParametresTemporelsForm parametres={PARAMETRES} onSave={onSave} isSaving={false} />);

    fireEvent.change(screen.getByDisplayValue("27"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        dureeMatchPouleMin: 30,
        dureeInterMatchMin: null,
        nbPatinoires: null,
      }),
    );
  });

  it("transmet un battement inter-match saisi comme nombre", () => {
    const onSave = vi.fn();
    render(<ParametresTemporelsForm parametres={PARAMETRES} onSave={onSave} isSaving={false} />);

    fireEvent.change(screen.getByLabelText("Battement inter-match (min)"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dureeInterMatchMin: 5 }));
  });

  it("désactive le bouton d'enregistrement pendant la sauvegarde", () => {
    render(<ParametresTemporelsForm parametres={PARAMETRES} onSave={vi.fn()} isSaving={true} />);
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  });

  it("readOnly : masque le bouton Enregistrer et désactive tous les champs", () => {
    render(
      <ParametresTemporelsForm parametres={PARAMETRES} onSave={vi.fn()} isSaving={false} readOnly />,
    );
    expect(screen.queryByRole("button", { name: "Enregistrer" })).not.toBeInTheDocument();
    for (const input of screen.getAllByRole("spinbutton")) {
      expect(input).toBeDisabled();
    }
  });
});

describe("ParametresTemporelsForm — ordonnancement sur la patinoire", () => {
  it("pré-remplit N, le surfaçage avant finale et le délai de clôture (valeurs 2027)", () => {
    render(
      <ParametresTemporelsForm
        parametres={{ ...PARAMETRES, surfacageTousLesNMatchs: 4, surfacageAvantFinale: true, delaiClotureClassementMin: 43 }}
        onSave={vi.fn()}
        isSaving={false}
      />,
    );
    expect(screen.getByLabelText("Surfaçage tous les N matchs")).toHaveValue(4);
    expect(screen.getByLabelText(/Délai de clôture des classements/)).toHaveValue(43);
    expect(screen.getByLabelText(/Surfaçage avant la finale/)).toBeChecked();
  });

  it("champs absents (back plus ancien) : vides et case décochée ; envoyés à null / false", () => {
    const onSave = vi.fn();
    render(<ParametresTemporelsForm parametres={PARAMETRES} onSave={onSave} isSaving={false} />);
    expect(screen.getByLabelText("Surfaçage tous les N matchs")).toHaveValue(null);
    expect(screen.getByPlaceholderText("vide = après chaque match")).toBeInTheDocument();
    expect(screen.getByLabelText(/Surfaçage avant la finale/)).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ surfacageTousLesNMatchs: null, surfacageAvantFinale: false, delaiClotureClassementMin: null }),
    );
  });

  it("soumet les 3 paramètres saisis", () => {
    const onSave = vi.fn();
    render(<ParametresTemporelsForm parametres={PARAMETRES} onSave={onSave} isSaving={false} />);
    fireEvent.change(screen.getByLabelText("Surfaçage tous les N matchs"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText(/Délai de clôture des classements/), { target: { value: "43" } });
    fireEvent.click(screen.getByLabelText(/Surfaçage avant la finale/));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ surfacageTousLesNMatchs: 4, surfacageAvantFinale: true, delaiClotureClassementMin: 43 }),
    );
  });

  it("vider N après une valeur : renvoyé à null (retour au surfaçage après chaque match)", () => {
    const onSave = vi.fn();
    render(
      <ParametresTemporelsForm parametres={{ ...PARAMETRES, surfacageTousLesNMatchs: 4 }} onSave={onSave} isSaving={false} />,
    );
    fireEvent.change(screen.getByLabelText("Surfaçage tous les N matchs"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ surfacageTousLesNMatchs: null }));
  });

  it("readOnly : la case « Surfaçage avant la finale » est aussi désactivée", () => {
    render(<ParametresTemporelsForm parametres={PARAMETRES} onSave={vi.fn()} isSaving={false} readOnly />);
    expect(screen.getByLabelText(/Surfaçage avant la finale/)).toBeDisabled();
    expect(screen.getByLabelText(/Délai de clôture des classements/)).toBeDisabled();
  });
});

