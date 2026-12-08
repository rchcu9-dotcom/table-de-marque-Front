import React from "react";
import List, { type Field, type SortConfig } from "../components/collections/List";
import Badge from "../components/ds/Badge";
import Spinner from "../components/ds/Spinner";
import HexBadge from "../components/ds/HexBadge";
import type { Match } from "../api/match";
import { useMatches } from "../hooks/useMatches";
import { Link, useNavigate } from "react-router-dom";
import HorizontalMatchSlider from "../components/collections/HorizontalMatchSlider";
import Breadcrumbs from "../components/navigation/Breadcrumbs";
import { ACCUEIL_CRUMB } from "../components/navigation/breadcrumbItems";
import FiltresMatchs from "../components/matches/FiltresMatchs";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useMaintenant } from "../hooks/useMaintenant";
import { useFiltresMatchs } from "../hooks/useFiltresMatchs";
import { compteARebours, formatCreneau, prochainMatchDans } from "../utils/formatCreneau";
import { filtrerMatchs, optionsEquipes, optionsGroupes, optionsJours } from "../utils/filtresMatchs";
import {
  COULEUR_STATUT,
  libelleEquipe,
  libelleGroupeDuMatch,
  libelleStatut,
} from "../utils/libelles";

type Props = {
  /** Recherche initiale (si l'URL ne porte pas `q`) ; la recherche vit désormais dans la page. */
  searchQuery?: string;
  sort?: SortConfig<Match>;
  onSortChange?: (sort: SortConfig<Match>) => void;
};

function computeMomentum(source: Match[]): Match[] {
  if (!source || source.length === 0) return [];

  const sortByDateAsc = [...source].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
  const ongoingIndex = sortByDateAsc.findIndex((m) => m.status === "ongoing");
  const allFinished = sortByDateAsc.every(
    (m) => m.status === "finished" || m.status === "deleted",
  );
  const hasFinished = sortByDateAsc.some((m) => m.status === "finished");
  const hasPlanned = sortByDateAsc.some((m) => m.status === "planned");

  const selectAndSortDesc = (arr: Match[]) =>
    [...arr]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 3);

  // Aucun match en cours
  if (ongoingIndex === -1) {
    if (allFinished) {
      // tous joués -> 3 derniers, du plus récent au plus ancien
      return selectAndSortDesc(sortByDateAsc.slice(-3));
    }
    // tournoi démarré (au moins un joué et un à jouer) -> centrer sur le prochain match à jouer
    if (hasFinished && hasPlanned) {
      const nextPlannedIndex = sortByDateAsc.findIndex((m) => m.status === "planned");
      const start = Math.max(nextPlannedIndex - 1, 0);
      const end = Math.min(nextPlannedIndex + 2, sortByDateAsc.length);
      return selectAndSortDesc(sortByDateAsc.slice(start, end));
    }
    // tournoi pas commencé (tous planifiés) -> 3 premiers, ordonnés du plus récent au plus ancien
    return selectAndSortDesc(sortByDateAsc.slice(0, 3));
  }

  const lastIndex = sortByDateAsc.length - 1;

  // match en cours est le premier -> lui + 2 suivants
  if (ongoingIndex === 0) {
    return selectAndSortDesc(sortByDateAsc.slice(0, 3));
  }

  // match en cours est le dernier -> lui + 2 précédents les plus récents
  if (ongoingIndex === lastIndex) {
    return selectAndSortDesc(sortByDateAsc.slice(Math.max(lastIndex - 2, 0), lastIndex + 1));
  }

  // match en cours au milieu -> un avant et un après
  return selectAndSortDesc(sortByDateAsc.slice(ongoingIndex - 1, ongoingIndex + 2));
}

export default function MatchListPage({
  searchQuery = "",
  sort,
}: Props) {
  // Spec ux-dates-heures-multi-jours : jours lus dans la structure, horloge rafraîchie.
  const { data: structure } = useStructureTournoi();
  const maintenant = useMaintenant();

  const {
    data: planningData,
    isLoading: isPlanningLoading,
    isError: isPlanningError,
  } = useMatches();
  const navigate = useNavigate();
  const [allMatches, setAllMatches] = React.useState<Match[]>([]);
  // R2/R3 (spec ux-liste-matchs-mobile) : recherche et filtres dans la page, état dans l'URL.
  const { filtres, modifier: modifierFiltres, reinitialiser: reinitialiserFiltres } =
    useFiltresMatchs({ q: searchQuery });
  const navigateForMatch = React.useCallback(
    (match: Match) => {
      const isChallenge = (match.competitionType ?? "").toLowerCase() === "challenge";
      if (isChallenge) {
        navigate(`/challenge`);
      } else {
        navigate(`/matches/${match.id}`);
      }
    },
    [navigate],
  );
  const handleMatchSelect = React.useCallback(
    (id: string) => {
      const match = allMatches.find((item) => item.id === id);
      if (match) {
        navigateForMatch(match);
      } else {
        navigate(`/matches/${id}`);
      }
    },
    [allMatches, navigate, navigateForMatch],
  );

  React.useEffect(() => {
    if (planningData) {
      setAllMatches(planningData);
    }
  }, [planningData]);

  const effectiveSort = sort ?? { key: "date", direction: "asc" as const };

  const filteredMatches = React.useMemo<Match[]>(
    () => filtrerMatchs(allMatches ?? [], structure, filtres),
    [allMatches, structure, filtres],
  );

  const joursOptions = React.useMemo(() => optionsJours(structure), [structure]);
  const groupesOptions = React.useMemo(
    () => optionsGroupes(structure, allMatches ?? []),
    [structure, allMatches],
  );
  const equipesOptions = React.useMemo(() => optionsEquipes(allMatches ?? []), [allMatches]);

  const momentumMatchesSource = computeMomentum(allMatches);
  const momentumMatches = React.useMemo(
    () =>
      [...(momentumMatchesSource ?? [])].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      ),
    [momentumMatchesSource],
  );
  const currentMomentumId =
    momentumMatches[Math.floor(momentumMatches.length / 2)]?.id;
  // R6 (Arch D6) : « En direct » seulement pendant un match ; compte à rebours sinon.
  const momentumTitle = React.useMemo(() => {
    if (!allMatches || allMatches.length === 0) return "Matchs";
    const anyOngoing = allMatches.some((m) => m.status === "ongoing");
    const allFinished = allMatches.every(
      (m) => m.status === "finished" || m.status === "deleted",
    );
    const started = allMatches.some((m) => m.status === "finished");
    const nextPlannedDate =
      allMatches
        .filter((m) => m.status === "planned")
        .map((m) => new Date(m.date))
        .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;

    if (anyOngoing) return "En direct";
    if (allFinished) return "Tournoi terminé";
    if (nextPlannedDate) {
      return started ? prochainMatchDans(nextPlannedDate, maintenant) : compteARebours(nextPlannedDate, maintenant);
    }
    return "Matchs";
  }, [allMatches, maintenant]);
  const momentumBorderForStatus = (m: Match) => {
    if (m.status === "ongoing") return "!border-amber-300/70";
    if (m.status === "finished") return "!border-sky-400/70";
    return "!border-slate-600/70";
  };

  const renderFields = (isMomentum = false): Field<Match>[] => [
    {
      key: "teamA",
      label: "Match",
      render: (_value, item) => {
        const hasScore =
          (item.status === "ongoing" || item.status === "finished") &&
          item.scoreA !== null &&
          item.scoreB !== null;
        const winner =
          hasScore && item.scoreA !== null && item.scoreB !== null && item.scoreA !== item.scoreB
            ? item.scoreA > item.scoreB
              ? "A"
              : "B"
            : null;

        const logoSize = isMomentum ? 40 : 34;

        // R4 (spec ux-libelles-placeholders-groupes-statuts) : libellé selon la nature du groupe.
        const pouleLabel = libelleGroupeDuMatch(structure, item);
        const nomA = libelleEquipe(item.teamA);
        const nomB = libelleEquipe(item.teamB);

        return (
          <div
            data-testid={isMomentum ? `momentum-match-${item.id}` : `match-line-${item.id}`}
            className={`flex w-full min-w-0 items-center justify-between gap-2 ${isMomentum ? "text-slate-100" : ""}`}
          >
            <HexBadge name={nomA} imageUrl={item.teamALogo ?? undefined} size={logoSize} />
            {/* R1 : `min-w-0` + `break-words` — un nom long passe à la ligne au lieu d'élargir la page. */}
            <div className="flex-1 min-w-0 break-words leading-tight space-y-1">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-slate-400">
                {pouleLabel && (
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-200" data-testid={`match-groupe-${item.id}`}>
                    {pouleLabel}
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold text-center">
                <span className={winner === "A" ? "text-emerald-300 font-semibold" : "text-slate-100"}>
                  {nomA}
                </span>{" "}
                {hasScore ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-xs text-slate-100 mx-2">
                    <span>{item.scoreA}</span>
                    <span className="text-slate-500">-</span>
                    <span>{item.scoreB}</span>
                  </span>
                ) : (
                  <span className="text-slate-500 mx-2">vs</span>
                )}
                <span className={winner === "B" ? "text-emerald-300 font-semibold" : "text-slate-100"}>
                  {nomB}
                </span>
              </div>
            </div>
            <HexBadge name={nomB} imageUrl={item.teamBLogo ?? undefined} size={logoSize} />
          </div>
        );
      },
    },
    {
      key: "date",
      label: "Date",
      secondary: true,
      hideLabel: true,
      render: (_value, item) => {
        if (!item.date) return "";
        const dateValue = new Date(item.date);
        return Number.isNaN(dateValue.getTime()) ? "" : formatCreneau(item.date, structure, "multi-jours");
      },
    },
    {
      key: "status",
      label: "Statut",
      secondary: true,
      hideLabel: true,
      render: (_value, item) => {
        // R5 : table de statuts unique, accentuée.
        return <Badge color={COULEUR_STATUT[item.status]}>{libelleStatut(item.status)}</Badge>;
      },
    },
  ];

  const renderLeading = React.useCallback(() => {
    return <div className="flex w-full items-center justify-center gap-3" />;
  }, []);

  const fields = renderFields(false);
  const afficherListe = !isPlanningLoading && allMatches.length > 0;
  return (
    <div className="min-w-0 max-w-full space-y-4">
      <Breadcrumbs items={[ACCUEIL_CRUMB, { label: "Matchs" }]} />

      {isPlanningLoading && (
        <div className="flex items-center gap-2 text-slate-300 text-sm">
          <Spinner />
          <span>Chargement...</span>
        </div>
      )}

      {isPlanningError && (
        <div className="text-red-400 text-sm">Erreur de chargement.</div>
      )}

      {momentumMatches && momentumMatches.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <span className="text-base font-semibold text-slate-100">
              {momentumTitle}
            </span>
          </div>
          <div data-testid="momentum-list" className="min-w-0 max-w-full pb-1">
            <HorizontalMatchSlider
              matches={momentumMatches}
              currentMatchId={currentMomentumId}
              testIdPrefix="momentum-match"
              centered
              onSelect={handleMatchSelect}
              getCardClassName={(item) =>
                `${momentumBorderForStatus(item)} ${
                  item.status === "ongoing" ? "live-pulse-card" : ""
                } !bg-slate-900/70 shadow-none`
              }
            />
          </div>
        </div>
      )}

      {!isPlanningLoading && allMatches.length === 0 && (
        <div className="text-slate-400 text-sm">Aucun match.</div>
      )}

      {afficherListe && (
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="text-base font-semibold text-slate-100">Planning</div>
            {/* R5 / Arch D1 : /matches reste la liste des matchs ; la vue horaire complète est /planning. */}
            <Link
              to="/planning"
              data-testid="lien-planning-complet"
              className="text-sm text-sky-300 hover:text-sky-200 hover:underline"
            >
              Planning complet
            </Link>
          </div>

          {/* Les filtres restent visibles même sans résultat : on doit pouvoir les défaire. */}
          <FiltresMatchs
            filtres={filtres}
            jours={joursOptions}
            groupes={groupesOptions}
            equipes={equipesOptions}
            total={filteredMatches.length}
            onChange={modifierFiltres}
            onReset={reinitialiserFiltres}
          />

          {filteredMatches.length === 0 ? (
            <div className="text-slate-400 text-sm" data-testid="matchs-aucun-resultat">
              Aucun match ne correspond à ces filtres.
            </div>
          ) : (
          <div data-testid="planning-list" className="min-w-0 max-w-full">
            <List
              items={filteredMatches}
              fields={fields}
              sort={effectiveSort}
              alignCenter
              renderLeading={renderLeading}
              cardClassName={(item) =>
                `${item.status === "ongoing" ? "live-pulse-card !border-amber-300/60" : ""}`
              }
              onItemClick={(m) => navigateForMatch(m)}
            />
          </div>
          )}
        </div>
      )}
    </div>
  );
}
