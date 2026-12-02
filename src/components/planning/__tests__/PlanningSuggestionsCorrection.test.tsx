import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import PlanningSuggestionsCorrection from "../PlanningSuggestionsCorrection";
import * as api from "../../../api/planning";
import type { SimulationResult, SuggestionCorrection, ViolationPlanning } from "../../../api/planning";

vi.mock("../../../api/planning", () => ({
  fetchSuggestionsCorrection: vi.fn(),
}));

/** Spec planning-violations-5 (K12), critère 3. */

const mock = (f: unknown) => f as ReturnType<typeof vi.fn>;
const local = (h: number, m: number) => new Date(2026, 4, 23, h, m).toISOString();

const MATCH = { kind: "match" as const, numMatch: 14, debut: local(12, 0), fin: local(12, 27), patinoire: null };
const REPAS = {
  kind: "activite" as const,
  activiteId: 1,
  label: "Repas",
  creneauId: 3,
  equipeRef: "ref:11",
  debut: local(11, 15),
  fin: local(11, 47),
};

const violation = (o: Partial<ViolationPlanning> = {}): ViolationPlanning => ({
  id: "DELAI:ref:11:a:3:ref:11+m:14",
  type: "DELAI",
  gravite: "avertissement",
  jour: 1,
  equipe: { ref: "ref:11", nom: "Lyon" },
  elements: [REPAS, MATCH],
  exigeMin: 45,
  constateMin: 13,
  manqueMin: 32,
  message: "Lyon — J1 : Repas puis match n°14 : il manque 32 min",
  ...o,
});

const SIMULATION: SimulationResult = {
  id: "sim-1",
  editionId: 1,
  generatedAt: local(8, 0),
  score: { penalty: 0, slack: 0 },
  violations: ["a", "b", "c", "d"],
  equipes: [],
  matches: [],
  activites: [],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
};

const SUGGESTIONS: SuggestionCorrection[] = [
  {
    id: "a:3:ref:11:-35",
    libelle: "Avancer le Repas de Lyon de 35 min (11:15 → 10:40)",
    cible: { kind: "activite", creneauId: 3, equipeRef: "ref:11" },
    nouvelleHeure: local(10, 40),
    decalageMin: -35,
    delta: { avant: 4, apres: 3, bloquantesAvant: 2, bloquantesApres: 2 },
  },
  {
    id: "m:14:35",
    libelle: "Retarder le match n°14 (Lyon – Cergy) de 35 min (12:00 → 12:35)",
    cible: { kind: "match", numMatch: 14 },
    nouvelleHeure: local(12, 35),
    decalageMin: 35,
    delta: { avant: 4, apres: 4, bloquantesAvant: 2, bloquantesApres: 2 },
  },
];

function rendre(o: { violation?: ViolationPlanning; enCours?: boolean } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onAppliquer = vi.fn();
  const onReplacer = vi.fn();
  const utils = render(
    <QueryClientProvider client={qc}>
      <PlanningSuggestionsCorrection
        simulation={SIMULATION}
        violation={o.violation ?? violation()}
        editionId={1}
        token="tok"
        enCours={o.enCours ?? false}
        onAppliquer={onAppliquer}
        onReplacer={onReplacer}
      />
    </QueryClientProvider>,
  );
  return { ...utils, onAppliquer, onReplacer };
}

describe("PlanningSuggestionsCorrection", () => {
  beforeEach(() => vi.clearAllMocks());

  it("chargement : « Recherche de corrections… »", () => {
    mock(api.fetchSuggestionsCorrection).mockReturnValue(new Promise(() => {}));

    rendre();

    const section = screen.getByRole("region", { name: "Suggestions de correction" });
    expect(section).toHaveTextContent("Recherche de corrections…");
  });

  it("liste : libellé, évolution et bouton « Appliquer » par suggestion", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue(SUGGESTIONS);

    rendre();

    expect(await screen.findByText(SUGGESTIONS[0].libelle)).toBeInTheDocument();
    expect(screen.getByText("Violations : 4 → 3 (−1)")).toBeInTheDocument();
    expect(screen.getByText("Violations : 4 → 4 (±0)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Appliquer : ${SUGGESTIONS[0].libelle}` })).toBeEnabled();
    expect(screen.getByRole("button", { name: `Appliquer : ${SUGGESTIONS[1].libelle}` })).toBeEnabled();
    expect(api.fetchSuggestionsCorrection).toHaveBeenCalledWith(1, "sim-1", "DELAI:ref:11:a:3:ref:11+m:14", "tok");
  });

  it("« Appliquer » transmet la suggestion", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue(SUGGESTIONS);
    const { onAppliquer } = rendre();

    fireEvent.click(await screen.findByRole("button", { name: `Appliquer : ${SUGGESTIONS[0].libelle}` }));

    expect(onAppliquer).toHaveBeenCalledWith(SUGGESTIONS[0]);
  });

  it("critère 3 : liste vide → « Pas de correction simple : ajuster à la main »", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([]);

    rendre();

    expect(await screen.findByText("Pas de correction simple : ajuster à la main")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Appliquer/ })).not.toBeInTheDocument();
  });

  it("erreur de chargement : message discret, bouton « Replacer » toujours là", async () => {
    mock(api.fetchSuggestionsCorrection).mockRejectedValue(new Error("boom"));

    rendre();

    expect(await screen.findByText("Suggestions indisponibles : ajuster à la main.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replacer les activités de Lyon" })).toBeInTheDocument();
  });

  it("« Replacer les activités de Lyon » transmet la ref et le jour", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([]);
    const { onReplacer } = rendre();

    fireEvent.click(screen.getByRole("button", { name: "Replacer les activités de Lyon" }));

    expect(onReplacer).toHaveBeenCalledWith("ref:11", 1);
  });

  it("enCours : boutons désactivés", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue(SUGGESTIONS);

    rendre({ enCours: true });

    expect(await screen.findByRole("button", { name: `Appliquer : ${SUGGESTIONS[0].libelle}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Replacer les activités de Lyon" })).toBeDisabled();
  });

  it("violation sans activité : pas de bouton « Replacer »", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([]);

    rendre({ violation: violation({ elements: [MATCH, { ...MATCH, numMatch: 15 }] }) });

    await screen.findByText("Pas de correction simple : ajuster à la main");
    expect(screen.queryByRole("button", { name: /Replacer/ })).not.toBeInTheDocument();
  });

  it("type sans suggestion avec activité (HORS_HORAIRES) : pas de section, mais « Replacer »", async () => {
    rendre({ violation: violation({ type: "HORS_HORAIRES", gravite: "avertissement" }) });

    expect(screen.queryByRole("region", { name: "Suggestions de correction" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replacer les activités de Lyon" })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 10));
    expect(api.fetchSuggestionsCorrection).not.toHaveBeenCalled();
  });

  it("type sans suggestion et sans activité (PATINOIRE) : rien n'est affiché", () => {
    const { container } = rendre({
      violation: violation({ type: "PATINOIRE", gravite: "bloquante", equipe: null, elements: [MATCH] }),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it("jour inconnu : pas de bouton « Replacer »", async () => {
    mock(api.fetchSuggestionsCorrection).mockResolvedValue([]);

    rendre({ violation: violation({ jour: null }) });

    await waitFor(() => expect(screen.getByText("Pas de correction simple : ajuster à la main")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Replacer/ })).not.toBeInTheDocument();
  });
});
