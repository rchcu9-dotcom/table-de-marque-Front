import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetchStructureTournoi, type StructureTournoi } from "../api/tournoi";

export const STRUCTURE_TOURNOI_QUERY_KEY = ["tournoi", "structure"] as const;

/** Structure publique du tournoi (route publique GET /tournoi/structure). */
export function useStructureTournoi(): UseQueryResult<StructureTournoi> {
  return useQuery<StructureTournoi>({
    queryKey: STRUCTURE_TOURNOI_QUERY_KEY,
    queryFn: fetchStructureTournoi,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
