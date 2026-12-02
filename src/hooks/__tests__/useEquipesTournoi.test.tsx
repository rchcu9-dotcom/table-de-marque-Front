import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { Team } from "../../api/team";
import { useEquipesTournoi } from "../useEquipesTournoi";
import { useEditionCourante, EDITION_QUERY_KEY } from "../useEditionCourante";
import { EDITION_QUERY_KEY as EDITION_QUERY_KEY_SESSION } from "../useInscriptionSession";
import {
  EQUIPES_14_LIGNES,
  EQUIPES_2026_LIGNES,
  EQUIPES_2027_LIGNES,
  EQUIPES_2027_ORDRE_ATTENDU,
} from "../../utils/__tests__/fixtures/equipes2027.fixture";

const mockFetchTeams = vi.fn();
const mockFetchEditionCourante = vi.fn();

vi.mock("../../api/team", () => ({
  fetchTeams: (...args: unknown[]) => mockFetchTeams(...args),
  fetchTeamById: vi.fn(),
}));

vi.mock("../../api/inscription", () => ({
  fetchEditionCourante: (...args: unknown[]) => mockFetchEditionCourante(...args),
}));

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function makeWrapper(qc: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

function renderEquipes(qc = makeClient()) {
  return renderHook(() => useEquipesTournoi(), { wrapper: makeWrapper(qc) });
}

const ids = (teams: Team[]) => teams.map((t) => t.id);

let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  warnSpy.mockRestore();
  vi.unstubAllEnvs();
});

describe("useEditionCourante", () => {
  it("partage la clé de cache de useInscriptionSession", () => {
    expect(EDITION_QUERY_KEY).toBe(EDITION_QUERY_KEY_SESSION);
    expect(EDITION_QUERY_KEY).toEqual(["inscription", "edition-courante"]);
  });

  it("réutilise une édition déjà en cache sans nouvel appel réseau", async () => {
    const qc = makeClient();
    qc.setQueryData(EDITION_QUERY_KEY, { nbPlacesMax: 12 });
    const { result } = renderHook(() => useEditionCourante(), { wrapper: makeWrapper(qc) });

    expect(result.current.data).toEqual({ nbPlacesMax: 12 });
    expect(mockFetchEditionCourante).not.toHaveBeenCalled();
  });
});

describe("useEquipesTournoi", () => {
  it("CA1 — 20 lignes et formule à 12 : 12 équipes distinctes, poule A puis B", async () => {
    vi.stubEnv("DEV", true); // l'absence d'avertissement doit valoir aussi en dev
    mockFetchTeams.mockResolvedValue(EQUIPES_2027_LIGNES);
    mockFetchEditionCourante.mockResolvedValue({ nbPlacesMax: 12 });

    const { result } = renderEquipes();

    await waitFor(() => expect(result.current.tailleFormule).toBe(12));
    await waitFor(() => expect(result.current.data).toHaveLength(12));
    expect(ids(result.current.data)).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("CA3 — édition 2026 (16 équipes, formule à 16) : les 16 sont exposées", async () => {
    mockFetchTeams.mockResolvedValue(EQUIPES_2026_LIGNES);
    mockFetchEditionCourante.mockResolvedValue({ nbPlacesMax: 16 });

    const { result } = renderEquipes();

    await waitFor(() => expect(result.current.tailleFormule).toBe(16));
    expect(result.current.data).toHaveLength(16);
  });

  it("CA4 — édition en erreur : toutes les équipes dédoublonnées, sans borne", async () => {
    vi.stubEnv("DEV", true);
    mockFetchTeams.mockResolvedValue(EQUIPES_14_LIGNES);
    mockFetchEditionCourante.mockRejectedValue(new Error("500"));

    const { result } = renderEquipes();

    await waitFor(() => expect(result.current.data).toHaveLength(14));
    await waitFor(() => expect(mockFetchEditionCourante).toHaveBeenCalled());
    expect(result.current.tailleFormule).toBeNull();
    expect(result.current.isError).toBe(false); // l'édition ne bloque pas
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("CA4 — édition en cours de chargement : la liste s'affiche déjà, sans borne", async () => {
    mockFetchTeams.mockResolvedValue(EQUIPES_14_LIGNES);
    mockFetchEditionCourante.mockReturnValue(new Promise(() => {}));

    const { result } = renderEquipes();

    await waitFor(() => expect(result.current.data).toHaveLength(14));
    expect(result.current.tailleFormule).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it("pendant le chargement de /equipes : tableau vide et isLoading", () => {
    mockFetchTeams.mockReturnValue(new Promise(() => {}));
    mockFetchEditionCourante.mockResolvedValue({ nbPlacesMax: 12 });

    const { result } = renderEquipes();

    expect(result.current.data).toEqual([]);
    expect(result.current.isLoading).toBe(true);
  });

  it("/equipes en erreur : isError, tableau vide", async () => {
    mockFetchTeams.mockRejectedValue(new Error("500"));
    mockFetchEditionCourante.mockResolvedValue({ nbPlacesMax: 12 });

    const { result } = renderEquipes();

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toEqual([]);
  });

  it("CA5 — 14 équipes, formule à 12 : 12 exposées et un console.warn en dev, une seule fois", async () => {
    // Sous Vitest (config du projet), import.meta.env.DEV vaut false : on simule le dev.
    vi.stubEnv("DEV", true);
    mockFetchTeams.mockResolvedValue(EQUIPES_14_LIGNES);
    mockFetchEditionCourante.mockResolvedValue({ nbPlacesMax: 12 });

    const { result, rerender } = renderEquipes();

    await waitFor(() => expect(result.current.tailleFormule).toBe(12));
    await waitFor(() => expect(result.current.data).toHaveLength(12));
    expect(ids(result.current.data)).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
    await waitFor(() => expect(warnSpy).toHaveBeenCalledTimes(1));
    const message = String(warnSpy.mock.calls[0][0]);
    expect(message).toContain("14");
    expect(message).toContain("12");

    rerender();
    rerender();
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it("CA5 — aucun console.warn hors dev (prod)", async () => {
    vi.stubEnv("DEV", false);
    mockFetchTeams.mockResolvedValue(EQUIPES_14_LIGNES);
    mockFetchEditionCourante.mockResolvedValue({ nbPlacesMax: 12 });

    const { result } = renderEquipes();

    await waitFor(() => expect(result.current.data).toHaveLength(12));
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
