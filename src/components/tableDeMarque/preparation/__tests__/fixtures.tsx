import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { MatchPreparation } from "../../../../api/tableDeMarquePreparation";
import { matchPreparationQueryKey } from "../../../../hooks/useMatchPreparation";

export const APPEL_ISO = "2026-11-21T09:42:00.000Z"; // 10:42 à Paris

export function makePrep(overrides: Partial<MatchPreparation> = {}): MatchPreparation {
  return {
    numMatch: 29,
    equipe1: { connue: true, appeleeAt: null },
    equipe2: { connue: true, appeleeAt: null },
    feuillesVerifiees: false,
    arbitresPresents: false,
    complete: false,
    updatedAt: null,
    ...overrides,
  };
}

export function makeQueryClient(prep?: MatchPreparation) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  if (prep) qc.setQueryData(matchPreparationQueryKey(prep.numMatch), prep);
  return qc;
}

export function wrapper(qc: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}
