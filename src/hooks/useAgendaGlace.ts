import { useQuery } from '@tanstack/react-query';
import { fetchAgendaGlace, type AgendaGlaceItem } from '../api/tableDeMarqueAgenda';

export const AGENDA_GLACE_QUERY_KEY = ['tdm-agenda'] as const;

/**
 * Agenda de la glace (matchs et surfaçages, état live). Tenu à jour par
 * `MatchStreamListener` : `match-live` le corrige, `matches` l'invalide.
 */
export function useAgendaGlace(token: string | null | undefined) {
  return useQuery<AgendaGlaceItem[]>({
    queryKey: AGENDA_GLACE_QUERY_KEY,
    queryFn: () => fetchAgendaGlace(token!),
    enabled: !!token,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
