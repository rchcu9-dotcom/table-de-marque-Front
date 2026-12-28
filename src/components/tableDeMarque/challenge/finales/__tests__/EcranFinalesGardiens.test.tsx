import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { creerMockFinales, gardiensFinalesParDefaut, type MockFinales, type ReponseMock } from "../../../../../../tests/mocks/mock-challenge-finales";
import type { FinalesVitesse } from "../../../../../api/challengeSaisie";
import EcranChallenge from "../../EcranChallenge";

// docs/specs/challenge-saisie-j2-gardiens-vitesse-et-mitraillette.md — onglet « Gardiens · vitesse » (critère 1).
vi.mock("../../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../../api/challengeSaisie")>()),
  fetchFinalesVitesse: vi.fn(),
  validerCourseFinale: vi.fn(),
  rouvrirCourseFinale: vi.fn(),
}));
import * as api from "../../../../../api/challengeSaisie";

let back: MockFinales;
async function repondre(r: ReponseMock): Promise<FinalesVitesse> {
  if (r.status >= 400) throw new Error((r.corps as { message: string }).message);
  return r.corps as FinalesVitesse;
}
function brancher(n = 12) {
  back = creerMockFinales(gardiensFinalesParDefaut(n), () => true, "vitesse_gardiens");
  vi.mocked(api.fetchFinalesVitesse).mockReset().mockImplementation(async () => back.etat());
  vi.mocked(api.validerCourseFinale).mockReset().mockImplementation((c, a) => repondre(back.valider(c, a)));
  vi.mocked(api.rouvrirCourseFinale).mockReset().mockImplementation((c) => repondre(back.rouvrir(c)));
}
/** Demie validée côté serveur, dans l'ordre des couloirs. */
const courir = (numero: number) =>
  back.valider({ tour: "DF", numero }, back.etat().tours.DF.courses[numero - 1].partants.map((p, i) => ({ taJoueurId: p.taJoueurId, place: i + 1, abandon: false })));

async function rendre() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <EcranChallenge token="tok" vue="finales-vitesse-gardiens" onChoisirVue={vi.fn()} />
    </QueryClientProvider>,
  );
  await screen.findByTestId("ecran-finales-vitesse");
}
const titre = () => within(screen.getByTestId("fiche-course")).getByRole("heading");
const placer = (...choix: (number | "AB")[]) => choix.forEach((c, i) => fireEvent.click(screen.getByTestId(`couloir-${i + 1}-${c}`)));

beforeEach(() => brancher());

describe("Gardiens · vitesse", () => {
  it("4 demies de 3 puis la finale, sans quart ; prénoms et noms affichés", async () => {
    await rendre();
    expect(api.fetchFinalesVitesse).toHaveBeenCalledWith("tok", "vitesse_gardiens");
    expect(screen.getByText("Finales vitesse · gardiens")).toBeInTheDocument();
    expect(screen.queryByTestId("tour-QF")).toBeNull();
    expect(screen.getByTestId("tour-DF")).toHaveTextContent("0/4");
    expect(screen.getByTestId("tour-F")).toHaveTextContent("0/1");
    expect(titre()).toHaveTextContent("Demie 1");
    expect([1, 2, 3].map((c) => /RANG\d+/.exec(screen.getByTestId(`couloir-${c}`).textContent!)![0])).toEqual(["RANG1", "RANG8", "RANG9"]);
    expect(screen.queryByTestId("couloir-4")).toBeNull();
    const tableau = screen.getByTestId("tableau-qualifies");
    expect(tableau).toHaveTextContent("Qualifiés (12)");
    expect(within(tableau).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(expect.arrayContaining(["Gardien", "Demie"]));
  });

  it("valider : un seul qualifié ; après la 4e demie, la finale à 4 s'ouvre", async () => {
    [1, 2, 3].forEach(courir);
    await rendre();
    expect(titre()).toHaveTextContent("Demie 4");
    placer("AB", 2, 1);
    fireEvent.click(screen.getByTestId("valider-course"));
    await waitFor(() => expect(titre()).toHaveTextContent("Finale"));
    expect(api.validerCourseFinale).toHaveBeenCalledWith(
      { tour: "DF", numero: 4 },
      [
        { taJoueurId: 2004, place: null, abandon: true },
        { taJoueurId: 2005, place: 2, abandon: false },
        { taJoueurId: 2012, place: 1, abandon: false },
      ],
      "tok",
      "vitesse_gardiens",
    );
    expect([1, 2, 3, 4].map((c) => /RANG\d+/.exec(screen.getByTestId(`couloir-${c}`).textContent!)![0])).toEqual(["RANG1", "RANG2", "RANG3", "RANG12"]);
    placer(2, 1, 3, 4);
    fireEvent.click(screen.getByTestId("valider-course"));
    expect(await screen.findByTestId("vainqueur-finale")).toHaveTextContent("#2 Gardien RANG2 · Équipe 2");
  });

  it("un seul arrivant suffit à une demie, aucun ne suffit pas", async () => {
    await rendre();
    placer("AB", "AB", "AB");
    expect(screen.getByTestId("controle-course")).toHaveTextContent("Il faut au moins 1 arrivant");
    fireEvent.click(screen.getByTestId("couloir-3-1"));
    expect(screen.getByTestId("valider-course")).toBeEnabled();
  });

  it("rouvrir une demie : seule la finale est citée, et la discipline est transmise", async () => {
    [1, 2, 3, 4].forEach(courir);
    back.valider({ tour: "F", numero: 1 }, [2001, 2002, 2003, 2004].map((taJoueurId, i) => ({ taJoueurId, place: i + 1, abandon: false })));
    await rendre();
    fireEvent.click(screen.getByTestId("tour-DF"));
    fireEvent.click(screen.getByTestId("course-DF2"));
    fireEvent.click(screen.getByTestId("rouvrir-course"));
    expect(screen.getByRole("dialog", { name: "Rouvrir : Demie 2 ?" })).toHaveTextContent("car ils en dépendent : Finale.");
    fireEvent.click(screen.getByTestId("confirmer-rouvrir-course"));
    await waitFor(() => expect(screen.getByTestId("tour-DF")).toHaveTextContent("3/4"));
    expect(screen.getByTestId("tour-F")).toHaveTextContent("0/1");
    expect(api.rouvrirCourseFinale).toHaveBeenCalledWith({ tour: "DF", numero: 2 }, "tok", "vitesse_gardiens");
  });

  it("équipe sans temps de gardien : message propre aux gardiens", async () => {
    vi.mocked(api.fetchFinalesVitesse).mockImplementation(async () => ({
      ...back.etat(),
      anomalies: { equipesIncompletes: [{ taEquipeId: 12, nom: "Brest", tempsSaisis: 0 }] },
    }));
    await rendre();
    expect(screen.getByTestId("equipes-incompletes")).toHaveTextContent("Aucun temps de vitesse gardien au J1 : Brest.");
  });
});
