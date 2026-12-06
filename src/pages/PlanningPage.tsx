import React from "react";
import { useMatchesFiltered } from "../hooks/useMatches";
import type { Match } from "../api/match";
import HexBadge from "../components/ds/HexBadge";
import { useNavigate, Link } from "react-router-dom";
import planningIcon from "../assets/icons/nav/planning.png";
import { useSelectedTeam } from "../providers/SelectedTeamProvider";
import icon5v5 from "../assets/icons/nav/fivev5.png";
import icon3v3 from "../assets/icons/nav/threev3.png";
import { usePartenaires } from "../hooks/usePartenaires";
import type { Partenaire } from "../api/partenaire";
import { buildNamingTitle } from "../utils/namingPartners";
import { resolveTeamLabel } from "../utils/amicalTeams";
import { useJ3FinalSquares } from "../hooks/useClassement";
import { preparerRecherche } from "../utils/recherche";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useCreneauxActivitePublics } from "../hooks/useCreneauxActivitePublics";
import {
  badgesActifsParDefaut,
  badgesType,
  couleurActivite,
  type CleBadge,
} from "../utils/structureTournoi";
import { filtrerPlanning, fusionnerPlanning } from "../utils/planningItems";
import CarteActivite from "../components/planning/CarteActivite";

function normalize(value?: string | null) {
  return (value ?? "").trim().toLowerCase();
}

const compIcon: Record<string, string> = {
  "5v5": icon5v5,
  "3v3": icon3v3,
};

/** Tant que la structure n'est pas chargée : seulement les matchs. */
const BADGES_MATCHS: ReadonlySet<CleBadge> = new Set<CleBadge>([
  "match:5v5",
  "match:3v3",
]);

export default function PlanningPage() {
  const { selectedTeam } = useSelectedTeam();
  const { data: partenairesData } = usePartenaires();
  const namingPartners = (partenairesData ?? []).filter(
    (p) => p.type === "naming",
  );
  const { data: matches } = useMatchesFiltered({ teamId: selectedTeam?.id });
  const { data: structure } = useStructureTournoi();
  const { data: creneaux } = useCreneauxActivitePublics();
  const { data: j3Squares } = useJ3FinalSquares();
  const carreForMatch = React.useMemo(() => {
    const map = new Map<string, { dbCode: string; label: string }>();
    if (!j3Squares) return map;
    for (const carre of j3Squares.carres) {
      for (const match of carre.matches) {
        map.set(match.id, { dbCode: carre.dbCode, label: carre.label });
      }
    }
    return map;
  }, [j3Squares]);
  const navigate = useNavigate();
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  // D11 : badges et jours générés depuis la structure du tournoi.
  const badges = React.useMemo(
    () => (structure ? badgesType(structure) : []),
    [structure],
  );
  const [badgeFilter, setBadgeFilter] = React.useState<Set<CleBadge> | null>(
    null,
  );
  const [dayFilter, setDayFilter] = React.useState<Set<string>>(new Set());
  const [search, setSearch] = React.useState<string>("");
  const filterRef = React.useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = React.useState<{
    topOffset: number;
    paddingTop: number;
  }>({ topOffset: 64, paddingTop: 320 });

  // Défaut recalculé une seule fois par (édition, équipe suivie) ; les clics sont ensuite conservés.
  const defautPourRef = React.useRef<string | null>(null);
  const selectedTeamId = selectedTeam?.id ?? null;
  React.useEffect(() => {
    if (!structure) return;
    const cle = `${structure.editionId}|${selectedTeamId ?? ""}`;
    if (defautPourRef.current === cle) return;
    defautPourRef.current = cle;
    setBadgeFilter(badgesActifsParDefaut(structure, selectedTeamId != null));
  }, [structure, selectedTeamId]);
  const badgesActifs: ReadonlySet<CleBadge> = badgeFilter ?? BADGES_MATCHS;

  const dayOptions = React.useMemo(
    () =>
      (structure?.jours ?? []).map((j) => ({
        value: j.code,
        label: j.libelle,
      })),
    [structure],
  );

  React.useEffect(() => {
    if (dayOptions.length && dayFilter.size === 0) {
      setDayFilter(new Set(dayOptions.map((d) => d.value)));
    }
  }, [dayOptions, dayFilter.size]);

  const elements = React.useMemo(
    () => fusionnerPlanning(structure, matches ?? [], creneaux ?? []),
    [structure, matches, creneaux],
  );

  const filtered = React.useMemo(() => {
    const needle = selectedTeamId ? normalize(selectedTeamId) : null;
    return filtrerPlanning(elements, {
      badges: badgesActifs,
      jours: dayFilter,
      estEquipeSuivie: needle ? (nom) => normalize(nom) === needle : null,
      correspond: preparerRecherche(search),
    });
  }, [elements, badgesActifs, dayFilter, selectedTeamId, search]);

  const filteredMatches = React.useMemo(
    () => filtered.flatMap((e) => (e.kind === "match" ? [e.match] : [])),
    [filtered],
  );

  const sponsors = React.useMemo(
    () => (partenairesData ?? []).filter((p) => p.logoUrl || p.nom),
    [partenairesData],
  );
  const threeV3SponsorIndex = React.useMemo(() => {
    const map = new Map<string, number>();
    let count = 0;
    for (const m of filteredMatches) {
      if (m.competitionType === "3v3") map.set(m.id, count++);
    }
    return map;
  }, [filteredMatches]);

  const buildCardClasses = (status: Match["status"]) => {
    if (status === "ongoing") {
      return "border-yellow-400 bg-yellow-500/10 animate-pulse";
    }
    return "border-slate-800 bg-slate-950/70";
  };

  const computeWinner = (m: Match) => {
    if (m.status !== "finished") return null;
    if (m.scoreA == null || m.scoreB == null) return null;
    if (m.scoreA === m.scoreB) return null;
    return m.scoreA > m.scoreB ? m.teamA : m.teamB;
  };

  React.useEffect(() => {
    if (!filteredMatches.length) return;
    const ongoing = filteredMatches.find(
      (m) => m.competitionType === "5v5" && m.status === "ongoing",
    );
    const targetId =
      ongoing?.id ??
      filteredMatches.find((m) => m.status === "ongoing")?.id ??
      filteredMatches.find((m) => m.status === "planned")?.id;
    if (targetId && itemRefs.current[`match-${targetId}`]) {
      itemRefs.current[`match-${targetId}`]?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    }
  }, [filteredMatches]);

  React.useLayoutEffect(() => {
    const updateLayout = () => {
      const header = document.querySelector("header");
      const headerHeight = header ? header.getBoundingClientRect().height : 64;
      const filterHeight = filterRef.current
        ? filterRef.current.getBoundingClientRect().height
        : 220;
      const gap = 8;
      const topOffset = headerHeight + gap;
      const paddingTop = topOffset + filterHeight + gap;
      setLayout({ topOffset, paddingTop });
    };
    updateLayout();
    window.addEventListener("resize", updateLayout);
    return () => window.removeEventListener("resize", updateLayout);
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden">
      <div
        className="absolute left-0 right-0 px-4"
        style={{ top: `${layout.topOffset}px` }}
      >
        <div
          className="max-w-6xl mx-auto rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md shadow-slate-950"
          ref={filterRef}
        >
          <div className="flex items-center gap-3 mb-3">
            <div className="h-12 w-12 rounded-full overflow-hidden bg-slate-800/80 flex-shrink-0">
              <img
                src={planningIcon}
                alt="Planning"
                className="h-full w-full object-cover scale-150"
                loading="lazy"
              />
            </div>
            <h1 className="text-xl font-semibold text-white">Planning</h1>
            <div className="ml-auto flex items-center gap-2">
              <Link
                to="/planning/calendaire"
                className="text-xs text-emerald-300 border border-emerald-500/30 bg-emerald-500/10 rounded-full px-3 py-1 hover:bg-emerald-500/20"
              >
                Vue calendaire
              </Link>
            </div>
          </div>
          {selectedTeam && (
            <div className="flex items-center gap-2 text-xs text-emerald-200 mb-2 pr-1">
              <span>Équipe suivie : {selectedTeam.name}</span>
              {selectedTeam.logoUrl && (
                <img
                  src={selectedTeam.logoUrl}
                  alt={selectedTeam.name}
                  className="h-6 w-6 rounded-full object-cover border border-emerald-300/60 bg-slate-900"
                />
              )}
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-400">Recherche</label>
              <input
                className="rounded-md border border-slate-700 bg-slate-950 text-slate-100 px-2 py-1 text-sm"
                type="text"
                placeholder="Equipe, poule, activité..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap gap-2">
                {badges.map((badge) => {
                  const active = badgesActifs.has(badge.cle);
                  return (
                    <button
                      key={badge.cle}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const next = new Set(badgesActifs);
                        if (next.has(badge.cle)) {
                          next.delete(badge.cle);
                        } else {
                          next.add(badge.cle);
                        }
                        setBadgeFilter(next);
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        active
                          ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60"
                          : "bg-slate-800 text-slate-200 border-slate-600"
                      }`}
                    >
                      {badge.libelle}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap gap-2">
                {dayOptions.map((d) => {
                  const active = dayFilter.has(d.value) || dayFilter.size === 0;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => {
                        const next = new Set(dayFilter);
                        if (next.has(d.value)) {
                          next.delete(d.value);
                        } else {
                          next.add(d.value);
                        }
                        setDayFilter(next);
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        active
                          ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60"
                          : "bg-slate-800 text-slate-200 border-slate-600"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        className="absolute inset-x-4 bottom-4"
        style={{
          top: `${layout.paddingTop}px`,
          height: `calc(100vh - ${layout.paddingTop}px - 24px)`,
        }}
      >
        <div
          className="max-w-6xl mx-auto h-full rounded-xl border border-slate-800 bg-slate-900/60 p-4 overflow-y-auto pb-24 md:pb-6"
          ref={listRef}
        >
          {filtered.length === 0 ? (
            <p className="text-slate-300 text-sm">Aucun élément à afficher.</p>
          ) : (
            <div className="space-y-3">
              {filtered.map((el) => {
                if (el.kind === "activite") {
                  return (
                    <div
                      key={el.id}
                      ref={(node) => {
                        itemRefs.current[el.id] = node;
                      }}
                    >
                      <CarteActivite
                        creneau={el.creneau}
                        couleur={couleurActivite(
                          structure,
                          el.creneau.activiteId,
                        )}
                      />
                    </div>
                  );
                }
                const m = el.match;
                return (
                  <div
                    key={el.id}
                    ref={(node) => {
                      itemRefs.current[el.id] = node;
                    }}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/matches/${m.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/matches/${m.id}`);
                      }
                    }}
                    className={`relative overflow-hidden rounded-lg px-3 py-2 cursor-pointer transition-colors border ${buildCardClasses(m.status ?? "planned")}`}
                  >
                    <div className="absolute top-2 right-2 z-10">
                      <img
                        src={
                          compIcon[
                            (m.competitionType ?? "5v5").toLowerCase()
                          ] ?? icon5v5
                        }
                        alt={m.competitionType ?? "5v5"}
                        className="h-6 w-6 rounded-md bg-slate-800 object-cover"
                      />
                    </div>
                    <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-lg">
                      <div
                        className="absolute inset-y-0 left-0 w-1/3 opacity-15"
                        style={{
                          backgroundImage: m.teamALogo
                            ? `url(${m.teamALogo})`
                            : undefined,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                          maskImage:
                            "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
                          WebkitMaskImage:
                            "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
                          transform: "skewX(-10deg)",
                          transformOrigin: "left",
                        }}
                      />
                      <div className="absolute inset-y-0 left-1/3 right-1/3 pointer-events-none" />
                      <div
                        className="absolute inset-y-0 right-0 w-1/3 opacity-15"
                        style={{
                          backgroundImage: m.teamBLogo
                            ? `url(${m.teamBLogo})`
                            : undefined,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                          maskImage:
                            "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
                          WebkitMaskImage:
                            "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
                          transform: "skewX(-10deg)",
                          transformOrigin: "right",
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1 pr-8">
                      {m.competitionType === "3v3" && sponsors.length > 0 ? (
                        <SponsorTag
                          sponsor={
                            sponsors[
                              threeV3SponsorIndex.get(m.id)! % sponsors.length
                            ]
                          }
                        />
                      ) : (
                        <span>
                          {(() => {
                            const carre =
                              m.jour === "J3" && m.competitionType === "5v5"
                                ? carreForMatch.get(m.id)
                                : undefined;
                            const code = carre?.dbCode ?? m.pouleCode;
                            const name =
                              carre?.label ?? m.pouleName ?? m.pouleCode;
                            return code
                              ? buildNamingTitle(
                                  code,
                                  name ?? code,
                                  namingPartners,
                                )
                              : (name ?? "Poule");
                          })()}
                        </span>
                      )}
                      <span>
                        {new Date(m.date).toLocaleDateString("fr-FR", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      {(() => {
                        const winner = computeWinner(m);
                        return (
                          <>
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <HexBadge
                                name={resolveTeamLabel(m.teamA, m.date, m.jour)}
                                imageUrl={m.teamALogo ?? undefined}
                                size={36}
                              />
                              <div className="text-sm font-semibold">
                                <div
                                  className={`${winner === m.teamA ? "text-emerald-300" : "text-slate-100"}`}
                                >
                                  {resolveTeamLabel(m.teamA, m.date, m.jour)}
                                </div>
                              </div>
                            </div>
                            <div className="w-28 flex-shrink-0 flex flex-col items-center text-sm text-slate-200 text-center">
                              {m.scoreA !== null &&
                              m.scoreB !== null &&
                              m.competitionType !== "3v3" ? (
                                <div className="font-semibold flex items-center gap-1">
                                  <span
                                    className={
                                      winner === m.teamA
                                        ? "text-emerald-300"
                                        : ""
                                    }
                                  >
                                    {m.scoreA}
                                  </span>
                                  <span className="text-slate-500">-</span>
                                  <span
                                    className={
                                      winner === m.teamB
                                        ? "text-emerald-300"
                                        : ""
                                    }
                                  >
                                    {m.scoreB}
                                  </span>
                                </div>
                              ) : (
                                <div className="text-xs text-slate-300">
                                  {new Date(m.date).toLocaleTimeString(
                                    "fr-FR",
                                    {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    },
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                              <div className="text-right text-sm font-semibold">
                                <div
                                  className={`${winner === m.teamB ? "text-emerald-300" : "text-slate-100"}`}
                                >
                                  {resolveTeamLabel(m.teamB, m.date, m.jour)}
                                </div>
                              </div>
                              <HexBadge
                                name={resolveTeamLabel(m.teamB, m.date, m.jour)}
                                imageUrl={m.teamBLogo ?? undefined}
                                size={36}
                              />
                            </div>
                          </>
                        );
                      })()}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mt-1">
                      <span>{m.competitionType ?? "5v5"}</span>
                      <span>{m.surface ?? "GG"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SponsorTag({ sponsor }: { sponsor: Partenaire | null | undefined }) {
  if (!sponsor) return null;
  const content = (
    <>
      {sponsor.logoUrl && (
        <img
          src={sponsor.logoUrl}
          alt={sponsor.nom}
          className="h-4 w-4 object-contain rounded-sm"
        />
      )}
      <span>{sponsor.nom}</span>
    </>
  );
  if (sponsor.urlSite) {
    return (
      <a
        href={sponsor.urlSite}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 hover:opacity-80"
        onClick={(e) => e.stopPropagation()}
      >
        {content}
      </a>
    );
  }
  return <span className="flex items-center gap-1">{content}</span>;
}
