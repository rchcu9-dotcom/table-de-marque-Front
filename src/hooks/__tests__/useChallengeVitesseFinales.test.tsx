import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

import { useChallengeVitesseFinales } from "../useChallengeVitesseFinales";
import { useQuery } from "@tanstack/react-query";

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
}));

/** Spec ux-accueil-blocs-selon-formule R2 / Arch D7. */
describe("useChallengeVitesseFinales", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useQuery as unknown as ReturnType<typeof vi.fn>).mockReturnValue({ data: undefined });
  });

  it("garde sa clé de requête et est activé par défaut (ChallengePage inchangée)", () => {
    renderHook(() => useChallengeVitesseFinales());
    expect(useQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryKey: ["challenge", "vitesse", "finales"], enabled: true }),
    );
  });

  it("n'appelle pas le back avec { enabled: false }", () => {
    renderHook(() => useChallengeVitesseFinales({ enabled: false }));
    expect(useQuery).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
  });
});
