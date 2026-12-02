import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

import PlanningViolationsBanner from "../PlanningViolationsBanner";
import type { ViolationPlanning } from "../../../api/planning";

describe("PlanningViolationsBanner", () => {
  it("affiche un message positif quand il n'y a aucune violation", () => {
    render(<PlanningViolationsBanner violations={[]} />);
    expect(screen.getByText("Aucune violation de contrainte.")).toBeInTheDocument();
  });

  it("affiche le nombre de violations et leur liste", () => {
    render(
      <PlanningViolationsBanner
        violations={["real:1 : chevauchement match/match (10 min)", "2 équipe(s) fictive(s) présente(s)"]}
      />,
    );
    expect(screen.getByText("2 violation(s)")).toBeInTheDocument();
    expect(screen.getByText(/chevauchement match\/match/)).toBeInTheDocument();
    expect(screen.getByText(/équipe\(s\) fictive\(s\)/)).toBeInTheDocument();
  });
});

// ─── Spec planning-violations-3 (S12, critère 3) ──────────────────────────────

const v = (o: Partial<ViolationPlanning> & Pick<ViolationPlanning, "id" | "type" | "gravite" | "message">): ViolationPlanning => ({
  jour: 1,
  equipe: null,
  elements: [],
  exigeMin: null,
  constateMin: null,
  manqueMin: null,
  ...o,
});

// Ordre du back : délais avant chevauchements (tri chronologique), pour vérifier le regroupement.
const DETAILS: ViolationPlanning[] = [
  v({ id: "DELAI:1", type: "DELAI", gravite: "avertissement", message: "Lyon — J1 : délai court" }),
  v({ id: "CHEV:1", type: "CHEVAUCHEMENT", gravite: "bloquante", message: "Neuilly — J1 : chevauche A" }),
  v({ id: "HORS:1", type: "HORS_HORAIRES", gravite: "avertissement", message: "Match n°3 hors horaires" }),
  v({ id: "CHEV:2", type: "CHEVAUCHEMENT", gravite: "bloquante", message: "Évry — J1 : chevauche B" }),
];
const TEXTES = DETAILS.map((d) => d.message);

describe("PlanningViolationsBanner — violations structurées", () => {
  it("sans details (back plus ancien) : repli texte identique, ni groupes ni boutons", () => {
    render(<PlanningViolationsBanner violations={TEXTES} />);
    expect(screen.getByText("4 violation(s)")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("en-tête : total, bloquantes et avertissements", () => {
    render(<PlanningViolationsBanner violations={TEXTES} details={DETAILS} />);
    expect(screen.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeInTheDocument();
  });

  it("singulier dans l'en-tête", () => {
    render(<PlanningViolationsBanner violations={[TEXTES[0], TEXTES[1]]} details={[DETAILS[0], DETAILS[1]]} />);
    expect(screen.getByText("2 violation(s) : 1 bloquante, 1 avertissement")).toBeInTheDocument();
  });

  it("un groupe par type avec compteur, bloquants d'abord", () => {
    const { container } = render(<PlanningViolationsBanner violations={TEXTES} details={DETAILS} />);
    const types = Array.from(container.querySelectorAll("section[data-type]")).map((s) =>
      s.getAttribute("data-type"),
    );
    expect(types).toEqual(["CHEVAUCHEMENT", "DELAI", "HORS_HORAIRES"]);
    expect(screen.getByRole("button", { name: /Chevauchements \(2\)/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /Délais insuffisants \(1\)/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Hors horaires \(1\)/ })).toBeInTheDocument();

    const chevauchements = container.querySelector("section[data-type='CHEVAUCHEMENT']") as HTMLElement;
    expect(
      within(chevauchements)
        .getAllByRole("button", { pressed: false })
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Neuilly — J1 : chevauche A", "Évry — J1 : chevauche B"]);
  });

  it("couleurs : rouge pour une bloquante, ambre pour un avertissement", () => {
    render(<PlanningViolationsBanner violations={TEXTES} details={DETAILS} />);
    const bloquante = screen.getByRole("button", { name: "Neuilly — J1 : chevauche A" });
    const avertissement = screen.getByRole("button", { name: "Lyon — J1 : délai court" });
    expect(bloquante).toHaveAttribute("data-gravite", "bloquante");
    expect(bloquante.className).toMatch(/text-red-/);
    expect(avertissement).toHaveAttribute("data-gravite", "avertissement");
    expect(avertissement.className).toMatch(/text-amber-/);
  });

  it("cadre ambre quand il n'y a que des avertissements", () => {
    const { container } = render(
      <PlanningViolationsBanner violations={[TEXTES[0]]} details={[DETAILS[0]]} />,
    );
    expect((container.firstChild as HTMLElement).className).toMatch(/border-amber-700/);
  });

  it("repli d'un groupe : aria-expanded et lignes masquées, puis réouverture", () => {
    render(<PlanningViolationsBanner violations={TEXTES} details={DETAILS} />);
    const entete = screen.getByRole("button", { name: /Chevauchements \(2\)/ });
    fireEvent.click(entete);
    expect(entete).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Neuilly — J1 : chevauche A" })).not.toBeInTheDocument();
    // Les autres groupes restent ouverts.
    expect(screen.getByRole("button", { name: "Lyon — J1 : délai court" })).toBeInTheDocument();
    fireEvent.click(entete);
    expect(entete).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Neuilly — J1 : chevauche A" })).toBeInTheDocument();
  });

  it("clic sur une violation : onSelect(id) ; ligne sélectionnée aria-pressed", () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <PlanningViolationsBanner violations={TEXTES} details={DETAILS} onSelect={onSelect} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Évry — J1 : chevauche B" }));
    expect(onSelect).toHaveBeenCalledWith("CHEV:2");

    rerender(
      <PlanningViolationsBanner violations={TEXTES} details={DETAILS} selectionId="CHEV:2" onSelect={onSelect} />,
    );
    expect(screen.getByRole("button", { name: "Évry — J1 : chevauche B" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Neuilly — J1 : chevauche A" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("second clic sur la violation sélectionnée : onSelect(null)", () => {
    const onSelect = vi.fn();
    render(
      <PlanningViolationsBanner violations={TEXTES} details={DETAILS} selectionId="CHEV:2" onSelect={onSelect} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Évry — J1 : chevauche B" }));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("homonymes (S6) : deux lignes de même texte, clés distinctes, ids distincts", () => {
    const homonymes = [
      v({ id: "CHEV:ref:1", type: "CHEVAUCHEMENT", gravite: "bloquante", message: "Lyon — J1 : même texte" }),
      v({ id: "CHEV:ref:2", type: "CHEVAUCHEMENT", gravite: "bloquante", message: "Lyon — J1 : même texte" }),
    ];
    const onSelect = vi.fn();
    render(
      <PlanningViolationsBanner
        violations={homonymes.map((h) => h.message)}
        details={homonymes}
        onSelect={onSelect}
      />,
    );
    const lignes = screen.getAllByRole("button", { name: "Lyon — J1 : même texte" });
    expect(lignes).toHaveLength(2);
    fireEvent.click(lignes[1]);
    expect(onSelect).toHaveBeenCalledWith("CHEV:ref:2");
  });

  it("details vide et aucune violation : message vert", () => {
    render(<PlanningViolationsBanner violations={[]} details={[]} />);
    expect(screen.getByText("Aucune violation de contrainte.")).toBeInTheDocument();
  });
});

// ─── Spec planning-violations-4 (J13) : bouton « Corriger » ───────────────────

describe("PlanningViolationsBanner — Corriger", () => {
  const REPAS = {
    kind: "activite" as const,
    activiteId: 1,
    label: "Repas",
    creneauId: 3,
    equipeRef: "ref:11",
    debut: "2026-05-23T09:15:00.000Z",
    fin: "2026-05-23T09:47:00.000Z",
  };
  const MATCH = { kind: "match" as const, numMatch: 14, debut: "2026-05-23T10:00:00.000Z", fin: "2026-05-23T10:27:00.000Z", patinoire: null };
  const SURF = { kind: "surfacage" as const, jour: 1, patinoire: 1, debut: "2026-05-23T08:00:00.000Z", fin: "2026-05-23T08:20:00.000Z" };
  const DELAI = v({ id: "DELAI:ref:11", type: "DELAI", gravite: "avertissement", message: "Lyon — J1 : délai", elements: [REPAS, MATCH] });
  const FICTIVES = v({ id: "EQUIPES_FICTIVES", type: "EQUIPES_FICTIVES", gravite: "bloquante", message: "2 équipe(s) fictive(s)" });
  const SURFACAGE_SEUL = v({ id: "SURF", type: "PATINOIRE", gravite: "bloquante", message: "surfaçage seul", elements: [SURF] });
  const TOUS = [DELAI, FICTIVES, SURFACAGE_SEUL];

  it("bouton « Corriger : <message> » frère de la ligne (jamais imbriqué), qui appelle onCorriger(violation)", () => {
    const onCorriger = vi.fn();
    const onSelect = vi.fn();
    render(
      <PlanningViolationsBanner violations={TOUS.map((x) => x.message)} details={TOUS} onCorriger={onCorriger} onSelect={onSelect} />,
    );
    const corriger = screen.getByRole("button", { name: "Corriger : Lyon — J1 : délai" });
    const ligne = screen.getByRole("button", { name: "Lyon — J1 : délai" });
    expect(corriger).toHaveTextContent("Corriger");
    expect(ligne.contains(corriger)).toBe(false);
    expect(corriger.closest("li")).toBe(ligne.closest("li"));

    fireEvent.click(corriger);

    expect(onCorriger).toHaveBeenCalledWith(DELAI);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("aucun bouton pour une violation sans match ni activité (équipes fictives, surfaçage seul)", () => {
    render(<PlanningViolationsBanner violations={TOUS.map((x) => x.message)} details={TOUS} onCorriger={vi.fn()} />);
    expect(screen.getAllByRole("button", { name: /^Corriger : / })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Corriger : 2 équipe(s) fictive(s)" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Corriger : surfaçage seul" })).not.toBeInTheDocument();
  });

  it("sans onCorriger : aucun bouton « Corriger » (rendu de la feature 3)", () => {
    render(<PlanningViolationsBanner violations={TOUS.map((x) => x.message)} details={TOUS} />);
    expect(screen.queryByRole("button", { name: /Corriger/ })).not.toBeInTheDocument();
  });

  it("repli texte (sans details) : aucun bouton « Corriger »", () => {
    render(<PlanningViolationsBanner violations={TOUS.map((x) => x.message)} onCorriger={vi.fn()} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
