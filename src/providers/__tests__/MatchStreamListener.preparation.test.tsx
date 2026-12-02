import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { MatchStreamListener } from "../MatchStreamListener";
import { matchPreparationQueryKey } from "../../hooks/useMatchPreparation";
import type { MatchPreparation } from "../../api/tableDeMarquePreparation";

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

const PREP: MatchPreparation = {
  numMatch: 29,
  equipe1: { connue: true, appeleeAt: "2026-11-21T09:42:00.000Z" },
  equipe2: { connue: false, appeleeAt: null },
  feuillesVerifiees: true,
  arbitresPresents: false,
  complete: false,
  updatedAt: "2026-11-21T09:42:00.000Z",
};

function renderListener(qc: QueryClient) {
  render(
    <QueryClientProvider client={qc}>
      <MatchStreamListener />
    </QueryClientProvider>,
  );
  return FakeEventSource.instances[0];
}

describe("MatchStreamListener — événements match-preparation (critère 1)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeEventSource.instances = [];
    (globalThis as unknown as Record<string, unknown>).EventSource = FakeEventSource;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("remplace l'entrée de cache du match par l'état reçu, sans type ni timestamp", async () => {
    const qc = new QueryClient();
    qc.setQueryData(matchPreparationQueryKey(29), { ...PREP, feuillesVerifiees: false });
    const es = renderListener(qc);

    await act(async () => {
      es.emit({ type: "match-preparation", ...PREP, timestamp: 123 });
    });

    expect(qc.getQueryData(matchPreparationQueryKey(29))).toEqual(PREP);
  });

  it("alimente le cache même si le match n'y était pas encore", async () => {
    const qc = new QueryClient();
    const es = renderListener(qc);

    await act(async () => {
      es.emit({ type: "match-preparation", ...PREP, numMatch: 30, timestamp: 1 });
    });

    expect(qc.getQueryData(matchPreparationQueryKey(30))).toMatchObject({ numMatch: 30 });
    expect(qc.getQueryData(matchPreparationQueryKey(29))).toBeUndefined();
  });

  it("ignore un événement match-preparation sans numMatch", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "setQueryData");
    const es = renderListener(qc);

    await act(async () => {
      es.emit({ type: "match-preparation" });
    });

    expect(spy.mock.calls.filter((c) => (c[0] as unknown[])[0] === "match-preparation")).toHaveLength(0);
  });

  it("un événement matches avec changement invalide les préparations (place résolue)", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const es = renderListener(qc);

    await act(async () => {
      es.emit({
        type: "matches",
        matches: [],
        diff: { changed: true, added: [], updated: ["31"], removed: [] },
        timestamp: 1,
      });
    });

    expect(spy).toHaveBeenCalledWith({ queryKey: ["match-preparation"], refetchType: "active" });
  });

  it("un événement matches sans changement ne les invalide pas", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    const es = renderListener(qc);

    await act(async () => {
      es.emit({
        type: "matches",
        matches: [],
        diff: { changed: false, added: [], updated: [], removed: [] },
        timestamp: 1,
      });
    });

    expect(
      spy.mock.calls.filter(
        (c) => JSON.stringify((c[0] as { queryKey?: unknown }).queryKey) === '["match-preparation"]',
      ),
    ).toHaveLength(0);
  });

  it("flux coupé : la préparation est rechargée toutes les 30 s (mode dégradé)", async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "refetchQueries").mockResolvedValue();
    const es = renderListener(qc);

    act(() => {
      es.onerror?.({});
    });
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    expect(spy).toHaveBeenCalledWith({ queryKey: ["match-preparation"], type: "active" });
  });
});
