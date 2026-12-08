import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import BadgesTypePlanning from "../BadgesTypePlanning";
import { badgesType, type CleBadge } from "../../../utils/structureTournoi";
import { structureLocale } from "../../../utils/__tests__/ficheEquipe.fixture";

/** Filtre de type partagé /planning et /planning/live (passe UX 2026-12-06, A5). */
describe("BadgesTypePlanning", () => {
  const badges = badgesType(structureLocale());

  it("un bouton par badge, état reflété par aria-pressed", () => {
    render(<BadgesTypePlanning badges={badges} actifs={new Set<CleBadge>(["match:5v5"])} onChange={() => {}} />);

    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["5v5", "Challenge", "Repas"]);
    expect(screen.getByRole("button", { name: "5v5" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Repas" })).toHaveAttribute("aria-pressed", "false");
  });

  it("clic : bascule le badge, nouvel ensemble sans muter l'ancien", () => {
    const actifs = new Set<CleBadge>(["match:5v5", "activite:2"]);
    const onChange = vi.fn();
    render(<BadgesTypePlanning badges={badges} actifs={actifs} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Repas" }));
    expect([...onChange.mock.calls[0][0]]).toEqual(["match:5v5"]);

    fireEvent.click(screen.getByRole("button", { name: "Challenge" }));
    expect([...onChange.mock.calls[1][0]].sort()).toEqual(["activite:1", "activite:2", "match:5v5"]);

    expect([...actifs]).toEqual(["match:5v5", "activite:2"]);
  });
});
