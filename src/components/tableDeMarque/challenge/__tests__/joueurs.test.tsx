import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { _reinitialiserStore, lire } from "../../../../utils/chrono/chronoStore";
import { challengeSaisieQueryKeys } from "../../../../hooks/useChallengeSaisie";
import { ServerError } from "../../../../api/errors";
import IndicateurEtapes from "../joueurs/IndicateurEtapes";
import JoueurEnPiste from "../joueurs/JoueurEnPiste";
import SaisieVitesse from "../joueurs/SaisieVitesse";
import SaisieTir from "../joueurs/SaisieTir";
import SaisieGlisse from "../joueurs/SaisieGlisse";
import ListePassage from "../joueurs/ListePassage";
import ClassementProvisoire from "../joueurs/ClassementProvisoire";
import BandeauAnnulation from "../joueurs/BandeauAnnulation";
import { ficheJoueur, file, passageJoueurs } from "./fixturesJoueurs";

// docs/specs/challenge-saisie-j1-ateliers-joueurs.md — saisie des joueurs de champ.

vi.mock("../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../api/challengeSaisie")>()),
  enregistrerResultatChamp: vi.fn(),
  marquerPresenceChamp: vi.fn(),
  annulerSaisie: vi.fn(),
  fetchClassementProvisoire: vi.fn(),
}));
import * as api from "../../../../api/challengeSaisie";

let qc: QueryClient;
function rendre(ui: ReactNode) {
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
function horloge() {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance", "Date"] });
}
const avancer = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};
const cliquer = async (testId: string) => {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
};

/** Laisse se propager le rejet d'une mutation (notifyManager de React Query planifié par setTimeout). */
const vider = async () => {
  for (let i = 0; i < 5; i++) await avancer(10);
};

const reponse = (saisieId: number | null = 41) => ({ saisieId, passage: passageJoueurs() });

beforeEach(() => {
  sessionStorage.clear();
  _reinitialiserStore();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  for (const f of [api.enregistrerResultatChamp, api.marquerPresenceChamp, api.annulerSaisie, api.fetchClassementProvisoire]) {
    vi.mocked(f).mockReset();
  }
});
afterEach(() => {
  vi.useRealTimers();
});

describe("IndicateurEtapes", () => {
  it("3 étapes dans l'ordre, restants, ✓ si terminé ; clic = choix de l'atelier", () => {
    const onChoisir = vi.fn();
    rendre(
      <IndicateurEtapes
        files={{ vitesse: file({ restants: 0 }), tir: file({ restants: 4 }), glisse: file({ restants: 6 }) }}
        atelier="tir"
        onChoisir={onChoisir}
      />,
    );
    const etapes = screen.getAllByRole("button");
    expect(etapes.map((e) => e.textContent)).toEqual(["1. Vitesse ✓", "2. Tir (4)", "3. Glisse & crosse (6)"]);
    expect(screen.getByTestId("etape-tir")).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("etape-vitesse")).not.toHaveAttribute("aria-current");
    fireEvent.click(screen.getByTestId("etape-glisse"));
    expect(onChoisir).toHaveBeenCalledWith("glisse");
  });
});

describe("SaisieVitesse (chrono Départ / Stop)", () => {
  it("Départ → Stop → Enregistrer : envoie le temps du chrono, annonce la saisie, réinitialise le chrono", async () => {
    horloge();
    vi.mocked(api.enregistrerResultatChamp).mockResolvedValue(reponse(41));
    const onSaisie = vi.fn();
    rendre(<SaisieVitesse joueur={ficheJoueur({ taJoueurId: 7 })} saisieOuverte token="tok" onSaisie={onSaisie} />);
    await cliquer("chrono-toggle-7-vitesse");
    await avancer(14_660);
    expect((screen.getByTestId("chrono-champ-7-vitesse") as HTMLInputElement).value).toBe("14,66");
    await cliquer("chrono-toggle-7-vitesse");
    await cliquer("chrono-enregistrer-7-vitesse");
    expect(api.enregistrerResultatChamp).toHaveBeenCalledWith(7, "vitesse", { tempsMs: 14_660, source: "CHRONO" }, "tok");
    expect(onSaisie).toHaveBeenCalledWith(41, "14,66 s");
    expect(lire("joueur:7:vitesse").etat).toBe("pret");
  });

  it("critère 3 : un joueur déjà saisi peut repasser (⏱ Repasser), temps retenu affiché", () => {
    rendre(
      <SaisieVitesse
        joueur={ficheJoueur({ taJoueurId: 7, vitesse: { statut: "SAISI", saisieId: 3, tempsMs: 15_200 } })}
        saisieOuverte
        token="tok"
        onSaisie={vi.fn()}
      />,
    );
    expect((screen.getByTestId("chrono-champ-7-vitesse") as HTMLInputElement).value).toBe("15,20");
    expect(screen.getByTestId("chrono-toggle-7-vitesse")).toHaveTextContent("⏱ Repasser");
  });

  it("critère 5 : temps hors bornes refusé côté client ; erreur serveur affichée", async () => {
    horloge();
    rendre(<SaisieVitesse joueur={ficheJoueur({ taJoueurId: 7 })} saisieOuverte token="tok" onSaisie={vi.fn()} />);
    await cliquer("chrono-toggle-7-vitesse");
    await avancer(3_000);
    await cliquer("chrono-toggle-7-vitesse");
    await cliquer("chrono-enregistrer-7-vitesse");
    expect(screen.getByRole("alert")).toHaveTextContent("Vérifie la saisie (entre 8 et 60 s).");
    expect(api.enregistrerResultatChamp).not.toHaveBeenCalled();

    vi.mocked(api.enregistrerResultatChamp).mockRejectedValue(new ServerError(409, "Le tournoi n’est pas démarré"));
    fireEvent.change(screen.getByTestId("chrono-champ-7-vitesse"), { target: { value: "14,66" } });
    await cliquer("chrono-enregistrer-7-vitesse");
    expect(api.enregistrerResultatChamp).toHaveBeenCalledWith(7, "vitesse", { tempsMs: 14_660, source: "MANUEL" }, "tok");
    await vider();
    expect(screen.getByRole("alert")).toHaveTextContent("Le tournoi n’est pas démarré");
  });

  it("saisie fermée : chrono désactivé", () => {
    rendre(<SaisieVitesse joueur={ficheJoueur({ taJoueurId: 7 })} saisieOuverte={false} token="tok" onSaisie={vi.fn()} />);
    expect(screen.getByTestId("chrono-toggle-7-vitesse")).toBeDisabled();
  });
});

describe("SaisieTir", () => {
  it("3 tirs notés 0-3, total affiché, Enregistrer envoie les tirs", async () => {
    vi.mocked(api.enregistrerResultatChamp).mockResolvedValue(reponse(42));
    const onSaisie = vi.fn();
    rendre(<SaisieTir joueur={ficheJoueur({ taJoueurId: 7 })} saisieOuverte token="tok" onSaisie={onSaisie} />);
    fireEvent.click(screen.getByTestId("tir-1-0"));
    fireEvent.click(screen.getByTestId("tir-2-3"));
    expect(screen.getByTestId("tir-total")).toHaveTextContent("Total : 3 pts");
    await cliquer("tir-enregistrer");
    expect(screen.getByRole("alert")).toHaveTextContent("Les 3 tirs doivent être notés (0, 1, 2 ou 3).");
    expect(api.enregistrerResultatChamp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("tir-3-2"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("tir-2-3")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("tir-total")).toHaveTextContent("Total : 5 pts");
    await cliquer("tir-enregistrer");
    expect(api.enregistrerResultatChamp).toHaveBeenCalledWith(7, "tir", { tirs: [0, 3, 2] }, "tok");
    expect(onSaisie).toHaveBeenCalledWith(42, "0 + 3 + 2 = 5 pts");
  });

  it("repasser : tirs retenus pré-remplis ; saisie fermée : boutons désactivés", () => {
    rendre(
      <SaisieTir
        joueur={ficheJoueur({ taJoueurId: 7, tir: { statut: "SAISI", saisieId: 1, tirs: [1, 1, 2], total: 4 } })}
        saisieOuverte={false}
        token="tok"
        onSaisie={vi.fn()}
      />,
    );
    expect(screen.getByTestId("tir-total")).toHaveTextContent("Total : 4 pts");
    expect(screen.getByTestId("tir-3-2")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("tir-enregistrer")).toBeDisabled();
    expect(screen.getByTestId("tir-1-0")).toBeDisabled();
  });
});

describe("SaisieGlisse", () => {
  it("compteur de portes 0-10 et envoi temps + portes ; libellé du résultat retenu", async () => {
    horloge();
    vi.mocked(api.enregistrerResultatChamp).mockResolvedValue(reponse(43));
    const onSaisie = vi.fn();
    rendre(<SaisieGlisse joueur={ficheJoueur({ taJoueurId: 7 })} penalitePorteS={5} saisieOuverte token="tok" onSaisie={onSaisie} />);
    expect(screen.getByTestId("portes-moins")).toBeDisabled();
    fireEvent.click(screen.getByTestId("portes-plus"));
    fireEvent.click(screen.getByTestId("portes-plus"));
    fireEvent.click(screen.getByTestId("portes-plus"));
    fireEvent.click(screen.getByTestId("portes-moins"));
    expect(screen.getByTestId("portes-valeur")).toHaveTextContent("2");
    await cliquer("chrono-toggle-7-glisse");
    await avancer(18_200);
    await cliquer("chrono-toggle-7-glisse");
    await cliquer("chrono-enregistrer-7-glisse");
    expect(api.enregistrerResultatChamp).toHaveBeenCalledWith(7, "glisse", { tempsMs: 18_200, portes: 2, source: "CHRONO" }, "tok");
    expect(onSaisie).toHaveBeenCalledWith(43, "18,20 + 2 × 5 s = 28,20");
  });

  it("10 portes au plus", () => {
    rendre(<SaisieGlisse joueur={ficheJoueur({ taJoueurId: 7 })} penalitePorteS={5} saisieOuverte token="tok" onSaisie={vi.fn()} />);
    for (let i = 0; i < 12; i++) fireEvent.click(screen.getByTestId("portes-plus"));
    expect(screen.getByTestId("portes-valeur")).toHaveTextContent("10");
    expect(screen.getByTestId("portes-plus")).toBeDisabled();
  });

  it("critère 2 : résultat retenu affiché avec la pénalité de l'édition", () => {
    const joueur = ficheJoueur({
      taJoueurId: 7,
      glisse: { statut: "SAISI", saisieId: 3, tempsMs: 18_200, portes: 2, resultatMs: 24_200 },
    });
    rendre(<SaisieGlisse joueur={joueur} penalitePorteS={3} saisieOuverte token="tok" onSaisie={vi.fn()} />);
    expect(screen.getByTestId("glisse-resultat")).toHaveTextContent("Retenu : 18,20 + 2 × 3 s = 24,20");
    expect(screen.getByTestId("portes-valeur")).toHaveTextContent("2");
  });
});

describe("JoueurEnPiste", () => {
  const props = {
    atelier: "vitesse" as const,
    correction: false,
    penalitePorteS: 5,
    saisieOuverte: true,
    token: "tok",
    onFinCorrection: vi.fn(),
  };

  it("affiche le joueur en piste et le suivant ; « Absent » écrit l'absence et annonce la saisie", async () => {
    vi.mocked(api.marquerPresenceChamp).mockResolvedValue(reponse(44));
    const onSaisie = vi.fn();
    rendre(
      <JoueurEnPiste
        {...props}
        joueur={ficheJoueur({ taJoueurId: 2, numero: 4, prenom: "Zoé", nom: "Durand" })}
        suivant={ficheJoueur({ taJoueurId: 3, numero: 7, prenom: "Max", nom: "Petit" })}
        onSaisie={onSaisie}
      />,
    );
    expect(screen.getByTestId("joueur-en-piste")).toHaveTextContent("En piste#4 Zoé DURAND");
    expect(screen.getByTestId("joueur-suivant")).toHaveTextContent("Suivant : #7 Max PETIT");
    expect(screen.getByTestId("chrono-toggle-2-vitesse")).toBeInTheDocument();
    await cliquer("joueur-absent");
    expect(api.marquerPresenceChamp).toHaveBeenCalledWith(2, "vitesse", true, "tok");
    expect(onSaisie).toHaveBeenCalledWith(44, "#4 Zoé DURAND · Vitesse : absent");
  });

  it("mode correction : libellé « Repasser / corriger », pas de suivant, retour au joueur en piste après saisie", async () => {
    vi.mocked(api.enregistrerResultatChamp).mockResolvedValue(reponse(45));
    const onFinCorrection = vi.fn();
    rendre(
      <JoueurEnPiste
        {...props}
        atelier="tir"
        correction
        joueur={ficheJoueur({ taJoueurId: 2, tir: { statut: "SAISI", saisieId: 1, tirs: [1, 1, 1], total: 3 } })}
        suivant={ficheJoueur({ taJoueurId: 3 })}
        onSaisie={vi.fn()}
        onFinCorrection={onFinCorrection}
      />,
    );
    expect(screen.getByTestId("joueur-en-piste")).toHaveTextContent("Repasser / corriger");
    expect(screen.queryByTestId("joueur-suivant")).toBeNull();
    expect(screen.queryByTestId("joueur-absent")).toBeNull(); // déjà saisi
    fireEvent.click(screen.getByTestId("tir-1-3"));
    await cliquer("tir-enregistrer");
    expect(onFinCorrection).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("joueur-fin-correction"));
    expect(onFinCorrection).toHaveBeenCalledTimes(2);
  });

  it("tous passés : message de fin d'atelier ; glisse rendue pour l'atelier 3", () => {
    const { unmount } = rendre(<JoueurEnPiste {...props} atelier="glisse" joueur={null} suivant={null} onSaisie={vi.fn()} />);
    expect(screen.getByTestId("joueur-en-piste-vide")).toHaveTextContent("Tous les joueurs sont passés à l'atelier Glisse & crosse.");
    unmount();
    rendre(<JoueurEnPiste {...props} atelier="glisse" joueur={ficheJoueur({ taJoueurId: 2 })} suivant={null} onSaisie={vi.fn()} />);
    expect(screen.getByTestId("portes-2")).toBeInTheDocument();
  });

  it("échec de l'absence : message d'erreur", async () => {
    vi.mocked(api.marquerPresenceChamp).mockRejectedValue(new ServerError(409, "Saisie fermée"));
    rendre(<JoueurEnPiste {...props} joueur={ficheJoueur({ taJoueurId: 2 })} suivant={null} onSaisie={vi.fn()} />);
    await cliquer("joueur-absent");
    expect(await screen.findByRole("alert")).toHaveTextContent("Saisie fermée");
  });
});

describe("ListePassage", () => {
  const joueurs = [
    ficheJoueur({
      taJoueurId: 2,
      numero: 4,
      prenom: "Zoé",
      nom: "Durand",
      vitesse: { statut: "SAISI", saisieId: 1, tempsMs: 14_660 },
      tir: { statut: "SAISI", saisieId: 2, tirs: [0, 3, 2], total: 5 },
      glisse: { statut: "SAISI", saisieId: 3, tempsMs: 18_200, portes: 2, resultatMs: 28_200 },
      passe: true,
    }),
    ficheJoueur({ taJoueurId: 3, numero: 7, vitesse: { statut: "ABSENT", saisieId: 4, tempsMs: null } }),
    ficheJoueur({ taJoueurId: 1, numero: 12 }),
  ];

  it("valeurs retenues, absent, « — », joueur en piste ; clic sur une ligne = corriger", () => {
    const onCorriger = vi.fn();
    rendre(<ListePassage joueurs={joueurs} atelier="vitesse" enPiste={1} saisieOuverte token="tok" onCorriger={onCorriger} />);
    const ligne = (id: number) => within(screen.getByTestId(`ligne-passage-${id}`)).getAllByRole("cell").map((c) => c.textContent);
    expect(ligne(2)).toEqual(["4", "Zoé DURAND", "14,66 s", "5 pts", "28,20 s", ""]);
    expect(ligne(3).slice(2, 5)).toEqual(["absent", "—", "—"]);
    expect(screen.getByTestId("ligne-passage-1")).toHaveAttribute("data-en-piste", "true");
    expect(ligne(1)[1]).toContain("· en piste");
    fireEvent.click(screen.getByTestId("ligne-passage-2"));
    expect(onCorriger).toHaveBeenCalledWith(2);
  });

  it("« Le faire passer » sur un absent, sans ouvrir la correction", async () => {
    vi.mocked(api.marquerPresenceChamp).mockResolvedValue(reponse(null));
    const onCorriger = vi.fn();
    rendre(<ListePassage joueurs={joueurs} atelier="vitesse" enPiste={1} saisieOuverte token="tok" onCorriger={onCorriger} />);
    expect(screen.queryByTestId("faire-passer-2")).toBeNull();
    await cliquer("faire-passer-3");
    expect(api.marquerPresenceChamp).toHaveBeenCalledWith(3, "vitesse", false, "tok");
    expect(onCorriger).not.toHaveBeenCalled();
  });
});

describe("ClassementProvisoire", () => {
  it("top de l'atelier : temps en secondes, ou points pour le tir", async () => {
    vi.mocked(api.fetchClassementProvisoire).mockResolvedValue([
      { rang: 1, taJoueurId: 2, numero: 4, prenom: "Zoé", nom: "Durand", equipe: "Brest", score: 13_000 },
    ]);
    rendre(<ClassementProvisoire atelier="vitesse" token="tok" />);
    expect(await screen.findByText("13,00 s")).toBeInTheDocument();
    expect(screen.getByTestId("classement-provisoire-vitesse")).toHaveTextContent("Classement provisoire · Vitesse");
    expect(screen.getByTestId("classement-provisoire-vitesse")).toHaveTextContent("Zoé DURAND · Brest");
    expect(api.fetchClassementProvisoire).toHaveBeenCalledWith("vitesse", "tok");
  });

  it("tir en points ; vide ; erreur", async () => {
    vi.mocked(api.fetchClassementProvisoire).mockResolvedValueOnce([
      { rang: 1, taJoueurId: 2, numero: 4, prenom: "Zoé", nom: "Durand", equipe: "Brest", score: 8 },
    ]);
    const { unmount } = rendre(<ClassementProvisoire atelier="tir" token="tok" />);
    expect(await screen.findByText("8 pts")).toBeInTheDocument();
    unmount();
    vi.mocked(api.fetchClassementProvisoire).mockResolvedValueOnce([]);
    const r2 = rendre(<ClassementProvisoire atelier="glisse" token="tok" />);
    expect(await screen.findByText("Aucun résultat pour l'instant.")).toBeInTheDocument();
    r2.unmount();
    vi.mocked(api.fetchClassementProvisoire).mockRejectedValueOnce(new Error("x"));
    rendre(<ClassementProvisoire atelier="vitesse" token="tok" />);
    expect(await screen.findByText("Classement indisponible.")).toBeInTheDocument();
  });
});

describe("BandeauAnnulation (8 s)", () => {
  it("rien sans saisie", () => {
    rendre(<BandeauAnnulation saisie={null} token="tok" onFermer={vi.fn()} />);
    expect(screen.queryByTestId("bandeau-annulation")).toBeNull();
  });

  it("compte à rebours puis fermeture automatique après 8 s", async () => {
    horloge();
    const onFermer = vi.fn();
    rendre(<BandeauAnnulation saisie={{ saisieId: 41, libelle: "#4 Zoé · Vitesse : 14,66 s", a: Date.now() }} token="tok" onFermer={onFermer} />);
    expect(screen.getByTestId("bandeau-annulation")).toHaveTextContent("Enregistré : #4 Zoé · Vitesse : 14,66 s");
    expect(screen.getByTestId("bandeau-annuler")).toHaveTextContent("Annuler (8 s)");
    await avancer(3_100);
    expect(screen.getByTestId("bandeau-annuler")).toHaveTextContent("Annuler (5 s)");
    expect(onFermer).not.toHaveBeenCalled();
    await avancer(5_000);
    expect(onFermer).toHaveBeenCalled();
  });

  it("« Annuler » appelle l'annulation, remplace le passage en cache et ferme le bandeau", async () => {
    const passage = passageJoueurs({ statut: "A_VENIR" });
    vi.mocked(api.annulerSaisie).mockResolvedValue({ passage });
    const onFermer = vi.fn();
    rendre(<BandeauAnnulation saisie={{ saisieId: 41, libelle: "x", a: Date.now() }} token="tok" onFermer={onFermer} />);
    await cliquer("bandeau-annuler");
    expect(api.annulerSaisie).toHaveBeenCalledWith(41, "tok");
    expect(onFermer).toHaveBeenCalled();
    expect(qc.getQueryData(challengeSaisieQueryKeys.passage(10))).toEqual(passage);
  });

  it("refus du back (délai dépassé) : message, bouton Fermer", async () => {
    vi.mocked(api.annulerSaisie).mockRejectedValue(
      new ServerError(409, "Le délai d’annulation est dépassé. Corrige depuis la fiche du joueur."),
    );
    const onFermer = vi.fn();
    rendre(<BandeauAnnulation saisie={{ saisieId: 41, libelle: "x", a: Date.now() }} token="tok" onFermer={onFermer} />);
    await cliquer("bandeau-annuler");
    expect(await screen.findByRole("alert")).toHaveTextContent("Le délai d’annulation est dépassé");
    expect(onFermer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onFermer).toHaveBeenCalled();
  });
});

describe("Cache : avancement automatique après une saisie", () => {
  it("la réponse passage du back remplace le cache du passage de l'équipe", async () => {
    horloge();
    const suivant = passageJoueurs({ files: { vitesse: file({ enPiste: 3 }), tir: file(), glisse: file() } });
    vi.mocked(api.enregistrerResultatChamp).mockResolvedValue({ saisieId: 41, passage: suivant });
    qc.setQueryData(challengeSaisieQueryKeys.passage(10), passageJoueurs());
    rendre(<SaisieVitesse joueur={ficheJoueur({ taJoueurId: 7 })} saisieOuverte token="tok" onSaisie={vi.fn()} />);
    await cliquer("chrono-toggle-7-vitesse");
    await avancer(12_000);
    await cliquer("chrono-toggle-7-vitesse");
    await cliquer("chrono-enregistrer-7-vitesse");
    expect(qc.getQueryData(challengeSaisieQueryKeys.passage(10))).toEqual(suivant);
  });
});
