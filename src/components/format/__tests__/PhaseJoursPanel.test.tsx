import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import PhaseJoursPanel from "../PhaseJoursPanel";
import type { FormatGraphe, FormatGroupe, FormatPhaseJour } from "../../../api/formatGraphe";
import type { EditionJour } from "../../../api/parametresSportifs";

/** Panneau « Jours des phases » (spec planning-phase-sur-plusieurs-jours, P11). */

const JOURS: EditionJour[] = [
  // Ordre inversé : le panneau trie par numeroJour.
  { id: 2, editionId: 2, numeroJour: 2, date: "2027-05-30", heureDebut: "", heureFin: "", typeJournee: "5V5" },
  { id: 1, editionId: 2, numeroJour: 1, date: "2027-05-29", heureDebut: "", heureFin: "", typeJournee: "5V5" },
];

function groupe(id: number, phaseId: number, nom: string, ordre: number, nbPlaces: number): FormatGroupe {
  return {
    id,
    phaseId,
    nom,
    ordre,
    places: Array.from({ length: nbPlaces }, (_, i) => ({
      id: id * 100 + i,
      groupeId: id,
      position: i + 1,
      origine: "ALIAS" as const,
      aliasLabel: null,
      lienEntrantId: null,
    })),
    liens: [],
  };
}

function graphe(joursBrassage: FormatPhaseJour[] = []): FormatGraphe {
  return {
    editionId: 2,
    phases: [
      { id: 7, editionId: 2, nom: "Finales", ordre: 2, joursIds: [2], jours: [{ editionJourId: 2, nbTours: null }] },
      {
        id: 5,
        editionId: 2,
        nom: "Brassage",
        ordre: 1,
        joursIds: joursBrassage.map((j) => j.editionJourId),
        jours: joursBrassage,
      },
    ],
    groupes: [groupe(12, 5, "Poule A", 1, 6), groupe(13, 5, "Poule B", 2, 6), groupe(21, 7, "Finale", 1, 2)],
    liens: [],
    modifieManuellement: false,
    genereDepuisPreset: null,
  };
}

function monter(g: FormatGraphe, { readOnly = false, jours = JOURS } = {}) {
  const props = {
    onAssocier: vi.fn(),
    onDissocier: vi.fn(),
    onModifierTours: vi.fn(),
  };
  const utils = render(<PhaseJoursPanel graphe={g} jours={jours} readOnly={readOnly} {...props} />);
  return { ...utils, ...props };
}

const brassage = () => screen.getByRole("region", { name: "Jours de la phase Brassage" });
const finales = () => screen.getByRole("region", { name: "Jours de la phase Finales" });

describe("PhaseJoursPanel", () => {
  it("une section par phase dans l'ordre, une case par jour libellée « J1 — sam. 29/05 »", () => {
    monter(graphe());
    const sections = within(screen.getByRole("region", { name: "Jours des phases" })).getAllByRole("region");
    expect(sections.map((s) => s.getAttribute("aria-label"))).toEqual([
      "Jours de la phase Brassage",
      "Jours de la phase Finales",
    ]);
    const cases = within(brassage()).getAllByRole("checkbox");
    expect(cases.map((c) => c.closest("label")?.textContent)).toEqual(["J1 — sam. 29/05", "J2 — dim. 30/05"]);
    expect(cases.every((c) => !(c as HTMLInputElement).checked)).toBe(true);
  });

  it("cocher un jour associe ; décocher dissocie", () => {
    const { onAssocier, onDissocier } = monter(graphe([{ editionJourId: 1, nbTours: null }]));
    fireEvent.click(within(brassage()).getByRole("checkbox", { name: "J2 — dim. 30/05" }));
    expect(onAssocier).toHaveBeenCalledWith(5, 2);
    fireEvent.click(within(brassage()).getByRole("checkbox", { name: "J1 — sam. 29/05" }));
    expect(onDissocier).toHaveBeenCalledWith(5, 1);
  });

  it("champ « Tours le J… » uniquement pour une phase avec poules et un jour associé", () => {
    monter(graphe([{ editionJourId: 1, nbTours: null }]));
    expect(within(brassage()).getByRole("spinbutton", { name: "Tours le J1" })).toBeInTheDocument();
    expect(within(brassage()).queryByRole("spinbutton", { name: "Tours le J2" })).toBeNull();
    // Finales : groupes à 2 places, pas de poule, pas de champ.
    expect(within(finales()).queryByRole("spinbutton")).toBeNull();
    expect(within(finales()).getByRole("checkbox", { name: "J2 — dim. 30/05" })).toBeChecked();
  });

  it("rappel du total des poules et répartition automatique sans saisie", () => {
    monter(
      graphe([
        { editionJourId: 1, nbTours: null },
        { editionJourId: 2, nbTours: null },
      ]),
    );
    expect(within(brassage()).getByText("Poule A : 6 équipes → 5 tours ; Poule B : 6 équipes → 5 tours")).toBeInTheDocument();
    expect(within(brassage()).getByText("5 tours, réparti automatiquement à la simulation.")).toBeInTheDocument();
    expect(within(brassage()).getByRole("spinbutton", { name: "Tours le J1" })).toHaveValue(null);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("J1 = 4, J2 = 1 : somme affichée, pas d'avertissement", () => {
    monter(
      graphe([
        { editionJourId: 1, nbTours: 4 },
        { editionJourId: 2, nbTours: 1 },
      ]),
    );
    expect(within(brassage()).getByText("Tours saisis : 5 / 5")).toBeInTheDocument();
    expect(within(brassage()).getByRole("spinbutton", { name: "Tours le J1" })).toHaveValue(4);
    expect(within(brassage()).getByRole("spinbutton", { name: "Tours le J2" })).toHaveValue(1);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("J1 = 4, J2 = 2 : avertissement role=status avec la somme et le total", () => {
    monter(
      graphe([
        { editionJourId: 1, nbTours: 4 },
        { editionJourId: 2, nbTours: 2 },
      ]),
    );
    expect(within(brassage()).getByText("Tours saisis : 6 / 5")).toBeInTheDocument();
    expect(within(brassage()).getByRole("status")).toHaveTextContent(
      "Somme des tours saisis (6) différente du nombre de tours de la phase (5) : la simulation sera refusée.",
    );
  });

  it("saisie validée à la sortie du champ (un seul appel, pas un par chiffre)", () => {
    const { onModifierTours } = monter(graphe([{ editionJourId: 1, nbTours: null }]));
    const champ = within(brassage()).getByRole("spinbutton", { name: "Tours le J1" });
    fireEvent.change(champ, { target: { value: "4" } });
    expect(onModifierTours).not.toHaveBeenCalled();
    fireEvent.blur(champ);
    expect(onModifierTours).toHaveBeenCalledTimes(1);
    expect(onModifierTours).toHaveBeenCalledWith(5, 1, 4);
  });

  it("Entrée valide la saisie", () => {
    const { onModifierTours } = monter(graphe([{ editionJourId: 1, nbTours: null }]));
    const champ = within(brassage()).getByRole("spinbutton", { name: "Tours le J1" });
    champ.focus();
    fireEvent.change(champ, { target: { value: "5" } });
    fireEvent.keyDown(champ, { key: "Enter" });
    expect(onModifierTours).toHaveBeenCalledWith(5, 1, 5);
  });

  it("champ vidé : null (retour à l'automatique)", () => {
    const { onModifierTours } = monter(graphe([{ editionJourId: 1, nbTours: 4 }]));
    const champ = within(brassage()).getByRole("spinbutton", { name: "Tours le J1" });
    fireEvent.change(champ, { target: { value: "" } });
    fireEvent.blur(champ);
    expect(onModifierTours).toHaveBeenCalledWith(5, 1, null);
  });

  it("valeur inchangée : aucun appel", () => {
    const { onModifierTours } = monter(graphe([{ editionJourId: 1, nbTours: 4 }]));
    fireEvent.blur(within(brassage()).getByRole("spinbutton", { name: "Tours le J1" }));
    expect(onModifierTours).not.toHaveBeenCalled();
  });

  it.each(["51", "2.5"])("valeur hors bornes ou non entière (%s) : annulée, rien n'est envoyé", (saisie) => {
    const { onModifierTours } = monter(graphe([{ editionJourId: 1, nbTours: 4 }]));
    const champ = within(brassage()).getByRole("spinbutton", { name: "Tours le J1" });
    fireEvent.change(champ, { target: { value: saisie } });
    fireEvent.blur(champ);
    expect(onModifierTours).not.toHaveBeenCalled();
    expect(champ).toHaveValue(4);
  });

  it("la valeur enregistrée remplace le brouillon quand le graphe est rechargé", () => {
    const { rerender, onAssocier, onDissocier, onModifierTours } = monter(graphe([{ editionJourId: 1, nbTours: 3 }]));
    rerender(
      <PhaseJoursPanel
        graphe={graphe([{ editionJourId: 1, nbTours: 4 }])}
        jours={JOURS}
        readOnly={false}
        onAssocier={onAssocier}
        onDissocier={onDissocier}
        onModifierTours={onModifierTours}
      />,
    );
    expect(within(brassage()).getByRole("spinbutton", { name: "Tours le J1" })).toHaveValue(4);
  });

  it("lecture seule : cases et champs désactivés, pas d'indication de saisie", () => {
    monter(graphe([{ editionJourId: 1, nbTours: 4 }]), { readOnly: true });
    for (const c of screen.getAllByRole("checkbox")) expect(c).toBeDisabled();
    expect(within(brassage()).getByRole("spinbutton", { name: "Tours le J1" })).toBeDisabled();
    expect(screen.queryByText("Champ vide : répartition automatique.")).toBeNull();
  });

  it("aucun jour défini : message, pas de section de phase", () => {
    monter(graphe(), { jours: [] });
    expect(screen.getByText("Aucun jour de compétition défini pour cette édition (paramètres sportifs).")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Jours de la phase Brassage" })).toBeNull();
  });

  it("graphe sans phase : rien n'est rendu", () => {
    const { container } = monter({ ...graphe(), phases: [], groupes: [] });
    expect(container).toBeEmptyDOMElement();
  });

  it("back plus ancien (phase.jours absent) : jours associés via joursIds, champ vide", () => {
    const g = graphe();
    g.phases[1] = { ...g.phases[1], joursIds: [1], jours: undefined };
    monter(g);
    expect(within(brassage()).getByRole("checkbox", { name: "J1 — sam. 29/05" })).toBeChecked();
    expect(within(brassage()).getByRole("spinbutton", { name: "Tours le J1" })).toHaveValue(null);
  });
});
