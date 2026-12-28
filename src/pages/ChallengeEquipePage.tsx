import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useChallengeByEquipe } from "../hooks/useChallengeByEquipe";
import { useChallengeJ1Momentum } from "../hooks/useChallengeJ1Momentum";
import { useChallengeGardienFinales } from "../hooks/useChallengeGardienFinales";
import { useChallengeMitraillette } from "../hooks/useChallengeMitraillette";
import { useTeams } from "../hooks/useTeams";
import type { ChallengeAttempt as Attempt, ChallengeNonSaisi, GardienFinalesPlayer } from "../api/challenge";
import challengeIcon from "../assets/icons/nav/challenge.png";
import TableMitraillette from "../components/challenge/TableMitraillette";
import IconeAtelier from "../components/challenge/IconeAtelier";
import Breadcrumbs from "../components/navigation/Breadcrumbs";
import { ACCUEIL_CRUMB, CHALLENGE_CRUMB } from "../components/navigation/breadcrumbItems";
import { preparerRecherche } from "../utils/recherche";
import { resultatGlisseMs } from "../utils/challengeGlisse";

type TeamInfo = {
  id: string;
  name: string;
  logoUrl?: string | null;
  nameShort?: string;
  shortName?: string;
};

export default function ChallengeEquipePage() {
  const { teamId } = useParams<{ teamId: string }>();
  const navigate = useNavigate();
  const { data, isLoading, isError } = useChallengeByEquipe(teamId);
  const { data: challengeJ1Momentum } = useChallengeJ1Momentum();
  const { data: gardienFinales } = useChallengeGardienFinales();
  const { data: mitraillette } = useChallengeMitraillette();
  const { data: teams, refetch: refetchTeams } = useTeams();

  const [showVitesse, setShowVitesse] = React.useState(true);
  const [showTir, setShowTir] = React.useState(true);
  const [showGlisse, setShowGlisse] = React.useState(true);
  const [showEvaluation, setShowEvaluation] = React.useState(true);
  const [showFinale, setShowFinale] = React.useState(true);
  const [showFinaleGardien, setShowFinaleGardien] = React.useState(true);
  const [searchTerm, setSearchTerm] = React.useState("");
  const headerCardRef = React.useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = React.useState<{ topOffset: number; paddingTop: number }>({
    topOffset: 64,
    paddingTop: 260,
  });
  React.useEffect(() => {
    void refetchTeams();
  }, [refetchTeams]);

  const team = React.useMemo<TeamInfo | null>(() => {
    if (!teams || !teamId) return null;
    const needle = teamId.toLowerCase();
    const found = teams.find(
      (t) => t.id.toLowerCase() === needle || t.name.toLowerCase() === needle,
    ) as TeamInfo | undefined;
    return found ?? null;
  }, [teams, teamId]);

  const teamLabel = React.useMemo(() => {
    const shortName = team?.nameShort || team?.shortName;
    return shortName || team?.name || data?.equipeName || teamId || "Équipe";
  }, [team, data?.equipeName, teamId]);
  const challengeStatus = React.useMemo(() => {
    const entries = challengeJ1Momentum ?? [];
    if (entries.length === 0) return null;

    const keys = new Set(
      [
        teamId,
        team?.id,
        team?.name,
        teamLabel,
        data?.equipeName,
      ]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .map((value) => value.trim().toLowerCase()),
    );

    const found = entries.find((entry) => {
      const idKey = entry.teamId.trim().toLowerCase();
      const nameKey = entry.teamName.trim().toLowerCase();
      return keys.has(idKey) || keys.has(nameKey);
    });

    return found?.status ?? null;
  }, [challengeJ1Momentum, data?.equipeName, team?.id, team?.name, teamId, teamLabel]);

  const teamMap = React.useMemo(() => {
    const map = new Map<string, { name: string; logoUrl?: string | null }>();
    teams?.forEach((t) => map.set(t.id.toLowerCase(), { name: t.name, logoUrl: t.logoUrl }));
    return map;
  }, [teams]);

  const groupByAtelier = React.useMemo(() => {
    const empty = { vitesse: [] as Attempt[], tir: [] as Attempt[], glisse_crosse: [] as Attempt[], gardien_arret: [] as Attempt[] };
    if (!data) return { jour1: empty, jour3: empty };
    const reducer = (acc: typeof empty, attempt: Attempt) => {
      if (attempt.atelierType === "gardien_arret") {
        acc.gardien_arret.push(attempt);
      } else if (attempt.atelierType === "vitesse" || attempt.atelierType === "tir" || attempt.atelierType === "glisse_crosse") {
        acc[attempt.atelierType].push(attempt);
      }
      return acc;
    };
    return {
      jour1: data.jour1.reduce(reducer, { vitesse: [], tir: [], glisse_crosse: [], gardien_arret: [] }),
      jour3: data.jour3.reduce(reducer, { vitesse: [], tir: [], glisse_crosse: [], gardien_arret: [] }),
    };
  }, [data]);

  // Joueurs sans saisie par atelier J1 (non saisi ≠ 0) : affichés « Non saisi », jamais classés.
  const nonSaisisParAtelier = React.useMemo(() => {
    const map = new Map<string, ChallengeNonSaisi[]>();
    (data?.nonSaisis ?? []).forEach((n) => {
      const bucket = map.get(n.atelierId);
      if (bucket) bucket.push(n);
      else map.set(n.atelierId, [n]);
    });
    map.forEach((list) => list.sort((a, b) => a.joueurName.localeCompare(b.joueurName, "fr-FR")));
    return map;
  }, [data]);

  const finalesByRound = React.useMemo(() => {
    const jour3 = data?.jour3 ?? [];
    const byId = (id: string): Attempt[] => jour3.filter((a) => a.atelierId === id);
    return {
      qf: byId("finale-vitesse-qf"),
      df: byId("finale-vitesse-df"),
      finale: byId("finale-vitesse-finale"),
    };
  }, [data]);

  const hasFinales = React.useMemo(() => {
    return finalesByRound.qf.length > 0 || finalesByRound.df.length > 0 || finalesByRound.finale.length > 0;
  }, [finalesByRound]);

  const evalLabel = React.useMemo(() => {
    const first = (data?.jour1 ?? [])
      .filter((a) => a.attemptDate)
      .sort((a, b) => new Date(a.attemptDate ?? 0).getTime() - new Date(b.attemptDate ?? 0).getTime())[0];
    if (!first?.attemptDate) return null;
    const d = new Date(first.attemptDate);
    return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "2-digit", month: "short" }).format(d);
  }, [data]);

  const finaleLabel = React.useMemo(() => {
    const first = (data?.jour3 ?? [])
      .filter((a) => a.attemptDate)
      .sort((a, b) => new Date(a.attemptDate ?? 0).getTime() - new Date(b.attemptDate ?? 0).getTime())[0];
    if (!first?.attemptDate) return null;
    const d = new Date(first.attemptDate);
    return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "2-digit", month: "short" }).format(d);
  }, [data]);

  const gardienFinalesForTeam = React.useMemo(() => {
    if (!gardienFinales?.slots || !teamId) return { demi: [] as { slot: string; players: GardienFinalesPlayer[] }[], finale: [] as GardienFinalesPlayer[] };
    const needle = teamId.toLowerCase();
    const filterPlayers = (players: GardienFinalesPlayer[]) =>
      players.filter((p) => p.teamId.toLowerCase() === needle || (p.teamName ?? "").toLowerCase() === needle);
    const demi: { slot: string; players: GardienFinalesPlayer[] }[] = Object.keys(gardienFinales.slots)
      .filter((k) => /^DF\d+$/.test(k))
      .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)))
      .map((slot) => ({ slot, players: filterPlayers(gardienFinales.slots[slot] ?? []) }))
      .filter((s) => s.players.length > 0);
    const finale = filterPlayers(gardienFinales.slots.F1 ?? []);
    return { demi, finale };
  }, [gardienFinales, teamId]);

  const mitrailletteForTeam = React.useMemo(() => {
    const needle = teamId?.toLowerCase();
    if (!needle) return [];
    return (mitraillette?.classement ?? []).filter(
      (l) => l.teamId.toLowerCase() === needle || l.teamName.toLowerCase() === needle,
    );
  }, [mitraillette, teamId]);

  const hasGardienFinales =
    gardienFinalesForTeam.demi.length > 0 ||
    gardienFinalesForTeam.finale.length > 0 ||
    mitrailletteForTeam.length > 0;

  const renderMetrics = (m: Attempt) => {
    if (m.metrics.type === "vitesse") return `${(m.metrics.tempsMs / 1000).toFixed(2)} s`;
    if (m.metrics.type === "tir") {
      const { tirs } = m.metrics;
      const dehors = tirs.filter((t) => t === 0).length;
      const dedans = tirs.filter((t) => t === 1).length;
      const bas = tirs.filter((t) => t === 2).length;
      const haut = tirs.filter((t) => t === 3).length;
      const bonus = dehors * 1 + bas * -2 + haut * -5;
      return `Dehors: ${dehors}, Dedans: ${dedans}, Bas: ${bas}, Haut: ${haut}, Bonus: ${bonus > 0 ? "+" : ""}${bonus} s`;
    }
    if (m.metrics.type === "glisse_crosse") {
      const final = resultatGlisseMs(m.metrics);
      return `${(m.metrics.tempsMs / 1000).toFixed(2)} s, portes: ${m.metrics.penalites}, final: ${(final / 1000).toFixed(2)} s`;
    }
    // Gammes chronométrées (ex-« Arrêt gardien »). Depuis 2027, nbButs vient de la
    // mitraillette du J2 : il ne décrit les gammes que si le total combiné existe.
    if (m.metrics.type === "gardien_arret") {
      const temps = `${(m.metrics.tempsMs / 1000).toFixed(2)} s`;
      return m.metrics.nbButs && m.metrics.tempsTotal > 0 ? `${temps}, arrêts: ${m.metrics.nbButs}` : temps;
    }
    return "";
  };

  const renderTable = (
    title: string,
    attempts: Attempt[],
    opts?: { highlightTop?: number; hideTitle?: boolean; nonSaisis?: ChallengeNonSaisi[] },
  ) => {
    const nonSaisis = opts?.nonSaisis ?? [];
    const isVitesse = title.toLowerCase().includes("vitesse");
    const isTir = title.toLowerCase().includes("tir");
    const lower = title.toLowerCase();
    const isGlisse = lower.includes("glisse") || lower.includes("agil");
    const rows = [...attempts].sort((a, b) => {
      if (a.metrics.type === "tir" && b.metrics.type === "tir") {
        return b.metrics.totalPoints - a.metrics.totalPoints;
      }
      if (a.metrics.type === "vitesse" && b.metrics.type === "vitesse") {
        return a.metrics.tempsMs - b.metrics.tempsMs;
      }
      if (a.metrics.type === "glisse_crosse" && b.metrics.type === "glisse_crosse") {
        return resultatGlisseMs(a.metrics) - resultatGlisseMs(b.metrics);
      }
      return 0;
    });

    return (
      <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        {!opts?.hideTitle && (
          <h2 className="text-sm font-semibold mb-2 text-white flex items-center gap-2">
            {isVitesse ? (
              <IconeAtelier atelier="vitesse" />
            ) : null}
            {isTir ? (
              <IconeAtelier atelier="tir" />
            ) : null}
            {isGlisse ? (
              <IconeAtelier atelier="agilite" />
            ) : null}
            <span>{title}</span>
          </h2>
        )}
        {attempts.length === 0 && nonSaisis.length === 0 ? (
          <p className="text-slate-300 text-xs">Pas de joueur.</p>
        ) : (
          <div className="overflow-auto">
            <table className="min-w-full text-xs text-slate-100" data-testid="challenge-attempts">
              <thead className="text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-1 pr-3 text-left">Joueur</th>
                  <th className="py-1 text-right">Resultat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-[12px]">
                {rows.map((a, idx) => {
                  const eqKey = (a.equipeId ?? "").toLowerCase();
                  const equipe = teamMap.get(eqKey);
                  const rank = idx + 1;
                  const highlight = opts?.highlightTop && rank <= opts.highlightTop;
                  return (
                    <tr
                      key={`${a.atelierId}-${a.joueurId}-${idx}`}
                      data-testid={`challenge-attempt-${a.atelierId}-${a.joueurId}-${idx}`}
                    >
                      <td className={`py-1 pr-3 font-semibold ${highlight ? "text-emerald-200" : "text-slate-100"}`}>
                        <span className="inline-flex items-center gap-2">
                          {a.equipeLogoUrl || equipe?.logoUrl ? (
                            <img
                              src={(a.equipeLogoUrl as string) || (equipe?.logoUrl as string)}
                              alt={a.equipeName || equipe?.name || "Équipe"}
                              className="h-6 w-6 rounded-full object-cover"
                            />
                          ) : null}
                          <span>{a.joueurName}</span>
                          {a.equipeName && <span className="text-slate-400 text-[11px]">({a.equipeId})</span>}
                        </span>
                      </td>
                      <td className={`py-1 text-right ${highlight ? "text-emerald-200" : "text-slate-100"}`}>
                        {renderMetrics(a)}
                      </td>
                    </tr>
                  );
                })}
                {nonSaisis.map((n) => (
                  <tr
                    key={`non-saisi-${n.atelierId}-${n.joueurId}`}
                    data-testid={`challenge-non-saisi-${n.atelierId}-${n.joueurId}`}
                  >
                    <td className="py-1 pr-3 text-slate-400">{n.joueurName}</td>
                    <td className="py-1 text-right text-slate-500 italic">Non saisi</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  };

  const applyFilters = (attempts: Attempt[]) => {
    let filtered = attempts;
    const correspond = preparerRecherche(searchTerm);
    if (correspond) {
      filtered = filtered.filter((a) => correspond([a.joueurName, a.equipeId, a.equipeName]));
    }
    return filtered;
  };

  const nonSaisisFiltres = (atelierId: string): ChallengeNonSaisi[] => {
    const list = nonSaisisParAtelier.get(atelierId) ?? [];
    const correspond = preparerRecherche(searchTerm);
    return correspond ? list.filter((n) => correspond([n.joueurName])) : list;
  };
  const hasGardiensNonSaisis =
    (nonSaisisParAtelier.get("atelier-gardien-vitesse")?.length ?? 0) > 0 ||
    (nonSaisisParAtelier.get("atelier-gardien-arret")?.length ?? 0) > 0;

  const qfSlices = React.useMemo(() => {
    const slices: Attempt[][] = [];
    for (let i = 0; i < 8; i++) {
      const slice = finalesByRound.qf.slice(i * 4, (i + 1) * 4);
      slices.push(slice);
    }
    return slices;
  }, [finalesByRound.qf]);

  const dfSlices = React.useMemo(() => {
    const slices: Attempt[][] = [];
    for (let i = 0; i < 4; i++) {
      const slice = finalesByRound.df.slice(i * 4, (i + 1) * 4);
      slices.push(slice);
    }
    return slices;
  }, [finalesByRound.df]);

  React.useLayoutEffect(() => {
    const updateLayout = () => {
      const nav = document.querySelector("header");
      const navH = nav ? nav.getBoundingClientRect().height : 64;
      const headerH = headerCardRef.current ? headerCardRef.current.getBoundingClientRect().height : 180;
      const gap = 8;
      const topOffset = navH + gap;
      const paddingTop = topOffset + headerH + gap;
      setLayout({ topOffset, paddingTop });
    };
    updateLayout();
    window.addEventListener("resize", updateLayout);
    return () => window.removeEventListener("resize", updateLayout);
  }, []);

  if (!teamId) {
    return (
      <div className="p-6 text-slate-100 space-y-4">
        <p>Équipe introuvable.</p>
        <button className="text-sky-400 underline" onClick={() => navigate(-1)} type="button">
          Retour
        </button>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 text-slate-100 space-y-4">
        <p>Équipe introuvable.</p>
        <button className="text-sky-400 underline" onClick={() => navigate(-1)} type="button">
          Retour
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden">
      <div className="absolute left-0 right-0 px-4" style={{ top: `${layout.topOffset}px` }}>
        <div
          ref={headerCardRef}
          className="relative overflow-hidden max-w-6xl mx-auto rounded-xl border border-slate-800 bg-slate-900/90 p-4 shadow-md shadow-slate-950"
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-10"
            style={{
              backgroundImage:
                "url(https://drive.google.com/thumbnail?id=1BlOlsgBPdgob1SgoN3HXcs-PEcUM8TIh&sz=w256)",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "right center",
              backgroundSize: "160px",
            }}
          />
          <div className="relative flex flex-col gap-3">
            <Breadcrumbs items={[ACCUEIL_CRUMB, CHALLENGE_CRUMB, { label: teamLabel }]} />

            <div className="flex items-center gap-2">
              <div className="h-12 w-12 rounded-full overflow-hidden bg-slate-800/80 flex-shrink-0">
                {team?.logoUrl ? (
                  <img src={team.logoUrl} alt={teamLabel} className="h-full w-full object-cover" />
                ) : (
                  <img src={challengeIcon} alt="Challenge" className="h-full w-full object-cover scale-150" loading="lazy" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-semibold text-white">{teamLabel}</h1>
                {challengeStatus === "ongoing" ? <span className="text-xs text-amber-200">En cours</span> : null}
              </div>
            </div>

            <div className="flex flex-col gap-2 max-w-xl">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Recherche joueur/équipe"
                className="rounded-md border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 w-full"
              />
              <div className="flex items-center gap-2 text-xs font-semibold flex-wrap">
                <button
                  className={`rounded-full border px-3 py-1 ${showEvaluation ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-200 border-slate-600"}`}
                  onClick={() => setShowEvaluation((v) => !v)}
                >
                  Evaluation
                </button>
                <button
                  className={`rounded-full border px-3 py-1 ${showFinale ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-200 border-slate-600"}`}
                  onClick={() => setShowFinale((v) => !v)}
                >
                  Finale
                </button>
                <button
                  className={`rounded-full border px-3 py-1 ${showFinaleGardien ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-200 border-slate-600"}`}
                  onClick={() => setShowFinaleGardien((v) => !v)}
                >
                  Finale Gardien
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        className="absolute inset-x-4 bottom-4"
        style={{ top: `${layout.paddingTop}px`, height: `calc(100vh - ${layout.paddingTop}px - 24px)` }}
      >
        <div className="max-w-6xl mx-auto h-full rounded-xl border border-slate-800 bg-slate-900/70 p-4 overflow-y-auto space-y-4 pb-24 md:pb-6">
          {isLoading && <p className="text-slate-300 text-sm">Chargement...</p>}
          {isError && <p className="text-red-400 text-sm">Erreur lors du chargement.</p>}

          {data && (
            <>
              {showFinale && hasFinales && (
                <section className="space-y-3">
                  <h2 className="text-base font-semibold text-white">
                    {finaleLabel ? `Finales du Challenge Vitesse - ${finaleLabel}` : "Finales du Challenge Vitesse"}
                  </h2>

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-200">Vitesse</h3>
                    {finalesByRound.finale.length > 0 ? (
                      <div className="grid gap-3 md:grid-cols-2">
                        {renderTable("Finale", finalesByRound.finale)}
                      </div>
                    ) : (
                      <p className="text-slate-300 text-xs">Pas de joueur.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-200">Demi Finales</h3>
                    <div className="overflow-x-auto">
                      <div className="flex gap-3 min-w-full">
                        {dfSlices.map((slice, idx) => (
                          <div key={`df-${idx}`} className="min-w-[240px] flex-1">
                            {renderTable(`Demi Finale ${idx + 1}`, slice)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-200">Quart de finale</h3>
                    <div className="overflow-x-auto">
                      <div className="flex gap-3 min-w-full">
                        {qfSlices.map((slice, idx) => (
                          <div key={`qf-${idx}`} className="min-w-[240px] flex-1">
                            {renderTable(`Quart de Finale ${idx + 1}`, slice)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {showFinaleGardien && hasGardienFinales && (
                <section className="space-y-3">
                  <h2 className="text-base font-semibold text-white">Finales Gardien</h2>
                  <div className="space-y-3">
                    {gardienFinalesForTeam.finale.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Finale</h3>
                        <GardienPlayerList players={gardienFinalesForTeam.finale} teamMap={teamMap} />
                      </div>
                    )}
                    {gardienFinalesForTeam.demi.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Demi-finales</h3>
                        <div className="grid gap-3 md:grid-cols-2">
                          {gardienFinalesForTeam.demi.map(({ slot, players }) => (
                            <div key={slot} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2">
                              <span className="text-sm font-semibold text-white">Demi-finale {slot.slice(2)}</span>
                              <GardienPlayerList players={players} teamMap={teamMap} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {mitrailletteForTeam.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Mitraillette</h3>
                        <TableMitraillette lignes={mitrailletteForTeam} teamMap={teamMap} />
                      </div>
                    )}
                  </div>
                </section>
              )}

              {showEvaluation && (
                <section className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <h2 className="text-base font-semibold text-white">
                        {evalLabel ? `Evaluation ${evalLabel}` : "Evaluation"}
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <button
                        className={`rounded-full border px-3 py-1 ${showVitesse ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowVitesse((v) => !v)}
                      >
                        Vitesse
                      </button>
                      <button
                        className={`rounded-full border px-3 py-1 ${showTir ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowTir((v) => !v)}
                      >
                        Tir
                      </button>
                      <button
                        className={`rounded-full border px-3 py-1 ${showGlisse ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowGlisse((v) => !v)}
                      >
                        Agilite
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {showVitesse && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <IconeAtelier atelier="vitesse" />
                            <span className="text-sm font-semibold text-white">Atelier Vitesse</span>
                          </div>
                        </div>
                        {renderTable("Atelier Vitesse", applyFilters(groupByAtelier.jour1.vitesse), { hideTitle: true, nonSaisis: nonSaisisFiltres("atelier-vitesse") })}
                      </div>
                    )}
                    {showTir && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <IconeAtelier atelier="tir" />
                            <span className="text-sm font-semibold text-white">Atelier Tir</span>
                          </div>
                        </div>
                        {renderTable("Atelier Tir", applyFilters(groupByAtelier.jour1.tir), { hideTitle: true, nonSaisis: nonSaisisFiltres("atelier-tir") })}
                      </div>
                    )}
                    {showGlisse && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <IconeAtelier atelier="agilite" />
                            <span className="text-sm font-semibold text-white">Atelier Agilite</span>
                          </div>
                        </div>
                        {renderTable("Atelier Agilite", applyFilters(groupByAtelier.jour1.glisse_crosse), { hideTitle: true, nonSaisis: nonSaisisFiltres("atelier-glisse") })}
                      </div>
                    )}
                  </div>

                  {(groupByAtelier.jour1.gardien_arret.length > 0 || groupByAtelier.jour1.vitesse.filter((a) => a.atelierId === "atelier-gardien-vitesse").length > 0 || hasGardiensNonSaisis) && (
                    <section className="space-y-2">
                      <h2 className="text-base font-semibold text-white">Gardiens</h2>
                      <div className="grid gap-3 md:grid-cols-2">
                        {renderTable("Vitesse Gardien", applyFilters(groupByAtelier.jour1.vitesse.filter((a) => a.atelierId === "atelier-gardien-vitesse")), { nonSaisis: nonSaisisFiltres("atelier-gardien-vitesse") })}
                        {renderTable("Gammes chronométrées", applyFilters(groupByAtelier.jour1.gardien_arret), { nonSaisis: nonSaisisFiltres("atelier-gardien-arret") })}
                      </div>
                      {groupByAtelier.jour1.gardien_arret.filter((a) => a.metrics.type === "gardien_arret" && a.metrics.tempsTotal > 0).length > 0 && (
                        <div className="space-y-2 mt-3">
                          <span className="text-sm font-semibold text-white">NB Buts / Temps Total</span>
                          <GardienTotalTableEquipe attempts={applyFilters(groupByAtelier.jour1.gardien_arret.filter((a) => a.metrics.type === "gardien_arret" && a.metrics.tempsTotal > 0))} teamMap={teamMap} />
                        </div>
                      )}
                    </section>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function GardienPlayerList({
  players,
  teamMap,
}: {
  players: GardienFinalesPlayer[];
  teamMap: Map<string, { name: string; logoUrl?: string | null }>;
}) {
  if (players.length === 0) return <p className="text-slate-300 text-xs">Aucun gardien.</p>;
  return (
    <ul className="space-y-2">
      {players.map((p) => {
        const equipe = teamMap.get(p.teamId.toLowerCase());
        const logo = equipe?.logoUrl ?? null;
        const isWinner = p.status === "winner";
        const statusLabel =
          p.status === "winner" ? "Vainqueur" : p.status === "finalist" ? "Finale" : p.status === "qualified" ? "Qualifié" : null;
        return (
          <li key={p.id} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {logo ? <img src={logo} alt={p.teamName ?? "Équipe"} className="h-6 w-6 rounded-full object-cover" /> : null}
              <div className="min-w-0">
                <p className={`text-sm font-semibold truncate ${isWinner ? "text-amber-200" : "text-slate-100"}`}>{p.name}</p>
                {p.teamName && <p className="text-xs text-slate-400 truncate">{p.teamName}</p>}
              </div>
            </div>
            <span className="flex shrink-0 items-center gap-2">
              {(p.abandon || p.place) && (
                <span className="text-xs font-semibold text-slate-200">
                  {p.abandon ? "Ab." : p.place === 1 ? "1er" : `${p.place}e`}
                </span>
              )}
              {statusLabel && (
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${isWinner ? "bg-amber-400/20 text-amber-200 border-amber-300/60" : "bg-emerald-500/20 text-emerald-200 border-emerald-400/60"}`}>
                  {statusLabel}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function GardienTotalTableEquipe({
  attempts,
  teamMap,
}: {
  attempts: import("../api/challenge").ChallengeAttempt[];
  teamMap: Map<string, { name: string; logoUrl?: string | null }>;
}) {
  const sorted = [...attempts].sort((a, b) => {
    const ta = a.metrics.type === "gardien_arret" ? a.metrics.tempsTotal : Number.MAX_SAFE_INTEGER;
    const tb = b.metrics.type === "gardien_arret" ? b.metrics.tempsTotal : Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
      <div className="overflow-auto">
        <table className="min-w-full text-xs text-slate-100">
          <thead className="text-[11px] uppercase text-slate-400">
            <tr>
              <th className="py-1 pr-3 text-left">Joueur</th>
              <th className="py-1 text-right">Buts</th>
              <th className="py-1 text-right pl-3">Temps total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-[12px]">
            {sorted.map((a, idx) => {
              const eqKey = (a.equipeId ?? "").toLowerCase();
              const equipe = teamMap.get(eqKey);
              const m = a.metrics.type === "gardien_arret" ? a.metrics : null;
              return (
                <tr key={`${a.atelierId}-${a.joueurId}-${idx}`}>
                  <td className="py-1 pr-3 font-semibold text-slate-100">
                    <span className="inline-flex items-center gap-2">
                      {a.equipeLogoUrl || equipe?.logoUrl ? (
                        <img src={(a.equipeLogoUrl as string) || (equipe?.logoUrl as string)} alt={a.equipeName || "Équipe"} className="h-6 w-6 rounded-full object-cover" />
                      ) : null}
                      <span>{a.joueurName}</span>
                    </span>
                  </td>
                  <td className="py-1 text-right text-slate-100">{m ? m.nbButs : "-"}</td>
                  <td className="py-1 text-right pl-3 text-slate-100">{m && m.tempsTotal > 0 ? `${(m.tempsTotal / 1000).toFixed(2)} s` : "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
