import { expect, it, vi } from "vitest";

const persistQueryClient = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-query-persist-client", () => ({ persistQueryClient }));
import { NOTIFICATIONS_QUERY_KEY } from "../providers/NotificationsProvider";
import { setupQueryPersistence } from "../queryPersist";

it("la clé VAPID n'est jamais conservée dans le navigateur (ADR-010)", () => {
  setupQueryPersistence();
  const { shouldDehydrateQuery } = persistQueryClient.mock.calls[0][0].dehydrateOptions;
  const conservee = (queryKey: readonly unknown[]) => shouldDehydrateQuery({ queryKey, state: { status: "success" } });
  expect(conservee(NOTIFICATIONS_QUERY_KEY)).toBe(false);
  expect(conservee(["equipes"])).toBe(true);
});
