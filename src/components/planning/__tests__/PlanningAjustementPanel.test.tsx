import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import PlanningAjustementPanel from "../PlanningAjustementPanel";
import type { SimulationResult } from "../../../api/planning";
import type { CibleAjustement } from "../../../utils/ajustementPlanning";

/** Spec planning-violations-4 (J10). Heures construites en local : indépendant du fuseau. */

const local = (h: number, m: number) => new Date(2026, 4, 23, h, m).toISOString();

const SIMULATION: SimulationResult = {
  id: "sim-1",
  editionId: 1,
  generatedAt: local(8, 0),
  score: { penalty: 0, slack: 0 },
  violations: [],
  equipes: [],
  matches: [
    {
      numMatch: 14,
      jour: 1,
      matchCase: 1,
      equipe1Ref: "ref:11",
      equipe1Nom: "Lyon",
      equipe2Ref: "ref:31",
      equipe2Nom: "Cergy",
      dateHeure: local(12, 0),
      dureeMin: 27,
      is3v3: false,
      poule: "A",
      phase: "BRASSAGE",
    },
  ],
  activites: [
    {
      creneauId: 3,
      activiteId: 1,
      activiteLabel: "Repas",
      equipeRef: "ref:11",
      equipeNom: "Lyon",
      debut: local(11, 15),
      fin: local(11, 47),
    },
  ],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
};

const REPAS: CibleAjustement = { kind: "activite", creneauId: 3, equipeRef: "ref:11" };
const MATCH: CibleAjustement = { kind: "match", numMatch: 14 };

function rendre(o: Partial<Parameters<typeof PlanningAjustementPanel>[0]> = {}) {
  const props = {
    simulation: SIMULATION,
    cibles: [REPAS],
    cible: REPAS,
    onChoisirCible: vi.fn(),
    onAppliquer: vi.fn(),
    onFermer: vi.fn(),
    enCours: false,
    ...o,
  };
  render(<PlanningAjustementPanel {...props} />);
  return props;
}

const champ = () => screen.getByLabelText("Heure de début") as HTMLInputElement;
const appliquer = () => screen.getByRole("button", { name: "Appliquer" });

describe("PlanningAjustementPanel", () => {
  it("dialogue nommé d'après l'élément, heure de début initiale, Appliquer désactivé tant que rien ne change", () => {
    rendre();
    expect(screen.getByRole("dialog", { name: "Ajuster Repas — Lyon" })).toBeInTheDocument();
    expect(champ().value).toBe("11:15");
    expect(appliquer()).toBeDisabled();
    expect(screen.queryByLabelText("Élément à déplacer")).not.toBeInTheDocument();
  });

  it("raccourcis : −15 −15 −5 = 35 min plus tôt, sans appliquer ; puis Appliquer envoie le nouveau début (jour inchangé)", () => {
    const props = rendre();
    fireEvent.click(screen.getByRole("button", { name: "Avancer de 15 min" }));
    fireEvent.click(screen.getByRole("button", { name: "Avancer de 15 min" }));
    fireEvent.click(screen.getByRole("button", { name: "Avancer de 5 min" }));
    expect(champ().value).toBe("10:40");
    expect(props.onAppliquer).not.toHaveBeenCalled();

    fireEvent.click(appliquer());

    expect(props.onAppliquer).toHaveBeenCalledWith(REPAS, local(10, 40));
  });

  it("raccourcis + et libellés −15 −5 +5 +15", () => {
    rendre();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(
      expect.arrayContaining(["−15", "−5", "+5", "+15"]),
    );
    fireEvent.click(screen.getByRole("button", { name: "Retarder de 15 min" }));
    fireEvent.click(screen.getByRole("button", { name: "Retarder de 5 min" }));
    expect(champ().value).toBe("11:35");
  });

  it("saisie directe de l'heure", () => {
    const props = rendre();
    fireEvent.change(champ(), { target: { value: "13:05" } });
    fireEvent.click(appliquer());
    expect(props.onAppliquer).toHaveBeenCalledWith(REPAS, local(13, 5));
  });

  it("revenir à l'heure d'origine redésactive Appliquer ; champ vide aussi", () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Retarder de 5 min" }));
    expect(appliquer()).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Avancer de 5 min" }));
    expect(appliquer()).toBeDisabled();
    fireEvent.change(champ(), { target: { value: "" } });
    expect(appliquer()).toBeDisabled();
    // Raccourci sans heure : sans effet.
    fireEvent.click(screen.getByRole("button", { name: "Retarder de 5 min" }));
    expect(champ().value).toBe("");
  });

  it("pendant la requête : Appliquer désactivé", () => {
    rendre({ enCours: true });
    fireEvent.click(screen.getByRole("button", { name: "Retarder de 5 min" }));
    expect(appliquer()).toBeDisabled();
  });

  it("match : libellé et heure du match", () => {
    rendre({ cibles: [MATCH], cible: MATCH });
    expect(screen.getByRole("dialog", { name: "Ajuster Match n°14 — Lyon / Cergy" })).toBeInTheDocument();
    expect(champ().value).toBe("12:00");
  });

  it("plusieurs cibles : sélecteur « Élément à déplacer »", () => {
    const props = rendre({ cibles: [REPAS, MATCH], cible: REPAS });
    const select = screen.getByLabelText("Élément à déplacer") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["Repas — Lyon", "Match n°14 — Lyon / Cergy"]);
    expect(select.value).toBe("a:3:ref:11");

    fireEvent.change(select, { target: { value: "m:14" } });

    expect(props.onChoisirCible).toHaveBeenCalledWith(MATCH);
  });

  it("Fermer, et Échap qui ne remonte pas à la page", () => {
    const props = rendre();
    const surDocument = vi.fn();
    document.addEventListener("keydown", surDocument);

    fireEvent.keyDown(champ(), { key: "Escape" });
    expect(props.onFermer).toHaveBeenCalledTimes(1);
    expect(surDocument).not.toHaveBeenCalled();

    fireEvent.keyDown(champ(), { key: "Enter" });
    expect(props.onFermer).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(props.onFermer).toHaveBeenCalledTimes(2);
    document.removeEventListener("keydown", surDocument);
  });

  it("cible absente de la simulation : rien n'est rendu", () => {
    rendre({ cibles: [{ kind: "match", numMatch: 99 }], cible: { kind: "match", numMatch: 99 } });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("feature 5 (K12) : children rendus dans le dialogue, sous les champs", () => {
    rendre({ children: <section aria-label="Suggestions de correction">détail</section> });

    const dialog = screen.getByRole("dialog", { name: "Ajuster Repas — Lyon" });
    const detail = screen.getByRole("region", { name: "Suggestions de correction" });
    expect(dialog).toContainElement(detail);
    expect(
      screen.getByLabelText("Heure de début").compareDocumentPosition(detail) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("sans children : aucun détail", () => {
    rendre();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});
