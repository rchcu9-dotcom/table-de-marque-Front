import React from "react";
import { useNavigate } from "react-router-dom";
import type { Match } from "../api/match";
import { useMatches } from "../hooks/useMatches";
import type { ChallengeJ1MomentumEntry, ChallengeVitesseJ3Response } from "../api/challenge";
import { useTeams } from "../hooks/useTeams";
import { useEquipesTournoi } from "../hooks/useEquipesTournoi";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useCreneauxActivitePublics } from "../hooks/useCreneauxActivitePublics";
import type { CreneauActivitePublic, StructureTournoi } from "../api/tournoi";
import { libelleJour } from "../utils/structureTournoi";
import { plageHoraire } from "../utils/planningItems";
import { useChallengeJ1Momentum } from "../hooks/useChallengeJ1Momentum";
import { useChallengeVitesseJ3 } from "../hooks/useChallengeVitesseJ3";
import { useSelectedTeam } from "../providers/SelectedTeamProvider";
import homeIcon from "../assets/icons/nav/home.png";
import icon5v5 from "../assets/icons/nav/fivev5.png";
import icon3v3 from "../assets/icons/nav/threev3.png";
import iconChallenge from "../assets/icons/nav/challenge.png";
import { getLiveCommentary } from "./utils/homeCommentary";
import { pickTournamentState, tournamentStateLabel } from "./utils/tournamentState";
import { deriveTournamentDay as deriveTournamentDayFromMatches, tournamentDateKey } from "../utils/tournamentDate";
import { usePartenaires } from "../hooks/usePartenaires";
import SponsorFooter from "../components/sponsors/SponsorFooter";
import { resolveTeamLabel } from "../utils/amicalTeams";

type Triplet = { last: Match | null; live: Match | null; next: Match | null };
type SmallGlaceMode = "3v3" | "challenge-j1" | "challenge-vitesse-j3";
type MomentumItem = { label?: string; match: Match };


function byDateAsc(a: Match, b: Match) {
  return new Date(a.date).getTime() - new Date(b.date).getTime();
}

function filterByCompetition(matches: Match[], competition: "5v5" | "3v3" | "challenge") {
  return matches.filter((m) => (m.competitionType ?? "5v5") === competition);
}

function tripletForCompetition(matches: Match[], competition: "5v5" | "3v3" | "challenge"): Triplet {
  const list = filterByCompetition(matches, competition).sort(byDateAsc);
  const liveCandidates = list.filter((m) => m.status === "ongoing");
  const live = liveCandidates.length > 0 ? liveCandidates[liveCandidates.length - 1] : null;
  const finished = list.filter((m) => m.status === "finished");
  const last = finished.length > 0 ? finished[finished.length - 1] : null;
  const planned = list.filter((m) => m.status === "planned");
  const next = planned.length > 0 ? planned[0] : null;
  return { last, live, next };
}

function upcomingMatches(matches: Match[], competition: "5v5" | "3v3" | "challenge") {
  return filterByCompetition(matches, competition)
    .filter((m) => m.status === "planned")
    .sort(byDateAsc);
}

function recentMatches(matches: Match[], competition: "5v5" | "3v3" | "challenge") {
  return filterByCompetition(matches, competition)
    .filter((m) => m.status === "finished")
    .sort(byDateAsc);
}

function formatHeroMatchLine(match: Match | null) {
  if (!match) return "Match non disponible";
  const teamA = match.teamA?.trim() || "Equipe A";
  const teamB = match.teamB?.trim() || "Equipe B";
  return `${teamA} vs ${teamB}`;
}

function heroEcartMatch(matches: Match[]) {
  const matches5v5 = filterByCompetition(matches, "5v5").sort(byDateAsc);
  const ongoing = matches5v5.filter((match) => match.status === "ongoing");
  if (ongoing.length > 0) return ongoing[ongoing.length - 1];
  const finished = matches5v5.filter((match) => match.status === "finished");
  if (finished.length > 0) return finished[finished.length - 1];
  return null;
}

function buildHeroEcartBadge(match: Match | null) {
  const ecart = match?.ecart;
  if (ecart == null || ecart === 0) return null;

  const absoluteEcart = Math.abs(ecart);
  if (ecart > 0) {
    return {
      text: `${absoluteEcart}" d'avance`,
      className:
        "inline-flex shrink-0 items-center rounded-md border border-emerald-200/70 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 shadow-[0_0_14px_rgba(16,185,129,0.2)]",
    };
  }

  return {
    text: `${absoluteEcart}" de retard`,
    className:
      "inline-flex shrink-0 items-center rounded-md border border-rose-200/70 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-100 shadow-[0_0_14px_rgba(244,63,94,0.18)]",
  };
}

function clampWindow(list: Match[], targetId: string | null, desired = 3) {
  if (list.length === 0) return [];
  if (list.length <= desired) return list;
  const targetIdx =
    targetId && list.findIndex((m) => m.id === targetId) >= 0 ? list.findIndex((m) => m.id === targetId) : 0;
  let start = Math.max(0, targetIdx - 1);
  let end = start + desired;
  if (end > list.length) {
    end = list.length;
    start = Math.max(0, end - desired);
  }
  return list.slice(start, end);
}

function liveCenteredOrder(triplet: Triplet, all: Match[]) {
  const sorted = [...all].sort(byDateAsc);
  const liveId = triplet.live?.id ?? null;
  const nextId = triplet.next?.id ?? null;
  const lastId = triplet.last?.id ?? null;
  const targetId =
    liveId ??
    nextId ??
    lastId ??
    (sorted.length > 0 ? sorted[0].id : null);
  return clampWindow(sorted, targetId, 3);
}

function autoIndexForList(list: Match[], focusId: string | null) {
  if (focusId) {
    const idx = list.findIndex((m) => m.id === focusId);
    if (idx >= 0) return idx;
  }
  const plannedIdx = list.findIndex((m) => m.status === "planned");
  if (plannedIdx >= 0) return plannedIdx;
  return 0;
}


function smallGlaceLabel(mode: SmallGlaceMode) {
  if (mode === "3v3") return "3v3";
  if (mode === "challenge-vitesse-j3") return "Challenge Vitesse";
  return "Challenge";
}

function smallGlaceIcon(mode: SmallGlaceMode) {
  return mode === "3v3" ? icon3v3 : iconChallenge;
}

function challengeMomentumToMatches(entries: ChallengeJ1MomentumEntry[]): Match[] {
  return entries
    .map((entry) => ({
      id: `challenge-${entry.teamId}`,
      date: entry.slotStart,
      teamA: entry.teamName,
      teamB: "Challenge",
      status: entry.status,
      scoreA: null,
      scoreB: null,
      teamALogo: entry.teamLogoUrl,
      teamBLogo: null,
      pouleCode: "CHALL",
      pouleName: "Challenge individuel",
      competitionType: "challenge" as const,
      surface: "PG" as const,
      phase: "qualification",
      jour: "J1",
    }))
    .sort(byDateAsc);
}

function challengeVitesseJ3ToMomentumItems(
  data: ChallengeVitesseJ3Response | undefined,
): MomentumItem[] {
  const phases = data?.phases;
  if (!phases) return [];

  return (["QF", "DF", "F"] as const)
    .map((phaseKey) => {
      const phase = phases[phaseKey];
      if (!phase?.homeVisible || !phase.scheduledAt) return null;
      return {
        match: {
          id: `challenge-vitesse-phase-${phaseKey.toLowerCase()}`,
          date: phase.scheduledAt,
          teamA: phase.label,
          teamB: "",
          status: phase.status as Match["status"],
          scoreA: null,
          scoreB: null,
          competitionType: "challenge" as const,
          surface: "PG" as const,
          phase: "vitesse-j3",
          pouleCode: phaseKey,
          pouleName: phase.label,
          jour: "J3",
        },
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

function momentumItemsById(items: MomentumItem[]) {
  return new Map(items.map((item) => [item.match.id, item]));
}

function mapMatchesToMomentumItems(matches: Match[], items: MomentumItem[]) {
  const byId = momentumItemsById(items);
  return matches
    .map((match) => byId.get(match.id))
    .filter((item): item is MomentumItem => !!item);
}

function segmentForTeam(matches: Match[], teamId: string, competitionFilter?: "5v5" | "3v3" | "challenge") {
  if (!teamId) {
    return { ongoing: null, lastFinished: null, nextPlanned: null };
  }
  const filtered = matches.filter(
    (m) =>
      (m.teamA.toLowerCase() === teamId.toLowerCase() || m.teamB.toLowerCase() === teamId.toLowerCase()) &&
      (!competitionFilter || (m.competitionType ?? "5v5") === competitionFilter),
  );
  const sorted = [...filtered].sort(byDateAsc);
  const ongoing = sorted.find((m) => m.status === "ongoing") ?? null;
  const finished = sorted.filter((m) => m.status === "finished");
  const lastFinished = finished[finished.length - 1] ?? null;
  const planned = sorted.filter((m) => m.status === "planned");
  const nextPlanned = planned[0] ?? null;
  return { ongoing, lastFinished, nextPlanned };
}

/**
 * Libellé du jour affiché pour l'équipe suivie (spec dans-le-planning-on-ne-voit-pas-
 * les-challenges-ni-les-repas-, §2.6 ; CA14) : jour de `structure.jours` d'aujourd'hui,
 * sinon le prochain jour de l'édition, sinon le dernier.
 */
function getSelectedTeamDayLabel(structure: StructureTournoi | null | undefined, now: Date = new Date()) {
  const jours = structure?.jours ?? [];
  if (jours.length === 0) return "";
  const todayKey = tournamentDateKey(now);
  const jour = jours.find((j) => j.date >= todayKey) ?? jours[jours.length - 1];
  return jour.libelle;
}

/**
 * Prochaine activité (repas, challenge…) de l'équipe suivie, lue dans les créneaux
 * publics (`/tournoi/creneaux-activite`) à la place de `/meals` et des colonnes
 * legacy `repasSamedi/Dimanche/Lundi` : en cours ou à venir, sinon la dernière.
 */
function prochaineActivite(
  creneaux: CreneauActivitePublic[],
  teamName: string,
  now: Date = new Date(),
): CreneauActivitePublic | null {
  const needle = teamName.trim().toLowerCase();
  const equipe = creneaux
    .filter((c) => c.equipeNom.trim().toLowerCase() === needle)
    .sort((a, b) => new Date(a.debut).getTime() - new Date(b.debut).getTime());
  if (equipe.length === 0) return null;
  return equipe.find((c) => new Date(c.fin).getTime() >= now.getTime()) ?? equipe[equipe.length - 1];
}

function CompactLine({
  title,
  icon,
  items,
  testId,
  cardTestIdPrefix,
  focusTestId,
  autoFocusIndex = 0,
  autoFocusAlign = "center",
  focusId,
  focusTone,
  gridJustify = false,
  onSelect,
}: {
  title: string;
  icon: string;
  items: Array<{ label?: string; match: Match | null }>;
  testId: string;
  cardTestIdPrefix?: string;
  focusTestId?: string;
  autoFocusIndex?: number;
  autoFocusAlign?: "center" | "end";
  focusId?: string | null;
  focusTone?: "blue";
  gridJustify?: boolean;
  onSelect?: (id: string) => void;
}) {
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const shouldAutoFocus = typeof autoFocusIndex === "number" && autoFocusIndex >= 0;
  const filteredItems = items.filter(({ match }) => !!match);
  const containerClass = gridJustify
    ? `grid gap-3 grid-cols-1 ${
        filteredItems.length <= 1
          ? "md:grid-cols-1"
          : filteredItems.length === 2
            ? "md:grid-cols-2"
            : "md:grid-cols-3"
      }`
    : "flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory";

  React.useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-autofocus="true"]');
    if (el?.scrollIntoView) {
      const align = el.dataset.autofocusAlign === "end" ? "end" : "center";
      el.scrollIntoView({ inline: align, block: "nearest", behavior: "smooth" });
    }
  }, [items]);

  return (
    <div className="space-y-2" data-testid={testId}>
      <div className="flex items-center gap-2">
        <img src={icon} alt={title} className="h-8 w-8 rounded-md bg-slate-800 object-cover" loading="lazy" />
        <p className="text-sm font-semibold text-slate-100">{title}</p>
      </div>
      <div className={containerClass} ref={listRef}>
        {filteredItems.map(({ label, match }, index) => (
            <CompactMatchCard
              key={`${testId}-${index}-${match?.id ?? "na"}`}
              match={match!}
              label={label}
              testId={
                cardTestIdPrefix && match?.id
                  ? `${cardTestIdPrefix}-${match.id}`
                  : `${testId}-item-${index}`
              }
              autoFocus={shouldAutoFocus && index === autoFocusIndex}
              autoFocusAlign={autoFocusAlign}
              isFocused={!!focusId && match?.id === focusId}
              focusTone={focusTone}
              focusTestId={focusTestId}
              gridMode={gridJustify}
              onSelect={onSelect}
            />
          ))}
      </div>
    </div>
  );
}

function TodayBlock({
  matches,
  selectedTeamId,
  focusTeamName,
  onSelect,
  smallGlaceLabel,
  smallGlaceType,
  activite,
}: {
  matches: Match[];
  selectedTeamId: string;
  focusTeamName: string;
  onSelect: (id: string) => void;
  smallGlaceLabel: string;
  smallGlaceType: "3v3" | "challenge";
  activite?: { libelle: string; horaire: string } | null;
}) {
  const segments5v5 = segmentForTeam(matches, selectedTeamId, "5v5");
  const segmentsAlt = segmentForTeam(matches, selectedTeamId, smallGlaceType);
  const lastCard = segments5v5.lastFinished ? (
    <InlineMatchCard
      key="last"
      match={segments5v5.lastFinished}
      focusTeam={focusTeamName}
      onSelect={onSelect}
      testId="home-today-last"
    />
  ) : (
    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-300" data-testid="home-today-last">
      Aucun match terminé.
    </div>
  );

  const nextCard = segments5v5.nextPlanned || segments5v5.ongoing ? (
    <InlineMatchCard
      key="next"
      match={segments5v5.ongoing ?? segments5v5.nextPlanned!}
      focusTeam={focusTeamName}
      onSelect={onSelect}
      testId="home-today-next"
    />
  ) : (
    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-300" data-testid="home-today-next">
      Aucun match planifié.
    </div>
  );

  const altTarget = segmentsAlt.ongoing ?? segmentsAlt.nextPlanned ?? segmentsAlt.lastFinished;
  const altCard = altTarget ? (
    <InlineMatchCard
      key="alt"
      match={altTarget}
      focusTeam={focusTeamName}
      onSelect={onSelect}
      testId="home-today-alt"
    />
  ) : (
    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-300" data-testid="home-today-alt">
      Aucun événement.
    </div>
  );


  return (
    <div className="space-y-3" data-testid="home-today">
      <div className="flex items-center gap-2 text-xs uppercase text-slate-400">
        <img src={icon5v5} alt="5v5" className="h-4 w-4 object-contain" />
        <span>Prochain match</span>
      </div>
      {nextCard}
      <div className="flex items-center gap-2 text-xs uppercase text-slate-400">
        <img src={icon5v5} alt="5v5" className="h-4 w-4 object-contain" />
        <span>Dernier match</span>
      </div>
      {lastCard}
      <div className="flex items-center gap-2 text-xs uppercase text-slate-400">
        <img src={smallGlaceType === "3v3" ? icon3v3 : iconChallenge} alt={smallGlaceLabel} className="h-4 w-4 object-contain" />
        <span>{smallGlaceLabel}</span>
      </div>
      {altCard}
      <div className="grid gap-2">
        <div
          className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 flex items-center justify-between gap-3"
          data-testid="home-today-activite"
        >
          <span className="text-xs uppercase text-slate-400">Prochaine activité</span>
          {activite ? (
            <span className="font-semibold text-right">
              {activite.libelle} · {activite.horaire}
            </span>
          ) : (
            <span className="text-slate-300">Aucune activité planifiée</span>
          )}
        </div>
      </div>
    </div>
  );
}

function TeamGrid({
  teams,
  onSelect,
}: {
  teams: { id: string; name: string; logoUrl?: string | null }[];
  onSelect: (team: { id: string; name: string; logoUrl?: string | null }) => void;
}) {
  if (!teams || teams.length === 0) {
    return <p className="text-slate-300 text-sm">Aucune équipe.</p>;
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {teams.map((team) => (
        <button
          type="button"
          onClick={() => onSelect(team)}
          key={team.id}
          className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-900/70 aspect-[8/3] flex items-end p-3 shadow-inner hover:-translate-y-0.5 transition"
          data-testid={`home-teams-card-${team.id}`}
        >
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{
              backgroundImage: team.logoUrl ? `url(${team.logoUrl})` : undefined,
              opacity: team.logoUrl ? 0.25 : 0,
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/60 to-transparent" />
          <div className="relative flex items-center gap-2">
            <Logo name={team.name} url={team.logoUrl} size={48} />
            <span className="text-sm font-semibold text-white drop-shadow">{team.id}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function Logo({ name, url, size = 32 }: { name: string; url?: string | null; size?: number }) {
  const safeName = name ?? "";
  if (url) {
    return (
      <img
        src={url}
        alt={safeName}
        className="rounded-full object-cover bg-slate-800 flex-shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="rounded-full bg-slate-800 text-slate-200 flex items-center justify-center flex-shrink-0 font-semibold leading-none"
      style={{ width: size, height: size, fontSize: Math.max(7, Math.round(size * 0.4)) }}
    >
      {safeName.slice(0, 2).toUpperCase() || "?"}
    </div>
  );
}

function CompactMatchCard({
  match,
  label,
  testId,
  autoFocus,
  autoFocusAlign,
  isFocused,
  focusTone,
  focusTestId,
  gridMode = false,
  onSelect,
}: {
  match: Match;
  label?: string;
  testId: string;
  autoFocus?: boolean;
  autoFocusAlign?: "center" | "end";
  isFocused?: boolean;
  focusTone?: "blue";
  focusTestId?: string;
  gridMode?: boolean;
  onSelect?: (id: string) => void;
}) {
  const d = new Date(match.date);
  const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const isChallenge = (match.competitionType ?? "").toLowerCase() === "challenge";
  const isScored =
    !isChallenge &&
    match.competitionType !== "3v3" &&
    (match.status === "finished" || match.status === "ongoing") &&
    match.scoreA !== null &&
    match.scoreB !== null;
  const hasWinner =
    match.status === "finished" &&
    match.scoreA !== null &&
    match.scoreB !== null &&
    match.scoreA !== match.scoreB;
  const winnerSide = hasWinner ? (match.scoreA! > match.scoreB! ? "A" : "B") : null;
  const subtitle = (() => {
    if (isChallenge) {
      if (match.status === "ongoing") return "En cours";
      if (match.status === "finished") return "Terminé";
      return time;
    }
    if (isScored) {
      return (
        <span className="inline-flex items-center gap-1">
          <span className={hasWinner && winnerSide === "A" ? "text-emerald-300" : ""}>{match.scoreA}</span>
          <span className="text-slate-400">-</span>
          <span className={hasWinner && winnerSide === "B" ? "text-emerald-300" : ""}>{match.scoreB}</span>
        </span>
      );
    }
    return time;
  })();
  const isLive = match.status === "ongoing";
  const showTeamB = !isChallenge;
  const focusClass =
    isFocused && focusTone === "blue" && !isLive ? "border-sky-400 ring-2 ring-sky-300/70" : "";
  return (
    <div
      className={`relative overflow-hidden rounded-lg border px-4 py-3 text-sm text-slate-100 shadow-inner snap-center cursor-pointer transition duration-200 hover:-translate-y-0.5 hover:bg-slate-900/80 hover:shadow-lg active:scale-[0.99] ${
        gridMode
          ? "w-full min-w-0 max-w-none md:flex-auto"
          : "min-w-[220px] sm:min-w-[240px] max-w-[320px] flex-[0_0_78vw] md:flex-[0_0_280px]"
      } ${
        isLive ? "border-amber-400 ring-2 ring-amber-300/60 live-pulse-card" : "border-slate-800"
      } ${focusClass} bg-slate-950/80`}
      data-testid={testId}
      data-autofocus={autoFocus ? "true" : "false"}
      data-autofocus-align={autoFocus ? autoFocusAlign : undefined}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : -1}
      onClick={() => onSelect?.(match.id)}
      >
        {isFocused && focusTestId ? <span data-testid={focusTestId} /> : null}
        <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-25">
        <div
          className="absolute inset-y-0 left-0 w-1/3"
          style={{
            backgroundImage: match.teamALogo ? `url(${match.teamALogo})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            maskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
            WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
            transform: "skewX(-10deg)",
            transformOrigin: "left",
          }}
        />
        <div
          className="absolute inset-y-0 right-0 w-1/3"
          style={{
            backgroundImage: match.teamBLogo ? `url(${match.teamBLogo})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            maskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
            WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
            transform: "skewX(-10deg)",
            transformOrigin: "right",
          }}
        />
      </div>
      <div className={`relative items-center gap-2 ${showTeamB ? "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" : "flex justify-between"}`}>
        <div className="flex items-center gap-2 min-w-0">
          <Logo name={match.teamA} url={match.teamALogo} size={20} />
          <span
            className={`text-[12px] font-semibold truncate ${
              hasWinner && winnerSide === "A" ? "text-emerald-300" : ""
            }`}
          >
            {resolveTeamLabel(match.teamA, match.date, match.jour)}
          </span>
        </div>
        <div
          className="flex flex-col items-center min-w-[60px] text-center justify-self-center"
          data-testid={`home-momentum-center-${match.id}`}
        >
          {label && <span className="text-[10px] uppercase text-slate-400">{label}</span>}
          <span className={`text-[12px] font-semibold ${isLive ? "text-amber-200" : "text-slate-100"}`}>
            {subtitle}
          </span>
        </div>
        {showTeamB && (
          <div className="flex items-center gap-2 min-w-0 justify-end justify-self-end">
            <span
              className={`text-[12px] font-semibold truncate text-right ${
                hasWinner && winnerSide === "B" ? "text-emerald-300" : ""
              }`}
            >
              {resolveTeamLabel(match.teamB, match.date, match.jour)}
            </span>
            <Logo name={match.teamB} url={match.teamBLogo} size={20} />
          </div>
        )}
      </div>
    </div>
  );
}

function InlineMatchCard({
  match,
  focusTeam,
  onSelect,
  testId,
}: {
  match: Match;
  focusTeam: string;
  onSelect: (id: string) => void;
  testId?: string;
}) {
  const d = new Date(match.date);
  const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const isChallenge = (match.competitionType ?? "").toLowerCase() === "challenge";
  const isScored =
    !isChallenge &&
    match.competitionType !== "3v3" &&
    (match.status === "finished" || match.status === "ongoing") &&
    match.scoreA !== null &&
    match.scoreB !== null;

  const winnerClass = (side: "A" | "B") => {
    if (match.status !== "finished" || match.scoreA === null || match.scoreB === null) return "text-slate-200";
    if (match.scoreA === match.scoreB) return "text-slate-200";
    const win = side === "A" ? match.scoreA > match.scoreB : match.scoreB > match.scoreA;
    return win ? "text-emerald-300" : "text-slate-300";
  };

  const focusHighlight = (team: string) => (team.toLowerCase() === focusTeam.toLowerCase() ? "font-semibold" : "");

  return (
    <div
      className={`relative overflow-hidden rounded-lg border bg-slate-900/80 px-3 py-1 shadow-inner shadow-slate-950 cursor-pointer transition ${
        match.status === "ongoing" ? "border-amber-400 ring-2 ring-amber-300/60" : "border-slate-800"
      }`}
      onClick={() => onSelect(match.id)}
      data-testid={testId}
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-lg opacity-25">
        <div
          className="absolute inset-y-0 left-0 w-1/3"
          style={{
            backgroundImage: match.teamALogo ? `url(${match.teamALogo})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            maskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
            WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
            transform: "skewX(-10deg)",
            transformOrigin: "left",
          }}
        />
        <div
          className="absolute inset-y-0 right-0 w-1/3"
          style={{
            backgroundImage: match.teamBLogo ? `url(${match.teamBLogo})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            maskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
            WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
            transform: "skewX(-10deg)",
            transformOrigin: "right",
          }}
        />
      </div>

      <div className="relative flex items-center gap-2">
        <div className="flex items-center gap-1 min-w-0 justify-start flex-1">
          <Logo name={match.teamA} url={match.teamALogo} size={20} />
          <span
            className={`text-[12px] leading-tight font-normal truncate block whitespace-nowrap ${winnerClass("A")} ${focusHighlight(match.teamA)}`}
          >
            {resolveTeamLabel(match.teamA, match.date, match.jour)}
          </span>
        </div>
        <div className="flex-none w-20 text-center">
          {isChallenge ? (
            <span className="text-[12px] leading-tight font-semibold text-slate-100 whitespace-nowrap">
              {match.status === "ongoing" ? "En cours" : match.status === "finished" ? "Terminé" : time}
            </span>
          ) : isScored ? (
            <span className="text-[12px] leading-tight font-semibold text-slate-100 whitespace-nowrap">
              <span className={winnerClass("A")}>{match.scoreA}</span>
              <span className="mx-1 text-slate-400">-</span>
              <span className={winnerClass("B")}>{match.scoreB}</span>
            </span>
          ) : (
            <span className="text-[12px] leading-tight font-semibold text-slate-100 whitespace-nowrap">{time}</span>
          )}
        </div>
        {!isChallenge && (
          <div className="flex items-center gap-1 justify-end min-w-0 flex-1">
            <span
              className={`text-[12px] leading-tight font-normal truncate text-right block whitespace-nowrap ${winnerClass("B")} ${focusHighlight(match.teamB)}`}
            >
              {resolveTeamLabel(match.teamB, match.date, match.jour)}
            </span>
            <Logo name={match.teamB} url={match.teamBLogo} size={20} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const { data: teams } = useTeams();
  const { data: equipesTournoi } = useEquipesTournoi();
  const { data: partenairesData } = usePartenaires();
  const namingPartners = (partenairesData ?? []).filter((p) => p.type === "naming");
  const generalPartners = (partenairesData ?? []).filter((p) => p.type === "general");
  const { selectedTeam } = useSelectedTeam();
  const { data: rawMatches } = useMatches();
  const matches = rawMatches ?? [];
  const [isDegraded, setIsDegraded] = React.useState(false);
  React.useEffect(() => {
    const onError = () => setIsDegraded(true);
    const onOpen = () => setIsDegraded(false);
    window.addEventListener("match-stream:error", onError);
    window.addEventListener("match-stream:open", onOpen);
    return () => {
      window.removeEventListener("match-stream:error", onError);
      window.removeEventListener("match-stream:open", onOpen);
    };
  }, []);
  const { data: challengeJ1Momentum } = useChallengeJ1Momentum();
  const { data: challengeVitesseJ3 } = useChallengeVitesseJ3();
  const { data: structure } = useStructureTournoi();
  const { data: creneauxPublics } = useCreneauxActivitePublics();
  const [layout, setLayout] = React.useState<{ topOffset: number; paddingTop: number }>({
    topOffset: 64,
    paddingTop: 320,
  });
  const topBlockRef = React.useRef<HTMLDivElement | null>(null);
  const resolveHomeRoute = React.useCallback(
    (match: Match) => {
      const isChallenge = (match.competitionType ?? "").toLowerCase() === "challenge";
      if (isChallenge && match.phase === "vitesse-j3") {
        return "/challenge";
      }
      if (isChallenge) {
        return `/challenge`;
      }
      return `/matches/${match.id}`;
    },
    [],
  );

  const makeSelectHandler = React.useCallback(
    (list: Match[]) => (id: string) => {
      const match = list.find((m) => m.id == id);
      navigate(match ? resolveHomeRoute(match) : `/matches/${id}`);
    },
    [navigate, resolveHomeRoute],
  );

  const resolveMatchRoute = React.useCallback(
    (id: string) => {
      const match = matches.find((m) => m.id === id);
      if (!match) return `/matches/${id}`;
      return resolveHomeRoute(match);
    },
    [matches, resolveHomeRoute],
  );

  const recomputeLayout = React.useCallback(() => {
    const header = document.querySelector("header");
    const headerHeight = header ? header.getBoundingClientRect().height : 64;
    const topHeight = topBlockRef.current ? topBlockRef.current.getBoundingClientRect().height : 220;
    const gap = 8;
    const topOffset = headerHeight + gap;
    const paddingTop = topOffset + topHeight + gap;
    setLayout({ topOffset, paddingTop });
  }, []);

  React.useLayoutEffect(() => {
    recomputeLayout();
    window.addEventListener("resize", recomputeLayout);
    return () => window.removeEventListener("resize", recomputeLayout);
  }, [recomputeLayout]);

  const matches5v5 = React.useMemo(() => filterByCompetition(matches, "5v5"), [matches]);
  const hasLive5v5 = React.useMemo(
    () => matches5v5.some((m) => m.status === "ongoing"),
    [matches5v5],
  );
  const state = React.useMemo(() => pickTournamentState(matches5v5), [matches5v5]);
  const tournamentDay = React.useMemo(() => deriveTournamentDayFromMatches(matches), [matches]);
  const selectedTeamDayLabel = React.useMemo(
    () => getSelectedTeamDayLabel(structure),
    [structure],
  );
  const teamActivite = React.useMemo(() => {
    if (!selectedTeam) return null;
    const c = prochaineActivite(creneauxPublics ?? [], selectedTeam.name);
    if (!c) return null;
    return {
      libelle: `${libelleJour(structure, c.jour)} · ${c.activiteLabel}`,
      horaire: plageHoraire(c.debut, c.fin),
    };
  }, [selectedTeam, creneauxPublics, structure]);
  const all3v3Finished = React.useMemo(() => {
    const threeVThree = matches.filter((m) => m.competitionType === "3v3");
    return threeVThree.length > 0 && threeVThree.every((m) => m.status === "finished");
  }, [matches]);
  const smallGlaceMode = React.useMemo<SmallGlaceMode>(() => {
    if (tournamentDay === 1) return "challenge-j1";
    if (tournamentDay === 2 && !all3v3Finished) return "3v3";
    return "challenge-vitesse-j3";
  }, [tournamentDay, all3v3Finished]);
  const smallGlaceType = React.useMemo(
    () => (smallGlaceMode === "3v3" ? "3v3" : "challenge"),
    [smallGlaceMode],
  );
  const smallGlaceLabelValue = React.useMemo(() => smallGlaceLabel(smallGlaceMode), [smallGlaceMode]);
  const challengeMomentumMatchesJ1 = React.useMemo(
    () => challengeMomentumToMatches(challengeJ1Momentum ?? []),
    [challengeJ1Momentum],
  );
  const teamLogoByName = React.useMemo(() => {
    const map = new Map<string, string | null>();
    (teams ?? []).forEach((t) => {
      const key = (t.name ?? "").trim().toLowerCase();
      if (key) map.set(key, t.logoUrl ?? null);
    });
    return map;
  }, [teams]);
  const smallGlaceMomentumItems = React.useMemo(
    () => {
      if (smallGlaceMode === "challenge-j1") {
        return challengeMomentumMatchesJ1.map((match) => ({ match }));
      }
      if (smallGlaceMode === "challenge-vitesse-j3") {
        return challengeVitesseJ3ToMomentumItems(challengeVitesseJ3);
      }
      return filterByCompetition(matches, "3v3").map((match) => {
        const logoA = match.teamALogo ?? teamLogoByName.get(match.teamA?.trim().toLowerCase() ?? "") ?? null;
        const logoB = match.teamBLogo ?? teamLogoByName.get(match.teamB?.trim().toLowerCase() ?? "") ?? null;
        if (logoA === match.teamALogo && logoB === match.teamBLogo) return { match };
        return { match: { ...match, teamALogo: logoA, teamBLogo: logoB } };
      });
    },
    [challengeMomentumMatchesJ1, challengeVitesseJ3, matches, smallGlaceMode, teamLogoByName],
  );
  const smallGlaceSourceMatches = React.useMemo(
    () => smallGlaceMomentumItems.map((item) => item.match),
    [smallGlaceMomentumItems],
  );

  const triplet5v5 = React.useMemo(() => tripletForCompetition(matches, "5v5"), [matches]);
  const tripletSmallGlace = React.useMemo(
    () => tripletForCompetition(smallGlaceSourceMatches, smallGlaceType),
    [smallGlaceSourceMatches, smallGlaceType],
  );
  const smallGlaceState = React.useMemo(() => {
    if (tripletSmallGlace.live) return "pendant";
    if (tripletSmallGlace.next) return "pendant";
    if (tripletSmallGlace.last) return "apres";
    return "avant";
  }, [tripletSmallGlace.live, tripletSmallGlace.next, tripletSmallGlace.last]);
  const ordered5v5 = React.useMemo(() => liveCenteredOrder(triplet5v5, filterByCompetition(matches, "5v5")), [triplet5v5, matches]);
  const orderedSmallGlace = React.useMemo(
    () => mapMatchesToMomentumItems(liveCenteredOrder(tripletSmallGlace, smallGlaceSourceMatches), smallGlaceMomentumItems),
    [tripletSmallGlace, smallGlaceSourceMatches, smallGlaceMomentumItems],
  );
  const orderedSmallGlaceMatches = React.useMemo(
    () => orderedSmallGlace.map((item) => item.match),
    [orderedSmallGlace],
  );
  const autoIndex5v5 = React.useMemo(
    () =>
      autoIndexForList(ordered5v5, triplet5v5.live?.id ?? triplet5v5.next?.id ?? triplet5v5.last?.id ?? null),
    [ordered5v5, triplet5v5.live, triplet5v5.next, triplet5v5.last],
  );
  const autoIndexSmallGlace = React.useMemo(
    () =>
      autoIndexForList(
        orderedSmallGlaceMatches,
        tripletSmallGlace.live?.id ?? tripletSmallGlace.next?.id ?? tripletSmallGlace.last?.id ?? null,
      ),
    [orderedSmallGlaceMatches, tripletSmallGlace.live, tripletSmallGlace.next, tripletSmallGlace.last],
  );
  const focusId5v5 = React.useMemo(
    () => (ordered5v5[autoIndex5v5]?.id ? ordered5v5[autoIndex5v5].id : null),
    [ordered5v5, autoIndex5v5],
  );
  const focusIdSmallGlace = React.useMemo(
    () => (orderedSmallGlaceMatches[autoIndexSmallGlace]?.id ? orderedSmallGlaceMatches[autoIndexSmallGlace].id : null),
    [orderedSmallGlaceMatches, autoIndexSmallGlace],
  );
  const focusMatchForHero = React.useMemo(() => {
    const sorted = [...matches5v5].sort(byDateAsc);
    if (sorted.length === 0) return null;
    if (state === "avant") return sorted[0];
    if (state === "pendant") {
      return (
        sorted.find((m) => m.status === "ongoing") ??
        sorted.find((m) => m.status === "planned") ??
        [...sorted].reverse().find((m) => m.status === "finished") ??
        null
      );
    }
    return sorted[sorted.length - 1];
  }, [matches5v5, state]);

const commentaryMatch = React.useMemo(() => {
  const ongoing = [...matches5v5].filter((m) => m.status === "ongoing").sort(byDateAsc);
  if (ongoing.length > 0) return ongoing[ongoing.length - 1];
  const finished = [...matches5v5].filter((m) => m.status === "finished").sort(byDateAsc);
  if (finished.length > 0) return finished[finished.length - 1];
  return null;
}, [matches5v5]);

const heroCommentary = React.useMemo(() => {
  const hasOngoing = matches5v5.some((m) => m.status === "ongoing");
  if (state === "pendant" && !hasOngoing) return "Prochain match en préparation";
  return getLiveCommentary(commentaryMatch);
}, [commentaryMatch, matches5v5, state]);

const heroEcartBadge = React.useMemo(
  () => buildHeroEcartBadge(heroEcartMatch(matches5v5)),
  [matches5v5],
);

const hero = React.useMemo(() => {
  let subtitle = "Match non disponible";

  if (state === "pendant") {
    if (focusMatchForHero?.status === "ongoing") {
      subtitle = `En cours : ${formatHeroMatchLine(focusMatchForHero)}`;
    } else if (focusMatchForHero?.status === "planned") {
      subtitle = `Prochain match : ${formatHeroMatchLine(focusMatchForHero)}`;
    } else if (focusMatchForHero?.status === "finished") {
      subtitle = `Dernier match : ${formatHeroMatchLine(focusMatchForHero)}`;
    }
  } else {
    subtitle = formatHeroMatchLine(focusMatchForHero);
  }

  return {
    title: tournamentStateLabel(state),
    subtitle,
  };
}, [focusMatchForHero, state]);
const tickerItems = React.useMemo(() => {
  const focus =
    [...matches5v5].filter((m) => m.status === "ongoing").sort(byDateAsc).pop() ??
    [...matches5v5].filter((m) => m.status === "finished").sort(byDateAsc).pop() ??
    null;

  const focusText = (() => {
    if (!focus) return "Focus: Le tournoi 5v5 va commencer.";
    const a = focus.teamA?.trim() || "Equipe A";
    const b = focus.teamB?.trim() || "Equipe B";
    const commentary = getLiveCommentary(focus);
    if (focus.status === "ongoing") return `Focus: ${a} vs ${b}, en cours. ${commentary}`;
    if (focus.status === "finished") return `Focus: ${a} vs ${b}, terminé. ${commentary}`;
    return `Focus: ${a} vs ${b}. ${commentary}`;
  })();

  const previousText = (() => {
    if (!focus) return "Précédent: Aucun match 5v5 terminé avant focus.";
    const focusTime = new Date(focus.date).getTime();
    const previous = [...matches5v5]
      .filter((m) => m.status === "finished" && new Date(m.date).getTime() < focusTime)
      .sort(byDateAsc)
      .pop();
    if (!previous) return "Précédent: Aucun match 5v5 terminé avant focus.";
    const a = previous.teamA?.trim() || "Equipe A";
    const b = previous.teamB?.trim() || "Equipe B";
    const scoreKnown = typeof previous.scoreA === "number" && typeof previous.scoreB === "number";
    if (scoreKnown) return `${a} - ${b}: ${previous.scoreA} - ${previous.scoreB}, terminé.`;
    return `${a} - ${b}, terminé.`;
  })();

  const nextText = (() => {
    if (!focus) {
      const first = [...matches5v5].filter((m) => m.status === "planned").sort(byDateAsc)[0];
      if (!first) return "Prochain match: Aucun prochain match 5v5.";
      const a = first.teamA?.trim() || "Equipe A";
      const b = first.teamB?.trim() || "Equipe B";
      return `Prochain match: ${a} - ${b}.`;
    }
    const focusTime = new Date(focus.date).getTime();
    const next = [...matches5v5]
      .filter((m) => m.status === "planned" && new Date(m.date).getTime() > focusTime)
      .sort(byDateAsc)[0];
    if (!next) return "Prochain match: Aucun prochain match 5v5.";
    const a = next.teamA?.trim() || "Equipe A";
    const b = next.teamB?.trim() || "Equipe B";
    return `Prochain match: ${a} - ${b}.`;
  })();

  return [focusText, previousText, nextText];
}, [matches5v5]);

const beforeUpcoming5v5 = React.useMemo(() => upcomingMatches(matches, "5v5").slice(0, 3), [matches]);
const beforeUpcomingSmallGlace = React.useMemo(
  () => mapMatchesToMomentumItems(upcomingMatches(smallGlaceSourceMatches, smallGlaceType).slice(0, 3), smallGlaceMomentumItems),
  [smallGlaceMomentumItems, smallGlaceSourceMatches, smallGlaceType],
);
const beforeFocus5v5 = React.useMemo(() => beforeUpcoming5v5[0]?.id ?? null, [beforeUpcoming5v5]);
const beforeFocusSmallGlace = React.useMemo(
  () => beforeUpcomingSmallGlace[0]?.match.id ?? null,
  [beforeUpcomingSmallGlace],
);
const afterRecent5v5 = React.useMemo(() => recentMatches(matches, "5v5").slice(-3), [matches]);
const focusIdApres5v5 = React.useMemo(
  () => (afterRecent5v5.length > 0 ? afterRecent5v5[afterRecent5v5.length - 1].id : null),
  [afterRecent5v5],
);
const afterSmallGlaceWinners = React.useMemo(
  () => mapMatchesToMomentumItems(recentMatches(smallGlaceSourceMatches, smallGlaceType).slice(-3).reverse(), smallGlaceMomentumItems),
  [smallGlaceMomentumItems, smallGlaceSourceMatches, smallGlaceType],
);
const afterFocusSmallGlace = React.useMemo(
  () => (afterSmallGlaceWinners[0]?.match.id ? afterSmallGlaceWinners[0].match.id : null),
  [afterSmallGlaceWinners],
);

  React.useEffect(() => {
    recomputeLayout();
  }, [
    recomputeLayout,
    isDegraded,
    state,
    selectedTeam?.id,
    selectedTeam?.name,
    selectedTeam?.logoUrl,
    teamActivite?.libelle,
  ]);

  return (
    <div className="fixed inset-0 overflow-hidden" data-testid="home-page">
      <div className="absolute left-0 right-0 px-4" style={{ top: `${layout.topOffset}px` }}>
        <div className="max-w-6xl mx-auto" ref={topBlockRef}>
          <section className="rounded-xl border border-cyan-400/35 bg-[linear-gradient(125deg,rgba(8,20,44,0.95),rgba(7,18,38,0.9),rgba(12,30,52,0.92))] backdrop-blur px-4 py-3 shadow-[0_20px_48px_-28px_rgba(34,211,238,0.5)]">
        <div className="flex items-center gap-3 mb-1">
          <div className="h-12 w-12 rounded-full overflow-hidden bg-slate-800/80 flex-shrink-0">
            <img src={homeIcon} alt="Accueil" className="h-full w-full object-cover scale-150" loading="lazy" />
          </div>
          <div className="flex flex-1 min-w-0 flex-col gap-1">
            <div className="flex w-full items-center justify-between gap-3">
              <h1 className="text-xl font-bold text-white" data-testid="home-hero-title">
                {hero.title}
              </h1>
              <div className="flex shrink-0 items-center gap-2">
                {heroEcartBadge ? (
                  <span
                    data-testid="home-hero-ecart-badge"
                    className={heroEcartBadge.className}
                  >
                    {heroEcartBadge.text}
                  </span>
                ) : null}
                {state === "pendant" && hasLive5v5 ? (
                  <button
                    type="button"
                    onClick={() => navigate("/live")}
                    aria-label="Aller a la page Live"
                    data-testid="home-live-badge"
                    className="inline-flex shrink-0 items-center rounded-md border border-amber-200/80 bg-gradient-to-r from-red-600 to-amber-500 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white shadow-[0_0_16px_rgba(245,158,11,0.45)] transition hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/80 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                  >
                    Live
                  </button>
                ) : null}
              </div>
            </div>
            <p className="text-sm text-slate-200">{hero.subtitle}</p>
            {selectedTeam && (
              <div className="flex items-center gap-2 text-xs text-emerald-200 pr-1">
                <span>{"\u00C9quipe suivie :"} {selectedTeam.name}</span>
                {selectedTeam.logoUrl && (
                  <img
                    src={selectedTeam.logoUrl}
                    alt={selectedTeam.name}
                    className="h-6 w-6 rounded-full object-cover border border-emerald-300/60 bg-slate-900"
                  />
                )}
              </div>
            )}
          </div>
        </div>
        <p className="rounded-md border border-slate-700/80 bg-slate-900/55 px-3 py-2 text-sm text-cyan-100" data-testid="home-hero-commentary">
          {heroCommentary}
        </p>
        {isDegraded && (
          <div
            className="mt-2 rounded-md border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
            data-testid="home-degraded-banner"
          >
            Mode dégradé (reconnexion en cours) – actualisation toutes les 30s.
          </div>
        )}
          </section>
          <section className="mt-2 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950/75 px-3 py-2" data-testid="home-focus-ticker">
            <style>{`
              .home-ticker-track {
                display: flex;
                width: max-content;
                gap: 1.25rem;
                animation: homeTickerMove 24s linear infinite;
              }
              @keyframes homeTickerMove {
                from { transform: translateX(0); }
                to { transform: translateX(-50%); }
              }
            `}</style>
            <div className="home-ticker-track">
              {[...tickerItems, ...tickerItems].map((item, idx) => (
                <span key={`${item}-${idx}`} className="whitespace-nowrap text-xs text-cyan-100">
                  {item}
                </span>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className="absolute inset-x-4 bottom-4"
        style={{
          top: `${layout.paddingTop}px`,
          height: `calc(100vh - ${layout.paddingTop}px - 24px)`,
        }}
      >
        <div className="max-w-6xl mx-auto h-full overflow-y-auto space-y-6 pb-24 md:pb-6">
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4" data-testid="home-now">
            <div data-testid="home-momentum" className="space-y-4">
              <>
                {state === "avant" && <CompactLine title="5v5" icon={icon5v5} items={beforeUpcoming5v5.map((m) => ({ match: m }))} testId="home-now-5v5" cardTestIdPrefix="home-momentum-card" focusId={beforeFocus5v5} focusTestId="home-momentum-focus" autoFocusIndex={0} gridJustify onSelect={makeSelectHandler(beforeUpcoming5v5)} />}
                {state === "pendant" && <CompactLine title="5v5" icon={icon5v5} items={ordered5v5.map((m) => ({ match: m }))} testId="home-now-5v5" cardTestIdPrefix="home-momentum-card" focusId={focusId5v5} focusTestId="home-momentum-focus" autoFocusIndex={autoIndex5v5} gridJustify onSelect={makeSelectHandler(ordered5v5)} />}
                {state === "apres" && <CompactLine title="5v5" icon={icon5v5} items={afterRecent5v5.map((m) => ({ match: m }))} testId="home-now-5v5" cardTestIdPrefix="home-momentum-card" autoFocusIndex={afterRecent5v5.length > 0 ? afterRecent5v5.length - 1 : -1} autoFocusAlign="end" focusId={focusIdApres5v5} focusTestId="home-momentum-focus" focusTone="blue" gridJustify onSelect={makeSelectHandler(afterRecent5v5)} />}
                {smallGlaceState === "avant" && <CompactLine title={smallGlaceLabelValue} icon={smallGlaceIcon(smallGlaceMode)} items={beforeUpcomingSmallGlace} testId="home-challenge-compact" cardTestIdPrefix="home-momentum-card" focusId={beforeFocusSmallGlace} focusTestId="home-momentum-focus" gridJustify onSelect={makeSelectHandler(beforeUpcomingSmallGlace.map((item) => item.match))} />}
                {smallGlaceState === "pendant" && <CompactLine title={smallGlaceLabelValue} icon={smallGlaceIcon(smallGlaceMode)} items={orderedSmallGlace} testId="home-now-smallglace" cardTestIdPrefix="home-momentum-card" focusId={focusIdSmallGlace} focusTestId="home-momentum-focus" autoFocusIndex={autoIndexSmallGlace} gridJustify onSelect={makeSelectHandler(orderedSmallGlaceMatches)} />}
                {smallGlaceState === "apres" && <CompactLine title={smallGlaceLabelValue} icon={smallGlaceIcon(smallGlaceMode)} items={afterSmallGlaceWinners} testId="home-challenge-compact" cardTestIdPrefix="home-momentum-card" focusId={afterFocusSmallGlace} focusTestId="home-momentum-focus" gridJustify onSelect={makeSelectHandler(afterSmallGlaceWinners.map((item) => item.match))} />}
              </>
            </div>
          </section>

        {selectedTeam && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3" data-testid="home-today-wrapper">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Logo name={selectedTeam.name} url={selectedTeam.logoUrl} size={32} />
              <button
                type="button"
                className="text-lg font-semibold text-white hover:text-emerald-200"
                onClick={() => navigate(`/teams/${encodeURIComponent(selectedTeam.id)}`)}
              >
                {selectedTeamDayLabel} {"\u00B7"} {selectedTeam.name}
              </button>
            </div>
            <button
              type="button"
              className="text-xs text-emerald-200 hover:text-emerald-100"
              onClick={() => navigate("/planning")}
            >
              Voir le planning
            </button>
          </div>
          <TodayBlock
            matches={matches}
            selectedTeamId={selectedTeam.id}
            focusTeamName={selectedTeam.name}
            onSelect={(id) => navigate(resolveMatchRoute(id))}
            smallGlaceLabel={smallGlaceLabelValue}
            smallGlaceType={smallGlaceType}
            activite={teamActivite}
          />
        </section>
      )}

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3" data-testid="home-teams-grid">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">{"\u00C9quipes"}</h2>
            {selectedTeam?.name && <span className="text-xs text-emerald-200">{"\u00C9quipe suivie :"} {selectedTeam.name}</span>}
          </div>
          <TeamGrid
            teams={equipesTournoi}
            onSelect={(team) => navigate(`/teams/${encodeURIComponent(team.id)}`)}
          />
        </section>

        {(namingPartners.length > 0 || generalPartners.length > 0) && (
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            {namingPartners.length > 0 && (
              <>
                <h2 className="text-sm uppercase tracking-widest text-slate-400 text-center mb-5">
                  Partenaires des poules
                </h2>
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
                  {namingPartners.map((p) => (
                    <a
                      key={p.id}
                      href={p.urlSite ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-3 rounded-xl bg-white/5 px-4 py-3 text-left transition-colors hover:bg-white/10 sm:min-w-[220px] sm:max-w-[280px]"
                    >
                      {p.logoUrl && (
                        <img
                          src={p.logoUrl}
                          alt={p.nom}
                          className="h-12 w-auto max-w-[108px] object-contain"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                        />
                      )}
                      <span className="text-xs font-medium leading-tight text-slate-300 sm:text-left">{p.nom}</span>
                    </a>
                  ))}
                </div>
              </>
            )}
            <SponsorFooter partenaires={generalPartners} />
          </section>
        )}
      </div>
    </div>
    </div>
  );
}
