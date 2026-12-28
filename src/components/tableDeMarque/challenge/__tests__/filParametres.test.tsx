import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { CarteFil, FilChallenge } from "../../../../api/challengeSaisie";
import { ServerError } from "../../../../api/errors";
import { challengeSaisieQueryKeys } from "../../../../hooks/useChallengeSaisie";
import FilEquipes from "../fil/FilEquipes";
import ParametresChallengeDialog from "../ParametresChallengeDialog";
import { passageJoueurs } from "./fixturesJoueurs";

// docs/specs/challenge-saisie-j1-ateliers-joueurs.md — fil des équipes (§1.1), Terminer (critère 4), pénalités (critère 2).

vi.mock("../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../api/challengeSaisie")>()),
  appelerEquipe: vi.fn(),
  terminerPassage: vi.fn(),
  fetchParametresChallenge: vi.fn(),
  updateParametresChallenge: vi.fn(),
}));
import * as api from "../../../../api/challengeSaisie";

let qc: QueryClient;
const rendre = (ui: ReactNode) => render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
const cliquer = async (testId: string) => {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
};

const carte = (p: Partial<CarteFil> & { taEquipeId: number }): CarteFil => ({
  nom: `Equipe${p.taEquipeId}`,
  debut: "2027-05-22T08:00:00.000Z",
  fin: null,
  statut: "A_VENIR",
  appeleeA: null,
  termineeA: null,
  ...p,
});
const fil = (p: Partial<FilChallenge> = {}): FilChallenge => ({
  source: "CRENEAUX",
  precedente: carte({ taEquipeId: 9, nom: "Vannes", statut: "TERMINEE", termineeA: "2027-05-22T08:20:00.000Z" }),
  enCours: carte({ taEquipeId: 10, nom: "Rennes", statut: "EN_COURS", debut: "2027-05-22T08:30:00.000Z" }),
  suivantes: [
    carte({ taEquipeId: 11, nom: "Brest", statut: "APPELEE", appeleeA: "2027-05-22T08:40:00.000Z" }),
    carte({ taEquipeId: 12, nom: "Lorient", debut: "2027-05-22T09:30:00.000Z" }),
  ],
  toutes: [],
  ...p,
});

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  for (const f of [api.appelerEquipe, api.terminerPassage, api.fetchParametresChallenge, api.updateParametresChallenge]) {
    vi.mocked(f).mockReset();
  }
});

describe("FilEquipes", () => {
  const props = { taEquipeId: 10, saisieOuverte: true, token: "tok", onOuvrir: vi.fn() };

  it("précédente, en cours, 2 suivantes, avec horaire (Paris) et statut", () => {
    rendre(<FilEquipes {...props} fil={fil()} passage={passageJoueurs()} />);
    expect(screen.getAllByRole("article").map((a) => a.getAttribute("data-statut"))).toEqual(["TERMINEE", "EN_COURS", "APPELEE", "A_VENIR"]);
    expect(screen.getByTestId("carte-fil-10")).toHaveTextContent("10:30 · en cours");
    expect(screen.getByTestId("carte-fil-10")).toHaveTextContent("Rennes");
    expect(screen.getByTestId("carte-fil-9")).toHaveTextContent("terminée");
    expect(screen.getByTestId("carte-fil-11")).toHaveTextContent("appelée");
  });

  it("« Appeler au challenge » sur les équipes non appelées ; le fil renvoyé remplace le cache", async () => {
    const nouveau = fil({ source: "ORDRE_EQUIPES" });
    vi.mocked(api.appelerEquipe).mockResolvedValue(nouveau);
    rendre(<FilEquipes {...props} fil={fil()} passage={passageJoueurs()} />);
    expect(screen.queryByTestId("appeler-9")).toBeNull();
    expect(screen.queryByTestId("appeler-11")).toBeNull(); // déjà appelée
    expect(screen.getByTestId("appeler-10")).toBeInTheDocument();
    await cliquer("appeler-12");
    expect(api.appelerEquipe).toHaveBeenCalledWith(12, "tok");
    expect(qc.getQueryData(challengeSaisieQueryKeys.fil())).toEqual(nouveau);
  });

  it("critère 4 : « Terminer le passage » désactivé tant que le passage est incomplet, avec les n° manquants", () => {
    rendre(
      <FilEquipes
        {...props}
        fil={fil()}
        passage={passageJoueurs({ terminable: false, manquants: { joueurs: [4, 12], gardiens: [30] } })}
      />,
    );
    const bouton = screen.getByTestId("terminer-10");
    expect(bouton).toBeDisabled();
    expect(bouton).toHaveAttribute("title", "Joueurs à passer : n° 4, 12 · Gardiens à passer : n° 30");
    expect(screen.getByTestId("fil-manquants")).toHaveTextContent("Joueurs à passer : n° 4, 12 · Gardiens à passer : n° 30");
  });

  it("critère 4 : passage complet → Terminer appelle le back et le fil suivant est mis en cache", async () => {
    const suivant = fil({ enCours: carte({ taEquipeId: 11, statut: "EN_COURS" }) });
    vi.mocked(api.terminerPassage).mockResolvedValue(suivant);
    rendre(<FilEquipes {...props} fil={fil()} passage={passageJoueurs({ terminable: true })} />);
    expect(screen.queryByTestId("fil-manquants")).toBeNull();
    await cliquer("terminer-10");
    expect(api.terminerPassage).toHaveBeenCalledWith(10, "tok");
    expect(qc.getQueryData(challengeSaisieQueryKeys.fil())).toEqual(suivant);
  });

  it("refus 409 du back affiché", async () => {
    vi.mocked(api.terminerPassage).mockRejectedValue(new ServerError(409, "Passage incomplet : chaque joueur doit avoir ses ateliers saisis ou être marqué absent."));
    rendre(<FilEquipes {...props} fil={fil()} passage={passageJoueurs({ terminable: true })} />);
    await cliquer("terminer-10");
    expect(await screen.findByRole("alert")).toHaveTextContent("Passage incomplet");
  });

  it("Terminer seulement sur l'équipe en cours ouverte ; clic sur une carte = ouvrir l'équipe", () => {
    const onOuvrir = vi.fn();
    rendre(<FilEquipes {...props} taEquipeId={11} onOuvrir={onOuvrir} fil={fil()} passage={passageJoueurs({ terminable: true })} />);
    expect(screen.queryByTestId("terminer-10")).toBeNull();
    fireEvent.click(screen.getByText("Lorient"));
    expect(onOuvrir).toHaveBeenCalledWith(12);
  });

  it("saisie fermée : actions désactivées ; fil vide : message", () => {
    const { unmount } = rendre(<FilEquipes {...props} saisieOuverte={false} fil={fil()} passage={passageJoueurs({ terminable: true })} />);
    expect(screen.getByTestId("terminer-10")).toBeDisabled();
    expect(screen.getByTestId("appeler-12")).toBeDisabled();
    unmount();
    rendre(<FilEquipes {...props} fil={fil({ precedente: null, enCours: null, suivantes: [] })} passage={undefined} />);
    expect(screen.getByText("Aucune équipe au challenge.")).toBeInTheDocument();
  });
});

describe("ParametresChallengeDialog (pénalités)", () => {
  it("affiche les pénalités ; critère 2 : passer la porte de 5 à 3 s enregistre et invalide passages et classements", async () => {
    vi.mocked(api.fetchParametresChallenge).mockResolvedValue({ penalitePorteS: 5, penaliteButS: 5, modifiable: true });
    vi.mocked(api.updateParametresChallenge).mockResolvedValue({ penalitePorteS: 3, penaliteButS: 5, modifiable: true });
    const onFermer = vi.fn();
    qc.setQueryData(challengeSaisieQueryKeys.passage(10), passageJoueurs());
    rendre(<ParametresChallengeDialog editionId={3} token="tok" onFermer={onFermer} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    const porte = (await screen.findByTestId("penalite-porte")) as HTMLInputElement;
    expect(porte.value).toBe("5");
    expect((screen.getByTestId("penalite-but") as HTMLInputElement).value).toBe("5");
    fireEvent.change(porte, { target: { value: "3" } });
    await cliquer("parametres-enregistrer");
    expect(api.updateParametresChallenge).toHaveBeenCalledWith(3, { penalitePorteS: 3, penaliteButS: 5 }, "tok");
    expect(onFermer).toHaveBeenCalled();
    expect(qc.getQueryData(challengeSaisieQueryKeys.parametres(3))).toEqual({ penalitePorteS: 3, penaliteButS: 5, modifiable: true });
    expect(qc.getQueryState(challengeSaisieQueryKeys.passage(10))?.isInvalidated).toBe(true);
  });

  it("valeur hors 0-30 refusée côté client", async () => {
    vi.mocked(api.fetchParametresChallenge).mockResolvedValue({ penalitePorteS: 5, penaliteButS: 5, modifiable: true });
    rendre(<ParametresChallengeDialog editionId={3} token="tok" enLigne />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.change(await screen.findByTestId("penalite-but"), { target: { value: "31" } });
    await cliquer("parametres-enregistrer");
    expect(screen.getByRole("alert")).toHaveTextContent("Pénalité : un nombre entier de secondes, de 0 à 30.");
    expect(api.updateParametresChallenge).not.toHaveBeenCalled();
  });

  it("migration absente : valeurs par défaut non modifiables", async () => {
    vi.mocked(api.fetchParametresChallenge).mockResolvedValue({ penalitePorteS: 5, penaliteButS: 5, modifiable: false });
    rendre(<ParametresChallengeDialog editionId={3} token="tok" enLigne />);
    expect(await screen.findByTestId("penalite-porte")).toBeDisabled();
    expect(screen.getByTestId("parametres-enregistrer")).toBeDisabled();
    expect(screen.getByText(/la migration des pénalités n'est pas encore appliquée/)).toBeInTheDocument();
  });

  it("erreurs : lecture indisponible ; écriture refusée", async () => {
    vi.mocked(api.fetchParametresChallenge).mockRejectedValueOnce(new Error("x"));
    const r = rendre(<ParametresChallengeDialog editionId={3} token="tok" enLigne />);
    expect(await screen.findByText("Paramètres indisponibles.")).toBeInTheDocument();
    r.unmount();
    vi.mocked(api.fetchParametresChallenge).mockResolvedValue({ penalitePorteS: 5, penaliteButS: 5, modifiable: true });
    vi.mocked(api.updateParametresChallenge).mockRejectedValue(new ServerError(403, "API en lecture seule"));
    rendre(<ParametresChallengeDialog editionId={4} token="tok" enLigne />);
    await screen.findByTestId("penalite-porte");
    await cliquer("parametres-enregistrer");
    expect(await screen.findByRole("alert")).toHaveTextContent("API en lecture seule");
  });
});
