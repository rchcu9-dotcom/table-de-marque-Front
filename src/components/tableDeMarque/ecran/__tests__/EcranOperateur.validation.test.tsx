import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../../../api/tableDeMarqueAgenda", () => ({ fetchAgendaGlace: vi.fn() }));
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

import * as agendaApi from "../../../../api/tableDeMarqueAgenda";
import * as tdm from "../../../../api/tableDeMarque";
import * as prepApi from "../../../../api/tableDeMarquePreparation";
import * as classementApi from "../../../../api/classement";
import { ServerError } from "../../../../api/errors";
import type { ImpactResultat, MatchLiveDetail } from "../../../../api/tableDeMarque";
import type { AgendaGlaceItem } from "../../../../api/tableDeMarqueAgenda";
import EcranOperateur from "../EcranOperateur";
import { AGENDA_GLACE_QUERY_KEY } from "../../../../hooks/useAgendaGlace";
import { matchLiveQueryKey } from "../../../../hooks/useMatchLive";
import { agenda2027 } from "../../../../utils/__tests__/agenda-2027.fixture";
import { REGLES } from "../../../../utils/__tests__/saisie.fixture";

// docs/specs/tdm-validation-resultat-et-impact.md §2.3 : après « Valider », onglet « Impact » sur
// le poste qui valide, puis bascule sur le match suivant ; les autres postes basculent dès le SSE.

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

function live(numMatch: number, etat: string, s1 = 3, s2 = 1): MatchLiveDetail {
  return {
    matchLive: {
      numMatch,
      etat: etat as MatchLiveDetail["matchLive"]["etat"],
      tempsEcouleSecondes: 1620,
      chronoEnCours: false,
      chronoDerniereMajAt: null,
      score1Cache: s1,
      score2Cache: s2,
      createdAt: "2027-05-22T08:00:00.000Z",
      updatedAt: "2027-05-22T08:00:00.000Z",
    },
    buts: [],
    penalites: [],
  };
}

const IMPACT: ImpactResultat = {
  numMatch: 30,
  pouleCode: "A",
  classement: [{ equipeNom: "E30A", rangAvant: 2, rangApres: 1, joues: 3, points: 6, diff: 4, variation: "monte" }],
  placesAttribuees: [{ slotId: 1, numMatch: 31, cote: 2, libellePlaceholder: "1er Poule A", equipeNom: "E30A" }],
  placesEnAttente: [],
  erreurResolution: null,
};

let etats: Record<number, string>;

function renderEcran(agenda: AgendaGlaceItem[], matchInitial?: number) {
  mocked(agendaApi.fetchAgendaGlace).mockResolvedValue(agenda);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <EcranOperateur token="tok" matchInitial={matchInitial} />
    </QueryClientProvider>,
  );
  return qc;
}

/** Ce que fait MatchStreamListener à la réception d'un match-live. */
async function simulerMatchLive(qc: QueryClient, numMatch: number, etat: string) {
  // await + tick : React Query notifie les observateurs au tick suivant (comme en vrai).
  await act(async () => {
    qc.setQueryData(matchLiveQueryKey(numMatch), live(numMatch, etat));
    qc.setQueryData<AgendaGlaceItem[]>(AGENDA_GLACE_QUERY_KEY, (prev) =>
      prev?.map((i) => (i.type === "match" && i.numMatch === numMatch ? { ...i, etat, resultatAcquis: etat === "VALIDE" } : i)),
    );
    await new Promise((r) => setTimeout(r, 0));
  });
}

const ecran = () => screen.getByTestId("ecran-operateur");

async function saisirInitialesEtValider() {
  fireEvent.change(await screen.findByRole("textbox", { name: "Initiales de l'arbitre" }), { target: { value: "jd" } });
  const bouton = screen.getByRole("button", { name: "Valider le résultat" });
  await waitFor(() => expect(bouton).toBeEnabled());
  fireEvent.click(bouton);
}

describe("EcranOperateur — validation du résultat (feature 4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    etats = { 30: "TERMINE" };
    mocked(tdm.fetchMatchLive).mockImplementation(async (n: number) => live(n, etats[n] ?? "PLANIFIE"));
    mocked(tdm.fetchEffectifsMatch).mockImplementation(async (n: number) => ({
      equipe1: { equipeId: n * 10 + 1, nom: `E${n}A`, joueurs: [], coachs: [] },
      equipe2: { equipeId: n * 10 + 2, nom: `E${n}B`, joueurs: [], coachs: [] },
    }));
    mocked(tdm.fetchReglesMatch).mockResolvedValue(REGLES);
    mocked(tdm.fetchValidation).mockImplementation(async (n: number) => ({
      numMatch: n,
      etat: etats[n] ?? "PLANIFIE",
      validation: null,
      aElimination: false,
      tabRequis: false,
      equipes: null,
      blocages: [],
      audit: [],
    }));
    mocked(prepApi.fetchMatchPreparation).mockImplementation(async (n: number) => ({
      numMatch: n,
      equipe1: { connue: true, appeleeAt: null },
      equipe2: { connue: true, appeleeAt: null },
      feuillesVerifiees: false,
      arbitresPresents: false,
      complete: false,
      updatedAt: null,
    }));
    mocked(classementApi.fetchClassementByMatch).mockResolvedValue({ pouleCode: "A", pouleName: "Poule A", equipes: [] });
  });

  it("match TERMINE : reste « En direct », panneau de validation en tête, journal toujours visible", async () => {
    renderEcran(agenda2027({ 29: { etat: "VALIDE", resultatAcquis: true }, 30: { etat: "TERMINE" } }));

    expect(await screen.findByTestId("panneau-validation")).toBeInTheDocument();
    expect(ecran()).toHaveAttribute("data-mode", "en-direct");
    expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("N°30");
    expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("match terminé · à valider");
    expect(screen.getByTestId("etat-match-fin")).toHaveTextContent("valide le résultat ci-dessous");
    expect(await screen.findByRole("region", { name: "Journal" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Impact/ })).not.toBeInTheDocument();
  });

  it("poste qui valide : onglet « Impact » malgré le SSE VALIDE, puis « Passer au match suivant » → N°31", async () => {
    let resoudre: (v: unknown) => void = () => {};
    mocked(tdm.validerResultat).mockImplementation(() => new Promise((r) => (resoudre = r)));
    const qc = renderEcran(agenda2027({ 29: { etat: "VALIDE", resultatAcquis: true }, 30: { etat: "TERMINE" } }));

    await saisirInitialesEtValider();
    await waitFor(() => expect(tdm.validerResultat).toHaveBeenCalledWith(30, { initiales: "JD" }, "tok"));

    // Le SSE VALIDE arrive AVANT la réponse HTTP (ordre réel du back) : pas de bascule, le
    // match reste épinglé et le panneau de validation reste monté (sinon le succès est perdu).
    etats[30] = "VALIDE";
    await simulerMatchLive(qc, 30, "VALIDE");
    expect(ecran()).toHaveAttribute("data-mode", "en-direct");
    expect(screen.getByRole("combobox", { name: "Changer de match" })).toHaveValue("30");
    expect(screen.getByTestId("panneau-validation")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Validation…" })).toBeDisabled();

    await act(async () => resoudre({ matchLive: { ...live(30, "VALIDE").matchLive, validation: null }, impact: IMPACT }));

    const impact = await screen.findByTestId("panneau-impact");
    expect(screen.getByRole("tab", { name: /Impact/ })).toHaveAttribute("aria-selected", "true");
    expect(within(impact).getByTestId("impact-ligne-E30A")).toHaveAttribute("data-variation", "monte");
    expect(within(impact).getByTestId("impact-places-attribuees")).toHaveTextContent("N°31 : 1er Poule A → E30A");
    expect(ecran()).toHaveAttribute("data-mode", "en-direct");
    expect(screen.queryByTestId("panneau-validation")).not.toBeInTheDocument();

    fireEvent.click(within(impact).getByRole("button", { name: /Passer au match suivant/ }));

    await waitFor(() => expect(ecran()).toHaveAttribute("data-mode", "entre-deux"));
    expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("Prochain sur la glace : N°31");
  });

  it("autre poste (pas de validation locale) : bascule dès le SSE VALIDE", async () => {
    const qc = renderEcran(agenda2027({ 29: { etat: "VALIDE", resultatAcquis: true }, 30: { etat: "TERMINE" } }));
    await screen.findByTestId("panneau-validation");

    etats[30] = "VALIDE";
    await simulerMatchLive(qc, 30, "VALIDE");

    await waitFor(() => expect(ecran()).toHaveAttribute("data-mode", "entre-deux"));
    expect(screen.getByTestId("bandeau-entre-deux")).toHaveTextContent("N°31");
    expect(screen.queryByTestId("panneau-impact")).not.toBeInTheDocument();
  });

  it("validation refusée : message du back, l'écran reste sur le match (pas de bascule au SSE suivant)", async () => {
    mocked(tdm.validerResultat).mockRejectedValue(new ServerError(409, "Le résultat du match 30 est déjà validé."));
    renderEcran(agenda2027({ 29: { etat: "VALIDE", resultatAcquis: true }, 30: { etat: "TERMINE" } }));

    await saisirInitialesEtValider();

    expect(await screen.findByText("Le résultat du match 30 est déjà validé.")).toBeInTheDocument();
    expect(ecran()).toHaveAttribute("data-mode", "en-direct");
    expect(screen.queryByTestId("panneau-impact")).not.toBeInTheDocument();
  });

  it("entre-deux : « Rouvrir pour correction » sur le dernier résultat VALIDE rouvre ce match en direct", async () => {
    etats = { 28: "VALIDE" };
    mocked(tdm.rouvrirResultat).mockImplementation(async () => {
      etats[28] = "TERMINE";
      return { matchLive: live(28, "TERMINE").matchLive, placesRetirees: [], placesConservees: [] };
    });
    renderEcran(agenda2027());
    const carte = await screen.findByTestId("dernier-resultat-28");

    fireEvent.click(within(carte).getByRole("button", { name: "Rouvrir pour correction" }));
    const dialogue = screen.getByRole("dialog");
    fireEvent.change(within(dialogue).getByRole("textbox"), { target: { value: "Erreur de buteur" } });
    fireEvent.click(within(dialogue).getByRole("button", { name: "Rouvrir pour correction" }));

    await waitFor(() => expect(tdm.rouvrirResultat).toHaveBeenCalledWith(28, "Erreur de buteur", "tok"));
    await waitFor(() => expect(screen.getByTestId("bandeau-en-direct")).toHaveTextContent("N°28"));
    expect(screen.getByRole("combobox", { name: "Changer de match" })).toHaveValue("28");
    expect(await screen.findByTestId("panneau-validation")).toBeInTheDocument();
  });
});
