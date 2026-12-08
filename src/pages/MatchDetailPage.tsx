import React from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useMatch, useMatches } from "../hooks/useMatches";
import { useMatchLive } from "../hooks/useMatchLive";
import ScoreBoard from "../components/tableDeMarque/ScoreBoard";
import Spinner from "../components/ds/Spinner";
import Card from "../components/ds/Card";
import Badge from "../components/ds/Badge";
import HexBadge from "../components/ds/HexBadge";
import DataTable from "../components/collections/DataTable";
import HorizontalMatchSlider from "../components/collections/HorizontalMatchSlider";
import MatchSummaryGrid from "../components/collections/MatchSummaryGrid";
import type { FinalSquare, FinalSquareMatch } from "../api/classement";
import type { Match } from "../api/match";
import { useClassement, useJ3FinalSquares } from "../hooks/useClassement";
import icon5v5 from "../assets/icons/nav/fivev5.png";
import icon3v3 from "../assets/icons/nav/threev3.png";
import iconChallenge from "../assets/icons/nav/challenge.png";
import Breadcrumbs from "../components/navigation/Breadcrumbs";
import { usePartenaires } from "../hooks/usePartenaires";
import type { Partenaire } from "../api/partenaire";
import { buildNamingTitle, getNamingPartnerForCode } from "../utils/namingPartners";
import { resolveTeamLabel } from "../utils/amicalTeams";
import { useInscriptionSession } from "../hooks/useInscriptionSession";
import { estOperateur } from "../utils/rolesOperateur";
import { lienTableDeMarque as urlTableDeMarque } from "../utils/lienTableDeMarque";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useClassementsGroupes } from "../hooks/useClassementsGroupes";
import type { GroupeStructure } from "../api/tournoi";
import { estGroupePoule, libelleNature, libellePlaces } from "../utils/tableau5v5";
import { estEditionLegacy } from "../utils/structureTournoi";
import BadgeNature from "../components/tournoi5v5/BadgeNature";
import { formatCreneau } from "../utils/formatCreneau";
import {
  COULEUR_STATUT,
  LIBELLE_STATUT,
  estLibellePlaceholder,
  libelleEquipe,
  libelleGroupe,
  libellePlaceholder,
} from "../utils/libelles";

const compIcon: Record<string, string> = {
  "5v5": icon5v5,
  "3v3": icon3v3,
  challenge: iconChallenge,
};

const normalizeTeamKey = (value?: string | null) => value?.trim().toLowerCase() ?? "";

function toMatchFromFinalSquareMatch(match: FinalSquareMatch, square: FinalSquare): Match {
  return {
    id: match.id,
    date: match.date,
    teamA: match.teamA.name,
    teamB: match.teamB.name,
    teamALogo: match.teamA.logoUrl,
    teamBLogo: match.teamB.logoUrl,
    status: match.status,
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    competitionType: "5v5",
    surface: "GG",
    phase: "finales",
    jour: "J3",
    pouleCode: square.dbCode,
    pouleName: square.label,
  };
}

function getSquareMatches(square?: FinalSquare | null) {
  if (!square) return [];
  return square.matches;
}

function squareContainsTeams(square: FinalSquare, teamA: string, teamB: string) {
  const squareTeamKeys = new Set<string>();
  square.ranking.forEach((row) => {
    if (row.team?.id) squareTeamKeys.add(normalizeTeamKey(row.team.id));
    if (row.team?.name) squareTeamKeys.add(normalizeTeamKey(row.team.name));
  });
  getSquareMatches(square).forEach((match) => {
    [match.teamA, match.teamB].forEach((team) => {
      if (team.id) squareTeamKeys.add(normalizeTeamKey(team.id));
      if (team.name) squareTeamKeys.add(normalizeTeamKey(team.name));
    });
  });
  return squareTeamKeys.has(normalizeTeamKey(teamA)) && squareTeamKeys.has(normalizeTeamKey(teamB));
}

function formatSquareLabel(square?: FinalSquare | null) {
  if (!square) return "";
  return `${square.dbCode} - ${square.label}`;
}

function PouleLabel({
  label,
  partner,
  className,
}: {
  label: string;
  partner: Partenaire | null;
  className?: string;
}) {
  const inner = (
    <span className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
      {partner?.logoUrl && (
        <img
          src={partner.logoUrl}
          alt={partner.nom}
          className="h-4 w-auto object-contain opacity-80 flex-shrink-0"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
        />
      )}
      <span>{label}</span>
    </span>
  );
  if (partner?.urlSite) {
    return (
      <a href={partner.urlSite} target="_blank" rel="noopener noreferrer"
         className="hover:text-slate-200 underline underline-offset-2 transition-colors">
        {inner}
      </a>
    );
  }
  return inner;
}

export default function MatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data, isLoading, isError } = useMatch(id);
  const { data: allMatches } = useMatches();
  const numMatch = id && /^\d+$/.test(id) ? parseInt(id, 10) : undefined;
  const { data: liveData } = useMatchLive(numMatch);
  const showLive = liveData?.matchLive && liveData.matchLive.etat !== "PLANIFIE";
  const { data: partenairesData } = usePartenaires();
  const namingPartners = (partenairesData ?? []).filter((p) => p.type === "naming");
  const competitionType = (data?.competitionType ?? "5v5").toLowerCase();
  // Lien vers la table de marque : opérateurs seulement, matchs 5v5/3v3 (pas de challenge).
  const { role } = useInscriptionSession();
  const lienTableDeMarque =
    estOperateur(role) && numMatch !== undefined && competitionType !== "challenge"
      ? urlTableDeMarque(numMatch)
      : null;
  // Spec tournoi-5v5-selon-formule-sportive (A12) : match rattaché à un groupe du graphe.
  const { data: structure } = useStructureTournoi();
  const groupeIdMatch = data?.groupeId ?? null;
  const groupeGraphe = React.useMemo<GroupeStructure | null>(() => {
    if (groupeIdMatch == null || !structure) return null;
    for (const phase of structure.phases) {
      const g = phase.groupes.find((x) => x.id === groupeIdMatch);
      if (g) return g;
    }
    return null;
  }, [groupeIdMatch, structure]);
  const groupePoule = groupeGraphe != null && estGroupePoule(groupeGraphe);
  const { data: classementsGroupes, isLoading: isClassementsGroupesLoading } = useClassementsGroupes({
    enabled: groupePoule,
  });
  const classementGroupe = React.useMemo(
    () => (groupeGraphe ? (classementsGroupes ?? []).find((c) => c.groupeId === groupeGraphe.id) ?? null : null),
    [classementsGroupes, groupeGraphe],
  );
  // Héritage 2026 (spec ux-pages-et-liens-selon-formule R6) : « J3 = carrés finaux 5v5 »
  // seulement pour une édition sans graphe de phases ; ailleurs, un match sans groupe
  // garde son contexte de poule.
  const legacy = estEditionLegacy(structure);
  const isJ3FiveV5 = legacy && !groupeGraphe && competitionType === "5v5" && data?.jour === "J3";
  const classementKey = React.useMemo(
    () => (isJ3FiveV5 || groupeGraphe ? "" : (data?.pouleCode || data?.pouleName || "").trim()),
    [data, isJ3FiveV5, groupeGraphe],
  );
  const {
    data: classement,
    isLoading: isClassementLoading,
    isError: isClassementError,
  } = useClassement(classementKey);
  const {
    data: j3FinalSquares,
    isLoading: isJ3SquaresLoading,
    isError: isJ3SquaresError,
  } = useJ3FinalSquares({ enabled: isJ3FiveV5 });

  const pouleKey = (data?.pouleName || data?.pouleCode || "").trim().toLowerCase();
  const pouleMatches = React.useMemo(() => {
    if (!allMatches) return [];
    // A12 : groupe du graphe → matchs du même groupe (un match unique n'a pas de « poule »).
    if (groupeGraphe) {
      if (!groupePoule) return [];
      return [...allMatches]
        .filter((m) => m.groupeId === groupeGraphe.id)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }
    if (!pouleKey) return [];
    return [...allMatches]
      .filter((m) => (m.pouleName || m.pouleCode || "").trim().toLowerCase() === pouleKey)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [allMatches, pouleKey, groupeGraphe, groupePoule]);
  const currentJ3Square = React.useMemo(() => {
    if (!isJ3FiveV5 || !data) return null;
    const squares = j3FinalSquares?.carres ?? [];
    if (squares.length === 0) return null;

    const byMatchId = squares.find((square) => getSquareMatches(square).some((match) => match.id === data.id));
    if (byMatchId) return byMatchId;

    return squares.find((square) => squareContainsTeams(square, data.teamA, data.teamB)) ?? null;
  }, [data, isJ3FiveV5, j3FinalSquares]);
  const relatedMatches = React.useMemo(() => {
    if (isJ3FiveV5) {
      return getSquareMatches(currentJ3Square)
        .map((match) => {
          const base = toMatchFromFinalSquareMatch(match, currentJ3Square!);
          const live = allMatches?.find((m) => m.id === match.id);
          return live ? { ...base, scoreA: live.scoreA, scoreB: live.scoreB, status: live.status } : base;
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }
    return pouleMatches;
  }, [currentJ3Square, isJ3FiveV5, pouleMatches, allMatches]);
  const allTeamMatches = React.useMemo(() => {
    if (!allMatches || !data) return [];
    const teamAKey = normalizeTeamKey(data.teamA);
    const teamBKey = normalizeTeamKey(data.teamB);
    const compType = data.competitionType ?? "5v5";
    return [...allMatches]
      .filter((m) =>
        (m.competitionType ?? "5v5") === compType &&
        (normalizeTeamKey(m.teamA) === teamAKey ||
          normalizeTeamKey(m.teamB) === teamAKey ||
          normalizeTeamKey(m.teamA) === teamBKey ||
          normalizeTeamKey(m.teamB) === teamBKey),
      )
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [allMatches, data]);
  const j3ClassementRows = React.useMemo(() => {
    if (!currentJ3Square) return [];
    return [...currentJ3Square.ranking]
      .sort((a, b) => a.place - b.place)
      .map((row) => ({
        rank: row.place,
        place: row.place,
        teamId: row.team?.id ?? `j3-${currentJ3Square.dbCode}-${row.place}`,
        teamName: row.team?.name ?? "En attente du résultat",
        teamLogoUrl: row.team?.logoUrl ?? null,
        isPlaceholder: !row.team,
      }));
  }, [currentJ3Square]);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-300 text-sm">
        <Spinner />
        <span>Chargement du match...</span>
      </div>
    );
  }

  if (isError || !data) {
    return <div className="text-red-400">Match introuvable.</div>;
  }

  const hasScore =
    (data.status === "ongoing" || data.status === "finished") &&
    data.scoreA !== null &&
    data.scoreB !== null;
  const winner =
    hasScore && data.scoreA !== null && data.scoreB !== null && data.scoreA !== data.scoreB
      ? data.scoreA > data.scoreB
        ? "A"
        : "B"
      : null;

  // R5 (spec ux-libelles-placeholders-groupes-statuts) : table de statuts unique.
  const statusLabels = LIBELLE_STATUT;
  const statusColors = COULEUR_STATUT;
  const competitionIcon = compIcon[competitionType] ?? icon5v5;
  const hasClassement = competitionType === "5v5" && !groupeGraphe;
  const placesGroupe = groupeGraphe ? libellePlaces(groupeGraphe) : null;
  const teamALabel = libelleEquipe(resolveTeamLabel(data.teamA, data.date, data.jour));
  const teamBLabel = libelleEquipe(resolveTeamLabel(data.teamB, data.date, data.jour));
  const teamAEnAttente = estLibellePlaceholder(data.teamA);
  const teamBEnAttente = estLibellePlaceholder(data.teamB);
  // R4 : libellé selon la nature du groupe (jamais « Poule Poule A »).
  const nomGroupeGraphe = groupeGraphe ? libelleGroupe(groupeGraphe) : null;
  const contextLabel = isJ3FiveV5
    ? formatSquareLabel(currentJ3Square)
    : (nomGroupeGraphe || data.pouleName || data.pouleCode);
  const breadcrumbs = [
    { label: "Accueil", path: "/" },
    { label: "Planning", path: "/planning" },
    { label: `${teamALabel} vs ${teamBLabel}` },
  ];

  return (
    <div className="space-y-4">
      <Breadcrumbs items={breadcrumbs} />
      <div className="sticky top-16 md:top-24 z-40 bg-slate-950/90 backdrop-blur border-b border-slate-800 py-3">
        <div className="flex items-center justify-center gap-6">
          <button
            className="transition hover:-translate-y-0.5"
            onClick={() => navigate(`/teams/${encodeURIComponent(data.teamA)}`)}
          >
            <HexBadge name={teamALabel} imageUrl={data.teamALogo ?? undefined} size={64} />
        </button>
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 text-xs uppercase text-slate-500">
            <img src={competitionIcon} alt={data.competitionType ?? "5v5"} className="h-6 w-6 rounded-md bg-slate-800 object-cover" />
            <span>Match</span>
          </div>
          <div className="text-2xl font-semibold">
            <button
              className={`hover:underline transition ${winner === "A" ? "text-emerald-300 font-semibold" : ""}`}
              onClick={() => navigate(`/teams/${encodeURIComponent(data.teamA)}`)}
            >
              {teamALabel}
            </button>{" "}
            vs{" "}
            <button
              className={`hover:underline transition ${winner === "B" ? "text-emerald-300 font-semibold" : ""}`}
              onClick={() => navigate(`/teams/${encodeURIComponent(data.teamB)}`)}
            >
              {teamBLabel}
            </button>
          </div>
        </div>
        <button
          className="transition hover:-translate-y-0.5"
          onClick={() => navigate(`/teams/${encodeURIComponent(data.teamB)}`)}
          >
            <HexBadge name={teamBLabel} imageUrl={data.teamBLogo ?? undefined} size={64} />
          </button>
        </div>
      </div>

      <Card className={data.status === "ongoing" ? "live-pulse-card" : ""}>
        <div className="relative overflow-hidden space-y-3 text-sm text-slate-200 flex flex-col items-center text-center">
          <div className="absolute inset-0 pointer-events-none">
            <div
              className="absolute inset-y-0 left-0 w-1/3 opacity-15"
              style={{
                backgroundImage: data.teamALogo && !teamAEnAttente ? `url(${data.teamALogo})` : undefined,
                backgroundSize: "cover",
                backgroundPosition: "center",
                maskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
                WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
                transform: "skewX(-10deg)",
                transformOrigin: "left",
              }}
            />
            <div
              className="absolute inset-y-0 right-0 w-1/3 opacity-15"
              style={{
                backgroundImage: data.teamBLogo && !teamBEnAttente ? `url(${data.teamBLogo})` : undefined,
                backgroundSize: "cover",
                backgroundPosition: "center",
                maskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
                WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
                transform: "skewX(-10deg)",
                transformOrigin: "right",
              }}
            />
          </div>
          <div className="text-base" data-testid="match-detail-date">{formatCreneau(data.date, structure, "entete")}</div>
          {contextLabel && (
            <div className="text-xs text-slate-400">
              {isJ3FiveV5 ? (() => {
                const partner = currentJ3Square ? getNamingPartnerForCode(currentJ3Square.dbCode, namingPartners) : null;
                return <PouleLabel label={contextLabel} partner={partner} />;
              })() : (() => {
                const label = data?.pouleCode
                  ? buildNamingTitle(data.pouleCode, contextLabel ?? "", namingPartners)
                  : contextLabel ?? "";
                const partner = data?.pouleCode ? getNamingPartnerForCode(data.pouleCode, namingPartners) : null;
                return <PouleLabel label={label} partner={partner} />;
              })()}
            </div>
          )}

          <div className="flex items-center gap-2">
            <Badge color={statusColors[data.status]}>{statusLabels[data.status]}</Badge>
          </div>

          {hasScore && (
            <div className="text-sm">
              <span
                data-testid="match-score"
                className="inline-flex items-center gap-2 px-2 py-1 rounded-md bg-slate-800 text-slate-100 font-semibold"
              >
                <span className={winner === "A" ? "text-emerald-300" : ""}>
                  {teamALabel}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 text-xs">
                  <span>{data.scoreA}</span>
                  <span className="text-slate-500">-</span>
                  <span>{data.scoreB}</span>
                </span>
                <span className={winner === "B" ? "text-emerald-300" : ""}>
                  {teamBLabel}
                </span>
              </span>
            </div>
          )}
        </div>
      </Card>

      {lienTableDeMarque && (
        <Link
          to={lienTableDeMarque}
          data-testid="lien-table-de-marque"
          className="inline-flex items-center gap-2 self-start rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Ouvrir à la table de marque
        </Link>
      )}

      {showLive && numMatch && (
        <ScoreBoard
          numMatch={numMatch}
          equipe1Nom={teamALabel}
          equipe2Nom={teamBLabel}
        />
      )}

      {relatedMatches.length > 0 && !(teamAEnAttente && teamBEnAttente) && (
        <Card data-testid="summary-section">
          <div className="space-y-4">
            {/* R6 (Arch D8) : une grille titrée par équipe connue, jour + heure sur chaque vignette. */}
            {!teamAEnAttente && (
              <div data-testid="summary-grid-teamA">
                <MatchSummaryGrid
                  matches={allTeamMatches.filter(
                    (m) =>
                      normalizeTeamKey(m.teamA) === normalizeTeamKey(data.teamA) ||
                      normalizeTeamKey(m.teamB) === normalizeTeamKey(data.teamA),
                  )}
                  currentMatchId={data.id}
                  focusTeam={data.teamA}
                  titre={`Matchs de ${teamALabel}`}
                  structure={structure}
                  onSelect={(targetId) => navigate(`/matches/${targetId}`)}
                />
              </div>
            )}

            {!teamBEnAttente && (
              <div data-testid="summary-grid-teamB">
                <MatchSummaryGrid
                  matches={allTeamMatches.filter(
                    (m) =>
                      normalizeTeamKey(m.teamA) === normalizeTeamKey(data.teamB) ||
                      normalizeTeamKey(m.teamB) === normalizeTeamKey(data.teamB),
                  )}
                  currentMatchId={data.id}
                  focusTeam={data.teamB}
                  titre={`Matchs de ${teamBLabel}`}
                  structure={structure}
                  onSelect={(targetId) => navigate(`/matches/${targetId}`)}
                />
              </div>
            )}
          </div>
        </Card>
      )}

      {groupeGraphe && (
        <Card data-testid="classement-section">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <img src={competitionIcon} alt={data.competitionType ?? "5v5"} className="h-6 w-6 rounded-md bg-slate-800 object-cover" />
                <span>{groupePoule ? "Classement du groupe" : nomGroupeGraphe}</span>
              </div>
              <BadgeNature nature={groupeGraphe.nature} libelle={libelleNature(groupeGraphe.nature, groupeGraphe.formule)} />
            </div>
            <div className="text-sm text-slate-300">
              {groupePoule ? (
                <PouleLabel
                  label={
                    groupeGraphe.code
                      ? buildNamingTitle(groupeGraphe.code, nomGroupeGraphe ?? groupeGraphe.nom, namingPartners)
                      : (nomGroupeGraphe ?? groupeGraphe.nom)
                  }
                  partner={groupeGraphe.code ? getNamingPartnerForCode(groupeGraphe.code, namingPartners) : null}
                />
              ) : null}
              {data.phaseNom && <div className="text-xs text-slate-400">{data.phaseNom}</div>}
              {placesGroupe && <div className="text-xs text-slate-400" data-testid="groupe-places">{placesGroupe}</div>}
            </div>
            {groupePoule && isClassementsGroupesLoading && (
              <div className="flex items-center gap-2 text-slate-300 text-sm">
                <Spinner />
                <span>Chargement du classement...</span>
              </div>
            )}
            {groupePoule && classementGroupe && classementGroupe.equipes.length > 0 && (
              <DataTable
                items={classementGroupe.equipes.map((e) => ({
                  ...e,
                  cle: `${e.equipeId ?? "attente"}-${e.nom}`,
                  pos: e.enAttente ? "–" : String(e.rang),
                }))}
                columns={[
                  { key: "pos", label: "Pos" },
                  {
                    key: "nom",
                    label: "Équipe",
                    render: (_value, item) =>
                      item.enAttente ? (
                        <span className="flex items-center gap-2 text-slate-400 italic">
                          <HexBadge name={item.nom} size={24} placeholder />
                          {libellePlaceholder(item.nom)}
                        </span>
                      ) : (
                        <button
                          onClick={() => navigate(`/teams/${encodeURIComponent(item.nom)}`)}
                          className="flex items-center gap-3 hover:underline transition text-left"
                        >
                          <HexBadge name={item.nom} imageUrl={item.logoUrl ?? undefined} size={24} />
                          <span>{item.nom}</span>
                        </button>
                      ),
                  },
                  { key: "points", label: "Pts" },
                  { key: "victoires", label: "V" },
                  { key: "nuls", label: "N" },
                  { key: "defaites", label: "D" },
                  { key: "diff", label: "Diff." },
                ]}
              />
            )}
          </div>
        </Card>
      )}

      {hasClassement && (
      <Card data-testid="classement-section">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <img src={competitionIcon} alt={data.competitionType ?? "5v5"} className="h-6 w-6 rounded-md bg-slate-800 object-cover" />
            <span>Classement</span>
          </div>
          <div className="text-sm text-slate-300">
            {isJ3FiveV5
              ? (() => {
                  const label = formatSquareLabel(currentJ3Square);
                  const partner = currentJ3Square ? getNamingPartnerForCode(currentJ3Square.dbCode, namingPartners) : null;
                  return <PouleLabel label={label} partner={partner} />;
                })()
              : classement?.pouleName
                ? (() => {
                    const label = data?.pouleCode
                      ? buildNamingTitle(data.pouleCode, classement.pouleName, namingPartners)
                      : classement.pouleName;
                    const partner = data?.pouleCode ? getNamingPartnerForCode(data.pouleCode, namingPartners) : null;
                    return <PouleLabel label={label} partner={partner} />;
                  })()
                : ""}
          </div>

          {isJ3FiveV5 && isJ3SquaresLoading && (
            <div className="flex items-center gap-2 text-slate-300 text-sm">
              <Spinner />
              <span>Chargement du classement du carré...</span>
            </div>
          )}

          {!isJ3FiveV5 && isClassementLoading && (
            <div className="flex items-center gap-2 text-slate-300 text-sm">
              <Spinner />
              <span>Chargement du classement...</span>
            </div>
          )}

          {isJ3FiveV5 && isJ3SquaresError && (
            <div className="text-red-400 text-sm">
              Classement du carré indisponible.
            </div>
          )}

          {isJ3FiveV5 && !isJ3SquaresLoading && !isJ3SquaresError && !currentJ3Square && (
            <div className="text-red-400 text-sm">
              Carré J3 introuvable pour ce match.
            </div>
          )}

          {!isJ3FiveV5 && isClassementError && (
            <div className="text-red-400 text-sm">
              Classement indisponible.
            </div>
          )}

          {isJ3FiveV5 && j3ClassementRows.length > 0 && (
            <DataTable
              items={j3ClassementRows}
              columns={[
                { key: "rank", label: "Pos" },
                { key: "place", label: "Place" },
                {
                  key: "teamName",
                  label: "Équipe",
                  render: (_value, item) =>
                    item.isPlaceholder ? (
                      <span className="flex items-center gap-2 text-slate-400">
                        <HexBadge name={item.teamName} size={24} placeholder />
                        {item.teamName}
                      </span>
                    ) : (
                      <button
                        onClick={() => navigate(`/teams/${encodeURIComponent(item.teamId)}`)}
                        className="flex items-center gap-3 hover:underline transition text-left"
                      >
                        <HexBadge name={item.teamName} imageUrl={item.teamLogoUrl ?? undefined} size={24} />
                        <span>{item.teamName}</span>
                      </button>
                    ),
                },
              ]}
            />
          )}

          {!isJ3FiveV5 && classement && (
            <DataTable
              items={classement.equipes}
              columns={[
                { key: "rang", label: "Pos" },
                {
                  key: "name",
                  label: "Équipe",
                  render: (_value, item) => {
                    const target = (item as { id?: string }).id ?? item.name;
                    const nameShort =
                      (item as { nameShort?: string }).nameShort ||
                      (item as { shortName?: string }).shortName ||
                      item.name;
                    return (
                      <button
                        onClick={() => navigate(`/teams/${encodeURIComponent(target)}`)}
                        className="flex items-center gap-3 hover:underline transition text-left"
                      >
                        <HexBadge name={item.name} imageUrl={(item.logoUrl as string | undefined) ?? undefined} size={24} />
                        <span>{nameShort}</span>
                      </button>
                    );
                  },
                },
                { key: "points", label: "Pts" },
                { key: "victoires", label: "V" },
                { key: "nuls", label: "N" },
                { key: "defaites", label: "D" },
                { key: "diff", label: "Diff." },
              ]}
            />
          )}
        </div>
      </Card>
      )}

      {relatedMatches.length > 0 && (
        <Card data-testid="poule-slider">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <img src={competitionIcon} alt={data.competitionType ?? "5v5"} className="h-6 w-6 rounded-md bg-slate-800 object-cover" />
                <span>
                  {isJ3FiveV5
                    ? (() => {
                        const label = `Matchs du carré ${formatSquareLabel(currentJ3Square)}`;
                        const partner = currentJ3Square ? getNamingPartnerForCode(currentJ3Square.dbCode, namingPartners) : null;
                        return <PouleLabel label={label} partner={partner} />;
                      })()
                    : (() => {
                        const base = nomGroupeGraphe || relatedMatches[0]?.pouleName || relatedMatches[0]?.pouleCode || "";
                        const code = relatedMatches[0]?.pouleCode;
                        const enriched = code ? buildNamingTitle(code, base, namingPartners) : base;
                        const partner = code ? getNamingPartnerForCode(code, namingPartners) : null;
                        return <PouleLabel label={`Matchs de la ${enriched}`} partner={partner} />;
                      })()}
                </span>
              </div>
              <div className="text-xs text-slate-500">Glissez horizontalement</div>
            </div>

            <HorizontalMatchSlider
              matches={relatedMatches}
              currentMatchId={data.id}
              onSelect={(targetId) => navigate(`/matches/${targetId}`)}
              withDiagonalBg
            />
          </div>
        </Card>
      )}
    </div>
  );
}
