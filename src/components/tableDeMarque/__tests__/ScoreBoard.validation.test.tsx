import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../../api/tableDeMarque", () => ({ fetchMatchLive: vi.fn() }));

import * as api from "../../../api/tableDeMarque";
import ScoreBoard from "../ScoreBoard";

// Spec tdm-validation-resultat-et-impact §3 (décision) : le site public affiche le score d'un
// match TERMINE non validé, avec la mention « provisoire ».

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;

function rendre(etat: string) {
  mocked(api.fetchMatchLive).mockResolvedValue({
    matchLive: {
      numMatch: 29,
      etat,
      tempsEcouleSecondes: 1620,
      chronoEnCours: false,
      chronoDerniereMajAt: null,
      score1Cache: 3,
      score2Cache: 1,
      createdAt: "2027-05-15T08:00:00.000Z",
      updatedAt: "2027-05-15T08:30:00.000Z",
    },
    buts: [],
    penalites: [],
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ScoreBoard numMatch={29} equipe1Nom="Lorient" equipe2Nom="Quimper" />
    </QueryClientProvider>,
  );
}

describe("ScoreBoard — résultat provisoire / validé", () => {
  it("TERMINE : score affiché, « Terminé · provisoire », data-provisoire", async () => {
    rendre("TERMINE");
    const etat = await screen.findByTestId("match-live-etat");
    expect(etat).toHaveTextContent("Terminé · provisoire");
    expect(etat).toHaveAttribute("data-provisoire", "true");
    expect(screen.getByTestId("match-live-score")).toHaveTextContent("3-1");
  });

  it("VALIDE : « Terminé », sans mention provisoire", async () => {
    rendre("VALIDE");
    const etat = await screen.findByTestId("match-live-etat");
    expect(etat).toHaveTextContent(/^Terminé$/);
    expect(etat).not.toHaveAttribute("data-provisoire");
  });

  it("EN_COURS : « En cours », sans mention provisoire", async () => {
    rendre("EN_COURS");
    const etat = await screen.findByTestId("match-live-etat");
    expect(etat).toHaveTextContent("En cours");
    expect(etat).not.toHaveAttribute("data-provisoire");
  });
});
