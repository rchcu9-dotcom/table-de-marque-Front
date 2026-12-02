import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";

vi.mock("../../../../../api/tableDeMarque", () => ({
  fetchValidation: vi.fn(),
  validerResultat: vi.fn(),
  rouvrirResultat: vi.fn(),
}));

import * as api from "../../../../../api/tableDeMarque";
import { ServerError } from "../../../../../api/errors";
import type { EffectifsMatch, ImpactResultat, ValidationInfo } from "../../../../../api/tableDeMarque";
import type { Controle } from "../../../../../utils/controlesSaisie";
import ValidationPanel from "../ValidationPanel";
import ImpactPanel from "../ImpactPanel";
import RouvrirDialog from "../RouvrirDialog";
import AuditValidation from "../AuditValidation";

// docs/specs/tdm-validation-resultat-et-impact.md §2.1 (valider), §2.3 (impact), §2.4 (rouvrir), §2.5 (audit).

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

const EFFECTIFS: EffectifsMatch = {
  equipe1: { equipeId: 1, nom: "Rennes", joueurs: [], coachs: [] },
  equipe2: { equipeId: 7, nom: "Angers", joueurs: [], coachs: [] },
};

function info(extra: Partial<ValidationInfo> = {}): ValidationInfo {
  return {
    numMatch: 41,
    etat: "TERMINE",
    validation: null,
    aElimination: false,
    tabRequis: false,
    equipes: { equipeId1: 1, equipe1Nom: "Rennes", equipeId2: 7, equipe2Nom: "Angers" },
    blocages: [],
    audit: [],
    ...extra,
  };
}

const IMPACT: ImpactResultat = {
  numMatch: 29,
  pouleCode: "A",
  classement: [
    { equipeNom: "Rennes", rangAvant: 2, rangApres: 1, joues: 5, points: 8, diff: 6, variation: "monte" },
    { equipeNom: "Brest", rangAvant: 1, rangApres: 2, joues: 5, points: 7, diff: -1, variation: "descend" },
    { equipeNom: "Nantes", rangAvant: 3, rangApres: 3, joues: 5, points: 4, diff: 0, variation: "stable" },
  ],
  placesAttribuees: [{ slotId: 1, numMatch: 31, cote: 1, libellePlaceholder: "1er Poule A", equipeNom: "Rennes" }],
  placesEnAttente: [{ slotId: 9, numMatch: 37, cote: 1, libellePlaceholder: "1er Poule C", equipeNom: null, raison: "Égalité non départagée" }],
  erreurResolution: null,
};

function rendre(ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  return qc;
}

function panneau(o: Partial<Parameters<typeof ValidationPanel>[0]> = {}) {
  const props = {
    numMatch: 41,
    token: "tok",
    score1: 3,
    score2: 1,
    effectifs: EFFECTIFS,
    controles: [] as Controle[],
    onAller: vi.fn(),
    onDebut: vi.fn(),
    onValide: vi.fn(),
    onEchec: vi.fn(),
    ...o,
  };
  rendre(<ValidationPanel {...props} />);
  return props;
}

const bouton = () => screen.getByRole("button", { name: "Valider le résultat" });
const initiales = () => screen.getByRole("textbox", { name: "Initiales de l'arbitre" });

describe("ValidationPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked(api.fetchValidation).mockResolvedValue(info());
    mocked(api.validerResultat).mockResolvedValue({ matchLive: { etat: "VALIDE", score1Cache: 3, score2Cache: 1 }, impact: IMPACT });
  });

  it("récapitulatif du score et état de validation lu avec le token", async () => {
    panneau();
    expect(screen.getByTestId("validation-score")).toHaveTextContent("Rennes 3 – 1 Angers");
    await waitFor(() => expect(api.fetchValidation).toHaveBeenCalledWith(41, "tok"));
  });

  it("initiales obligatoires (2 à 4 lettres), saisies en majuscules, maxLength 4", async () => {
    panneau();
    await waitFor(() => expect(api.fetchValidation).toHaveBeenCalled());
    expect(bouton()).toBeDisabled();
    expect(screen.getByTestId("validation-manque")).toHaveTextContent("saisir les initiales de l'arbitre");
    expect(initiales()).toHaveAttribute("maxLength", "4");

    fireEvent.change(initiales(), { target: { value: "j" } });
    expect(initiales()).toHaveValue("J");
    expect(initiales()).toHaveAttribute("aria-invalid", "true");
    expect(bouton()).toBeDisabled();

    fireEvent.change(initiales(), { target: { value: "jd" } });
    expect(initiales()).toHaveValue("JD");
    await waitFor(() => expect(bouton()).toBeEnabled());
    expect(screen.queryByTestId("validation-manque")).not.toBeInTheDocument();
  });

  it("Valider : appelle l'API, signale le début puis remonte l'impact", async () => {
    const p = panneau();
    fireEvent.change(initiales(), { target: { value: "jd" } });
    await waitFor(() => expect(bouton()).toBeEnabled());

    fireEvent.click(bouton());

    expect(p.onDebut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(p.onValide).toHaveBeenCalledWith(IMPACT));
    expect(api.validerResultat).toHaveBeenCalledWith(41, { initiales: "JD" }, "tok");
  });

  it("match à élimination à égalité : choix du vainqueur aux tirs au but obligatoire (critère 3)", async () => {
    mocked(api.fetchValidation).mockResolvedValue(info({ aElimination: true, tabRequis: true }));
    panneau({ score1: 2, score2: 2 });
    fireEvent.change(initiales(), { target: { value: "AB" } });

    const groupe = await screen.findByRole("group", { name: "Vainqueur aux tirs au but" });
    expect(groupe).toBeInTheDocument();
    expect(screen.getByText(/Égalité \(2–2\) dans un match à élimination/)).toBeInTheDocument();
    expect(bouton()).toBeDisabled();
    expect(screen.getByTestId("validation-manque")).toHaveTextContent("désigner le vainqueur aux tirs au but");

    const angers = screen.getByRole("button", { name: "Angers" });
    expect(angers).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(angers);
    expect(angers).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Rennes" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(bouton());
    await waitFor(() => expect(api.validerResultat).toHaveBeenCalledWith(41, { initiales: "AB", vainqueurTabEquipeId: 7 }, "tok"));
  });

  it("pas de tirs au but hors élimination, même à égalité", async () => {
    panneau({ score1: 2, score2: 2 });
    await waitFor(() => expect(api.fetchValidation).toHaveBeenCalled());
    expect(screen.queryByRole("group", { name: "Vainqueur aux tirs au but" })).not.toBeInTheDocument();
  });

  it("contrôles bloquants du front : liste, « Aller à l'événement », validation impossible", async () => {
    const controles: Controle[] = [
      { code: "PASSEUR_EGAL_BUTEUR", niveau: "bloquant", message: "Le passeur ne peut pas être le buteur.", cible: { type: "but", id: 5 } },
      { code: "DOUBLON_PROBABLE", niveau: "avertissement", message: "Doublon ?", cible: { type: "but", id: 6 } },
    ] as Controle[];
    const p = panneau({ controles });
    fireEvent.change(initiales(), { target: { value: "JD" } });

    const alerte = screen.getByTestId("validation-bloquants");
    expect(alerte).toHaveTextContent("Le passeur ne peut pas être le buteur.");
    expect(alerte).not.toHaveTextContent("Doublon ?");
    expect(bouton()).toBeDisabled();
    expect(screen.getByTestId("validation-manque")).toHaveTextContent("corriger les contrôles bloquants");

    fireEvent.click(screen.getByRole("button", { name: "Aller à l'événement" }));
    expect(p.onAller).toHaveBeenCalledWith({ type: "but", id: 5 });
  });

  it("blocages renvoyés par le back (sans bloquant au front) : affichés aussi", async () => {
    mocked(api.fetchValidation).mockResolvedValue(
      info({ blocages: [{ code: "JOUEUR_HORS_FEUILLE", message: "Joueur hors feuille.", cible: { type: "penalite", id: 8 } }] }),
    );
    const p = panneau();

    expect(await screen.findByText("Joueur hors feuille.")).toBeInTheDocument();
    fireEvent.change(initiales(), { target: { value: "JD" } });
    expect(bouton()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Aller à l'événement" }));
    expect(p.onAller).toHaveBeenCalledWith({ type: "penalite", id: 8 });
  });

  it("refus du back (400, 409, 422) affiché tel quel, onEchec appelé, l'état est relu", async () => {
    mocked(api.validerResultat).mockRejectedValue(
      new ServerError(400, "Match à élimination à égalité (2–2) : indique le vainqueur aux tirs au but."),
    );
    const p = panneau();
    fireEvent.change(initiales(), { target: { value: "JD" } });
    await waitFor(() => expect(bouton()).toBeEnabled());

    fireEvent.click(bouton());

    expect(await screen.findByRole("alert")).toHaveTextContent("indique le vainqueur aux tirs au but");
    expect(p.onEchec).toHaveBeenCalledTimes(1);
    expect(p.onValide).not.toHaveBeenCalled();
    await waitFor(() => expect(api.fetchValidation).toHaveBeenCalledTimes(2));
  });

  it("bouton désactivé tant que l'état de validation n'est pas chargé", async () => {
    mocked(api.fetchValidation).mockReturnValue(new Promise(() => {}));
    panneau();
    fireEvent.change(initiales(), { target: { value: "JD" } });
    expect(bouton()).toBeDisabled();
  });

  it("historique d'audit affiché sous le bouton", async () => {
    mocked(api.fetchValidation).mockResolvedValue(
      info({ audit: [{ action: "ROUVRIR", initiales: null, motif: "Erreur de buteur", score1: 3, score2: 1, vainqueurTabEquipeId: null, createdAt: "2027-05-15T08:50:00.000Z" }] }),
    );
    panneau();
    expect(await screen.findByTestId("audit-validation")).toHaveTextContent("Erreur de buteur");
  });
});

describe("ImpactPanel", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("classement avant/après avec flèches (data-variation)", () => {
    render(<ImpactPanel impact={IMPACT} onTermine={vi.fn()} />);

    expect(screen.getByRole("table", { name: "Classement Poule A" })).toBeInTheDocument();
    const rennes = screen.getByTestId("impact-ligne-Rennes");
    expect(rennes).toHaveAttribute("data-variation", "monte");
    expect(rennes).toHaveTextContent("1 ▲");
    expect(rennes).toHaveTextContent("+6");
    expect(screen.getByLabelText("monte")).toHaveTextContent("▲");
    expect(screen.getByTestId("impact-ligne-Brest")).toHaveAttribute("data-variation", "descend");
    expect(screen.getByTestId("impact-ligne-Brest")).toHaveTextContent("▼");
    expect(screen.getByTestId("impact-ligne-Nantes")).toHaveAttribute("data-variation", "stable");
  });

  it("places attribuées et places en attente avec raison", () => {
    render(<ImpactPanel impact={IMPACT} onTermine={vi.fn()} />);

    expect(screen.getByTestId("impact-places-attribuees")).toHaveTextContent("N°31 : 1er Poule A → Rennes");
    expect(screen.getByTestId("impact-places-en-attente")).toHaveTextContent("N°37 : 1er Poule C · Égalité non départagée");
  });

  it("hors poule, sans place : pas de tableau, message « aucune place »", () => {
    render(
      <ImpactPanel impact={{ ...IMPACT, pouleCode: null, classement: [], placesAttribuees: [], placesEnAttente: [] }} onTermine={vi.fn()} />,
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByTestId("impact-aucune-place")).toHaveTextContent("Aucune place attribuée par ce résultat.");
    expect(screen.queryByTestId("impact-places-en-attente")).not.toBeInTheDocument();
  });

  it("erreur de résolution affichée", () => {
    render(<ImpactPanel impact={{ ...IMPACT, erreurResolution: "Résolution des places à relancer" }} onTermine={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Résolution des places à relancer");
  });

  it("« Passer au match suivant » : compte à rebours de 30 s puis bascule automatique", () => {
    const onTermine = vi.fn();
    render(<ImpactPanel impact={IMPACT} onTermine={onTermine} />);
    const passer = screen.getByRole("button", { name: /Passer au match suivant/ });
    expect(passer).toHaveTextContent("(30 s)");

    act(() => vi.advanceTimersByTime(10_000));
    expect(passer).toHaveTextContent("(20 s)");
    expect(onTermine).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(20_000));
    expect(onTermine).toHaveBeenCalled();
    expect(passer).toHaveTextContent("(0 s)");
  });

  it("clic sur « Passer au match suivant » : bascule immédiate", () => {
    const onTermine = vi.fn();
    render(<ImpactPanel impact={IMPACT} onTermine={onTermine} />);
    fireEvent.click(screen.getByRole("button", { name: /Passer au match suivant/ }));
    expect(onTermine).toHaveBeenCalledTimes(1);
  });

  it("« Rouvrir pour correction » seulement si fourni", () => {
    const onRouvrir = vi.fn();
    const { unmount } = render(<ImpactPanel impact={IMPACT} onTermine={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Rouvrir pour correction" })).not.toBeInTheDocument();
    unmount();

    render(<ImpactPanel impact={IMPACT} onTermine={vi.fn()} onRouvrir={onRouvrir} />);
    fireEvent.click(screen.getByRole("button", { name: "Rouvrir pour correction" }));
    expect(onRouvrir).toHaveBeenCalled();
  });
});

describe("RouvrirDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  function dialogue() {
    const onFerme = vi.fn();
    const onRouvert = vi.fn();
    rendre(<RouvrirDialog numMatch={29} token="tok" onFerme={onFerme} onRouvert={onRouvert} />);
    return { onFerme, onRouvert };
  }
  const motif = () => screen.getByRole("textbox", { name: "Motif de la réouverture" });
  const rouvrir = () => screen.getByRole("button", { name: "Rouvrir pour correction" });

  it("dialogue accessible, motif obligatoire de 5 caractères avec compteur", () => {
    dialogue();
    expect(screen.getByRole("dialog", { name: "Rouvrir le N°29 pour correction" })).toHaveAttribute("aria-modal", "true");
    expect(rouvrir()).toBeDisabled();
    expect(screen.getByText("0 / 5 caractères minimum")).toBeInTheDocument();

    fireEvent.change(motif(), { target: { value: "  abcd  " } });
    expect(screen.getByText("4 / 5 caractères minimum")).toBeInTheDocument();
    expect(rouvrir()).toBeDisabled();

    fireEvent.change(motif(), { target: { value: "Erreur de buteur" } });
    expect(rouvrir()).toBeEnabled();
    expect(motif()).toHaveAttribute("maxLength", "500");
  });

  it("succès : motif trimé envoyé, onRouvert avec la réponse", async () => {
    const reponse = { matchLive: { etat: "TERMINE", score1Cache: 3, score2Cache: 1 }, placesRetirees: [], placesConservees: [] };
    mocked(api.rouvrirResultat).mockResolvedValue(reponse);
    const { onRouvert } = dialogue();

    fireEvent.change(motif(), { target: { value: "  Erreur de buteur " } });
    fireEvent.click(rouvrir());

    await waitFor(() => expect(onRouvert).toHaveBeenCalled());
    expect(onRouvert.mock.calls[0][0]).toEqual(reponse);
    expect(api.rouvrirResultat).toHaveBeenCalledWith(29, "Erreur de buteur", "tok");
  });

  it("409 RESULTAT_UTILISE : matchs bloquants et renvoi vers l'administration (critère 4)", async () => {
    mocked(api.rouvrirResultat).mockRejectedValue(
      new ServerError(409, "Le N°33 a déjà commencé : la correction se fait depuis l'administration, par un organisateur."),
    );
    const { onRouvert } = dialogue();

    fireEvent.change(motif(), { target: { value: "Erreur de buteur" } });
    fireEvent.click(rouvrir());

    const alerte = await screen.findByRole("alert");
    expect(alerte).toHaveTextContent("Le N°33 a déjà commencé");
    expect(alerte).toHaveTextContent("Correction depuis l'administration (organisateur).");
    expect(onRouvert).not.toHaveBeenCalled();
  });

  it("autre 409 (état) : message seul, sans renvoi vers l'administration", async () => {
    mocked(api.rouvrirResultat).mockRejectedValue(new ServerError(409, "Seul un résultat validé peut être rouvert."));
    dialogue();

    fireEvent.change(motif(), { target: { value: "Erreur de buteur" } });
    fireEvent.click(rouvrir());

    const alerte = await screen.findByRole("alert");
    expect(alerte).toHaveTextContent("Seul un résultat validé peut être rouvert.");
    expect(alerte).not.toHaveTextContent("administration");
  });

  it("Annuler ferme le dialogue sans appel", () => {
    const { onFerme } = dialogue();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onFerme).toHaveBeenCalled();
    expect(api.rouvrirResultat).not.toHaveBeenCalled();
  });
});

describe("AuditValidation", () => {
  it("validé par… et rouvert à… avec motif, dans l'ordre reçu", () => {
    render(
      <AuditValidation
        audit={[
          { action: "ROUVRIR", initiales: null, motif: "Erreur de buteur", score1: 3, score2: 1, vainqueurTabEquipeId: null, createdAt: "2027-05-15T08:50:00.000Z" },
          { action: "VALIDER", initiales: "JD", motif: null, score1: 3, score2: 1, vainqueurTabEquipeId: null, createdAt: "2027-05-15T08:42:00.000Z" },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent(/^Rouvert à \d{2}:\d{2} : Erreur de buteur$/);
    expect(items[1]).toHaveTextContent(/^Validé par JD à \d{2}:\d{2} \(3–1\)$/);
  });

  it("vide : rien n'est rendu", () => {
    const { container } = render(<AuditValidation audit={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
