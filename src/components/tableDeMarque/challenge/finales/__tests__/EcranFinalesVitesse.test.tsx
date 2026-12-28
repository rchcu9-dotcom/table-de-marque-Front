import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { coureursParDefaut, creerMockFinales, type MockFinales, type ReponseMock } from "../../../../../../tests/mocks/mock-challenge-finales";
import type { FinalesVitesse } from "../../../../../api/challengeSaisie";
import EcranChallenge from "../../EcranChallenge";

// docs/specs/challenge-saisie-j2-finales-vitesse-joueurs.md — écran de saisie (spec §2, critères 2 et 3).
vi.mock("../../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../../api/challengeSaisie")>()),
  fetchFinalesVitesse: vi.fn(),
  validerCourseFinale: vi.fn(),
  rouvrirCourseFinale: vi.fn(),
}));
import * as api from "../../../../../api/challengeSaisie";

let back: MockFinales;
/** Réponse du faux back : succès, ou erreur portant le message comme fetchWithRetry. */
async function repondre(r: ReponseMock): Promise<FinalesVitesse> {
  if (r.status >= 400) throw new Error((r.corps as { message: string }).message);
  return r.corps as FinalesVitesse;
}
function brancher(mock: MockFinales) {
  back = mock;
  vi.mocked(api.fetchFinalesVitesse).mockReset().mockImplementation(async () => mock.etat());
  vi.mocked(api.validerCourseFinale).mockReset().mockImplementation((c, a) => repondre(mock.valider(c, a)));
  vi.mocked(api.rouvrirCourseFinale).mockReset().mockImplementation((c) => repondre(mock.rouvrir(c)));
}
/** Course validée côté serveur, dans l'ordre des couloirs. */
function courir(tour: "QF" | "DF" | "F", numero: number) {
  const { partants } = back.etat().tours[tour].courses[numero - 1];
  back.valider({ tour, numero }, partants.map((p, i) => ({ taJoueurId: p.taJoueurId, place: i + 1, abandon: false })));
}
const courirQuarts = () => [1, 2, 3, 4, 5, 6, 7, 8].forEach((q) => courir("QF", q));

async function rendre() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <EcranChallenge token="tok" vue="finales-vitesse" onChoisirVue={vi.fn()} />
    </QueryClientProvider>,
  );
  return screen.findByTestId("ecran-finales-vitesse");
}
const fiche = () => screen.getByTestId("fiche-course");
const placer = (...choix: (number | "AB")[]) =>
  choix.forEach((c, i) => fireEvent.click(screen.getByTestId(`couloir-${i + 1}-${c}`)));

beforeEach(() => brancher(creerMockFinales()));

describe("affichage", () => {
  it("quarts 0/8, prochaine course ouverte, un couloir par coureur avec n°, nom, équipe et temps J1", async () => {
    await rendre();
    expect(screen.getByTestId("tour-QF")).toHaveTextContent("Quarts 0/8");
    expect(screen.getByTestId("tour-DF")).toHaveTextContent("Demies 0/2");
    expect(screen.getByTestId("tour-F")).toHaveTextContent("Finale 0/1");
    expect(screen.getByTestId("tour-QF")).toHaveAttribute("aria-current", "step");
    expect(within(fiche()).getByRole("heading")).toHaveTextContent("Quart 1");
    expect(screen.getByTestId("couloir-2")).toHaveTextContent("#9 Joueur RANG9");
    expect(screen.getByTestId("couloir-2")).toHaveTextContent("Équipe 9 · J1 : 12,90 s (9e)");
    expect(screen.getByTestId("course-QF8")).toHaveTextContent("3. #17 Joueur RANG17");
    expect(screen.getByTestId("vue-challenge-finales-vitesse")).toHaveAttribute("aria-current", "page");
  });

  it("tour suivant : « En attente du tour précédent », non ouvrable", async () => {
    await rendre();
    fireEvent.click(screen.getByTestId("tour-DF"));
    expect(screen.getByTestId("course-DF1")).toHaveTextContent("En attente du tour précédent");
    expect(screen.getByTestId("course-DF1")).toBeDisabled();
    expect(screen.queryByTestId("fiche-course")).toBeNull();
    expect(screen.getByText("Ce tour attend les résultats du tour précédent.")).toBeInTheDocument();
  });

  it("tableau des qualifiés : rang, nom, équipe, temps, quart ; provisoire puis figé", async () => {
    courir("QF", 1);
    await rendre();
    const tableau = screen.getByTestId("tableau-qualifies");
    expect(tableau).toHaveTextContent("Qualifiés (24)");
    expect(tableau).toHaveTextContent("Figé le 23/05");
    const cellules = within(within(tableau).getAllByRole("row")[24]).getAllByRole("cell").map((c) => c.textContent);
    expect(cellules).toEqual(["24", "#24 Joueur RANG24", "Équipe 1", "14,40 s", "1"]);
  });

  it("équipe à moins de 2 temps J1 signalée, composition provisoire", async () => {
    brancher(creerMockFinales(coureursParDefaut(23)));
    await rendre();
    expect(screen.getByText("Provisoire : figé à la 1re course validée.")).toBeInTheDocument();
    expect(screen.getByTestId("equipes-incompletes")).toHaveTextContent("Équipe 1 (1)");
    expect(screen.queryByTestId("couloir-3")).toBeNull(); // rang 24 absent
  });

  it("finales impossibles ou indisponibles : message du back", async () => {
    vi.mocked(api.fetchFinalesVitesse).mockRejectedValue(new Error("Finales impossibles pour l’instant"));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <EcranChallenge token="tok" vue="finales-vitesse" />
      </QueryClientProvider>,
    );
    expect(await screen.findByTestId("finales-erreur")).toHaveTextContent("Finales impossibles pour l’instant");
    expect(screen.queryByTestId("vue-challenge-j1")).toBeNull();
  });
});

describe("saisie d'une course", () => {
  it("contrôles : « Valider » reste inactif et dit pourquoi ; un 2e tap retire la place", async () => {
    await rendre();
    const valider = screen.getByTestId("valider-course");
    const message = () => screen.getByTestId("controle-course").textContent;
    expect(valider).toBeDisabled();
    expect(message()).toBe("Chaque couloir doit avoir une place ou « Ab. ».");
    placer(1, 1, 2);
    expect(message()).toBe("La place 1 est donnée deux fois.");
    placer("AB", "AB", 2);
    expect(screen.getByTestId("couloir-3-2")).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByTestId("couloir-3-2"));
    expect(message()).toBe("Les places doivent se suivre à partir de 1.");
    fireEvent.click(screen.getByTestId("couloir-3-AB"));
    expect(message()).toBe("Il faut au moins 1 arrivant pour désigner les qualifiés.");
    fireEvent.click(screen.getByTestId("couloir-3-1"));
    expect(screen.queryByTestId("controle-course")).toBeNull();
    expect(valider).toBeEnabled();
    expect(screen.getByRole("button", { name: "#1 Joueur RANG1 : 1er (déjà donnée)" })).toBeInTheDocument();
  });

  it("valider : envoie places et abandon, affiche le qualifié, avance le compteur et ouvre la course suivante", async () => {
    await rendre();
    placer("AB", 1, 2);
    fireEvent.click(screen.getByTestId("valider-course"));
    await waitFor(() => expect(within(fiche()).getByRole("heading")).toHaveTextContent("Quart 2"));
    expect(api.validerCourseFinale).toHaveBeenCalledWith(
      { tour: "QF", numero: 1 },
      [
        { taJoueurId: 1001, place: null, abandon: true },
        { taJoueurId: 1009, place: 1, abandon: false },
        { taJoueurId: 1024, place: 2, abandon: false },
      ],
      "tok",
      "vitesse_joueurs",
    );
    expect(screen.getByTestId("tour-QF")).toHaveTextContent("1/8");
    expect(screen.getByTestId("resultat-QF1")).toHaveTextContent("Qualifié : #9 Joueur RANG9");
    expect(screen.getByTestId("couloir-1-1")).toHaveAttribute("aria-pressed", "false"); // fiche vierge
  });

  it("critère 2 : après le 8e quart, l'écran passe à la demie 1 en serpentin", async () => {
    [1, 2, 3, 4, 5, 6, 7].forEach((q) => courir("QF", q));
    await rendre();
    placer(1, 2, 3);
    fireEvent.click(screen.getByTestId("valider-course"));
    await waitFor(() => expect(within(fiche()).getByRole("heading")).toHaveTextContent("Demie 1"));
    expect([1, 2, 3, 4].map((c) => /RANG\d+/.exec(screen.getByTestId(`couloir-${c}`).textContent!)![0])).toEqual(["RANG1", "RANG4", "RANG5", "RANG8"]);
  });

  it("finale : classement, « Ab. » et vainqueur", async () => {
    courirQuarts();
    courir("DF", 1);
    courir("DF", 2);
    await rendre();
    expect(within(fiche()).getByRole("heading")).toHaveTextContent("Finale");
    placer(2, 1, "AB", 3);
    fireEvent.click(screen.getByTestId("valider-course"));
    expect(await screen.findByTestId("vainqueur-finale")).toHaveTextContent("Vainqueur : #2 Joueur RANG2 · Équipe 2");
    expect(within(screen.getByTestId("resultat-F1")).getAllByRole("listitem").map((l) => l.textContent)).toEqual([
      "1er #2 Joueur RANG2", "2e #1 Joueur RANG1", "3e #4 Joueur RANG4", "Ab. #3 Joueur RANG3",
    ]);
  });

  it("course validée entre-temps par une autre tablette : message du 409, puis l'écran se relit", async () => {
    await rendre();
    courir("QF", 1);
    placer(3, 2, 1);
    fireEvent.click(screen.getByTestId("valider-course"));
    expect(await screen.findByTestId("finales-refus")).toHaveTextContent("Cette course est déjà validée.");
    await waitFor(() => expect(screen.getByTestId("tour-QF")).toHaveTextContent("1/8"));
    expect(back.ecritures).toHaveLength(1);
  });

  it("tournoi non démarré : consultation seule", async () => {
    brancher(creerMockFinales(undefined, () => false));
    await rendre();
    expect(screen.getByTestId("challenge-saisie-fermee")).toBeInTheDocument();
    expect(screen.getByTestId("couloir-1-1")).toBeDisabled();
    expect(screen.getByTestId("valider-course")).toBeDisabled();
  });
});

describe("rouvrir une course", () => {
  it("critère 3 : la confirmation liste les dépendantes, puis demies et finale repassent en attente", async () => {
    courirQuarts();
    courir("DF", 1);
    courir("DF", 2);
    courir("F", 1);
    await rendre();
    fireEvent.click(screen.getByTestId("tour-QF"));
    expect(screen.getByText("Choisis une course.")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("course-QF3"));
    expect(screen.getByTestId("couloir-1-1")).toBeDisabled(); // lecture seule
    expect(screen.getByTestId("couloir-1-1")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("rouvrir-course"));
    const dialogue = screen.getByRole("dialog", { name: "Rouvrir : Quart 3 ?" });
    expect(dialogue).toHaveTextContent("car ils en dépendent : Demie 1, Demie 2, Finale.");
    fireEvent.click(screen.getByTestId("confirmer-rouvrir-course"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByTestId("tour-QF")).toHaveTextContent("7/8");
    expect(screen.getByTestId("tour-DF")).toHaveTextContent("0/2");
    expect(screen.getByTestId("tour-F")).toHaveTextContent("0/1");
    expect(screen.queryByTestId("vainqueur-finale")).toBeNull();
    expect(within(fiche()).getByRole("heading")).toHaveTextContent("Quart 3");
    expect(screen.getByTestId("valider-course")).toBeInTheDocument();
    expect(screen.getByTestId("couloir-1-1")).toHaveAttribute("aria-pressed", "false");
  });

  it("« Annuler » ferme la confirmation sans rien envoyer ; sans dépendante, pas d'avertissement", async () => {
    courir("QF", 1);
    await rendre();
    fireEvent.click(screen.getByTestId("course-QF1"));
    fireEvent.click(screen.getByTestId("rouvrir-course"));
    expect(screen.getByRole("dialog")).not.toHaveTextContent("dépendent");
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.rouvrirCourseFinale).not.toHaveBeenCalled();
  });
});
