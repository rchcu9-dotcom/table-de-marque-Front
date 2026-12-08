import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ReserveOrganisateur from "../ReserveOrganisateur";
import type { ProfilRole } from "../../api/types/inscription.types";

/** Spec ux-pages-et-liens-selon-formule R3 (Arch A3) : pages prototypes réservées à l'organisateur. */

let mockRole: ProfilRole | null = null;
let mockLoading = false;

vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({ role: mockRole, isLoading: mockLoading }),
}));

function renderAt(path = "/accueil-2") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div data-testid="accueil" />} />
        <Route
          path="/accueil-2"
          element={
            <ReserveOrganisateur>
              <div data-testid="prototype" />
            </ReserveOrganisateur>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockRole = null;
  mockLoading = false;
});

describe("ReserveOrganisateur", () => {
  it("session en chargement → rien n'est rendu, pas de redirection", () => {
    mockLoading = true;
    const { container } = renderAt();
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId("accueil")).not.toBeInTheDocument();
    expect(screen.queryByTestId("prototype")).not.toBeInTheDocument();
  });

  it("CA4 : visiteur non connecté → redirigé vers l'accueil", () => {
    renderAt();
    expect(screen.getByTestId("accueil")).toBeInTheDocument();
    expect(screen.queryByTestId("prototype")).not.toBeInTheDocument();
  });

  it.each<ProfilRole>(["RESPONSABLE_EQUIPE", "TABLE_DE_MARQUE"])("rôle %s → redirigé vers l'accueil", (role) => {
    mockRole = role;
    renderAt();
    expect(screen.getByTestId("accueil")).toBeInTheDocument();
    expect(screen.queryByTestId("prototype")).not.toBeInTheDocument();
  });

  it("organisateur → la page s'affiche", () => {
    mockRole = "ORGANISATEUR";
    renderAt();
    expect(screen.getByTestId("prototype")).toBeInTheDocument();
    expect(screen.queryByTestId("accueil")).not.toBeInTheDocument();
  });
});
