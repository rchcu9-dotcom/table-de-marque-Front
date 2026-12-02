import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { MatchStreamListener } from "../MatchStreamListener";
import { AGENDA_GLACE_QUERY_KEY } from "../../hooks/useAgendaGlace";
import type { AgendaGlaceItem, AgendaMatch } from "../../api/tableDeMarqueAgenda";
import { agenda2027 } from "../../utils/__tests__/agenda-2027.fixture";

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onopen: (() => void) | null = null;
  constructor(public readonly url: string) {
    FakeEventSource.instances.push(this);
  }
  emit(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
  }
  close() {}
}

const matchLive = (numMatch: number, etat: string, score1 = 0, score2 = 0) => ({
  type: "match-live",
  numMatch,
  etat,
  tempsEcouleSecondes: 0,
  chronoEnCours: false,
  chronoDerniereMajAt: null,
  score1,
  score2,
  timestamp: 1,
});

function renderListener(qc: QueryClient) {
  render(
    <QueryClientProvider client={qc}>
      <MatchStreamListener />
    </QueryClientProvider>,
  );
  return FakeEventSource.instances[0];
}

const item = (qc: QueryClient, n: number) =>
  qc.getQueryData<AgendaGlaceItem[]>(AGENDA_GLACE_QUERY_KEY)!.find(
    (i): i is AgendaMatch => i.type === "match" && i.numMatch === n,
  )!;

describe("MatchStreamListener — agenda de la glace", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeEventSource.instances = [];
    (globalThis as unknown as Record<string, unknown>).EventSource = FakeEventSource;
  });
  afterEach(() => vi.useRealTimers());

  it("match-live met à jour l'état et le score du match dans l'agenda, et lui seul", async () => {
    const qc = new QueryClient();
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027());
    const es = renderListener(qc);

    await act(async () => es.emit(matchLive(29, "EN_COURS", 2, 1)));

    expect(item(qc, 29)).toMatchObject({ etat: "EN_COURS", score1: 2, score2: 1, resultatAcquis: false });
    expect(item(qc, 30)).toMatchObject({ etat: "PLANIFIE", score1: null });
    expect(item(qc, 28)).toMatchObject({ resultatAcquis: true, score1: 3 });
  });

  // Feature 4 (tdm-validation-resultat-et-impact) : seul VALIDE rend le résultat acquis.
  it("match-live TERMINE : score mis à jour, résultat pas encore acquis (à valider)", async () => {
    const qc = new QueryClient();
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027());
    const es = renderListener(qc);

    await act(async () => es.emit(matchLive(30, "TERMINE", 4, 2)));

    expect(item(qc, 30)).toMatchObject({ etat: "TERMINE", resultatAcquis: false, score1: 4, score2: 2 });
  });

  it("match-live VALIDE rend le résultat acquis", async () => {
    const qc = new QueryClient();
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027());
    const es = renderListener(qc);

    await act(async () => es.emit(matchLive(30, "VALIDE", 4, 2)));

    expect(item(qc, 30)).toMatchObject({ etat: "VALIDE", resultatAcquis: true, score1: 4, score2: 2 });
  });

  it("match-live rouvert (VALIDE → TERMINE) : le résultat n'est plus acquis", async () => {
    const qc = new QueryClient();
    qc.setQueryData(AGENDA_GLACE_QUERY_KEY, agenda2027());
    const es = renderListener(qc);

    await act(async () => es.emit(matchLive(28, "TERMINE", 3, 1)));

    expect(item(qc, 28)).toMatchObject({ etat: "TERMINE", resultatAcquis: false });
  });

  it("resultat-match : invalide classement, matchs, agenda, préparations et validation du match", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const es = renderListener(qc);

    await act(async () =>
      es.emit({ type: "resultat-match", numMatch: 29, action: "VALIDER", pouleCode: "A", matchsModifies: [31, 32], timestamp: 1 }),
    );

    const cles = spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey?: unknown }).queryKey));
    expect(cles).toEqual(
      expect.arrayContaining(['["classement"]', '["matches"]', '["tdm-agenda"]', '["match-preparation"]', '["tdm-validation",29]']),
    );
    for (const c of spy.mock.calls) expect(c[0]).toMatchObject({ refetchType: "active" });
  });

  it("resultat-match ne remplace pas la liste des matchs en cache", async () => {
    const qc = new QueryClient();
    qc.setQueryData(["matches"], [{ id: "1" }]);
    const es = renderListener(qc);

    await act(async () =>
      es.emit({ type: "resultat-match", numMatch: 29, action: "ROUVRIR", pouleCode: null, matchsModifies: [], timestamp: 1 }),
    );

    expect(qc.getQueryData(["matches"])).toEqual([{ id: "1" }]);
  });

  it("sans agenda en cache, match-live ne crée rien", async () => {
    const qc = new QueryClient();
    const es = renderListener(qc);

    await act(async () => es.emit(matchLive(29, "EN_COURS")));

    expect(qc.getQueryData(AGENDA_GLACE_QUERY_KEY)).toBeUndefined();
  });

  it("matches avec changement : l'agenda est invalidé", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const es = renderListener(qc);

    await act(async () =>
      es.emit({ type: "matches", matches: [], diff: { changed: true, added: [], updated: ["31"], removed: [] }, timestamp: 1 }),
    );

    expect(spy).toHaveBeenCalledWith({ queryKey: ["tdm-agenda"], refetchType: "active" });
  });

  it("matches sans changement : l'agenda n'est pas invalidé", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const es = renderListener(qc);

    await act(async () =>
      es.emit({ type: "matches", matches: [], diff: { changed: false, added: [], updated: [], removed: [] }, timestamp: 1 }),
    );

    expect(spy.mock.calls.some((c) => JSON.stringify((c[0] as { queryKey?: unknown }).queryKey) === '["tdm-agenda"]')).toBe(false);
  });

  it("flux coupé : l'agenda est rechargé toutes les 30 s", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "refetchQueries").mockResolvedValue();
    const es = renderListener(qc);

    act(() => es.onerror?.({}));
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    expect(spy).toHaveBeenCalledWith({ queryKey: ["tdm-agenda"], type: "active" });
  });
});
