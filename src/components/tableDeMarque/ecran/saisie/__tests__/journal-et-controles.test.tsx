import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import JournalMatch from "../JournalMatch";
import ControlesPanel from "../ControlesPanel";
import PastilleControles from "../PastilleControles";
import OngletsDirect from "../OngletsDirect";
import ToastsAnnulation from "../ToastsAnnulation";
import PenalitesEnCours from "../PenalitesEnCours";
import { cleEvenement, idCorrige, idLigneEvenement } from "../evenements";
import type { Controle } from "../../../../../utils/controlesSaisie";
import { but, EFFECTIFS, NANTES, penalite, RENNES } from "../../../../../utils/__tests__/saisie.fixture";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.4 et §2.5.

describe("evenements", () => {
  it("clés, identifiants DOM et id corrigé", () => {
    expect(cleEvenement({ type: "but", but: but(3) })).toBe("but-3");
    expect(cleEvenement({ type: "penalite", penalite: penalite(4) })).toBe("penalite-4");
    expect(idLigneEvenement("but", 3)).toBe("evt-but-3");
    expect(idCorrige(null)).toBeUndefined();
    expect(idCorrige({ type: "but", equipeId: 10 })).toBeUndefined();
    expect(idCorrige({ type: "but", equipeId: 10, but: but(3) })).toBe(3);
    expect(idCorrige({ type: "penalite", equipeId: 10, penalite: penalite(4) })).toBe(4);
  });
});

describe("JournalMatch", () => {
  const buts = [
    but(1, { tempsJeuSecondes: 400, buteurId: 109, assist1Id: 112, assist2Id: 104 }),
    but(2, { equipeId: 20, buteurId: 207, tempsJeuSecondes: 100 }),
  ];
  const penalites = [penalite(3, { equipeId: 20, joueurId: 205, typePenaliteCode: "mineure", dureeSecondes: 90, tempsJeuDebut: 250 })];

  function rendre(props: Partial<ComponentProps<typeof JournalMatch>> = {}) {
    const handlers = { onCorriger: vi.fn(), onSupprimer: vi.fn(), onAnnuler: vi.fn() };
    render(
      <JournalMatch
        buts={buts}
        penalites={penalites}
        effectifs={EFFECTIFS}
        controles={[]}
        actif
        estEnAttente={() => false}
        {...handlers}
        {...props}
      />,
    );
    return handlers;
  }

  it("vide : « Aucun événement saisi. »", () => {
    rendre({ buts: [], penalites: [] });
    expect(screen.getByText("Aucun événement saisi.")).toBeInTheDocument();
  });

  it("buts et pénalités dans l'ordre du temps de jeu, avec ids cibles et textes", () => {
    rendre();
    const lignes = within(screen.getByRole("list", { name: "Journal du match" })).getAllByRole("listitem");
    expect(lignes.map((l) => l.id)).toEqual(["evt-but-2", "evt-penalite-3", "evt-but-1"]);
    expect(lignes[0]).toHaveTextContent("01:40Nantes");
    expect(lignes[0]).toHaveTextContent("But · n°7");
    expect(lignes[1]).toHaveTextContent("Pénalité · n°5 · mineure 1 min 30");
    expect(lignes[2]).toHaveTextContent("But · n°9 (passes n°12, n°4)");
    expect(screen.getByTestId("journal-but-1")).toBe(lignes[2]);
  });

  it("à temps égal : ordre des ids", () => {
    rendre({ buts: [but(9, { tempsJeuSecondes: 60 }), but(8, { tempsJeuSecondes: 60 })], penalites: [] });
    expect(screen.getAllByRole("listitem").map((l) => l.id)).toEqual(["evt-but-8", "evt-but-9"]);
  });

  it("« Corriger » et « Supprimer » transmettent l'événement", () => {
    const h = rendre();
    const ligne = screen.getByTestId("journal-penalite-3");
    fireEvent.click(within(ligne).getByRole("button", { name: "Corriger" }));
    expect(h.onCorriger).toHaveBeenCalledWith(expect.objectContaining({ type: "penalite", penalite: penalites[0] }));
    fireEvent.click(within(screen.getByTestId("journal-but-1")).getByRole("button", { name: "Supprimer" }));
    expect(h.onSupprimer).toHaveBeenCalledWith(expect.objectContaining({ type: "but", but: buts[0] }));
  });

  it("saisie fermée (chrono en marche) : « Corriger » et « Supprimer » inactifs", () => {
    rendre({ actif: false });
    for (const nom of ["Corriger", "Supprimer"])
      for (const b of screen.getAllByRole("button", { name: nom })) expect(b).toBeDisabled();
  });

  it("suppression en attente : ligne barrée, « Annuler » à la place des actions", () => {
    const h = rendre({ estEnAttente: (cle) => cle === "but-1" });
    const ligne = screen.getByTestId("journal-but-1");
    expect(ligne).toHaveClass("opacity-60");
    expect(within(ligne).getByText(/But · n°9/)).toHaveClass("line-through");
    expect(within(ligne).queryByRole("button", { name: "Supprimer" })).not.toBeInTheDocument();
    fireEvent.click(within(ligne).getByRole("button", { name: "Annuler" }));
    expect(h.onAnnuler).toHaveBeenCalledWith("but-1");
    expect(within(screen.getByTestId("journal-but-2")).getByRole("button", { name: "Supprimer" })).toBeInTheDocument();
  });

  it("marqueur de contrôle par ligne (bloquant prioritaire sur alerte)", () => {
    const controles: Controle[] = [
      { code: "DOUBLON_PROBABLE", niveau: "alerte", message: "", cible: { type: "but", id: 1 } },
      { code: "JOUEUR_HORS_FEUILLE", niveau: "bloquant", message: "", cible: { type: "but", id: 1 } },
      { code: "JOUEUR_DEJA_PENALISE", niveau: "alerte", message: "", cible: { type: "penalite", id: 3 } },
      { code: "DOUBLON_PROBABLE", niveau: "alerte", message: "", cible: { type: "penalite", id: 2 } },
    ];
    rendre({ controles });
    expect(screen.getByTestId("journal-but-1")).toHaveAttribute("data-controle", "bloquant");
    expect(screen.getByTestId("journal-penalite-3")).toHaveAttribute("data-controle", "alerte");
    // Une cible « pénalité 2 » ne marque pas le but 2.
    expect(screen.getByTestId("journal-but-2")).not.toHaveAttribute("data-controle");
  });

  it("joueur absent de la feuille : « n°? »", () => {
    rendre({ buts: [but(1, { buteurId: 999 })], penalites: [] });
    expect(screen.getByTestId("journal-but-1")).toHaveTextContent("But · n°?");
  });
});

describe("ControlesPanel", () => {
  const bloquant: Controle = {
    code: "JOUEUR_HORS_FEUILLE",
    niveau: "bloquant",
    message: "Le buteur n'est pas sur la feuille de match de Rennes.",
    cible: { type: "but", id: 3 },
  };
  const fin: Controle = { code: "FIN_AVANT_90_POURCENT", niveau: "alerte", message: "Chrono arrêté à 20:00", cible: null };

  it("aucun contrôle : message vert", () => {
    render(<ControlesPanel controles={[]} onAller={vi.fn()} />);
    expect(screen.getByTestId("controles-ok")).toHaveTextContent("Aucun problème détecté dans la saisie.");
  });

  it("liste avec niveau ; « Aller à l'événement » renvoie la cible", () => {
    const onAller = vi.fn();
    render(<ControlesPanel controles={[bloquant, fin]} onAller={onAller} />);
    const ligne = screen.getByTestId("controle-JOUEUR_HORS_FEUILLE");
    expect(ligne).toHaveAttribute("data-niveau", "bloquant");
    expect(ligne).toHaveTextContent("Bloquant · Le buteur n'est pas sur la feuille de match de Rennes.");
    fireEvent.click(within(ligne).getByRole("button", { name: "Aller à l'événement" }));
    expect(onAller).toHaveBeenCalledWith({ type: "but", id: 3 });
  });

  it("contrôle sans cible (fin de match) : pas de lien", () => {
    render(<ControlesPanel controles={[fin]} onAller={vi.fn()} />);
    const ligne = screen.getByTestId("controle-FIN_AVANT_90_POURCENT");
    expect(ligne).toHaveTextContent("Alerte · Chrono arrêté à 20:00");
    expect(within(ligne).queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("PastilleControles", () => {
  it.each([
    ["rouge", 2, "bg-red-500", "2 contrôle bloquants"],
    ["orange", 1, "bg-amber-500", "1 alerte"],
    ["vert", 0, "bg-emerald-500", "aucun contrôle"],
  ] as const)("%s", (niveau, nombre, classe, libelle) => {
    render(<PastilleControles niveau={niveau} nombre={nombre} />);
    const p = screen.getByTestId("pastille-controles");
    expect(p).toHaveAttribute("data-niveau", niveau);
    expect(p).toHaveClass(classe);
    expect(p).toHaveAttribute("aria-label", libelle);
  });
});

describe("OngletsDirect", () => {
  it("tablist « Saisie » / « Contrôles » avec la pastille sur « Contrôles »", () => {
    const onChange = vi.fn();
    render(<OngletsDirect onglet="saisie" onChange={onChange} pastille={<span data-testid="p" />} />);
    const onglets = within(screen.getByRole("tablist")).getAllByRole("tab");
    expect(onglets.map((o) => o.textContent)).toEqual(["Saisie", "Contrôles"]);
    expect(onglets[0]).toHaveAttribute("aria-selected", "true");
    expect(onglets[1]).toHaveAttribute("aria-controls", "panneau-controles");
    expect(within(onglets[1]).getByTestId("p")).toBeInTheDocument();
    fireEvent.click(onglets[1]);
    expect(onChange).toHaveBeenCalledWith("controles");
  });
});

describe("ToastsAnnulation", () => {
  it("rien en attente : rien n'est rendu", () => {
    const { container } = render(<ToastsAnnulation enAttente={[]} onAnnuler={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("un toast role=status par suppression, « Annuler », barre de 8 s, sans débordement", () => {
    const onAnnuler = vi.fn();
    render(
      <ToastsAnnulation
        enAttente={[
          { cle: "but-1", libelle: "But de Rennes (05:00) supprimé", executer: vi.fn() },
          { cle: "penalite-2", libelle: "Pénalité de Nantes (03:20) supprimée", executer: vi.fn() },
        ]}
        onAnnuler={onAnnuler}
      />,
    );
    const toasts = screen.getAllByRole("status");
    expect(toasts).toHaveLength(2);
    const t = screen.getByTestId("toast-but-1");
    expect(t).toHaveTextContent("But de Rennes (05:00) supprimé");
    expect(t).toHaveClass("max-w-[min(100%,24rem)]", "w-full");
    expect(t.querySelector(".tdm-toast-barre")?.getAttribute("style")).toContain("--tdm-toast-duree: 8000ms");
    fireEvent.click(within(t).getByRole("button", { name: "Annuler" }));
    expect(onAnnuler).toHaveBeenCalledWith("but-1");
  });
});

describe("PenalitesEnCours", () => {
  it("comptes à rebours mm:ss de l'équipe seulement", () => {
    render(
      <PenalitesEnCours
        equipe={RENNES}
        enCours={[
          { id: 1, equipeId: 10, joueurId: 109, restantSecondes: 45 },
          { id: 2, equipeId: 20, joueurId: 205, restantSecondes: 30 },
          { id: 3, equipeId: 10, joueurId: 999, restantSecondes: 90 },
        ]}
      />,
    );
    const liste = screen.getByTestId("penalites-en-cours-10");
    expect(within(liste).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["n°9 00:45", "n°? 01:30"]);
  });

  it("aucune pénalité pour l'équipe : rien", () => {
    const { container } = render(<PenalitesEnCours equipe={NANTES} enCours={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
