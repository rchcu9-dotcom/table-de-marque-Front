import PastilleAttente from "../components/ds/PastilleAttente";
import { estLibellePlaceholder, libellePlaceholder } from "../utils/libelles";
import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import HexBadge from "../components/ds/HexBadge";
import Card from "../components/ds/Card";
import Spinner from "../components/ds/Spinner";
import { useMatches } from "../hooks/useMatches";
import { useTeams } from "../hooks/useTeams";
import { useCreneauxActivitePublics } from "../hooks/useCreneauxActivitePublics";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import type { ElementPlanning } from "../utils/planningItems";
import type { Match } from "../api/match";
import type { StructureTournoi } from "../api/tournoi";
import { fetchClassementByPoule, type ClassementEntry } from "../api/classement";
import { usePlayersByEquipe } from "../hooks/usePlayers";
import { useJ3FinalSquares } from "../hooks/useClassement";
import icon5v5 from "../assets/icons/nav/fivev5.png";
import icon3v3 from "../assets/icons/nav/threev3.png";
import iconChallenge from "../assets/icons/nav/challenge.png";
import iconVitesse from "../assets/icons/nav/vitesse.png";
import iconTir from "../assets/icons/nav/tir.png";
import iconAgilite from "../assets/icons/nav/agilite.png";
import { useChallengeByEquipe } from "../hooks/useChallengeByEquipe";
import { useClassementsGroupes } from "../hooks/useClassementsGroupes";
import { useMaintenant } from "../hooks/useMaintenant";
import { estModeGraphe } from "../utils/tableau5v5";
import {
  aDesResultatsChallenge,
  filProchains,
  groupesDeLEquipe,
  meilleursChallenge,
} from "../utils/ficheEquipe";
import CarteGroupeEquipe from "../components/equipe/CarteGroupeEquipe";
import LigneActiviteEquipe from "../components/equipe/LigneActiviteEquipe";
import Breadcrumbs from "../components/navigation/Breadcrumbs";
import { usePartenaires } from "../hooks/usePartenaires";
import SponsorFooter from "../components/sponsors/SponsorFooter";
import NamingBadge from "../components/sponsors/NamingBadge";
import { getNamingPartnerForCode } from "../utils/namingPartners";
import { formatTournamentDayKey, tournamentDateKey } from "../utils/tournamentDate";
import { resolveTeamLabel } from "../utils/amicalTeams";
import { grouperParJour, heureCreneau } from "../utils/formatCreneau";
import IntercalaireJour from "../components/dates/IntercalaireJour";

type RankedPlayer = {
  name: string;
  numero?: number | null;
  poste?: string | null;
  resultLabel: string;
  icon?: string;
};

type TeamClassementRow = ClassementEntry & {
  isPlaceholder?: boolean;
  placeholderLabel?: string;
};

const ICONS = {
  // Icônes d'atelier du bundle (spec ux-etats-vides-et-microcopie, R5).
  vitesse: iconVitesse,
  tir: iconTir,
  glisse: iconAgilite,
  classe: "https://drive.google.com/thumbnail?id=1S3WIVUjU9DA0-4eHOg2tEIjBtAmcK9Dr&sz=w64",
};

function displayName(p: { prenom?: string; nom?: string; name?: string; id?: string }) {
  return `${p.prenom ?? ""} ${p.nom ?? ""}`.trim() || p.name || p.id || "Joueur";
}

function normalizeTeamName(team?: string) {
  return (team ?? "").trim().toLowerCase();
}

function formatDay(date: string) {
  return formatTournamentDayKey(date, { weekday: "long", day: "numeric", month: "short" });
}

function getCompetitionIcon(competitionType?: string | null) {
  const competition = (competitionType ?? "5v5").trim().toLowerCase();
  if (competition === "3v3") return { src: icon3v3, label: "3v3" };
  if (competition === "challenge") return { src: iconChallenge, label: "Challenge" };
  return { src: icon5v5, label: "5v5" };
}

function CompetitionBadge({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-950/85 overflow-hidden">
      <img src={src} alt={alt} className="h-full w-full object-cover opacity-85" />
    </div>
  );
}

function computeForm(matches: Match[], team: string) {
  const finished = matches.filter((m) => m.status === "finished" && m.scoreA !== null && m.scoreB !== null);
  const ordered = [...finished].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  let wins = 0;
  let losses = 0;
  let draws = 0;
  ordered.forEach((m) => {
    const isTeamA = normalizeTeamName(m.teamA) === normalizeTeamName(team);
    const scoreFor = isTeamA ? m.scoreA! : m.scoreB!;
    const scoreAgainst = isTeamA ? m.scoreB! : m.scoreA!;
    if (scoreFor > scoreAgainst) wins += 1;
    else if (scoreFor < scoreAgainst) losses += 1;
    else draws += 1;
  });
  return { wins, losses, draws };
}

function groupByDay(matches: Match[]) {
  return matches.reduce<Record<string, Match[]>>((acc, m) => {
    const day = tournamentDateKey(m.date);
    acc[day] = acc[day] ? [...acc[day], m] : [m];
    return acc;
  }, {});
}

function dayKeyFromDate(date: string) {
  return tournamentDateKey(date);
}

function hasStartedDay(matches: Match[]) {
  return matches.some((m) => m.status === "ongoing" || m.status === "finished");
}

function compactPoolLabel(pouleName: string): string {
  if (/Or\s+[EF]/i.test(pouleName)) return "Or";
  if (/Argent\s+[GH]/i.test(pouleName)) return "Argent";
  return pouleName; // "Poule A", "Carré Or A", "Carré Argent C" — déjà lisibles
}

function isFinishedDay(matches: Match[]) {
  return matches.length > 0 && matches.every((m) => m.status === "finished");
}

function formatJ3SquareLabel(square?: { dbCode?: string | null; label?: string | null } | null) {
  if (!square?.dbCode && !square?.label) return "";
  if (!square?.dbCode) return square?.label ?? "";
  if (!square?.label) return square.dbCode;
  return `${square.dbCode} - ${square.label}`;
}

function pickTeamLogo(matches: Match[], focusTeam: string, fallback?: string | null) {
  const needle = normalizeTeamName(focusTeam);
  for (const m of matches) {
    if (normalizeTeamName(m.teamA) === needle && m.teamALogo) return m.teamALogo;
    if (normalizeTeamName(m.teamB) === needle && m.teamBLogo) return m.teamBLogo;
  }
  return fallback ?? undefined;
}

export default function TeamPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const teamName = decodeURIComponent(id ?? "").trim();
  const { data: matches, isLoading, isError } = useMatches();
  const { data: allTeams } = useTeams();
  // Carte « Activités » (spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas-, §2.6) :
  // créneaux publics de l'équipe, à la place des colonnes legacy repasSamedi/Dimanche/Lundi.
  const { data: structure } = useStructureTournoi();
  const { data: creneauxPublics } = useCreneauxActivitePublics();
  const activitesEquipe = React.useMemo(() => {
    const needle = normalizeTeamName(teamName);
    return (creneauxPublics ?? []).filter((c) => normalizeTeamName(c.equipeNom) === needle);
  }, [creneauxPublics, teamName]);
  const { data: partenairesData } = usePartenaires();
  const namingPartners = React.useMemo(
    () => (partenairesData ?? []).filter((p) => p.type === "naming"),
    [partenairesData],
  );
  const maintenant = useMaintenant();
  // D1 (spec ux-fiche-equipe-selon-formule) : graphe de phases → cartes par groupe ;
  // sinon (édition 2026) repli sur les cartes « Jour n » et leurs requêtes legacy.
  const modeGraphe = estModeGraphe(structure, matches);
  const { data: classementsGroupes, isLoading: classementsGroupesEnChargement } = useClassementsGroupes({
    enabled: modeGraphe,
  });

  const filtered = React.useMemo(() => {
    if (!matches) return [];
    const needle = normalizeTeamName(teamName);
    return matches.filter((m) => normalizeTeamName(m.teamA) === needle || normalizeTeamName(m.teamB) === needle);
  }, [matches, teamName]);

  const sample =
    filtered.find((m) => (m.competitionType ?? "5v5") === "5v5") ?? filtered[0];

  const heroLogo = React.useMemo(
    () => pickTeamLogo(filtered, teamName, sample?.teamALogo ?? sample?.teamBLogo),
    [filtered, sample, teamName],
  );

  const form = computeForm(filtered, teamName);

  const equipeKey = React.useMemo(() => {
    const list = Array.isArray(allTeams) ? allTeams : [];
    const needle = normalizeTeamName(teamName);
    const found = list.find(
      (t) => normalizeTeamName(t.name) === needle || normalizeTeamName(t.id) === needle,
    );
    return found?.id ?? teamName;
  }, [allTeams, teamName]);
  const players = usePlayersByEquipe(equipeKey || undefined);
  const { data: challengeData } = useChallengeByEquipe(equipeKey || undefined);
  const j3FinalSquares = useJ3FinalSquares({ enabled: !modeGraphe });
  const playerList = React.useMemo(() => {
    const data = players.data;
    return Array.isArray(data) ? data : [];
  }, [players.data]);
  // D5 / R1 : uniquement les résultats réels de l'équipe, jamais de valeur calculée.
  const challenge = React.useMemo(
    () => meilleursChallenge(challengeData?.jour1 ?? [], playerList),
    [challengeData, playerList],
  );
  const all5v5 = React.useMemo(
    () => (matches ?? []).filter((m) => (m.competitionType ?? "5v5") === "5v5"),
    [matches],
  );
  // D2 / R2-R3 : une carte par groupe de la formule où figure l'équipe.
  const groupesEquipe = React.useMemo(
    () =>
      modeGraphe && structure
        ? groupesDeLEquipe(structure, all5v5, classementsGroupes ?? [], teamName, namingPartners)
        : [],
    [modeGraphe, structure, all5v5, classementsGroupes, teamName, namingPartners],
  );
  const groupedGlobal5v5 = React.useMemo(() => {
    const groups = groupByDay(all5v5);
    return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  }, [all5v5]);
  const globalDayKeys = groupedGlobal5v5.map(([day]) => day);
  const jour1Global = globalDayKeys[0];
  const jour2Global = globalDayKeys[1];
  const jour3Global = globalDayKeys[2];
  const j1MatchesGlobal = React.useMemo(
    () => all5v5.filter((m) => dayKeyFromDate(m.date) === jour1Global),
    [all5v5, jour1Global],
  );
  const j2MatchesGlobal = React.useMemo(
    () => all5v5.filter((m) => dayKeyFromDate(m.date) === jour2Global),
    [all5v5, jour2Global],
  );
  const j3MatchesGlobal = React.useMemo(
    () => all5v5.filter((m) => dayKeyFromDate(m.date) === jour3Global),
    [all5v5, jour3Global],
  );
  const j1FinishedGlobal = isFinishedDay(j1MatchesGlobal);
  const j2FinishedGlobal = isFinishedDay(j2MatchesGlobal);
  const j3StartedGlobal = hasStartedDay(j3MatchesGlobal);
  const filtered5v5 = React.useMemo(
    () => filtered.filter((m) => (m.competitionType ?? "5v5") === "5v5"),
    [filtered],
  );
  // R5 : cartes « Jour n » seulement sans graphe de phases.
  const showJ1 = !modeGraphe && !!jour1Global;
  const showJ2 = !modeGraphe && !!jour2Global && j1FinishedGlobal;
  const showJ3 = !modeGraphe && !!jour3Global && (j2FinishedGlobal || j3StartedGlobal);
  const j1MatchSample = filtered5v5.find((m) => dayKeyFromDate(m.date) === jour1Global);
  const j2MatchSample = filtered5v5.find((m) => dayKeyFromDate(m.date) === jour2Global);
  const pouleCodeJ1 = j1MatchSample?.pouleCode ?? j1MatchSample?.pouleName;
  const pouleCodeJ2 = j2MatchSample?.pouleCode ?? j2MatchSample?.pouleName;

  const j3TargetSquare = React.useMemo(() => {
    const squares = j3FinalSquares.data?.carres ?? [];
    if (squares.length === 0) return null;

    const byTeam = squares.find((square) =>
      square.ranking.some((row) => normalizeTeamName(row.team?.name) === normalizeTeamName(teamName)),
    );
    const fallbackCode =
      filtered5v5.find((m) => dayKeyFromDate(m.date) === jour3Global)?.pouleCode ??
      filtered5v5.find((m) => dayKeyFromDate(m.date) === jour3Global)?.pouleName;
    const byCode = fallbackCode ? squares.find((square) => square.dbCode === fallbackCode) : undefined;
    return byTeam ?? byCode ?? squares.find((square) => square.ranking.length > 0) ?? squares[0] ?? null;
  }, [filtered5v5, j3FinalSquares.data?.carres, jour3Global, teamName]);
  
  const j3Classement: TeamClassementRow[] = React.useMemo(() => {
    if (!j3TargetSquare) return [];
    return [...j3TargetSquare.ranking]
      .sort((a, b) => a.place - b.place)
      .map((row) => {
        const hasTeam = !!row.team?.name;
        return {
          id: row.team?.id ?? `j3-${j3TargetSquare.dbCode}-${row.place}`,
          name: row.team?.name ?? "",
          logoUrl: row.team?.logoUrl ?? null,
          rang: row.place,
          joues: 0,
          victoires: 0,
          nuls: 0,
          defaites: 0,
          points: hasTeam ? 0 : Number.NaN,
          bp: 0,
          bc: 0,
          diff: 0,
          isPlaceholder: !hasTeam,
        };
      });
  }, [j3TargetSquare]);

  const classementJ1 = useQuery({
    queryKey: ["classement", "team", teamName, "J1", pouleCodeJ1],
    queryFn: () => fetchClassementByPoule(pouleCodeJ1!),
    enabled: !!pouleCodeJ1 && !modeGraphe,
    staleTime: 5 * 60_000,
  });
  const classementJ2 = useQuery({
    queryKey: ["classement", "team", teamName, "J2", pouleCodeJ2],
    queryFn: () => fetchClassementByPoule(pouleCodeJ2!),
    enabled: !!pouleCodeJ2 && showJ2,
    staleTime: 5 * 60_000,
  });
  // D4 / R4 : fil unique des matchs à venir et des activités non terminées.
  const prochains = React.useMemo(
    () => filProchains(structure, filtered, activitesEquipe, maintenant),
    [structure, filtered, activitesEquipe, maintenant],
  );
  const handleMatchSelect = React.useCallback(
    (id: string) => {
      const match = filtered.find((m) => m.id === id);
      if (!match) {
        navigate(`/matches/${id}`);
        return;
      }
      const isChallenge = (match.competitionType ?? "").toLowerCase() === "challenge";
      if (isChallenge) {
        navigate(`/challenge`);
        return;
      }
      navigate(`/matches/${id}`);
    },
    [filtered, navigate],
  );

  if (!teamName) {
    return (
      <div className="p-6 text-slate-100">
        <p>Équipe introuvable.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <Spinner />
      </div>
    );
  }

  if (isError || filtered.length === 0) {
    return (
      <div className="p-6 text-slate-100 space-y-4">
        <p>Impossible de charger les données pour {teamName}.</p>
        <button
          className="text-sky-400 underline"
          onClick={() => navigate(-1)}
          type="button"
        >
          Retour
        </button>
      </div>
    );
  }

  const rankingJ1 = classementJ1.data?.equipes ?? [];
  const rankingJ2 = classementJ2.data?.equipes ?? [];
  const teamsList = Array.isArray(allTeams) ? allTeams : [];
  const logoFor = (name: string) =>
    teamsList.find((t) => normalizeTeamName(t.name) === normalizeTeamName(name))?.logoUrl;
  const currentTeam = teamsList.find(
    (t) => normalizeTeamName(t.name) === normalizeTeamName(teamName) ||
           normalizeTeamName(t.id) === normalizeTeamName(teamName),
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(14,165,233,0.18),transparent_50%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,_rgba(236,72,153,0.14),transparent_45%)]" />
        <div className="relative px-6 pb-8 pt-6 md:px-10 max-w-6xl mx-auto">
          <Breadcrumbs
            items={[
              { label: "Accueil", path: "/" },
              { label: teamName },
            ]}
          />
          {currentTeam?.photoUrl && (
            <div className="relative mb-4 overflow-hidden rounded-xl">
              <img
                src={currentTeam.photoUrl}
                alt={`Photo ${teamName}`}
                className="h-48 w-full object-cover"
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
              />
            </div>
          )}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <HexBadge name={teamName} size={68} imageUrl={heroLogo} />
              <div>
                <p className="text-sm uppercase tracking-[0.08em] text-slate-400">Équipe</p>
                <h1 className="text-3xl md:text-4xl font-bold text-slate-50">
                  <span className="font-extrabold text-slate-50">{teamName}</span>
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-300" />
          </div>

          {currentTeam?.teaser?.trim() && (
            <div className="mt-4 w-full rounded-xl border border-slate-700/60 bg-white/5 backdrop-blur px-5 py-4">
              <p className="whitespace-pre-line text-sm text-slate-200 leading-relaxed">
                {currentTeam.teaser.trim()}
              </p>
            </div>
          )}

          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card className="bg-white/5 border-slate-800 backdrop-blur">
              <p className="text-xs text-slate-400">Forme</p>
              <p className="text-lg font-semibold text-slate-50">
                {form.wins}G / {form.draws}N / {form.losses}P
              </p>
              <p className="text-xs text-slate-500">Basés sur tous les matchs terminés</p>
            </Card>
            <Card className="bg-white/5 border-slate-800 backdrop-blur">
              <p className="text-xs text-slate-400">Prochains matchs et activités</p>
              <div className="flex flex-col gap-2 mt-2" data-testid="team-prochains">
                {prochains.length > 0 ? (
                  <ListeParJour<ElementPlanning>
                    items={prochains}
                    dateDe={(e) => e.debut}
                    structure={structure}
                    renderItem={(e) =>
                      e.kind === "match" ? (
                        <InlineMatchCard
                          key={e.id}
                          match={e.match}
                          focusTeam={teamName}
                          onSelect={handleMatchSelect}
                        />
                      ) : (
                        <LigneActiviteEquipe key={e.id} creneau={e.creneau} />
                      )
                    }
                  />
                ) : (
                  <span className="text-slate-500 text-sm">Aucun match ni activité à venir</span>
                )}
              </div>
            </Card>
            <Card className="bg-white/5 border-slate-800 backdrop-blur">
              <p className="text-xs text-slate-400">Derniers matchs et activités</p>
              <div className="flex flex-col gap-2 mt-2" data-testid="team-derniers">
                {getRecent(filtered).length > 0 ? (
                  <ListeParJour<Match>
                    items={getRecent(filtered)}
                    dateDe={(m) => m.date}
                    structure={structure}
                    renderItem={(m) => (
                      <InlineMatchCard
                        key={m.id}
                        match={m}
                        focusTeam={teamName}
                        onSelect={handleMatchSelect}
                        compactChallenge
                      />
                    )}
                  />
                ) : (
                  <span className="text-slate-500 text-sm">Pas de match joué</span>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>

      <div className="px-6 md:px-10 pb-12 space-y-10 max-w-6xl mx-auto">
        {(!modeGraphe || groupesEquipe.length > 0) && (
        <section className="space-y-4 flex flex-col">
          <h3 className="text-lg font-semibold text-slate-50">Classements</h3>

          {/* D2 / R2-R3 (spec ux-fiche-equipe-selon-formule) : une carte par groupe de la formule. */}
          {groupesEquipe.map((item) => (
            <CarteGroupeEquipe
              key={item.groupe.id}
              item={item}
              equipe={teamName}
              classementEnChargement={classementsGroupesEnChargement}
              namingPartner={item.groupe.code ? getNamingPartnerForCode(item.groupe.code, namingPartners) : null}
              renderMatch={(m) => (
                <InlineMatchCard key={m.id} match={m} focusTeam={teamName} onSelect={handleMatchSelect} />
              )}
            />
          ))}

          {showJ1 && (
            <Card className="order-3 bg-white/5 border-slate-800 backdrop-blur space-y-3" data-testid="team-classement-j1">
              <div className="text-sm font-semibold text-slate-100">
                Jour 1 - {jour1Global ? formatDay(jour1Global) : "-"}
                {j1MatchSample?.pouleName && (
                  <span className="ml-2 text-xs font-normal text-slate-400">{compactPoolLabel(j1MatchSample.pouleName)}</span>
                )}
              </div>
              {pouleCodeJ1 && getNamingPartnerForCode(pouleCodeJ1, namingPartners) && (
                <NamingBadge partner={getNamingPartnerForCode(pouleCodeJ1, namingPartners)!} />
              )}
              <DayClassement
                title="Classement 5v5"
                icon={icon5v5}
                classement={rankingJ1}
                focusTeam={teamName}
                logoFor={logoFor}
                navigate={navigate}
                showStats
              />
            </Card>
          )}

          {showJ2 && (
            <Card className="order-2 bg-white/5 border-slate-800 backdrop-blur space-y-3" data-testid="team-classement-j2">
              <div className="text-sm font-semibold text-slate-100">
                Jour 2 - {jour2Global ? formatDay(jour2Global) : "-"}
                {j2MatchSample?.pouleName && (
                  <span className="ml-2 text-xs font-normal text-slate-400">{compactPoolLabel(j2MatchSample.pouleName)}</span>
                )}
              </div>
              {pouleCodeJ2 && getNamingPartnerForCode(pouleCodeJ2, namingPartners) && (
                <NamingBadge partner={getNamingPartnerForCode(pouleCodeJ2, namingPartners)!} />
              )}
              <DayClassement
                title="Classement 5v5"
                icon={icon5v5}
                classement={rankingJ2}
                focusTeam={teamName}
                logoFor={logoFor}
                navigate={navigate}
                showStats
              />
            </Card>
          )}

          {showJ3 && (
            <Card className="order-1 bg-white/5 border-slate-800 backdrop-blur space-y-3" data-testid="team-classement-j3">
              <div className="text-sm font-semibold text-slate-100">
                Jour 3 - {jour3Global ? formatDay(jour3Global) : "-"}
                {j3TargetSquare && (
                  <span className="ml-2 text-xs font-normal text-slate-400">
                    {formatJ3SquareLabel(j3TargetSquare)}
                  </span>
                )}
              </div>
              {j3TargetSquare && getNamingPartnerForCode(j3TargetSquare.dbCode, namingPartners) && (
                <NamingBadge partner={getNamingPartnerForCode(j3TargetSquare.dbCode, namingPartners)!} />
              )}
              <DayClassement
                title="Classement Final 5v5"
                icon={icon5v5}
                classement={j3Classement}
                focusTeam={teamName}
                logoFor={logoFor}
                navigate={navigate}
                showPoints={false}
              />
            </Card>
          )}
        </section>
        )}

        {/* D5 / R1 : résultats réels du challenge, section rendue seulement s'il y en a. */}
        {aDesResultatsChallenge(challenge) && (
          <section className="space-y-3" data-testid="team-challenge">
            <h3 className="text-lg font-semibold text-slate-50">Challenge</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <HighlightBlock title="Joueur - Vitesse (2 meilleurs)" icon={ICONS.vitesse} players={challenge.vitesse} />
              <HighlightBlock title="Joueur - Adresse au tir (2 meilleurs)" icon={ICONS.tir} players={challenge.tir} />
              <HighlightBlock title="Joueur - Agilité (2 meilleurs)" icon={ICONS.glisse} players={challenge.agilite} />
              <HighlightBlock title="Gardien - Gammes chronométrées" players={challenge.gardienAtelier} />
              <HighlightBlock title="Gardien - Challenge Vitesse" players={challenge.gardienVitesse} />
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-slate-50">Effectif</h3>
          <PlayersGrid players={playerList} loading={players.isLoading} />
        </section>
        <SponsorFooter partenaires={partenairesData ?? []} />
      </div>
    </div>
  );
}

function MiniLogo({ name, url }: { name: string; url?: string | null }) {
  const safeName = name ?? "";
  // R2 (spec ux-libelles-placeholders-groupes-statuts) : pas d'initiales pour une équipe à déterminer.
  if (estLibellePlaceholder(safeName)) return <PastilleAttente size={20} titre={libellePlaceholder(safeName)} />;
  if (url) {
    return <img src={url} alt={safeName} className="h-5 w-5 rounded-full object-cover flex-shrink-0" />;
  }
  return (
    <div className="h-5 w-5 rounded-full bg-slate-800 text-slate-200 flex items-center justify-center flex-shrink-0 font-semibold leading-none text-[7px]">
      {safeName.slice(0, 2).toUpperCase() || "?"}
    </div>
  );
}

function InlineMatchCard({
  match,
  focusTeam,
  onSelect,
  compactChallenge,
  horaire,
}: {
  match: Match;
  focusTeam: string;
  onSelect: (id: string) => void;
  compactChallenge?: boolean;
  /** Libellé horaire déjà formaté (spec ux-dates-heures-multi-jours D4), HH:mm Paris par défaut. */
  horaire?: string;
}) {
  const time = horaire ?? heureCreneau(match.date);
  const isChallenge = (match.competitionType ?? "").toLowerCase() === "challenge";
  const competitionIcon = getCompetitionIcon(match.competitionType);
  const isScored =
    (match.status === "finished" || match.status === "ongoing") &&
    match.scoreA !== null &&
    match.scoreB !== null;

  const winnerClass = (side: "A" | "B") => {
    if (match.status !== "finished" || match.scoreA === null || match.scoreB === null) return "text-slate-200";
    if (match.scoreA === match.scoreB) return "text-slate-200";
    const win = side === "A" ? match.scoreA > match.scoreB : match.scoreB > match.scoreA;
    return win ? "text-emerald-300" : "text-slate-300";
  };

  const focusHighlight = (team: string) => (normalizeTeamName(team) === normalizeTeamName(focusTeam) ? "font-semibold" : "");

  if (isChallenge && compactChallenge) {
    const subtitle =
      match.status === "finished"
        ? "Terminé"
        : match.status === "ongoing"
          ? "En cours" // carte Challenge (activité) : hors table des statuts de match (R5)
          : time;
    return (
      <div
        className={`relative overflow-hidden rounded-lg border bg-slate-900/80 px-3 py-1 shadow-inner shadow-slate-950 cursor-pointer transition duration-200 hover:-translate-y-0.5 hover:bg-slate-900/90 hover:shadow-lg active:scale-[0.99] ${
          match.status === "ongoing" ? "border-amber-400 ring-2 ring-amber-300/60 live-pulse-card" : "border-slate-800"
        }`}
        onClick={() => onSelect(match.id)}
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
      </div>
        <div className="relative grid grid-cols-[32px_minmax(0,1fr)] items-center gap-2">
          <CompetitionBadge src={competitionIcon.src} alt={`Logo ${competitionIcon.label}`} />
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <MiniLogo name={match.teamA} url={match.teamALogo} />
              <span className="text-[12px] font-semibold truncate">{resolveTeamLabel(match.teamA, match.date, match.jour)}</span>
            </div>
            <span className={`text-[12px] font-semibold ${match.status === "ongoing" ? "text-amber-200" : "text-slate-100"}`}>
              {subtitle}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-lg border bg-slate-900/80 px-3 py-1 shadow-inner shadow-slate-950 cursor-pointer transition ${
        match.status === "ongoing" ? "border-amber-400 live-pulse-card ring-2 ring-amber-300/60" : "border-slate-800"
      }`}
      onClick={() => onSelect(match.id)}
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
        <div className="absolute inset-y-0 left-1/3 right-1/3" />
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
      <div className="relative grid grid-cols-[32px_minmax(0,1fr)] items-center gap-2">
        <CompetitionBadge src={competitionIcon.src} alt={`Logo ${competitionIcon.label}`} />
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1 min-w-0 justify-start flex-1">
            <MiniLogo name={match.teamA} url={match.teamALogo} />
            <span
              className={`text-[12px] leading-tight font-normal truncate block whitespace-nowrap ${winnerClass("A")} ${focusHighlight(match.teamA)}`}
            >
              {resolveTeamLabel(match.teamA, match.date, match.jour)}
            </span>
          </div>
          <div className="flex-none w-20 text-center">
            {isScored ? (
              <span className="text-[12px] leading-tight font-semibold text-slate-100 whitespace-nowrap">
                <span className={winnerClass("A")}>{match.scoreA}</span>
                <span className="mx-1 text-slate-400">-</span>
                <span className={winnerClass("B")}>{match.scoreB}</span>
              </span>
            ) : (
              <span className="text-[12px] leading-tight font-semibold text-slate-100 whitespace-nowrap">{time}</span>
            )}
          </div>
          <div className="flex items-center gap-1 justify-end min-w-0 flex-1">
            <span
              className={`text-[12px] leading-tight font-normal truncate text-right block whitespace-nowrap ${winnerClass("B")} ${focusHighlight(match.teamB)}`}
            >
              {resolveTeamLabel(match.teamB, match.date, match.jour)}
            </span>
            <MiniLogo name={match.teamB} url={match.teamBLogo} />
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayersGrid({ players, loading }: { players?: Array<{ id?: string; name?: string; prenom?: string; nom?: string; poste?: string; numero?: number | null }>; loading: boolean }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Spinner />
      </div>
    );
  }
  if (!players || players.length === 0) {
    return <p className="text-slate-400 text-sm">Aucun joueur disponible.</p>;
  }
  return (
    <Card className="bg-white/5 border-slate-800 backdrop-blur">
      <div className="divide-y divide-slate-800">
        {players.map((p) => (
          <div key={p.id ?? p.name} className="flex items-center gap-3 py-2">
            <div className="h-9 w-9 rounded-full bg-slate-800 text-slate-100 flex items-center justify-center text-sm font-semibold">
              {p.numero ?? "?"}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-slate-100 font-semibold text-sm truncate block">{displayName(p)}</span>
              <span className="text-xs text-slate-400">{p.poste ?? "N/A"}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/**
 * R3 (spec ux-dates-heures-multi-jours) : liste chronologique avec un intercalaire
 * « Dimanche 30 mai » avant chaque jour dès qu'elle couvre au moins deux jours.
 */
function ListeParJour<T>({
  items,
  dateDe,
  structure,
  renderItem,
}: {
  items: T[];
  /** ISO de l'élément (match ou créneau d'activité, spec ux-fiche-equipe-selon-formule D4). */
  dateDe: (item: T) => string;
  structure: StructureTournoi | null | undefined;
  renderItem: (item: T) => React.ReactNode;
}) {
  const groupes = grouperParJour(items, dateDe, structure);
  if (groupes.length <= 1) return <>{items.map(renderItem)}</>;
  return (
    <>
      {groupes.map((g) => (
        <React.Fragment key={g.cle}>
          <IntercalaireJour libelle={g.libelle} />
          {g.items.map(renderItem)}
        </React.Fragment>
      ))}
    </>
  );
}

function getRecent(matches: Match[]) {
  return [...matches]
    .filter((m) => m.status === "ongoing" || m.status === "finished")
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10);
}

function DayClassement({
  title,
  icon,
  classement,
  focusTeam,
  logoFor,
  navigate,
  showStats,
  showPoints = true,
}: {
  title: string;
  icon?: string;
  classement: TeamClassementRow[];
  focusTeam: string;
  logoFor: (name: string) => string | undefined | null;
  navigate: (path: string) => void;
  showStats?: boolean;
  showPoints?: boolean;
}) {
  if (!classement || classement.length === 0) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {icon && <img src={icon} alt="" className="h-5 w-5 rounded-full object-cover bg-slate-800" />}
          <p className="text-sm font-semibold text-slate-100">{title}</p>
        </div>
        <p className="text-sm text-slate-400">Classement indisponible.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {icon && <img src={icon} alt="" className="h-5 w-5 rounded-full object-cover bg-slate-800" />}
        <p className="text-sm font-semibold text-slate-100">{title}</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/70">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-900/80 text-slate-400 text-xs uppercase tracking-wide">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">#</th>
              <th className="px-3 py-2 text-left font-semibold">Équipe</th>
              {showPoints && <th className="px-3 py-2 text-right font-semibold">Pts</th>}
              {showStats && <th className="px-3 py-2 text-right font-semibold">V</th>}
              {showStats && <th className="px-3 py-2 text-right font-semibold">N</th>}
              {showStats && <th className="px-3 py-2 text-right font-semibold">P</th>}
              {showStats && <th className="px-3 py-2 text-right font-semibold">Diff.</th>}
            </tr>
          </thead>
          <tbody>
            {classement.map((entry) => {
              const isPlaceholder = !!entry.isPlaceholder;
              const isFocus = normalizeTeamName(entry.name) === normalizeTeamName(focusTeam);
              return (
                <tr
                  key={`${entry.id}-${entry.rang}`}
                  className={`border-t border-slate-800 transition ${
                    isPlaceholder ? "" : "hover:bg-slate-800/60"
                  } ${isFocus ? "bg-emerald-500/10 border-emerald-400/50" : ""}`}
                  onClick={isPlaceholder ? undefined : () => navigate(`/teams/${encodeURIComponent(entry.name)}`)}
                  role={isPlaceholder ? undefined : "button"}
                  data-testid={isPlaceholder ? `team-j3-placeholder-${entry.rang}` : undefined}
                >
                  <td className="px-3 py-2 text-slate-200">{entry.rang ?? "-"}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      {!isPlaceholder && (
                        <HexBadge name={entry.name} size={28} imageUrl={logoFor(entry.name) ?? undefined} />
                      )}
                      <span className={`${isFocus ? "text-slate-50 font-semibold" : "text-slate-200"} truncate block`}>
                        {isPlaceholder ? "" : entry.name}
                      </span>
                    </div>
                  </td>
                  {showPoints && (
                    <td className="px-3 py-2 text-right text-slate-100">
                      {isPlaceholder || Number.isNaN(entry.points) ? "-" : entry.points ?? "-"}
                    </td>
                  )}
                  {showStats && <td className="px-3 py-2 text-right text-slate-100">{isPlaceholder ? "-" : (entry.victoires ?? "-")}</td>}
                  {showStats && <td className="px-3 py-2 text-right text-slate-100">{isPlaceholder ? "-" : (entry.nuls ?? "-")}</td>}
                  {showStats && <td className="px-3 py-2 text-right text-slate-100">{isPlaceholder ? "-" : (entry.defaites ?? "-")}</td>}
                  {showStats && <td className="px-3 py-2 text-right text-slate-100">{isPlaceholder ? "-" : (entry.diff ?? "-")}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}


function HighlightBlock({ title, icon, players }: { title: string; icon?: string; players: RankedPlayer[] }) {
  if (!players || players.length === 0) return null;
  return (
    <Card className="bg-white/5 border-slate-800 backdrop-blur space-y-2">
      <div className="flex items-center gap-2">
        {icon && <span className="h-6 w-6 rounded-full bg-cover bg-center" style={{ backgroundImage: `url(${icon})` }} />}
        <p className="text-sm font-semibold text-slate-100">{title}</p>
      </div>
      <div className="space-y-2">
        {players.map((p) => (
          <div key={p.name} className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-slate-800 text-slate-100 flex items-center justify-center text-xs font-semibold">
              {p.numero ?? "?"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-100 truncate">{p.name}</p>
              <p className="text-xs text-slate-400">{p.poste ?? ""}</p>
            </div>
            <div className="text-sm font-semibold text-emerald-200">{p.resultLabel}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}














