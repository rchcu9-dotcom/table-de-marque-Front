import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { creerMockMitraillette, type MockMitraillette } from "../../../../../../tests/mocks/mock-challenge-mitraillette";
import type { ReponseMock } from "../../../../../../tests/mocks/mock-challenge-finales";
import { challengeSaisieQueryKeys } from "../../../../../hooks/useChallengeSaisie";
import EcranChallenge from "../../EcranChallenge";

// docs/specs/challenge-saisie-j2-gardiens-vitesse-et-mitraillette.md — écran de saisie (spec §2).
vi.mock("../../../../../api/challengeSaisie", async (orig) => ({
  ...(await orig<typeof import("../../../../../api/challengeSaisie")>()),
  fetchMitraillette: vi.fn(),
  enregistrerMitraillette: vi.fn(),
  marquerPresenceMitraillette: vi.fn(),
  annulerSaisie: vi.fn(),
  fetchParametresChallenge: vi.fn(),
  updateParametresChallenge: vi.fn(),
}));
import * as api from "../../../../../api/challengeSaisie";

let back: MockMitraillette;
/** Réponse du faux back : succès, ou erreur portant le message comme fetchWithRetry. */
async function repondre<T>(r: ReponseMock): Promise<T> {
  if (r.status >= 400) throw new Error((r.corps as { message: string }).message);
  return r.corps as T;
}
function brancher(mock: MockMitraillette) {
  back = mock;
  vi.mocked(api.fetchMitraillette).mockReset().mockImplementation(async () => mock.etat());
  vi.mocked(api.enregistrerMitraillette).mockReset().mockImplementation((id, buts) => repondre(mock.enregistrer(id, buts)));
  vi.mocked(api.marquerPresenceMitraillette).mockReset().mockImplementation((id, absent) => repondre(mock.presence(id, absent)));
  vi.mocked(api.annulerSaisie).mockReset().mockImplementation((id) => repondre(mock.annuler(id)));
  vi.mocked(api.fetchParametresChallenge).mockReset().mockResolvedValue({ penalitePorteS: 5, penaliteButS: 5, modifiable: true });
  vi.mocked(api.updateParametresChallenge).mockReset().mockImplementation(async (_e, p) => {
    mock.changerPenalite(p.penaliteButS!);
    return { penalitePorteS: 5, penaliteButS: p.penaliteButS!, modifiable: true };
  });
}

async function rendre() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <EcranChallenge token="tok" vue="mitraillette" onChoisirVue={vi.fn()} />
    </QueryClientProvider>,
  );
  await screen.findByTestId("ecran-mitraillette");
  return qc;
}
const enPiste = () => screen.getByTestId("gardien-en-piste");
const attendreEnPiste = (id: number) => waitFor(() => expect(enPiste()).toHaveAttribute("data-gardien", String(id)));
const plus = (n: number) => {
  for (let i = 0; i < n; i++) fireEvent.click(screen.getByTestId("buts-plus"));
};
const enregistrer = () => fireEvent.click(screen.getByTestId("enregistrer-mitraillette"));
const classement = () => within(screen.getByTestId("classement-mitraillette")).queryAllByRole("listitem").map((l) => l.textContent);

beforeEach(() => brancher(creerMockMitraillette()));

describe("affichage", () => {
  it("gardien en piste : n°, prénom NOM, équipe, gammes ; ordre inverse des gammes ; suivant annoncé", async () => {
    await rendre();
    expect(screen.getByTestId("vue-challenge-mitraillette")).toHaveAttribute("aria-current", "page");
    expect(enPiste()).toHaveTextContent("#5 Gardien MITRAILLE5");
    expect(enPiste()).toHaveTextContent("Équipe 5 · Gammes J1 : non saisi");
    expect(screen.getByTestId("gardien-suivant")).toHaveTextContent("#4 Gardien MITRAILLE4 · Équipe 4");
    const lignes = within(screen.getByTestId("ordre-mitraillette")).getAllByRole("row").slice(1);
    expect(lignes.map((l) => within(l).getAllByRole("cell").slice(0, 4).map((c) => c.textContent))).toEqual([
      ["1", "#5 Gardien MITRAILLE5 · Équipe 5", "—", "—"],
      ["2", "#4 Gardien MITRAILLE4 · Équipe 4", "33,12 s", "—"],
      ["3", "#3 Gardien MITRAILLE3 · Équipe 3", "28,00 s", "—"],
      ["4", "#2 Gardien MITRAILLE2 · Équipe 2", "24,50 s", "—"],
      ["5", "#1 Gardien MITRAILLE1 · Équipe 1", "21,00 s", "—"],
    ]);
    expect(screen.getByText("Aucun résultat pour l'instant.")).toBeInTheDocument();
  });

  it("aucun gardien ; back indisponible : message du serveur", async () => {
    brancher(creerMockMitraillette([]));
    await rendre();
    expect(screen.getByText("Aucun gardien dans les équipes.")).toBeInTheDocument();
    expect(screen.queryByTestId("mitraillette-terminee")).toBeNull();
  });

  it("lecture en échec : message du serveur", async () => {
    vi.mocked(api.fetchMitraillette).mockRejectedValue(new Error("Saisie du challenge indisponible"));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <EcranChallenge token="tok" vue="mitraillette" />
      </QueryClientProvider>,
    );
    expect(await screen.findByTestId("mitraillette-erreur")).toHaveTextContent("Saisie du challenge indisponible");
  });

  it("tournoi non démarré : consultation seule", async () => {
    brancher(creerMockMitraillette(undefined, () => false));
    await rendre();
    expect(screen.getByTestId("challenge-saisie-fermee")).toBeInTheDocument();
    for (const id of ["buts-plus", "enregistrer-mitraillette", "gardien-absent"]) expect(screen.getByTestId(id)).toBeDisabled();
  });
});

describe("saisie", () => {
  it("compteur : résultat en direct, jamais sous 0 ni au-dessus de 50", async () => {
    await rendre();
    expect(screen.getByTestId("buts-moins")).toBeDisabled();
    expect(screen.getByTestId("resultat-mitraillette")).toHaveTextContent("0 but × 5 s = 0 s");
    plus(3);
    expect(screen.getByTestId("resultat-mitraillette")).toHaveTextContent("3 buts × 5 s = 15 s");
    fireEvent.click(screen.getByTestId("buts-moins"));
    expect(screen.getByTestId("buts-valeur")).toHaveTextContent("2");
    plus(60);
    expect(screen.getByTestId("buts-valeur")).toHaveTextContent("50");
    expect(screen.getByTestId("buts-plus")).toBeDisabled();
  });

  it("enregistrer : gardien suivant, compteur à 0, ordre et classement à jour", async () => {
    await rendre();
    plus(2);
    enregistrer();
    await attendreEnPiste(3004);
    expect(api.enregistrerMitraillette).toHaveBeenCalledWith(3005, 2, "tok");
    expect(screen.getByTestId("buts-valeur")).toHaveTextContent("0");
    expect(screen.getByTestId("mitraillette-avancement")).toHaveTextContent("1/5");
    expect(within(screen.getByTestId("ordre-3005")).getAllByRole("cell")[3]).toHaveTextContent("2");
    plus(2);
    enregistrer();
    await attendreEnPiste(3003);
    // Égalité à 2 buts : le gardien 4 a un temps aux gammes, pas le 5.
    expect(classement()).toEqual(["1.#4 Gardien MITRAILLE4 · Équipe 42 buts10 s", "2.#5 Gardien MITRAILLE5 · Équipe 52 buts10 s"]);
  });

  it("absent : sauté sans résultat, puis « Le faire passer » le remet en piste", async () => {
    await rendre();
    fireEvent.click(screen.getByTestId("gardien-absent"));
    await attendreEnPiste(3004);
    expect(screen.getByTestId("ordre-3005")).toHaveTextContent("absent");
    expect(classement()).toEqual([]);
    fireEvent.click(screen.getByTestId("faire-passer-3005"));
    await attendreEnPiste(3005);
  });

  it("« Repasser » : résultat remplacé, puis retour au gardien en piste", async () => {
    back.enregistrer(3005, 7);
    await rendre();
    plus(1);
    fireEvent.click(screen.getByTestId("repasser-3005"));
    expect(enPiste()).toHaveTextContent("Résultat remplacé : 7 buts");
    expect(screen.getByTestId("buts-valeur")).toHaveTextContent("0");
    expect(screen.queryByTestId("gardien-absent")).toBeNull();
    plus(1);
    enregistrer();
    await attendreEnPiste(3004);
    expect(classement()).toEqual(["1.#5 Gardien MITRAILLE5 · Équipe 51 but5 s"]);
    fireEvent.click(screen.getByTestId("repasser-3005"));
    fireEvent.click(screen.getByTestId("fin-repasse"));
    await attendreEnPiste(3004);
    expect(back.ecritures).toHaveLength(2);
  });

  it("dernier gardien : « Mitraillette terminée », avec le nombre d'absents", async () => {
    [3005, 3004].forEach((id) => back.enregistrer(id, 1));
    [3003, 3002].forEach((id) => back.presence(id, true));
    await rendre();
    expect(screen.queryByTestId("gardien-suivant")).toBeNull();
    enregistrer();
    expect(await screen.findByTestId("mitraillette-terminee")).toHaveTextContent("Mitraillette terminée (2 absents).");
    expect(screen.queryByTestId("gardien-en-piste")).toBeNull();
  });

  it("annuler depuis le bandeau : le gardien revient en piste, compteur à 0", async () => {
    await rendre();
    plus(4);
    enregistrer();
    expect(await screen.findByTestId("bandeau-annulation")).toHaveTextContent("#5 Gardien MITRAILLE5 · Mitraillette : 4 buts");
    fireEvent.click(screen.getByTestId("bandeau-annuler"));
    await attendreEnPiste(3005);
    expect(api.annulerSaisie).toHaveBeenCalledWith(9001, "tok");
    expect(screen.getByTestId("buts-valeur")).toHaveTextContent("0");
    await waitFor(() => expect(screen.queryByTestId("bandeau-annulation")).toBeNull());
  });

  it("refus du serveur : message affiché, compteur conservé", async () => {
    await rendre();
    vi.mocked(api.enregistrerMitraillette).mockRejectedValueOnce(new Error("Réseau indisponible"));
    plus(3);
    enregistrer();
    expect(await screen.findByTestId("mitraillette-refus")).toHaveTextContent("Réseau indisponible");
    expect(enPiste()).toHaveAttribute("data-gardien", "3005");
    expect(screen.getByTestId("buts-valeur")).toHaveTextContent("3");
  });

  it("relecture en arrière-plan : le compteur en cours n'est pas remis à zéro", async () => {
    const qc = await rendre();
    plus(3);
    back.presence(3001, true); // autre tablette
    await qc.invalidateQueries({ queryKey: challengeSaisieQueryKeys.mitraillette() });
    await waitFor(() => expect(screen.getByTestId("ordre-3001")).toHaveTextContent("absent"));
    expect(screen.getByTestId("buts-valeur")).toHaveTextContent("3");
  });
});

it("critère 3 : pénalité par but de 5 à 4 s → résultats recalculés", async () => {
  back.enregistrer(3005, 3);
  await rendre();
  expect(classement()[0]).toMatch(/15 s$/);
  fireEvent.click(screen.getByTestId("mitraillette-parametres"));
  fireEvent.change(await screen.findByTestId("penalite-but"), { target: { value: "4" } });
  fireEvent.click(screen.getByTestId("parametres-enregistrer"));
  await waitFor(() => expect(classement()[0]).toMatch(/12 s$/));
  expect(api.updateParametresChallenge).toHaveBeenCalledWith(3, { penalitePorteS: 5, penaliteButS: 4 }, "tok");
  expect(screen.getByTestId("resultat-mitraillette")).toHaveTextContent("× 4 s");
  expect(screen.queryByRole("dialog")).toBeNull();
});
