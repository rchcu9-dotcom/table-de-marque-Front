import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { FicheGardien as Fiche, PassageEquipe } from "../../../../api/challengeSaisie";
import { _reinitialiserStore, lire } from "../../../../utils/chrono/chronoStore";
import { challengeSaisieQueryKeys } from "../../../../hooks/useChallengeSaisie";
import ChampChronoGardien from "../gardiens/ChampChronoGardien";
import FicheGardien from "../gardiens/FicheGardien";
import FichesGardiens from "../gardiens/FichesGardiens";

// docs/specs/challenge-saisie-j1-ateliers-gardiens.md — fiches gardiens et chronos Départ / Stop.

vi.mock("../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../api/challengeSaisie")>()),
  enregistrerTempsAtelier: vi.fn(),
  marquerPresence: vi.fn(),
  fetchPassageEquipe: vi.fn(),
}));
import * as api from "../../../../api/challengeSaisie";

const A_PASSER = { statut: "A_PASSER", tempsMs: null, saisieId: null } as const;
const fiche = (p: Partial<Fiche> & { taJoueurId: number }): Fiche => ({
  numero: p.taJoueurId,
  prenom: `Prenom${p.taJoueurId}`,
  nom: `Nom${p.taJoueurId}`,
  ateliers: { gardien_gammes: { ...A_PASSER }, gardien_vitesse: { ...A_PASSER } },
  absent: false,
  statut: "A_PASSER",
  ...p,
});

const passage = (gardiens: Fiche[], saisieOuverte = true): PassageEquipe => ({
  editionId: 3,
  saisieOuverte,
  equipe: { taEquipeId: 10, nom: "Rennes" },
  gardiens,
  terminable: false,
});

let qc: QueryClient;
function rendre(ui: ReactNode) {
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

/** Horloge factice : performance.now() avance avec les timers. */
function horloge() {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });
}
const avancer = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  sessionStorage.clear();
  _reinitialiserStore();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  vi.mocked(api.enregistrerTempsAtelier).mockReset();
  vi.mocked(api.marquerPresence).mockReset();
  vi.mocked(api.fetchPassageEquipe).mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("ChampChronoGardien", () => {
  const champ = (etat = { ...A_PASSER } as Fiche["ateliers"]["gardien_gammes"], saisieOuverte = true) =>
    rendre(
      <ChampChronoGardien
        taEquipeId={10}
        taJoueurId={7}
        atelier="gardien_gammes"
        etatAtelier={etat}
        saisieOuverte={saisieOuverte}
        token="tok"
      />,
    );

  it("Départ : le temps défile ; Stop : il reste affiché, puis Enregistrer envoie le temps du chrono", async () => {
    horloge();
    vi.mocked(api.enregistrerTempsAtelier).mockResolvedValue(fiche({ taJoueurId: 7 }));
    champ();
    const input = screen.getByTestId("chrono-champ-7-gardien_gammes") as HTMLInputElement;
    expect(screen.getByLabelText("Gammes chronométrées")).toBe(input);
    expect(input.value).toBe("");

    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    expect(screen.getByTestId("chrono-toggle-7-gardien_gammes")).toHaveTextContent("■ Stop");
    expect(input.readOnly).toBe(true);
    await avancer(5_000);
    expect(input.value).toBe("5,00");
    await avancer(16_340);
    expect(input.value).toBe("21,34");

    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    expect(screen.getByTestId("chrono-7-gardien_gammes")).toHaveAttribute("data-etat", "arrete");
    await avancer(3_000);
    expect(input.value).toBe("21,34"); // figé pour vérification

    await act(async () => {
      fireEvent.click(screen.getByTestId("chrono-enregistrer-7-gardien_gammes"));
    });
    expect(api.enregistrerTempsAtelier).toHaveBeenCalledWith(
      7,
      "gardien_gammes",
      { tempsMs: 21_340, source: "CHRONO" },
      "tok",
    );
    expect(lire("gardien:7:gardien_gammes").etat).toBe("pret");
  });

  it("correction manuelle après Stop : envoyée en MANUEL", async () => {
    horloge();
    vi.mocked(api.enregistrerTempsAtelier).mockResolvedValue(fiche({ taJoueurId: 7 }));
    champ();
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    await avancer(21_000);
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    const input = screen.getByTestId("chrono-champ-7-gardien_gammes") as HTMLInputElement;
    expect(input.readOnly).toBe(false);
    fireEvent.change(input, { target: { value: "20,66" } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("chrono-enregistrer-7-gardien_gammes"));
    });
    expect(api.enregistrerTempsAtelier).toHaveBeenCalledWith(
      7,
      "gardien_gammes",
      { tempsMs: 20_660, source: "MANUEL" },
      "tok",
    );
  });

  it("temps hors bornes ou illisible : refusé côté client, rien n'est envoyé", async () => {
    horloge();
    champ();
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    await avancer(3_000);
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    fireEvent.click(screen.getByTestId("chrono-enregistrer-7-gardien_gammes"));
    expect(screen.getByRole("alert")).toHaveTextContent("Vérifie la saisie (entre 8 et 90 s).");

    fireEvent.change(screen.getByTestId("chrono-champ-7-gardien_gammes"), { target: { value: "abc" } });
    fireEvent.click(screen.getByTestId("chrono-enregistrer-7-gardien_gammes"));
    expect(screen.getByRole("alert")).toHaveTextContent("Temps attendu en secondes, par exemple 14,66.");
    expect(api.enregistrerTempsAtelier).not.toHaveBeenCalled();
    expect(lire("gardien:7:gardien_gammes").etat).toBe("arrete");
  });

  it("refus du back : message affiché, le temps reste à l'écran", async () => {
    horloge();
    vi.mocked(api.enregistrerTempsAtelier).mockRejectedValue(new Error("Le tournoi n’est pas démarré"));
    champ();
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    await avancer(20_000);
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("chrono-enregistrer-7-gardien_gammes"));
    });
    // TanStack Query notifie l'échec par setTimeout(0) : on avance l'horloge factice.
    await avancer(50);
    expect(screen.getByRole("alert")).toHaveTextContent("Le tournoi n’est pas démarré");
    expect((screen.getByTestId("chrono-champ-7-gardien_gammes") as HTMLInputElement).value).toBe("20,00");
  });

  it("Annuler remet le chrono à zéro", async () => {
    horloge();
    champ();
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    await avancer(10_000);
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    fireEvent.click(screen.getByTestId("chrono-annuler-7-gardien_gammes"));
    expect(lire("gardien:7:gardien_gammes").etat).toBe("pret");
    expect(screen.queryByTestId("chrono-enregistrer-7-gardien_gammes")).toBeNull();
  });

  it("atelier déjà saisi : temps retenu affiché et bouton « Repasser »", () => {
    champ({ statut: "SAISI", tempsMs: 21_340, saisieId: 1 });
    expect((screen.getByTestId("chrono-champ-7-gardien_gammes") as HTMLInputElement).value).toBe("21,34");
    expect(screen.getByTestId("chrono-toggle-7-gardien_gammes")).toHaveTextContent("⏱ Repasser");
  });

  it("saisie fermée (tournoi non démarré) : Départ désactivé", () => {
    champ(undefined, false);
    expect(screen.getByTestId("chrono-toggle-7-gardien_gammes")).toBeDisabled();
  });

  it("le chrono continue de tourner quand le champ est démonté (saisie des joueurs), puis se retrouve", async () => {
    horloge();
    const { unmount } = champ();
    fireEvent.click(screen.getByTestId("chrono-toggle-7-gardien_gammes"));
    await avancer(4_000);
    unmount();
    await avancer(10_000);
    champ();
    expect((screen.getByTestId("chrono-champ-7-gardien_gammes") as HTMLInputElement).value).toBe("14,00");
    expect(screen.getByTestId("chrono-toggle-7-gardien_gammes")).toHaveTextContent("■ Stop");
  });
});

describe("FicheGardien", () => {
  it("identité, statut et les 2 ateliers", () => {
    rendre(<FicheGardien taEquipeId={10} fiche={fiche({ taJoueurId: 7, numero: 1, prenom: "Léo", nom: "Martin" })} saisieOuverte token="tok" />);
    const f = screen.getByTestId("fiche-gardien-7");
    expect(f).toHaveTextContent("#1");
    expect(f).toHaveTextContent("Léo MARTIN");
    expect(screen.getByTestId("fiche-gardien-statut-7")).toHaveTextContent("à passer");
    expect(within(f).getByLabelText("Gammes chronométrées")).toBeInTheDocument();
    expect(within(f).getByLabelText("Vitesse sur la piste")).toBeInTheDocument();
  });

  it.each([
    ["UN_SUR_DEUX", "1 atelier sur 2"],
    ["COMPLET", "2 ateliers saisis"],
    ["ABSENT", "absent"],
  ] as const)("statut %s → « %s »", (statut, libelle) => {
    rendre(<FicheGardien taEquipeId={10} fiche={fiche({ taJoueurId: 7, statut })} saisieOuverte token="tok" />);
    expect(screen.getByTestId("fiche-gardien-statut-7")).toHaveTextContent(libelle);
    expect(screen.getByTestId("fiche-gardien-7")).toHaveAttribute("data-statut", statut);
  });

  it("Absent : appelle la route de présence et met la fiche à jour dans le cache du passage", async () => {
    const absente = fiche({
      taJoueurId: 7,
      statut: "ABSENT",
      absent: true,
      ateliers: {
        gardien_gammes: { statut: "ABSENT", tempsMs: null, saisieId: 1 },
        gardien_vitesse: { statut: "ABSENT", tempsMs: null, saisieId: 2 },
      },
    });
    vi.mocked(api.marquerPresence).mockResolvedValue(absente);
    vi.mocked(api.fetchPassageEquipe).mockResolvedValue({ ...passage([absente]), terminable: true });
    qc.setQueryData(challengeSaisieQueryKeys.passage(10), passage([fiche({ taJoueurId: 7 })]));
    rendre(<FicheGardien taEquipeId={10} fiche={fiche({ taJoueurId: 7 })} saisieOuverte token="tok" />);

    await act(async () => {
      fireEvent.click(screen.getByTestId("fiche-gardien-absent-7"));
    });
    expect(api.marquerPresence).toHaveBeenCalledWith(7, { absent: true, atelier: undefined }, "tok");
    const enCache = qc.getQueryData<PassageEquipe>(challengeSaisieQueryKeys.passage(10))!;
    expect(enCache.gardiens[0].statut).toBe("ABSENT");
    expect(enCache.terminable).toBe(true);
  });

  it("gardien absent : « Le faire passer » au lieu de « Absent »", async () => {
    const absente = fiche({
      taJoueurId: 7,
      statut: "ABSENT",
      ateliers: {
        gardien_gammes: { statut: "SAISI", tempsMs: 20_000, saisieId: 1 },
        gardien_vitesse: { statut: "ABSENT", tempsMs: null, saisieId: 2 },
      },
    });
    vi.mocked(api.marquerPresence).mockResolvedValue(fiche({ taJoueurId: 7 }));
    rendre(<FicheGardien taEquipeId={10} fiche={absente} saisieOuverte token="tok" />);
    expect(screen.queryByTestId("fiche-gardien-absent-7")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByTestId("fiche-gardien-faire-passer-7"));
    });
    expect(api.marquerPresence).toHaveBeenCalledWith(7, { absent: false, atelier: undefined }, "tok");
  });

  it("2 ateliers saisis : ni « Absent » ni « Le faire passer »", () => {
    rendre(<FicheGardien taEquipeId={10} fiche={fiche({ taJoueurId: 7, statut: "COMPLET" })} saisieOuverte token="tok" />);
    expect(screen.queryByTestId("fiche-gardien-absent-7")).toBeNull();
    expect(screen.queryByTestId("fiche-gardien-faire-passer-7")).toBeNull();
  });

  it("erreur de la route de présence affichée", async () => {
    vi.mocked(api.marquerPresence).mockRejectedValue(new Error("Refusé"));
    rendre(<FicheGardien taEquipeId={10} fiche={fiche({ taJoueurId: 7 })} saisieOuverte token="tok" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("fiche-gardien-absent-7"));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Refusé");
  });
});

describe("FichesGardiens", () => {
  it("aucun gardien : rien n'est rendu", () => {
    const { container } = rendre(<FichesGardiens passage={passage([])} token="tok" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("une fiche par gardien, et l'indicateur de passage (critère 2)", () => {
    const { rerender } = rendre(
      <FichesGardiens passage={passage([fiche({ taJoueurId: 1, statut: "COMPLET" }), fiche({ taJoueurId: 30, statut: "UN_SUR_DEUX" })])} token="tok" />,
    );
    expect(screen.getByTestId("fiche-gardien-1")).toBeInTheDocument();
    expect(screen.getByTestId("fiche-gardien-30")).toBeInTheDocument();
    expect(screen.getByTestId("gardiens-passage-complet")).toHaveAttribute("data-complet", "false");

    rerender(
      <QueryClientProvider client={qc}>
        <FichesGardiens passage={passage([fiche({ taJoueurId: 1, statut: "COMPLET" }), fiche({ taJoueurId: 30, statut: "ABSENT" })])} token="tok" />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("gardiens-passage-complet")).toHaveAttribute("data-complet", "true");
  });

  it("critère 1 : 2 gardiens chronométrés en même temps sur 2 ateliers → 4 temps justes envoyés", async () => {
    horloge();
    vi.mocked(api.enregistrerTempsAtelier).mockImplementation(async (id) => fiche({ taJoueurId: id }));
    rendre(<FichesGardiens passage={passage([fiche({ taJoueurId: 1 }), fiche({ taJoueurId: 30 })])} token="tok" />);
    const clic = (id: string) => fireEvent.click(screen.getByTestId(id));

    clic("chrono-toggle-1-gardien_gammes"); // t = 0
    await avancer(400);
    clic("chrono-toggle-30-gardien_vitesse"); // t = 0,4
    await avancer(850);
    clic("chrono-toggle-1-gardien_vitesse"); // t = 1,25
    await avancer(750);
    clic("chrono-toggle-30-gardien_gammes"); // t = 2
    await avancer(11_670);
    clic("chrono-toggle-30-gardien_vitesse"); // t = 13,67 → 13,27
    await avancer(560);
    clic("chrono-toggle-1-gardien_vitesse"); // t = 14,23 → 12,98
    await avancer(7_110);
    clic("chrono-toggle-1-gardien_gammes"); // t = 21,34 → 21,34
    await avancer(4_710);
    clic("chrono-toggle-30-gardien_gammes"); // t = 26,05 → 24,05

    for (const id of ["1-gardien_gammes", "1-gardien_vitesse", "30-gardien_gammes", "30-gardien_vitesse"]) {
      await act(async () => {
        fireEvent.click(screen.getByTestId(`chrono-enregistrer-${id}`));
      });
    }
    const envois = vi.mocked(api.enregistrerTempsAtelier).mock.calls.map(([id, atelier, corps]) => [id, atelier, corps.tempsMs]);
    expect(envois).toEqual([
      [1, "gardien_gammes", 21_340],
      [1, "gardien_vitesse", 12_980],
      [30, "gardien_gammes", 24_050],
      [30, "gardien_vitesse", 13_270],
    ]);
  });
});
