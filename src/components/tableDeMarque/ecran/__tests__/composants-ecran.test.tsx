import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";

vi.mock("../../../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  fetchEffectifsMatch: vi.fn(),
  annoncerMatch: vi.fn(),
  demarrerMatch: vi.fn(),
  pauserMatch: vi.fn(),
  terminerMatch: vi.fn(),
  ajouterBut: vi.fn(),
  ajouterPenalite: vi.fn(),
  supprimerBut: vi.fn(),
  supprimerPenalite: vi.fn(),
  modifierBut: vi.fn(),
  modifierPenalite: vi.fn(),
  fetchReglesMatch: vi.fn(),
  editerChrono: vi.fn(),
  fetchValidation: vi.fn(),
  validerResultat: vi.fn(),
  rouvrirResultat: vi.fn(),
}));
vi.mock("../../../../api/tableDeMarquePreparation", () => ({
  fetchMatchPreparation: vi.fn(),
  mettreAJourPreparation: vi.fn(),
}));
vi.mock("../../../../api/classement", () => ({
  fetchClassementByMatch: vi.fn(),
  fetchClassementByPoule: vi.fn(),
  fetchJ3FinalSquares: vi.fn(),
}));

import * as prepApi from "../../../../api/tableDeMarquePreparation";
import * as classementApi from "../../../../api/classement";
import * as tdmApi from "../../../../api/tableDeMarque";
import type { EquipeEffectifs, MatchLiveDetail } from "../../../../api/tableDeMarque";
import type { SaisieOuverte } from "../saisie/evenements";
import { MESSAGE_AVANT_DEMARRAGE } from "../../../../utils/saisie";
import {
  but as unBut,
  ctx as unCtx,
  detail,
  EFFECTIFS,
  penalite as unePenalite,
  REGLES,
} from "../../../../utils/__tests__/saisie.fixture";
import BandeauMode from "../BandeauMode";
import CarteFilSurfacage from "../CarteFilSurfacage";
import CarteFilMatch from "../CarteFilMatch";
import FilDeGlace from "../FilDeGlace";
import NomEquipe from "../NomEquipe";
import DernierResultatCard from "../DernierResultatCard";
import ProchainMatchCard from "../ProchainMatchCard";
import ClassementPouleCompact from "../ClassementPouleCompact";
import PaveSaisie from "../PaveSaisie";
import ModeEnDirect from "../ModeEnDirect";
import ModeEntreDeux from "../ModeEntreDeux";
import { reglesMatchQueryKey } from "../../../../hooks/useReglesMatch";
import { agenda2027, iso, match } from "../../../../utils/__tests__/agenda-2027.fixture";

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

function rendre(ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const rennesNantes = match(29, "10:08", {
  equipe1: { nom: "Rennes", connue: true },
  equipe2: { nom: "Nantes", connue: true },
});

const joueur = { id: 7, nom: "Martin", prenom: "Léo", numero: 7, poste: "AVANT" };
const eq = (equipeId: number, nom: string): EquipeEffectifs => ({ equipeId, nom, joueurs: [joueur], coachs: [] });

function live(etat: string, extra: Partial<MatchLiveDetail> = {}, ml: Partial<MatchLiveDetail["matchLive"]> = {}): MatchLiveDetail {
  return {
    matchLive: {
      numMatch: 29,
      etat: etat as MatchLiveDetail["matchLive"]["etat"],
      tempsEcouleSecondes: 125,
      chronoEnCours: false,
      chronoDerniereMajAt: null,
      score1Cache: 2,
      score2Cache: 1,
      createdAt: "2027-05-22T08:00:00.000Z",
      updatedAt: "2027-05-22T08:00:00.000Z",
      ...ml,
    },
    buts: [],
    penalites: [],
    ...extra,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked(tdmApi.fetchReglesMatch).mockResolvedValue(REGLES);
  mocked(prepApi.fetchMatchPreparation).mockImplementation(async (n: number) => ({
    numMatch: n,
    equipe1: { connue: true, appeleeAt: null },
    equipe2: { connue: true, appeleeAt: null },
    feuillesVerifiees: false,
    arbitresPresents: false,
    complete: false,
    updatedAt: null,
  }));
});

describe("BandeauMode", () => {
  it("en direct : « En direct · N° · groupe · équipes · état du chrono »", () => {
    render(<BandeauMode mode="en-direct" match={rennesNantes} etat="EN_COURS" />);
    expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent(
      "En direct · N°29 · Poule A · Rennes – Nantes · chrono en marche",
    );
  });

  it.each([
    ["ANNONCE", "arret", "chrono à 0"],
    ["EN_COURS", "marche", "chrono en marche"],
    ["EN_PAUSE", "arret", "chrono arrêté"],
    ["TERMINE", "neutre", "match terminé · à valider"],
    ["VALIDE", "neutre", "résultat validé"],
  ])("critère 8 : en direct, état %s : ton %s, « %s » jamais tronqué", (etat, ton, texte) => {
    render(<BandeauMode mode="en-direct" match={rennesNantes} etat={etat} />);
    expect(screen.getByTestId("bandeau-en-direct")).toHaveAttribute("data-ton", ton);
    expect(screen.getByText(`· ${texte}`)).toHaveClass("shrink-0");
  });

  it("en direct sans poule (3v3) : pas de groupe affiché", () => {
    const m = match(120, "10:20", { pouleName: null, pouleCode: null, surface: "PG", competitionType: "3v3" });
    render(<BandeauMode mode="en-direct" match={m} etat="EN_COURS" />);
    expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("En direct · N°120 · Équipe 120A – Équipe 120B");
  });

  it("entre-deux : « Prochain sur la glace : N° à HH:MM »", () => {
    render(<BandeauMode mode="entre-deux" match={match(31, "11:45")} etat="PLANIFIE" />);
    expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("Prochain sur la glace : N°31 à 11:45");
    expect(screen.queryByTestId("bandeau-en-direct")).not.toBeInTheDocument();
  });

  it("entre-deux sans prochain match : message de fin", () => {
    render(<BandeauMode mode="entre-deux" match={null} etat="TERMINE" />);
    expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("Plus aucun match à venir sur cette glace");
  });
});

describe("CarteFilSurfacage", () => {
  it("carte hachurée « Glace fermée », début – fin", () => {
    render(<CarteFilSurfacage debut={iso("11:02")} fin={iso("11:45")} />);
    const carte = screen.getByTestId("fil-surfacage");
    expect(carte).toHaveClass("tdm-hachures");
    expect(carte).toHaveTextContent("Glace fermée");
    expect(carte).toHaveTextContent("Surfaçage 11:02 – 11:45");
  });

  it("fin inconnue : seulement l'heure de début", () => {
    render(<CarteFilSurfacage debut={iso("11:02")} fin={null} />);
    expect(screen.getByTestId("fil-surfacage").textContent).not.toContain("–");
  });
});

describe("CarteFilMatch", () => {
  const acquis = match(28, "09:21", { etat: "TERMINE", resultatAcquis: true, score1: 3, score2: 1 });

  it("précédent acquis : libellé et score", () => {
    rendre(<CarteFilMatch match={acquis} role="precedent" aVenir={false} ancreEnDirect etatAncre="EN_COURS" token="t" />);
    const carte = screen.getByTestId("fil-carte-28");
    expect(carte).toHaveAttribute("data-role", "precedent");
    expect(carte).toHaveTextContent("Précédent");
    expect(carte).toHaveTextContent("09:21");
    expect(carte).toHaveTextContent("3");
    expect(carte).toHaveTextContent("1");
  });

  it("précédent non acquis : aucun score affiché", () => {
    const m = match(28, "09:21", { etat: "EN_COURS", resultatAcquis: false, score1: 3, score2: 1 });
    rendre(<CarteFilMatch match={m} role="precedent" aVenir={false} ancreEnDirect etatAncre="EN_COURS" token="t" />);
    expect(screen.getByTestId("fil-carte-28").textContent).not.toMatch(/\d\s*$/);
    expect(screen.getByTestId("fil-carte-28").querySelectorAll(".font-bold")).toHaveLength(0);
  });

  it("précédent acquis sans score connu : aucun score affiché", () => {
    const m = { ...acquis, score1: null, score2: null };
    rendre(<CarteFilMatch match={m} role="precedent" aVenir={false} ancreEnDirect etatAncre="EN_COURS" token="t" />);
    expect(screen.getByTestId("fil-carte-28").querySelectorAll(".font-bold")).toHaveLength(0);
  });

  it("ancre : « En cours » en direct, « Prochain » entre deux matchs", () => {
    const { unmount } = rendre(<CarteFilMatch match={rennesNantes} role="ancre" aVenir={false} ancreEnDirect etatAncre="EN_COURS" token="t" />);
    expect(screen.getByTestId("fil-carte-29")).toHaveTextContent("En cours");
    unmount();
    rendre(<CarteFilMatch match={rennesNantes} role="ancre" aVenir={false} ancreEnDirect={false} etatAncre="EN_COURS" token="t" />);
    expect(screen.getByTestId("fil-carte-29")).toHaveTextContent("Prochain");
  });

  it("couleur : l'ancre en direct suit l'état affiché, pas celui (en retard) de l'agenda", () => {
    rendre(<CarteFilMatch match={{ ...rennesNantes, etat: "EN_PAUSE" }} role="ancre" aVenir={false} ancreEnDirect etatAncre="EN_COURS" token="t" />);
    expect(screen.getByTestId("fil-carte-29")).toHaveAttribute("data-ton", "marche");
  });

  it.each([
    ["ancre", false],
    ["precedent", true],
    ["suivant", true],
  ] as const)("couleur : aucune sur la carte %s (en direct : %s)", (role, enDirect) => {
    rendre(<CarteFilMatch match={rennesNantes} role={role} aVenir={false} ancreEnDirect={enDirect} etatAncre="EN_COURS" token="t" />);
    expect(screen.getByTestId("fil-carte-29")).not.toHaveAttribute("data-ton");
  });

  it("suivant à venir : « À suivre » et deux boutons « Appeler »", async () => {
    rendre(<CarteFilMatch match={rennesNantes} role="suivant" aVenir ancreEnDirect etatAncre="EN_COURS" token="t" />);
    expect(screen.getByTestId("fil-carte-29")).toHaveTextContent("À suivre");
    expect(await screen.findByRole("button", { name: "Appeler l'équipe Rennes au vestiaire" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Appeler l'équipe Nantes au vestiaire" })).toBeInTheDocument();
  });

  it("pas à venir : aucun bouton « Appeler » et aucune requête de préparation", () => {
    rendre(<CarteFilMatch match={rennesNantes} role="suivant" aVenir={false} ancreEnDirect etatAncre="EN_COURS" token="t" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(prepApi.fetchMatchPreparation).not.toHaveBeenCalled();
  });
});

describe("FilDeGlace", () => {
  it("match inconnu : rien n'est rendu", () => {
    const { container } = rendre(<FilDeGlace agenda={agenda2027()} numMatchAncre={999} mode="en-direct" etatAncre="EN_COURS" token="t" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("défilement interne : liste overflow-x-auto en min-w-0, cartes shrink-0", () => {
    rendre(<FilDeGlace agenda={agenda2027()} numMatchAncre={29} mode="en-direct" etatAncre="EN_COURS" token="t" />);
    const fil = screen.getByTestId("fil-de-glace");
    expect(fil).toHaveClass("overflow-x-auto", "min-w-0");
    for (const li of Array.from(fil.children)) expect(li).toHaveClass("shrink-0");
  });

  it("entre-deux : l'ancre non acquise porte les boutons « Appeler »", async () => {
    rendre(<FilDeGlace agenda={agenda2027()} numMatchAncre={29} mode="entre-deux" etatAncre="EN_COURS" token="t" />);
    const ancre = screen.getByTestId("fil-carte-29");
    expect(await within(ancre).findAllByRole("button", { name: /^Appeler/ })).toHaveLength(2);
  });

  it("en direct : l'ancre et le précédent n'ont aucun bouton « Appeler »", async () => {
    rendre(<FilDeGlace agenda={agenda2027()} numMatchAncre={29} mode="en-direct" etatAncre="EN_COURS" token="t" />);
    await within(screen.getByTestId("fil-carte-30")).findAllByRole("button", { name: /^Appeler/ });
    expect(within(screen.getByTestId("fil-carte-29")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("fil-carte-28")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("entre-deux sur un match acquis (ouvert volontairement) : pas de bouton « Appeler » sur l'ancre", () => {
    rendre(<FilDeGlace agenda={agenda2027()} numMatchAncre={28} mode="entre-deux" etatAncre="EN_COURS" token="t" />);
    expect(within(screen.getByTestId("fil-carte-28")).queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("NomEquipe", () => {
  it("équipe connue : nom en clair, infobulle = nom", () => {
    render(<NomEquipe equipe={{ nom: "Rennes", connue: true }} />);
    const el = screen.getByText("Rennes");
    expect(el).not.toHaveClass("italic");
    expect(el).toHaveAttribute("title", "Rennes");
  });

  it("place non résolue : italique, infobulle explicite", () => {
    render(<NomEquipe equipe={{ nom: "1er Poule A", connue: false }} />);
    const el = screen.getByText("1er Poule A");
    expect(el).toHaveClass("italic", "truncate");
    expect(el).toHaveAttribute("title", "Place non résolue : 1er Poule A");
  });
});

describe("DernierResultatCard", () => {
  it("N°, heure, équipes et score", () => {
    render(<DernierResultatCard match={agenda2027()[0] as ReturnType<typeof match>} />);
    const carte = screen.getByTestId("dernier-resultat-28");
    expect(carte).toHaveTextContent("Dernier résultat · N°28 · 09:21");
    expect(carte).toHaveTextContent("Brest");
    expect(carte).toHaveTextContent("3 – 1");
    expect(carte).toHaveTextContent("Tours");
  });

  it("score inconnu : tirets", () => {
    render(<DernierResultatCard match={match(28, "09:21", { resultatAcquis: true })} />);
    expect(screen.getByTestId("dernier-resultat-28")).toHaveTextContent("– – –");
  });

  // Feature 4 (tdm-validation-resultat-et-impact §2.4) : « Rouvrir pour correction ».
  it.each([
    ["match hérité (PLANIFIE, ETAT x)", { etat: "PLANIFIE" as const }, "t", true],
    ["résultat VALIDE sans token", { etat: "VALIDE" as const }, undefined, true],
    ["résultat VALIDE sans onRouvert", { etat: "VALIDE" as const }, "t", false],
  ])("%s : pas de bouton « Rouvrir »", (_cas, extra, token, avecCallback) => {
    rendre(
      <DernierResultatCard
        match={match(28, "09:21", { resultatAcquis: true, ...extra })}
        token={token}
        onRouvert={avecCallback ? vi.fn() : undefined}
      />,
    );
    expect(screen.queryByRole("button", { name: "Rouvrir pour correction" })).not.toBeInTheDocument();
  });

  it("résultat VALIDE : « Rouvrir pour correction » ouvre le dialogue ; succès → onRouvert(N°)", async () => {
    mocked(tdmApi.rouvrirResultat).mockResolvedValue({
      matchLive: { etat: "TERMINE", score1Cache: 3, score2Cache: 1 },
      placesRetirees: [],
      placesConservees: [],
    });
    const onRouvert = vi.fn();
    rendre(<DernierResultatCard match={match(28, "09:21", { etat: "VALIDE", resultatAcquis: true })} token="t" onRouvert={onRouvert} />);

    fireEvent.click(screen.getByRole("button", { name: "Rouvrir pour correction" }));
    const dialogue = screen.getByRole("dialog", { name: "Rouvrir le N°28 pour correction" });
    fireEvent.change(within(dialogue).getByRole("textbox"), { target: { value: "Erreur de buteur" } });
    fireEvent.click(within(dialogue).getByRole("button", { name: "Rouvrir pour correction" }));

    await waitFor(() => expect(onRouvert).toHaveBeenCalledWith(28));
    expect(tdmApi.rouvrirResultat).toHaveBeenCalledWith(28, "Erreur de buteur", "t");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.1.
  it("lien « Imprimer la feuille (après match) » dans un nouvel onglet", () => {
    render(<DernierResultatCard match={agenda2027()[0] as ReturnType<typeof match>} />);
    const lien = within(screen.getByTestId("dernier-resultat-28")).getByRole("link", { name: /Imprimer la feuille \(après match\)/ });
    expect(lien).toHaveAttribute("href", "/table-de-marque/feuille/28?version=apres");
    expect(lien).toHaveAttribute("target", "_blank");
  });

  it("Annuler ferme le dialogue sans rouvrir", () => {
    const onRouvert = vi.fn();
    rendre(<DernierResultatCard match={match(28, "09:21", { etat: "VALIDE", resultatAcquis: true })} token="t" onRouvert={onRouvert} />);

    fireEvent.click(screen.getByRole("button", { name: "Rouvrir pour correction" }));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onRouvert).not.toHaveBeenCalled();
  });
});

describe("ProchainMatchCard", () => {
  it("heure, N°, groupe, surfaçage qui précède et deux boutons « Appeler »", async () => {
    rendre(
      <ProchainMatchCard
        match={match(31, "11:45", { pouleName: "Poule B" })}
        surfacage={{ debut: iso("11:02"), fin: iso("11:45") }}
        token="t"
      />,
    );
    const carte = screen.getByTestId("prochain-match-31");
    expect(carte).toHaveTextContent("11:45");
    expect(carte).toHaveTextContent("N°31 · Poule B");
    expect(screen.getByTestId("prochain-surfacage")).toHaveTextContent(
      "Après le surfaçage de 11:02 (glace fermée jusqu'à 11:45)",
    );
    expect(await within(carte).findAllByRole("button", { name: /^Appeler/ })).toHaveLength(2);
  });

  it("sans surfaçage avant : pas de mention", () => {
    rendre(<ProchainMatchCard match={match(30, "10:35")} surfacage={null} token="t" />);
    expect(screen.queryByTestId("prochain-surfacage")).not.toBeInTheDocument();
  });

  // Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.1.
  it("lien « Imprimer la feuille (avant match) » dans un nouvel onglet", () => {
    rendre(<ProchainMatchCard match={match(30, "10:35")} surfacage={null} token="t" />);
    const lien = within(screen.getByTestId("prochain-match-30")).getByRole("link", { name: /Imprimer la feuille \(avant match\)/ });
    expect(lien).toHaveAttribute("href", "/table-de-marque/feuille/30?version=avant");
    expect(lien).toHaveAttribute("target", "_blank");
  });
});

describe("ClassementPouleCompact", () => {
  const ligne = (id: string, name: string, rang: number, diff: number) => ({
    id, name, rang, joues: 2, victoires: 1, nuls: 0, defaites: 1, points: 3, bp: 4, bc: 4 - diff, diff,
  });

  it("tableau compact rang, équipe, J, Pts, Diff (signe + pour un écart positif)", async () => {
    mocked(classementApi.fetchClassementByMatch).mockResolvedValue({
      pouleCode: "A",
      pouleName: "Poule A",
      equipes: [ligne("1", "Brest", 1, 2), ligne("2", "Tours", 2, 0), ligne("3", "Laval", 3, -3)],
    });
    rendre(<ClassementPouleCompact numMatch={29} />);
    const tableau = await screen.findByTestId("classement-poule");
    expect(classementApi.fetchClassementByMatch).toHaveBeenCalledWith("29");
    expect(tableau).toHaveAccessibleName("Classement Poule A");
    const lignes = within(tableau).getAllByRole("row");
    expect(lignes).toHaveLength(4);
    expect(lignes[1]).toHaveTextContent(/1Brest23\+2/);
    expect(lignes[2]).toHaveTextContent(/2Tours230$/);
    expect(lignes[3]).toHaveTextContent(/3Laval23-3/);
  });

  it("poule vide : masqué", async () => {
    mocked(classementApi.fetchClassementByMatch).mockResolvedValue({ pouleCode: null, pouleName: "", equipes: [] });
    const { container } = rendre(<ClassementPouleCompact numMatch={120} />);
    await vi.waitFor(() => expect(classementApi.fetchClassementByMatch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("erreur (pas de poule pour ce match) : masqué", async () => {
    mocked(classementApi.fetchClassementByMatch).mockRejectedValue(new Error("404"));
    const { container } = rendre(<ClassementPouleCompact numMatch={120} />);
    await vi.waitFor(() => expect(classementApi.fetchClassementByMatch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

describe("PaveSaisie", () => {
  /** PaveSaisie est contrôlé (saisie/onSaisie) : un parent minimal garde l'état. */
  function Pave({
    actif = true,
    motif = null,
    initiale = null,
    avecRegles = true,
    enMarche = false,
  }: {
    actif?: boolean;
    motif?: string | null;
    initiale?: SaisieOuverte;
    avecRegles?: boolean;
    enMarche?: boolean;
  }) {
    const [saisie, setSaisie] = useState<SaisieOuverte>(initiale);
    return (
      <PaveSaisie
        numMatch={29}
        equipe1={EFFECTIFS.equipe1}
        equipe2={EFFECTIFS.equipe2}
        token="t"
        actif={actif}
        motif={motif}
        saisie={saisie}
        onSaisie={setSaisie}
        ctx={avecRegles ? unCtx() : null}
        regles={avecRegles ? REGLES : undefined}
        lireOuverture={() => ({ tempsSecondes: 60, chronoEnMarche: enMarche })}
      />
    );
  }

  const boutonsPave = () => ["saisie-but-1", "saisie-but-2", "saisie-penalite-1", "saisie-penalite-2"].map((id) => screen.getByTestId(id));

  it("grille 2×2 en minmax(0,1fr), dans l'ordre But A, But B, Pénalité A, Pénalité B", () => {
    rendre(<Pave />);
    const boutons = boutonsPave();
    expect(boutons.map((b) => b.textContent)).toEqual(["But Rennes", "But Nantes", "Pénalité Rennes", "Pénalité Nantes"]);
    expect(boutons[0].parentElement).toHaveClass("grid-cols-[repeat(2,minmax(0,1fr))]");
    for (const b of boutons) expect(b).toHaveClass("min-w-0");
  });

  it("couleur : « Pénalité » est neutre, l'orange est réservé au chrono", () => {
    rendre(<Pave />);
    expect(screen.getByTestId("saisie-penalite-1")).toHaveClass("tdm-bouton-neutre");
    expect(screen.getByTestId("saisie-but-1")).not.toHaveClass("tdm-bouton-neutre");
  });

  it("ouvert chrono en marche : champ vide et temps figé, pour un but comme pour une pénalité", () => {
    rendre(<Pave enMarche />);
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("");
    expect(screen.getByTestId("reprendre-temps")).toHaveTextContent("Reprendre 01:00");
    fireEvent.click(screen.getByTestId("saisie-penalite-1"));
    expect(screen.getByLabelText("Début de la pénalité")).toHaveValue("");
    expect(screen.getByTestId("reprendre-temps")).toHaveTextContent("Reprendre 01:00");
  });

  it("match pas démarré : boutons désactivés, message, aucun panneau", () => {
    rendre(<Pave actif={false} motif={MESSAGE_AVANT_DEMARRAGE} />);
    for (const b of boutonsPave()) expect(b).toBeDisabled();
    expect(screen.getByTestId("motif-saisie-fermee")).toHaveTextContent(
      "Saisie possible dès le démarrage du match.",
    );
    expect(screen.queryByTestId("panneau-but")).not.toBeInTheDocument();
  });

  it("inactif : une saisie déjà ouverte n'est pas affichée", () => {
    rendre(<Pave actif={false} initiale={{ type: "but", equipeId: 10 }} />);
    expect(screen.queryByTestId("panneau-but")).not.toBeInTheDocument();
    expect(screen.getByTestId("saisie-but-1")).toHaveAttribute("aria-pressed", "false");
  });

  it("un clic ouvre le panneau de but de l'équipe, un second le referme", () => {
    rendre(<Pave />);
    const butB = screen.getByTestId("saisie-but-2");
    fireEvent.click(butB);
    expect(butB).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("panneau-but")).toHaveAccessibleName("But Nantes");
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("01:00");
    fireEvent.click(butB);
    expect(butB).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("panneau-but")).not.toBeInTheDocument();
  });

  it("passer d'un bouton à l'autre remplace le panneau (pénalité A)", () => {
    rendre(<Pave />);
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    fireEvent.click(screen.getByTestId("saisie-penalite-1"));
    expect(screen.getByTestId("saisie-but-1")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("saisie-penalite-1")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("panneau-penalite")).toHaveAccessibleName("Pénalité Rennes");
    expect(screen.queryByTestId("panneau-but")).not.toBeInTheDocument();
  });

  it("« Annuler » dans le panneau le referme", () => {
    rendre(<Pave />);
    fireEvent.click(screen.getByTestId("saisie-penalite-2"));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByTestId("panneau-penalite")).not.toBeInTheDocument();
  });

  it("règles pas encore chargées : message d'attente", () => {
    rendre(<Pave avecRegles={false} />);
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    expect(screen.getByText("Chargement des règles du match…")).toBeInTheDocument();
    expect(screen.queryByTestId("panneau-but")).not.toBeInTheDocument();
  });

  it("correction depuis le journal : panneau de correction, aucun bouton du pavé enfoncé", () => {
    rendre(<Pave initiale={{ type: "but", equipeId: 10, but: unBut(5) }} />);
    expect(screen.getByTestId("panneau-but")).toHaveAccessibleName("Correction du but");
    for (const b of boutonsPave()) expect(b).toHaveAttribute("aria-pressed", "false");
  });
});

describe("ModeEnDirect", () => {
  const effectifs = { equipe1: eq(291, "Rennes"), equipe2: eq(292, "Nantes") };
  const but = { id: 1, numMatch: 29, equipeId: 291, buteurId: 7, assist1Id: null, assist2Id: null, tempsJeuSecondes: 61, createdAt: "" };
  const penalite = { id: 2, numMatch: 29, equipeId: 292, joueurId: 7, typePenaliteCode: "CROCHE", dureeSecondes: 120, tempsJeuDebut: 90, createdAt: "", active: true };

  it("score A / chrono / score B sur une ligne, depuis l'état live", () => {
    rendre(<ModeEnDirect match={rennesNantes} live={live("EN_COURS")} effectifs={effectifs} etat="EN_COURS" token="t" />);
    const tableau = screen.getByRole("region", { name: "Tableau de score" });
    expect(tableau).toHaveClass("grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]");
    expect(screen.getByTestId("score-1")).toHaveTextContent("2");
    expect(screen.getByTestId("score-2")).toHaveTextContent("1");
    expect(screen.getByTestId("chrono")).toHaveTextContent("02:05");
  });

  it("aucun champ de score saisissable : le score vient du journal (score1Cache/score2Cache)", () => {
    rendre(<ModeEnDirect match={rennesNantes} live={live("EN_PAUSE")} effectifs={effectifs} etat="EN_PAUSE" token="t" />);
    const tableau = screen.getByRole("region", { name: "Tableau de score" });
    expect(within(tableau).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(tableau).queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("sans état live : scores à 0, journal vide, pas d'ajustement du chrono", () => {
    rendre(<ModeEnDirect match={rennesNantes} live={undefined} effectifs={effectifs} etat="EN_PAUSE" token="t" />);
    expect(screen.getByTestId("score-1")).toHaveTextContent("0");
    expect(screen.getByRole("region", { name: "Journal" })).toHaveTextContent("Aucun événement saisi.");
    expect(screen.queryByText("Ajuster le chrono")).not.toBeInTheDocument();
  });

  it("sans effectifs : ni pavé de saisie ni journal", () => {
    rendre(<ModeEnDirect match={rennesNantes} live={live("EN_PAUSE")} effectifs={undefined} etat="EN_PAUSE" token="t" />);
    expect(screen.queryByRole("region", { name: "Saisie" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Journal" })).not.toBeInTheDocument();
  });

  it("en pause : ajustement du chrono, journal avec « Corriger » et « Supprimer » actifs", () => {
    rendre(
      <ModeEnDirect
        match={rennesNantes}
        live={live("EN_PAUSE", { buts: [but], penalites: [penalite] })}
        effectifs={effectifs}
        etat="EN_PAUSE"
        token="t"
      />,
    );
    expect(screen.getByText("Ajuster le chrono")).toBeInTheDocument();
    const journal = screen.getByRole("region", { name: "Journal" });
    expect(journal).toHaveTextContent("Rennes");
    expect(journal).toHaveTextContent("CROCHE 2 min");
    expect(screen.queryByTestId("motif-saisie-fermee")).not.toBeInTheDocument();
    for (const b of within(journal).getAllByRole("button")) expect(b).toBeEnabled();
  });

  it("chrono en marche : pavé et journal actifs, chrono non ajustable", () => {
    rendre(
      <ModeEnDirect match={rennesNantes} live={live("EN_COURS", { penalites: [penalite] })} effectifs={effectifs} etat="EN_COURS" token="t" />,
    );
    expect(screen.queryByTestId("motif-saisie-fermee")).not.toBeInTheDocument();
    expect(screen.queryByText("Ajuster le chrono")).not.toBeInTheDocument();
    for (const id of ["saisie-but-1", "saisie-but-2", "saisie-penalite-1", "saisie-penalite-2"]) {
      expect(screen.getByTestId(id)).toBeEnabled();
    }
    const journal = screen.getByRole("region", { name: "Journal" });
    expect(within(journal).getByRole("button", { name: "Supprimer" })).toBeEnabled();
    expect(within(journal).getByRole("button", { name: "Corriger" })).toBeEnabled();
  });

  it("match annoncé : message, pavé et journal inactifs", () => {
    rendre(
      <ModeEnDirect match={rennesNantes} live={live("ANNONCE", { penalites: [penalite] })} effectifs={effectifs} etat="ANNONCE" token="t" />,
    );
    expect(screen.getByTestId("motif-saisie-fermee")).toHaveTextContent(MESSAGE_AVANT_DEMARRAGE);
    expect(screen.getByTestId("saisie-but-1")).toBeDisabled();
    const journal = screen.getByRole("region", { name: "Journal" });
    expect(within(journal).getByRole("button", { name: "Supprimer" })).toBeDisabled();
    expect(within(journal).getByRole("button", { name: "Corriger" })).toBeDisabled();
  });

  // Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.1 : version choisie par la page.
  it("lien « Feuille de match » sans version, dans un nouvel onglet", () => {
    rendre(<ModeEnDirect match={rennesNantes} live={live("EN_COURS")} effectifs={effectifs} etat="EN_COURS" token="t" />);
    const lien = screen.getByRole("link", { name: /Feuille de match/ });
    expect(lien).toHaveAttribute("href", "/table-de-marque/feuille/29");
    expect(lien).toHaveAttribute("target", "_blank");
    expect(lien.getAttribute("rel")).toContain("noopener");
  });

  it("match terminé (non validé) : saisie autorisée (spec §2.1)", () => {
    rendre(
      <ModeEnDirect match={rennesNantes} live={live("TERMINE", { buts: [but] })} effectifs={effectifs} etat="TERMINE" token="t" />,
    );
    const journal = screen.getByRole("region", { name: "Journal" });
    expect(within(journal).getByRole("button", { name: "Supprimer" })).toBeEnabled();
    expect(screen.getByTestId("saisie-but-1")).toBeEnabled();
  });
});

// docs/specs/tdm-saisie-chrono-en-marche-et-couleurs-statut.md, critères 3 à 6.
describe("ModeEnDirect — saisie pendant que le chrono tourne, s'arrête et repart", () => {
  const T0 = new Date("2027-05-22T10:00:00.000Z");
  const ui = (qc: QueryClient, d: MatchLiveDetail) => (
    <QueryClientProvider client={qc}>
      <ModeEnDirect match={rennesNantes} live={d} effectifs={EFFECTIFS} etat={d.matchLive.etat} token="t" />
    </QueryClientProvider>
  );
  const etatLive = (etat: "EN_COURS" | "EN_PAUSE", temps: number, extra: Partial<MatchLiveDetail> = {}) =>
    detail(etat, extra, { tempsEcouleSecondes: temps, chronoDerniereMajAt: new Date(Date.now()).toISOString() });
  const avancer = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  function demarrer(d: () => MatchLiveDetail) {
    vi.useFakeTimers({ now: T0 });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(reglesMatchQueryKey(29), REGLES);
    const { rerender } = render(ui(qc, d()));
    return (suivant: MatchLiveDetail) => rerender(ui(qc, suivant));
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it("critère 3 : temps figé à l'ouverture, pas à l'appui sur « Reprendre »", () => {
    demarrer(() => etatLive("EN_COURS", 720));
    avancer(5_000);
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    fireEvent.click(screen.getByTestId("numero-9"));
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();

    avancer(10_100); // marge d'une image : l'affichage suit requestAnimationFrame
    expect(screen.getByTestId("chrono")).toHaveTextContent("12:15");
    fireEvent.click(screen.getByRole("button", { name: "Reprendre 12:05" }));
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("12:05");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeEnabled();
  });

  it("critère 4 : chrono arrêté à 05:00, champ pré-rempli", () => {
    demarrer(() => etatLive("EN_PAUSE", 300));
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("05:00");
    expect(screen.queryByTestId("reprendre-temps")).not.toBeInTheDocument();
  });

  it("critère 5 : pause puis reprise, panneau ouvert et saisie conservée", () => {
    const passer = demarrer(() => etatLive("EN_COURS", 725));
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    fireEvent.click(screen.getByTestId("numero-9"));
    fireEvent.change(screen.getByLabelText("Temps de jeu"), { target: { value: "11:58" } });

    for (const etat of ["EN_PAUSE", "EN_COURS"] as const) {
      passer(etatLive(etat, 740));
      expect(screen.getByRole("button", { name: /n°9 \(changer\)/ })).toBeInTheDocument();
      expect(screen.getByLabelText("Temps de jeu")).toHaveValue("11:58");
      expect(screen.getByTestId("reprendre-temps")).toHaveTextContent("Reprendre 12:05");
    }
  });

  it("correction chrono en marche : temps de l'événement, sans reprise", () => {
    demarrer(() => etatLive("EN_COURS", 725, { buts: [unBut(1)] }));
    fireEvent.click(within(screen.getByTestId("journal-but-1")).getByRole("button", { name: "Corriger" }));
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("05:00");
    expect(screen.queryByTestId("reprendre-temps")).not.toBeInTheDocument();
  });

  it("critère 6 : suppression demandée en pause, chrono relancé avant 8 s : le DELETE part", async () => {
    mocked(tdmApi.supprimerBut).mockResolvedValue({});
    const passer = demarrer(() => etatLive("EN_PAUSE", 600, { buts: [unBut(1)] }));
    fireEvent.click(within(screen.getByTestId("journal-but-1")).getByRole("button", { name: "Supprimer" }));
    avancer(3_000);
    passer(etatLive("EN_COURS", 600, { buts: [unBut(1)] }));
    expect(screen.getByTestId("toast-but-1")).toBeInTheDocument();
    await act(async () => void vi.advanceTimersByTime(5_100));
    expect(tdmApi.supprimerBut).toHaveBeenCalledWith(29, 1, "t");
  });
});

describe("ModeEnDirect — saisie, contrôles et suppression différée (feature 3)", () => {
  const ouvrir = (d: MatchLiveDetail, etat = d.matchLive.etat) =>
    rendre(<ModeEnDirect match={rennesNantes} live={d} effectifs={EFFECTIFS} etat={etat} token="t" />);

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Les panneaux de saisie ne s'ouvrent qu'une fois les règles du match chargées. */
  async function reglesChargees() {
    fireEvent.click(screen.getByTestId("saisie-but-1"));
    await screen.findByTestId("panneau-but");
    fireEvent.click(screen.getByTestId("saisie-but-1"));
  }

  it("pastille verte sans problème ; onglet Contrôles : « Aucun problème »", async () => {
    ouvrir(detail("EN_PAUSE", { buts: [unBut(1)] }));
    await waitFor(() => expect(screen.getByTestId("pastille-controles")).toHaveAttribute("data-niveau", "vert"));
    fireEvent.click(screen.getByRole("tab", { name: /Contrôles/ }));
    expect(screen.getByTestId("controles-ok")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Journal" })).not.toBeInTheDocument();
  });

  it("doublon : pastille orange, contrôle par but, « Aller à l'événement » ouvre la correction", async () => {
    ouvrir(detail("EN_PAUSE", { buts: [unBut(1, { tempsJeuSecondes: 300 }), unBut(2, { tempsJeuSecondes: 305, buteurId: 112 })] }));
    await waitFor(() => expect(screen.getByTestId("pastille-controles")).toHaveAttribute("data-niveau", "orange"));
    expect(screen.getByTestId("journal-but-1")).toHaveAttribute("data-controle", "alerte");

    fireEvent.click(screen.getByRole("tab", { name: /Contrôles/ }));
    const controles = screen.getAllByTestId("controle-DOUBLON_PROBABLE");
    expect(controles).toHaveLength(2);
    fireEvent.click(within(controles[1]).getByRole("button", { name: "Aller à l'événement" }));

    expect(screen.getByRole("tab", { name: "Saisie" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("panneau-but")).toHaveAccessibleName("Correction du but");
    expect(screen.getByRole("button", { name: /n°12 \(changer\)/ })).toBeInTheDocument();
  });

  it("blocage hérité (buteur absent de la feuille) : pastille rouge, ligne marquée", async () => {
    ouvrir(detail("EN_PAUSE", { buts: [unBut(1, { buteurId: 999 })] }));
    await waitFor(() => expect(screen.getByTestId("pastille-controles")).toHaveAttribute("data-niveau", "rouge"));
    expect(screen.getByTestId("journal-but-1")).toHaveAttribute("data-controle", "bloquant");
  });

  it("« Corriger » depuis le journal : panneau pré-rempli de la pénalité", async () => {
    ouvrir(detail("EN_PAUSE", { penalites: [unePenalite(3, { equipeId: 20, joueurId: 207 })] }));
    await screen.findByTestId("pastille-controles");
    await waitFor(() => expect(tdmApi.fetchReglesMatch).toHaveBeenCalledWith(29, "t"));
    fireEvent.click(within(screen.getByTestId("journal-penalite-3")).getByRole("button", { name: "Corriger" }));
    expect(await screen.findByTestId("panneau-penalite")).toHaveAccessibleName("Correction de la pénalité");
    expect(screen.getByTestId("numero-7")).toHaveAttribute("aria-pressed", "true");
  });

  it("supprimer puis annuler : toast, ligne barrée, aucun DELETE", () => {
    vi.useFakeTimers();
    ouvrir(detail("EN_PAUSE", { buts: [unBut(1)] }));
    fireEvent.click(within(screen.getByTestId("journal-but-1")).getByRole("button", { name: "Supprimer" }));

    expect(screen.getByTestId("toast-but-1")).toHaveTextContent("But de Rennes (05:00) supprimé");
    expect(within(screen.getByTestId("journal-but-1")).getByText(/But · n°9/)).toHaveClass("line-through");

    fireEvent.click(within(screen.getByTestId("toast-but-1")).getByRole("button", { name: "Annuler" }));
    expect(screen.queryByTestId("toast-but-1")).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(tdmApi.supprimerBut).not.toHaveBeenCalled();
    expect(within(screen.getByTestId("journal-but-1")).getByRole("button", { name: "Supprimer" })).toBeInTheDocument();
  });

  it("supprimer sans annuler : DELETE après 8 s", async () => {
    vi.useFakeTimers();
    mocked(tdmApi.supprimerPenalite).mockResolvedValue(undefined);
    ouvrir(detail("EN_PAUSE", { penalites: [unePenalite(3, { equipeId: 20, joueurId: 207, tempsJeuDebut: 200 })] }));
    fireEvent.click(within(screen.getByTestId("journal-penalite-3")).getByRole("button", { name: "Supprimer" }));
    expect(screen.getByTestId("toast-penalite-3")).toHaveTextContent("Pénalité de Nantes (03:20) supprimée");

    act(() => {
      vi.advanceTimersByTime(7_900);
    });
    expect(tdmApi.supprimerPenalite).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(tdmApi.supprimerPenalite).toHaveBeenCalledWith(29, 3, "t");
    expect(screen.queryByTestId("toast-penalite-3")).not.toBeInTheDocument();
  });

  it("changement de match pendant le délai : la suppression part immédiatement, sans attendre 8 s", async () => {
    vi.useFakeTimers();
    mocked(tdmApi.supprimerBut).mockResolvedValue({});
    const { unmount } = ouvrir(detail("EN_PAUSE", { buts: [unBut(1)] }));
    fireEvent.click(within(screen.getByTestId("journal-but-1")).getByRole("button", { name: "Supprimer" }));
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    unmount();
    // La mutation démarre de façon asynchrone (microtâches), bien avant l'échéance de 8 s.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(tdmApi.supprimerBut).toHaveBeenCalledWith(29, 1, "t"), { timeout: 500, interval: 10 });
  });

  it("supprimer un événement en cours de correction ferme le panneau", () => {
    ouvrir(detail("EN_PAUSE", { buts: [unBut(1)] }));
    const ligne = screen.getByTestId("journal-but-1");
    fireEvent.click(within(ligne).getByRole("button", { name: "Corriger" }));
    fireEvent.click(within(ligne).getByRole("button", { name: "Supprimer" }));
    expect(screen.queryByTestId("panneau-but")).not.toBeInTheDocument();
  });

  it("pénalité en cours : compte à rebours sous l'équipe et supériorité numérique", () => {
    ouvrir(detail("EN_PAUSE", { penalites: [unePenalite(3, { equipeId: 20, joueurId: 207, tempsJeuDebut: 590, dureeSecondes: 60 })] }));
    expect(screen.getByTestId("penalites-en-cours-20")).toHaveTextContent("n°7 00:50");
    expect(screen.queryByTestId("penalites-en-cours-10")).not.toBeInTheDocument();
    expect(screen.getByTestId("superiorite")).toHaveTextContent("Supériorité numérique : Rennes (5 contre 4)");
  });

  it("pénalité terminée : ni compte à rebours ni supériorité", () => {
    ouvrir(detail("EN_PAUSE", { penalites: [unePenalite(3, { tempsJeuDebut: 100, dureeSecondes: 60 })] }));
    expect(screen.queryByTestId("penalites-en-cours-10")).not.toBeInTheDocument();
    expect(screen.queryByTestId("superiorite")).not.toBeInTheDocument();
  });

  it("« Terminer » avant 90 % du temps réglementaire : confirmation demandée, refus = pas d'appel", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    ouvrir(detail("EN_PAUSE", {}, { tempsEcouleSecondes: 600 }));
    await reglesChargees();
    fireEvent.click(screen.getByRole("button", { name: "Terminer le match" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0]).toContain("avant 90 % du temps réglementaire");
    expect(tdmApi.terminerMatch).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("« Terminer » après 90 % : pas de confirmation", async () => {
    const confirm = vi.spyOn(window, "confirm");
    mocked(tdmApi.terminerMatch).mockResolvedValue({});
    ouvrir(detail("EN_PAUSE", {}, { tempsEcouleSecondes: 1500 }));
    await reglesChargees();
    fireEvent.click(screen.getByRole("button", { name: "Terminer le match" }));
    await waitFor(() => expect(tdmApi.terminerMatch).toHaveBeenCalled());
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});

describe("ModeEntreDeux", () => {
  it("critère 3 : aucun bouton de saisie, même avec prochain et dernier résultat", async () => {
    mocked(classementApi.fetchClassementByMatch).mockResolvedValue({ pouleCode: "A", pouleName: "Poule A", equipes: [] });
    const agenda = agenda2027();
    rendre(
      <ModeEntreDeux
        agenda={agenda}
        prochain={agenda[2] as ReturnType<typeof match>}
        etatProchain="PLANIFIE"
        dernier={agenda[0] as ReturnType<typeof match>}
        token="t"
        onOuvert={() => {}}
      />,
    );
    await screen.findByTestId("prochain-match-29");
    expect(screen.getByTestId("dernier-resultat-28")).toBeInTheDocument();
    expect(screen.queryByTestId(/^saisie-/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(But|Pénalité) / })).not.toBeInTheDocument();
    expect(classementApi.fetchClassementByMatch).toHaveBeenCalledWith("29");
  });

  it("ni prochain ni dernier : message de fin, aucun classement demandé", () => {
    rendre(<ModeEntreDeux agenda={[]} prochain={null} etatProchain="PLANIFIE" dernier={null} token="t" onOuvert={() => {}} />);
    expect(screen.getByText("Tous les matchs de cette glace sont joués.")).toBeInTheDocument();
    expect(classementApi.fetchClassementByMatch).not.toHaveBeenCalled();
  });

  it("plus de prochain : classement de la poule du dernier résultat", () => {
    mocked(classementApi.fetchClassementByMatch).mockResolvedValue({ pouleCode: "A", pouleName: "Poule A", equipes: [] });
    const dernier = match(32, "12:12", { resultatAcquis: true, etat: "TERMINE", score1: 1, score2: 0 });
    rendre(<ModeEntreDeux agenda={[dernier]} prochain={null} etatProchain="PLANIFIE" dernier={dernier} token="t" onOuvert={() => {}} />);
    expect(screen.getByTestId("dernier-resultat-32")).toBeInTheDocument();
    expect(classementApi.fetchClassementByMatch).toHaveBeenCalledWith("32");
  });
});
