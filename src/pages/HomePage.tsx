import PastilleAttente from "../components/ds/PastilleAttente";
import { estLibellePlaceholder, libellePlaceholder } from "../utils/libelles";
import React from "react";
import { useNavigate } from "react-router-dom";
import type { Match } from "../api/match";
import { useMatches } from "../hooks/useMatches";
import { useTeams } from "../hooks/useTeams";
import { useEquipesTournoi } from "../hooks/useEquipesTournoi";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useCreneauxActivitePublics } from "../hooks/useCreneauxActivitePublics";
import type { CreneauActivitePublic, StructureTournoi } from "../api/tournoi";
import { aCompetition, libelleJour } from "../utils/structureTournoi";
import { plageHoraire } from "../utils/planningItems";
import { jourParDefaut } from "../utils/planningCalendaire";
import { useChallengeJ1Momentum } from "../hooks/useChallengeJ1Momentum";
import { useChallengeVitesseFinales } from "../hooks/useChallengeVitesseFinales";
import { useMaintenant } from "../hooks/useMaintenant";
import { useSelectedTeam } from "../providers/SelectedTeamProvider";
import homeIcon from "../assets/icons/nav/home.png";
import icon5v5 from "../assets/icons/nav/fivev5.png";
import icon3v3 from "../assets/icons/nav/threev3.png";
import iconChallenge from "../assets/icons/nav/challenge.png";
import { getLiveCommentary } from "./utils/homeCommentary";
import { pickTournamentState, tournamentStateLabel } from "./utils/tournamentState";
import {
  blocsAccueil,
  challengeParActivite,
  jourHeure,
  messageBlocVide,
  passagesChallenge,
  phasesChallengeVitesse,
  phrasesBandeau,
  vueBloc,
  type CleBlocAccueil,
  type ItemBloc,
  type VueBloc,
} from "./utils/accueilBlocs";
import { tournamentDateKey } from "../utils/tournamentDate";
import { contexteListe, formatCreneau, heureCreneau } from "../utils/formatCreneau";
import { usePartenaires } from "../hooks/usePartenaires";
import SponsorFooter from "../components/sponsors/SponsorFooter";
import { resolveTeamLabel } from "../utils/amicalTeams";

const ICONE_BLOC: Record<CleBlocAccueil, string> = {
  "5v5": icon5v5,
  "3v3": icon3v3,
  challenge: iconChallenge,
};

/** testIds historiques de la liste interne, conservés pour les tests en place (Arch D12). */
function testIdListe(vue: VueBloc): string {
  if (vue.cle === "5v5") return "home-now-5v5";
  return vue.etat === "pendant" ? "home-now-smallglace" : "home-challenge-compact";
}

function byDateAsc(a: Match, b: Match) {
  return new Date(a.date).getTime() - new Date(b.date).getTime();
}

function filterByCompetition(matches: Match[], competition: "5v5" | "3v3" | "challenge") {
  return matches.filter((m) => (m.competitionType ?? "5v5") === competition);
}

function formatHeroMatchLine(match: Match | null) {
  if (!match) return "Match non disponible";
  const nomA = match.teamA?.trim();
  const nomB = match.teamB?.trim();
  const teamA = (nomA && resolveTeamLabel(nomA, match.date, match.jour)) || "Équipe A";
  const teamB = (nomB && resolveTeamLabel(nomB, match.date, match.jour)) || "Équipe B";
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
  vide,
  structure,
}: {
  title: string;
  icon: string;
  vide?: string | null;
  /** Jours lus dans la structure pour les heures « Sam. 09:00 » (spec ux-dates-heures-multi-jours). */
  structure?: StructureTournoi | null;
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
  // R2 : « Sam. 09:00 » dès que la fenêtre couvre deux jours, « 09:00 » sinon.
  const contexte = contexteListe(filteredItems.map(({ match }) => match!.date));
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
      {filteredItems.length === 0 && vide ? (
        <p
          className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-300"
          data-testid={`${testId}-vide`}
        >
          {vide}
        </p>
      ) : null}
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
              horaire={formatCreneau(match!.date, structure, contexte)}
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
  structure,
  avec3v3,
  activite,
}: {
  matches: Match[];
  selectedTeamId: string;
  focusTeamName: string;
  onSelect: (id: string) => void;
  structure: StructureTournoi | null | undefined;
  avec3v3: boolean;
  activite?: { libelle: string; horaire: string } | null;
}) {
  const segments5v5 = segmentForTeam(matches, selectedTeamId, "5v5");
  const segmentsAlt = segmentForTeam(matches, selectedTeamId, "3v3");
  const prochain5v5 = segments5v5.ongoing ?? segments5v5.nextPlanned;
  const lastCard = segments5v5.lastFinished ? (
    <InlineMatchCard
      key="last"
      match={segments5v5.lastFinished}
      focusTeam={focusTeamName}
      onSelect={onSelect}
      testId="home-today-last"
      horaire={formatCreneau(segments5v5.lastFinished.date, structure, "multi-jours")}
    />
  ) : (
    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-300" data-testid="home-today-last">
      Aucun match terminé.
    </div>
  );

  const nextCard = prochain5v5 ? (
    <InlineMatchCard
      key="next"
      match={prochain5v5}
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
      horaire={formatCreneau(altTarget.date, structure, "multi-jours")}
    />
  ) : (
    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-300" data-testid="home-today-alt">
      Aucun événement.
    </div>
  );


  // R5 : prochain match et prochaine activité en tête, avec le jour.
  return (
    <div className="space-y-3" data-testid="home-today">
      <div className="flex items-center gap-2 text-xs uppercase text-slate-400">
        <img src={icon5v5} alt="5v5" className="h-4 w-4 object-contain" />
        <span data-testid="home-today-next-titre">
          Prochain match
          {segments5v5.ongoing ? " · en cours" : prochain5v5 ? ` · ${jourHeure(structure, prochain5v5.date)}` : ""}
        </span>
      </div>
      {nextCard}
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
      <div className="flex items-center gap-2 text-xs uppercase text-slate-400">
        <img src={icon5v5} alt="5v5" className="h-4 w-4 object-contain" />
        <span>Dernier match</span>
      </div>
      {lastCard}
      {avec3v3 && (
        <>
          <div className="flex items-center gap-2 text-xs uppercase text-slate-400">
            <img src={icon3v3} alt="3v3" className="h-4 w-4 object-contain" />
            <span>3v3</span>
          </div>
          {altCard}
        </>
      )}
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
  // R2 (spec ux-libelles-placeholders-groupes-statuts) : pas d'initiales pour une équipe à déterminer.
  if (estLibellePlaceholder(safeName)) return <PastilleAttente size={size} titre={libellePlaceholder(safeName)} />;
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
  horaire,
}: {
  match: Match;
  label?: string;
  /** Libellé horaire déjà formaté (Arch D4), HH:mm Paris par défaut. */
  horaire?: string;
  testId: string;
  autoFocus?: boolean;
  autoFocusAlign?: "center" | "end";
  isFocused?: boolean;
  focusTone?: "blue";
  focusTestId?: string;
  gridMode?: boolean;
  onSelect?: (id: string) => void;
}) {
  const time = horaire ?? heureCreneau(match.date);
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
  horaire,
}: {
  match: Match;
  focusTeam: string;
  onSelect: (id: string) => void;
  testId?: string;
  /** Libellé horaire déjà formaté (Arch D4), HH:mm Paris par défaut. */
  horaire?: string;
}) {
  const time = horaire ?? heureCreneau(match.date);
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
  const matches = React.useMemo(() => rawMatches ?? [], [rawMatches]);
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
  const { data: structure } = useStructureTournoi();
  const { data: creneauxPublics } = useCreneauxActivitePublics();
  const maintenant = useMaintenant();
  // R1 : jour courant, sinon J1 avant le tournoi, sinon le dernier jour après.
  const jourCourant = React.useMemo(() => jourParDefaut(structure, maintenant), [structure, maintenant]);
  // R2 / Arch D7 : hooks challenge appelés seulement si le bloc challenge peut s'afficher.
  const blocChallengeParActivite = challengeParActivite(structure, jourCourant);
  const { data: challengeJ1Momentum } = useChallengeJ1Momentum({ enabled: blocChallengeParActivite });
  const { data: challengeVitesseFinales } = useChallengeVitesseFinales({
    enabled: !!structure?.challenge && aCompetition(structure, "3v3"),
  });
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
  const selectedTeamDayLabel = React.useMemo(
    () => getSelectedTeamDayLabel(structure, maintenant),
    [structure, maintenant],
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
  const teamLogoByName = React.useMemo(() => {
    const map = new Map<string, string | null>();
    (teams ?? []).forEach((t) => {
      const key = (t.name ?? "").trim().toLowerCase();
      if (key) map.set(key, t.logoUrl ?? null);
    });
    return map;
  }, [teams]);
  const logoEquipe = React.useCallback(
    (nom: string) => teamLogoByName.get(nom?.trim().toLowerCase() ?? "") ?? null,
    [teamLogoByName],
  );
  const phasesVitesseDuJour = React.useMemo(
    () => phasesChallengeVitesse(challengeVitesseFinales, structure, jourCourant),
    [challengeVitesseFinales, structure, jourCourant],
  );
  const blocs = React.useMemo(
    () => blocsAccueil(structure, jourCourant, { phasesChallengeDuJour: phasesVitesseDuJour.length > 0 }),
    [structure, jourCourant, phasesVitesseDuJour.length],
  );
  const itemsParBloc = React.useMemo(() => {
    const items3v3: ItemBloc[] = filterByCompetition(matches, "3v3").map((match) => {
      const logoA = match.teamALogo ?? logoEquipe(match.teamA);
      const logoB = match.teamBLogo ?? logoEquipe(match.teamB);
      if (logoA === match.teamALogo && logoB === match.teamBLogo) return { match };
      return { match: { ...match, teamALogo: logoA, teamBLogo: logoB } };
    });
    const itemsChallenge: ItemBloc[] = jourCourant
      ? [
          ...passagesChallenge(creneauxPublics ?? [], jourCourant, maintenant, challengeJ1Momentum ?? [], logoEquipe),
          ...phasesVitesseDuJour,
        ]
      : [];
    return {
      "5v5": matches5v5.map((match) => ({ match })),
      "3v3": items3v3,
      challenge: itemsChallenge,
    } satisfies Record<CleBlocAccueil, ItemBloc[]>;
  }, [matches, matches5v5, logoEquipe, jourCourant, creneauxPublics, maintenant, challengeJ1Momentum, phasesVitesseDuJour]);
  const vuesBlocs = React.useMemo(
    () =>
      blocs.map((bloc) =>
        vueBloc(bloc, itemsParBloc[bloc.cle], {
          etat: bloc.cle === "5v5" ? state : undefined,
          vide: messageBlocVide(bloc.cle, structure, creneauxPublics ?? [], maintenant),
        }),
      ),
    [blocs, itemsParBloc, state, structure, creneauxPublics, maintenant],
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
  // R4 : phrases publiques du bandeau (En cours / Dernier résultat / À suivre).
  const tickerItems = React.useMemo(() => phrasesBandeau(matches5v5, structure), [matches5v5, structure]);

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
    tickerItems.length,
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
          {tickerItems.length > 0 && (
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
          )}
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
              {vuesBlocs.map((vue) => (
                <div key={vue.cle} data-testid={`home-bloc-${vue.cle}`} data-etat={vue.etat}>
                  <CompactLine
                    title={vue.titre}
                    icon={ICONE_BLOC[vue.cle]}
                    items={vue.items}
                    vide={vue.vide}
                    testId={testIdListe(vue)}
                    cardTestIdPrefix="home-momentum-card"
                    focusId={vue.focusId}
                    focusTestId="home-momentum-focus"
                    autoFocusIndex={vue.autoFocusIndex}
                    autoFocusAlign={vue.autoFocusAlign}
                    focusTone={vue.focusTone}
                    gridJustify
                    structure={structure}
                    onSelect={makeSelectHandler(vue.items.map((item) => item.match))}
                  />
                </div>
              ))}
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
            structure={structure}
            avec3v3={aCompetition(structure, "3v3")}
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
