import React from "react";
import { Link } from "react-router-dom";
import { useChallengeAll } from "../hooks/useChallengeAll";
import { useTeams } from "../hooks/useTeams";
import type { ChallengeAttempt as Attempt } from "../api/challenge";
import challengeIcon from "../assets/icons/nav/challenge.png";
import { useSelectedTeam } from "../providers/SelectedTeamProvider";
import { useChallengeVitesseFinales } from "../hooks/useChallengeVitesseFinales";
import { useChallengeGardienFinales } from "../hooks/useChallengeGardienFinales";
import { useChallengeMitraillette } from "../hooks/useChallengeMitraillette";
import TableMitraillette from "../components/challenge/TableMitraillette";
import { useChallengeJ1Momentum } from "../hooks/useChallengeJ1Momentum";
import type { VitesseFinalesPlayer, VitesseFinalesSlotId, GardienFinalesPlayer } from "../api/challenge";
import type { ChallengeJ1MomentumEntry } from "../api/challenge";
import { preparerRecherche } from "../utils/recherche";
import { filtrerMitraillette } from "../utils/filtrerMitraillette";
import { nomPourLogoDeSecours } from "../utils/logoSecours";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useCreneauxActivitePublics } from "../hooks/useCreneauxActivitePublics";
import { useMaintenant } from "../hooks/useMaintenant";
import EtatVide from "../components/ds/EtatVide";
import IconeAtelier from "../components/challenge/IconeAtelier";
import { challengeEntierementVide, messageChallengeVide, type SectionsChallenge } from "./utils/challengeEtatVide";
import { resultatGlisseMs } from "../utils/challengeGlisse";

type ChallengeMomentumItem = {
  id: string;
  teamId: string;
  teamName: string;
  teamLogoUrl?: string | null;
  startAt: string;
  endAt: string;
  status: "planned" | "ongoing" | "finished";
  activityLabel: string;
};

function clampWindow<T extends { id: string }>(list: T[], targetId: string | null, desired = 3) {
  if (list.length <= desired) return list;
  const targetIndex = targetId ? list.findIndex((item) => item.id === targetId) : -1;
  const pivot = targetIndex >= 0 ? targetIndex : 0;
  let start = Math.max(0, pivot - 1);
  let end = start + desired;
  if (end > list.length) {
    end = list.length;
    start = Math.max(0, end - desired);
  }
  return list.slice(start, end);
}

function buildChallengeMomentum(entries: ChallengeJ1MomentumEntry[]): ChallengeMomentumItem[] {
  const grouped = new Map<string, ChallengeJ1MomentumEntry[]>();

  entries
    .filter((entry) => entry.slotStart)
    .forEach((entry) => {
      const teamId = (entry.teamId ?? "").trim();
      if (!teamId) return;
      const key = teamId.toLowerCase();
      const bucket = grouped.get(key) ?? [];
      bucket.push(entry);
      grouped.set(key, bucket);
    });
  return [...grouped.entries()]
    .map(([teamKey, rows]) => {
      const ordered = [...rows].sort(
        (a, b) =>
          new Date(a.slotStart).getTime() -
          new Date(b.slotStart).getTime(),
      );
      const first = ordered[0];
      const last = ordered[ordered.length - 1];
      const status: ChallengeMomentumItem["status"] = first.status;

      return {
        id: `challenge-momentum-${teamKey}`,
        teamId: first.teamId ?? teamKey,
        teamName: first.teamName ?? first.teamId ?? "Équipe",
        teamLogoUrl: first.teamLogoUrl ?? null,
        startAt: first.slotStart,
        endAt: last.slotEnd ?? first.slotEnd,
        status,
        activityLabel: "Challenge équipe",
      } satisfies ChallengeMomentumItem;
    })
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

/** Finales du J2 : date de la première phase programmée à l'agenda, sinon « J2 ». */
function libelleFinalesJ2(phases: ({ scheduledAt: string | null } | undefined)[]): string {
  const debut = phases.find((phase) => phase?.scheduledAt)?.scheduledAt;
  if (!debut) return "J2";
  const date = new Intl.DateTimeFormat("fr-FR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "Europe/Paris",
  }).format(new Date(debut));
  return `J2, ${date}`;
}

export default function ChallengePage() {
  const { data, isLoading, isError } = useChallengeAll();
  const { data: challengeMomentumJ1 } = useChallengeJ1Momentum();
  const { data: vitesseFinales } = useChallengeVitesseFinales();
  const { data: gardienFinales } = useChallengeGardienFinales();
  const { data: mitraillette } = useChallengeMitraillette();
  const { data: teams } = useTeams();
  const { selectedTeam } = useSelectedTeam();
  const { data: structure } = useStructureTournoi();
  const { data: creneauxPublics } = useCreneauxActivitePublics();
  const maintenant = useMaintenant();

  const [showVitesse, setShowVitesse] = React.useState(true);
  const [showTir, setShowTir] = React.useState(true);
  const [showGlisse, setShowGlisse] = React.useState(true);
  const [showEvaluation, setShowEvaluation] = React.useState(true);
  const [showEvaluationGardien, setShowEvaluationGardien] = React.useState(true);
  const [showFinale, setShowFinale] = React.useState(true);
  const [showFinaleVitesse, setShowFinaleVitesse] = React.useState(true);
  const [showFinaleCombi, setShowFinaleCombi] = React.useState(true);
  const [showFinaleGardien, setShowFinaleGardien] = React.useState(true);
  const [showFinaleGardienVitesse, setShowFinaleGardienVitesse] = React.useState(true);
  const [showFinaleGardienCombi, setShowFinaleGardienCombi] = React.useState(true);
  const [showEvalGardienVitesse, setShowEvalGardienVitesse] = React.useState(true);
  const [showEvalGardienAgilite, setShowEvalGardienAgilite] = React.useState(true);
  const [searchTerm, setSearchTerm] = React.useState("");
  const headerCardRef = React.useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = React.useState<{ topOffset: number; paddingTop: number }>({ topOffset: 64, paddingTop: 260 });

  const teamMap = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; logoUrl?: string | null }>();
    teams?.forEach((t) => map.set(t.id.toLowerCase(), { id: t.id, name: t.name, logoUrl: t.logoUrl }));
    return map;
  }, [teams]);

  const groupByAtelier = React.useMemo(() => {
    const empty = { vitesse: [] as Attempt[], tir: [] as Attempt[], glisse_crosse: [] as Attempt[], gardien_arret: [] as Attempt[], gardien_vitesse: [] as Attempt[] };
    if (!data) return { jour1: empty, jour3: empty };
    const reducer = (acc: typeof empty, attempt: Attempt) => {
      if (attempt.atelierType === "gardien_arret") {
        acc.gardien_arret.push(attempt);
      } else if (attempt.atelierId === "atelier-gardien-vitesse") {
        acc.gardien_vitesse.push(attempt);
      } else if (attempt.atelierType === "vitesse" || attempt.atelierType === "tir" || attempt.atelierType === "glisse_crosse") {
        acc[attempt.atelierType].push(attempt);
      }
      return acc;
    };
    return {
      jour1: data.jour1.reduce(reducer, { vitesse: [], tir: [], glisse_crosse: [], gardien_arret: [], gardien_vitesse: [] }),
      jour3: data.jour3.reduce(reducer, { vitesse: [], tir: [], glisse_crosse: [], gardien_arret: [], gardien_vitesse: [] }),
    };
  }, [data]);

  const teamChallengeStatus = React.useMemo(() => {
    const result = new Map<string, "planned" | "ongoing" | "finished">();
    if (!data) return result;
    const byTeam = new Map<string, { total: number; started: number }>();
    (data.jour1 ?? []).forEach((a) => {
      const key = (a.equipeId ?? "").toLowerCase();
      if (!key) return;
      const entry = byTeam.get(key) ?? { total: 0, started: 0 };
      entry.total++;
      const started =
        (a.metrics.type === "vitesse" && a.metrics.tempsMs > 0) ||
        (a.metrics.type === "glisse_crosse" && a.metrics.tempsMs > 0) ||
        (a.metrics.type === "gardien_arret" && a.metrics.tempsMs > 0) ||
        (a.metrics.type === "tir" && a.metrics.tirs.length > 0);
      if (started) entry.started++;
      byTeam.set(key, entry);
    });
    byTeam.forEach((entry, teamKey) => {
      if (entry.started >= entry.total && entry.total > 0) {
        result.set(teamKey, "finished");
      } else if (entry.started > 0) {
        result.set(teamKey, "ongoing");
      } else {
        result.set(teamKey, "planned");
      }
    });
    return result;
  }, [data]);

  const momentumItems = React.useMemo(() => {
    const all = buildChallengeMomentum(challengeMomentumJ1 ?? []);
    if (!data) return all;
    return all.map((item) => {
      // equipeId in atelier data = team name string (e.g. "Ligue IDF"),
      // while teamId in momentum = numeric DB id (e.g. "7") — match by name first.
      const computedStatus =
        teamChallengeStatus.get(item.teamName.toLowerCase()) ??
        teamChallengeStatus.get(item.teamId.toLowerCase());
      if (!computedStatus) return item;
      return { ...item, status: computedStatus };
    });
  }, [challengeMomentumJ1, teamChallengeStatus, data]);
  const momentumFocusId = React.useMemo(() => {
    const live = momentumItems.find((item) => item.status === "ongoing");
    if (live) return live.id;
    const lastFinished = [...momentumItems]
      .filter((item) => item.status === "finished")
      .sort((a, b) => new Date(a.endAt).getTime() - new Date(b.endAt).getTime())
      .pop();
    if (lastFinished) return lastFinished.id;
    const nextPlanned = [...momentumItems]
      .filter((item) => item.status === "planned")
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0];
    return nextPlanned?.id ?? null;
  }, [momentumItems]);
  const visibleMomentumItems = React.useMemo(
    () => clampWindow(momentumItems, momentumFocusId, 3),
    [momentumItems, momentumFocusId],
  );

  const j3Label = React.useMemo(() => {
    const first = (data?.jour3 ?? [])
      .filter((a) => a.attemptDate)
      .sort((a, b) => new Date(a.attemptDate ?? 0).getTime() - new Date(b.attemptDate ?? 0).getTime())[0];
    if (!first?.attemptDate) return null;
    const d = new Date(first.attemptDate);
    return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "2-digit", month: "short" }).format(d);
  }, [data]);
  const finalesJoueurLabel = React.useMemo(() => {
    if (vitesseFinales?.format !== "J2_2027") return j3Label;
    const { QF, DF, F } = vitesseFinales.phases ?? {};
    return libelleFinalesJ2([QF, DF, F]);
  }, [vitesseFinales, j3Label]);
  const finalesGardienLabel = React.useMemo(() => {
    const auJ2 = gardienFinales?.format === "J2_2027" || (mitraillette?.classement.length ?? 0) > 0;
    if (!auJ2) return j3Label;
    return libelleFinalesJ2([gardienFinales?.phases?.DF, gardienFinales?.phases?.F, mitraillette]);
  }, [gardienFinales, mitraillette, j3Label]);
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
    if (m.metrics.type === "gardien_arret") return `${(m.metrics.tempsMs / 1000).toFixed(2)} s`;
    return "";
  };

  const renderTable = (title: string, attempts: Attempt[], opts?: { highlightTop?: number; rankOnly?: boolean; hideTitle?: boolean }) => {
    const needsRanking = Boolean(opts?.highlightTop || opts?.rankOnly);
    const isVitesse = title.toLowerCase().includes("vitesse");
    const isTir = title.toLowerCase().includes("tir");
    const lower = title.toLowerCase();
    const isGlisse = lower.includes("glisse") || lower.includes("agil");
    const rows = needsRanking
      ? [...attempts].sort((a, b) => {
          const va =
            a.metrics.type === "vitesse"
              ? a.metrics.tempsMs
              : a.metrics.type === "glisse_crosse"
              ? resultatGlisseMs(a.metrics)
              : Number.MAX_SAFE_INTEGER;
          const vb =
            b.metrics.type === "vitesse"
              ? b.metrics.tempsMs
              : b.metrics.type === "glisse_crosse"
              ? resultatGlisseMs(b.metrics)
              : Number.MAX_SAFE_INTEGER;
          return va - vb;
        })
      : attempts;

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
        {attempts.length === 0 ? (
          <p className="text-slate-300 text-xs">Aucun résultat pour cet atelier.</p>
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
                  const rank = needsRanking ? idx + 1 : undefined;
                  const highlight = rank && opts?.highlightTop && rank <= opts.highlightTop;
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
                        {opts?.rankOnly && rank ? `Rang ${rank}` : renderMetrics(a)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  };

  const applyFilters = (attempts: Attempt[], type: "vitesse" | "tir" | "glisse_crosse" | "gardien_arret", opts?: { limitTop?: number }) => {
    let filtered = attempts.filter((a) => {
      if (a.metrics.type === "vitesse") return a.metrics.tempsMs > 0;
      if (a.metrics.type === "glisse_crosse") return a.metrics.tempsMs > 0;
      if (a.metrics.type === "gardien_arret") return a.metrics.tempsMs > 0;
      if (a.metrics.type === "tir") return a.metrics.tirs.length > 0;
      return true;
    });
    const selectedTeamId = selectedTeam?.id?.toLowerCase();
    if (selectedTeamId) {
      filtered = filtered.filter((a) => (a.equipeId ?? "").toLowerCase() === selectedTeamId);
    }
    const correspond = preparerRecherche(searchTerm);
    if (correspond) {
      filtered = filtered.filter((a) => correspond([a.joueurName, a.equipeId, a.equipeName]));
    }
    if (!opts?.limitTop) return filtered;
    const scorer =
      type === "tir"
        ? (a: Attempt, b: Attempt) => {
            const pa = a.metrics.type === "tir" ? a.metrics.totalPoints : -Infinity;
            const pb = b.metrics.type === "tir" ? b.metrics.totalPoints : -Infinity;
            return pb - pa;
          }
        : (a: Attempt, b: Attempt) => {
            const ta =
              a.metrics.type === "vitesse"
                ? a.metrics.tempsMs
                : a.metrics.type === "glisse_crosse"
                ? resultatGlisseMs(a.metrics)
                : a.metrics.type === "gardien_arret"
                ? a.metrics.tempsMs
                : Number.MAX_SAFE_INTEGER;
            const tb =
              b.metrics.type === "vitesse"
                ? b.metrics.tempsMs
                : b.metrics.type === "glisse_crosse"
                ? resultatGlisseMs(b.metrics)
                : b.metrics.type === "gardien_arret"
                ? b.metrics.tempsMs
                : Number.MAX_SAFE_INTEGER;
            return ta - tb;
          };
    return [...filtered].sort(scorer).slice(0, opts.limitTop);
  };

  const vitesseSlots = React.useMemo(() => vitesseFinales?.slots ?? {}, [vitesseFinales?.slots]);
  const slotKeys = React.useMemo(() => Object.keys(vitesseSlots), [vitesseSlots]);
  const quartSlots = React.useMemo(() => {
    return slotKeys
      .filter((key) => /^QF\d+$/.test(key))
      .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2))) as VitesseFinalesSlotId[];
  }, [slotKeys]);
  const demiSlots = React.useMemo(() => {
    return slotKeys
      .filter((key) => /^DF\d+$/.test(key))
      .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2))) as VitesseFinalesSlotId[];
  }, [slotKeys]);
  const logoBaseUrl =
    (import.meta.env.VITE_TEAM_LOGO_BASE_URL as string | undefined) ?? "/assets/logos";
  const slugifyTeamName = React.useCallback((name: string) => {
    return name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }, []);
  const buildLogoUrl = React.useCallback(
    (name: string) => `${logoBaseUrl}/${slugifyTeamName(name)}.png`,
    [logoBaseUrl, slugifyTeamName],
  );
  const statusBadgeClass = (status?: VitesseFinalesPlayer["status"]) => {
    if (status === "winner") return "bg-amber-400/20 text-amber-200 border-amber-300/60";
    if (status === "finalist") return "bg-slate-800 text-slate-200 border-slate-600";
    if (status === "qualified") return "bg-emerald-500/20 text-emerald-200 border-emerald-400/60";
    return "";
  };
  const vitesseSlotsWithDefault = React.useMemo(() => {
    const empty: Record<string, VitesseFinalesPlayer[]> = { F1: [] };
    return { ...empty, ...vitesseSlots };
  }, [vitesseSlots]);
  const statusLabel = (status?: VitesseFinalesPlayer["status"]) => {
    if (status === "winner") return "Vainqueur";
    if (status === "finalist") return "Finale";
    if (status === "qualified") return "Qualifie";
    return "";
  };
  /** Place d'arrivée d'une course validée : « 1er », « 2e », ou « Ab. » (abandon). */
  const renderPlace = (player: VitesseFinalesPlayer) => {
    if (!player.abandon && !player.place) return null;
    return (
      <span className="text-xs font-semibold text-slate-200">
        {player.abandon ? "Ab." : player.place === 1 ? "1er" : `${player.place}e`}
      </span>
    );
  };
  const enAttente = (slotId: VitesseFinalesSlotId) => vitesseFinales?.courses?.[slotId]?.statut === "EN_ATTENTE";
  const renderVitesseSlot = (slotId: VitesseFinalesSlotId, label: string) => {
    const players = vitesseSlotsWithDefault[slotId] ?? [];
    return (
      <div key={slotId} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span className="text-sm font-semibold text-white">{label}</span>
        </div>
        {players.length === 0 ? (
          <p className="text-slate-300 text-xs">{enAttente(slotId) ? "En attente" : "Aucun joueur."}</p>
        ) : (
          <ul className="space-y-2">
            {players.map((player) => {
              const equipe = teamMap.get(player.teamId.toLowerCase());
              const displayTeamName = player.teamName ?? equipe?.name ?? null;
              const nomLogo = nomPourLogoDeSecours(equipe, player.teamName);
              const fallbackLogo = nomLogo ? buildLogoUrl(nomLogo) : null;
              const logo = equipe?.logoUrl ?? fallbackLogo;
              const isWinner = player.status === "winner";
              return (
                <li key={player.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {logo ? (
                      <img
                        src={logo}
                        alt={displayTeamName ?? "Équipe"}
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold truncate ${isWinner ? "text-amber-200" : "text-slate-100"}`}>
                        {player.name}
                      </p>
                      {player.teamName && (
                        <p className="text-xs text-slate-400 truncate">{player.teamName}</p>
                      )}
                    </div>
                  </div>
                  <span className="flex shrink-0 items-center gap-2">
                    {renderPlace(player)}
                    {player.status ? (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(player.status)}`}
                      >
                        {statusLabel(player.status)}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  const renderFinaleList = () => {
    const players = vitesseSlotsWithDefault.F1 ?? [];
    const ordered = [...players].sort((a, b) => {
      if (a.status === "winner" && b.status !== "winner") return -1;
      if (a.status !== "winner" && b.status === "winner") return 1;
      // Course validée : classement 1 à 4, abandons en dernier.
      const ecart = (a.place ?? Number.MAX_SAFE_INTEGER) - (b.place ?? Number.MAX_SAFE_INTEGER);
      if (ecart !== 0) return ecart;
      return a.name.localeCompare(b.name);
    });
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2">
        {ordered.length === 0 ? (
          <p className="text-slate-300 text-xs">{enAttente("F1") ? "En attente" : "Aucun joueur."}</p>
        ) : (
          <ul className="space-y-2">
            {ordered.map((player) => {
              const equipe = teamMap.get(player.teamId.toLowerCase());
              const displayTeamName = player.teamName ?? equipe?.name ?? null;
              const nomLogo = nomPourLogoDeSecours(equipe, player.teamName);
              const fallbackLogo = nomLogo ? buildLogoUrl(nomLogo) : null;
              const logo = equipe?.logoUrl ?? fallbackLogo;
              const isWinner = player.status === "winner";
              return (
                <li key={player.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {logo ? (
                      <img
                        src={logo}
                        alt={displayTeamName ?? "Équipe"}
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold truncate ${isWinner ? "text-amber-200" : "text-slate-100"}`}>
                        {player.name}
                      </p>
                      {player.teamName && (
                        <p className="text-xs text-slate-400 truncate">{player.teamName}</p>
                      )}
                    </div>
                  </div>
                  <span className="flex shrink-0 items-center gap-2">
                    {renderPlace(player)}
                    {player.status ? (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(player.status)}`}
                      >
                        {statusLabel(player.status)}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  const nonEmptyQuartSlots = React.useMemo(
    () => quartSlots.filter((slot) => (vitesseSlotsWithDefault[slot] ?? []).length > 0),
    [quartSlots, vitesseSlotsWithDefault],
  );
  const nonEmptyDemiSlots = React.useMemo(
    () => demiSlots.filter((slot) => (vitesseSlotsWithDefault[slot] ?? []).length > 0),
    [demiSlots, vitesseSlotsWithDefault],
  );
  const finalePlayers = vitesseSlotsWithDefault.F1 ?? [];
  // Finales du J2 : dès que les quarts sont composés, les tours suivants s'affichent « En attente ».
  const demiSlotsAffiches = nonEmptyQuartSlots.length > 0 ? demiSlots.filter((slot) => nonEmptyDemiSlots.includes(slot) || enAttente(slot)) : nonEmptyDemiSlots;
  const finaleAffichee = finalePlayers.length > 0 || (nonEmptyQuartSlots.length > 0 && enAttente("F1"));
  const quartsProvisoires = vitesseFinales?.format === "J2_2027" && vitesseFinales.fige === false;
  const showFinalesBlock =
    showFinale &&
    (finalePlayers.length > 0 || nonEmptyDemiSlots.length > 0 || nonEmptyQuartSlots.length > 0);

  const gardienSlots = React.useMemo(() => gardienFinales?.slots ?? {}, [gardienFinales?.slots]);
  const gardienSlotsWithDefault = React.useMemo<Record<string, GardienFinalesPlayer[]>>(
    () => ({ F1: [], ...gardienSlots }),
    [gardienSlots],
  );
  const gardienDemiSlots = React.useMemo(
    () =>
      Object.keys(gardienSlotsWithDefault)
        .filter((k) => /^DF\d+$/.test(k) && (gardienSlotsWithDefault[k] ?? []).length > 0)
        .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2))),
    [gardienSlotsWithDefault],
  );
  const gardienFinalePlayers = gardienSlotsWithDefault.F1 ?? [];
  const gardienJ2 = gardienFinales?.format === "J2_2027";
  // Finales du J2 : dès que les demies sont composées, la finale s'affiche « En attente ».
  const gardienFinaleAffichee =
    gardienFinalePlayers.length > 0 ||
    (gardienDemiSlots.length > 0 && gardienFinales?.courses?.F1?.statut === "EN_ATTENTE");
  const mitrailletteClassement = mitraillette?.classement ?? [];
  const mitrailletteTop3 = React.useMemo(
    () => filtrerMitraillette(mitraillette?.classement ?? [], selectedTeam?.id, searchTerm).slice(0, 3),
    [mitraillette, selectedTeam, searchTerm],
  );
  const gardienTotalAttempts = React.useMemo(
    () =>
      (data?.jour1 ?? []).filter(
        (a) => a.metrics.type === "gardien_arret" && a.metrics.tempsTotal > 0,
      ),
    [data],
  );
  const gardienAtelierTop3 = React.useMemo(() => {
    let filtered = gardienTotalAttempts;
    const selectedTeamId = selectedTeam?.id?.toLowerCase();
    if (selectedTeamId) {
      filtered = filtered.filter((a) => (a.equipeId ?? "").toLowerCase() === selectedTeamId);
    }
    const correspond = preparerRecherche(searchTerm);
    if (correspond) {
      filtered = filtered.filter((a) => correspond([a.joueurName, a.equipeId, a.equipeName]));
    }
    return [...filtered]
      .sort((a, b) => {
        const ta = a.metrics.type === "gardien_arret" ? a.metrics.tempsTotal : Number.MAX_SAFE_INTEGER;
        const tb = b.metrics.type === "gardien_arret" ? b.metrics.tempsTotal : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      })
      .slice(0, 3);
  }, [gardienTotalAttempts, selectedTeam, searchTerm]);
  const showGardienBlock =
    showFinaleGardien &&
    (gardienFinalePlayers.length > 0 ||
      gardienDemiSlots.length > 0 ||
      gardienTotalAttempts.length > 0 ||
      mitrailletteClassement.length > 0);

  const finaleCombiTop3 = React.useMemo(() => {
    const selectedTeamId = selectedTeam?.id?.toLowerCase();
    const correspond = preparerRecherche(searchTerm);
    const vitesseAttempts = groupByAtelier.jour1.vitesse.filter((a) => {
      if (a.metrics.type !== "vitesse" || (a.metrics.tempsTotal ?? 0) === 0) return false;
      if (selectedTeamId && (a.equipeId ?? "").toLowerCase() !== selectedTeamId) return false;
      if (correspond && !correspond([a.joueurName, a.equipeId, a.equipeName])) return false;
      return true;
    });
    return [...vitesseAttempts]
      .sort((a, b) => {
        const ta = a.metrics.type === "vitesse" ? (a.metrics.tempsTotal ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
        const tb = b.metrics.type === "vitesse" ? (b.metrics.tempsTotal ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      })
      .slice(0, 3);
  }, [groupByAtelier, selectedTeam, searchTerm]);

  // R1 (spec ux-etats-vides-et-microcopie) : comptage sur les données brutes, indépendant des filtres.
  const sections: SectionsChallenge = {
    enCeMoment: momentumItems.length,
    finalesJoueur: finalePlayers.length + nonEmptyDemiSlots.length + nonEmptyQuartSlots.length,
    finalesGardien:
      gardienFinalePlayers.length +
      gardienDemiSlots.length +
      gardienTotalAttempts.length +
      mitrailletteClassement.length,
    evaluationJoueur:
      groupByAtelier.jour1.vitesse.length + groupByAtelier.jour1.tir.length + groupByAtelier.jour1.glisse_crosse.length,
    evaluationGardien: groupByAtelier.jour1.gardien_vitesse.length + groupByAtelier.jour1.gardien_arret.length,
  };
  const pageVide = Boolean(data) && challengeEntierementVide(sections);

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
            <div className="flex items-center gap-2">
              <div className="h-12 w-12 rounded-full overflow-hidden bg-slate-800/80 flex-shrink-0">
                <img src={challengeIcon} alt="Challenge" className="h-full w-full object-cover scale-150" loading="lazy" />
              </div>
              <h1 className="text-xl font-semibold text-white">Challenge</h1>
            </div>
            {selectedTeam && (
              <div className="flex items-center gap-2 text-xs text-emerald-200 pr-1">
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
            {!pageVide && <div className="flex flex-col gap-2 max-w-xl">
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
                  className={`rounded-full border px-3 py-1 ${showEvaluationGardien ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-200 border-slate-600"}`}
                  onClick={() => setShowEvaluationGardien((v) => !v)}
                >
                  Eval Gardien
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
            </div>}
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

          {pageVide && <EtatVide message={messageChallengeVide(structure, creneauxPublics ?? [], maintenant)} />}

          {data && !pageVide && (
            <>
              {visibleMomentumItems.length > 0 && (
                <section className="space-y-2">
                  <h2 className="text-base font-semibold text-white">En ce moment</h2>
                  <ChallengeMomentumSlider items={visibleMomentumItems} focusId={momentumFocusId} />
                </section>
              )}

              {showFinalesBlock && (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-white">
                      Finales Challenge Joueur {finalesJoueurLabel ? `- ${finalesJoueurLabel}` : ""}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <button
                        className={`rounded-full border px-3 py-1 ${showFinaleVitesse ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowFinaleVitesse((v) => !v)}
                      >Vitesse</button>
                      <button
                        className={`rounded-full border px-3 py-1 ${showFinaleCombi ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowFinaleCombi((v) => !v)}
                      >Combiné</button>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {showFinaleVitesse && finaleAffichee && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Finale Vitesse</h3>
                        {renderFinaleList()}
                      </div>
                    )}
                    {showFinaleVitesse && demiSlotsAffiches.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Demi Finales</h3>
                        <div className="grid gap-3 md:grid-cols-2">
                          {demiSlotsAffiches.map((slot) => {
                            const index = Number(slot.slice(2));
                            return renderVitesseSlot(slot, `Demi Finale ${index}`);
                          })}
                        </div>
                      </div>
                    )}
                    {showFinaleVitesse && nonEmptyQuartSlots.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Quart de finale</h3>
                        {quartsProvisoires && (
                          <p className="text-xs text-slate-300">Composition provisoire, d'après les temps du J1.</p>
                        )}
                        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                          {nonEmptyQuartSlots.map((slot) => {
                            const index = Number(slot.slice(2));
                            return renderVitesseSlot(slot, `Quart de Finale ${index}`);
                          })}
                        </div>
                      </div>
                    )}
                    {showFinaleCombi && finaleCombiTop3.length > 0 && <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-200">
                        <h3 className="text-sm font-semibold text-slate-200">Finale Combiné Joueur</h3>
                        <Link to="/challenge/finale-combine" className="text-emerald-300 hover:text-emerald-200 font-semibold">
                          Voir tout
                        </Link>
                      </div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                      {(
                        <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                          <div className="overflow-auto">
                            <table className="min-w-full text-xs text-slate-100">
                              <thead className="text-[11px] uppercase text-slate-400">
                                <tr>
                                  <th className="py-1 pr-3 text-left">Joueur</th>
                                  <th className="py-1 text-right">Temps combiné</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800 text-[12px]">
                                {finaleCombiTop3.map((a, idx) => {
                                  const eqKey = (a.equipeId ?? "").toLowerCase();
                                  const equipe = teamMap.get(eqKey);
                                  const tempsTotal = a.metrics.type === "vitesse" ? (a.metrics.tempsTotal ?? 0) : 0;
                                  return (
                                    <tr key={`${a.atelierId}-${a.joueurId}-${idx}`}>
                                      <td className={`py-1 pr-3 font-semibold ${idx < 3 ? "text-emerald-200" : "text-slate-100"}`}>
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
                                      <td className={`py-1 text-right ${idx < 3 ? "text-emerald-200" : "text-slate-100"}`}>
                                        {(tempsTotal / 1000).toFixed(2)} s
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      )}
                    </div>}
                  </div>
                </section>
              )}

              {showGardienBlock && (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-white">
                      Finales Challenge Gardien {finalesGardienLabel ? `- ${finalesGardienLabel}` : ""}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <button
                        className={`rounded-full border px-3 py-1 ${showFinaleGardienVitesse ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowFinaleGardienVitesse((v) => !v)}
                      >Vitesse</button>
                      <button
                        className={`rounded-full border px-3 py-1 ${showFinaleGardienCombi ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowFinaleGardienCombi((v) => !v)}
                      >{gardienJ2 || mitrailletteClassement.length > 0 ? "Mitraillette" : "Combiné"}</button>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {showFinaleGardienVitesse && gardienFinaleAffichee && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Finale</h3>
                        <GardienSlotCard players={gardienFinalePlayers} teamMap={teamMap} buildLogoUrl={buildLogoUrl} statusBadgeClass={statusBadgeClass} statusLabel={statusLabel} renderPlace={renderPlace} vide={gardienFinalePlayers.length === 0 ? "En attente" : undefined} />
                      </div>
                    )}
                    {showFinaleGardienVitesse && gardienDemiSlots.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-200">Demi-finales</h3>
                        {gardienJ2 && gardienFinales?.fige === false && (
                          <p className="text-xs text-slate-300">Composition provisoire, d'après les temps du J1.</p>
                        )}
                        <div className="grid gap-3 md:grid-cols-2">
                          {gardienDemiSlots.map((slot) => (
                            <GardienSlotCard
                              key={slot}
                              label={`Demi-finale ${slot.slice(2)}`}
                              players={gardienSlotsWithDefault[slot] ?? []}
                              teamMap={teamMap}
                              buildLogoUrl={buildLogoUrl}
                              statusBadgeClass={statusBadgeClass}
                              statusLabel={statusLabel}
                              renderPlace={renderPlace}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                    {showFinaleGardienCombi && mitrailletteClassement.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <h3 className="text-sm font-semibold text-slate-200">Mitraillette</h3>
                          <Link to="/challenge/finale-atelier-gardien" className="text-emerald-300 hover:text-emerald-200 font-semibold text-xs">
                            Voir tout
                          </Link>
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                        <TableMitraillette lignes={mitrailletteTop3} teamMap={teamMap} />
                      </div>
                    )}
                    {showFinaleGardienCombi && mitrailletteClassement.length === 0 && gardienTotalAttempts.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <h3 className="text-sm font-semibold text-slate-200">Finale Atelier Gardien</h3>
                          <Link to="/challenge/finale-atelier-gardien" className="text-emerald-300 hover:text-emerald-200 font-semibold text-xs">
                            Voir tout
                          </Link>
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                        <GardienTotalTable
                          attempts={gardienAtelierTop3}
                          teamMap={teamMap}
                        />
                      </div>
                    )}
                  </div>
                </section>
              )}

              {showEvaluation && sections.evaluationJoueur > 0 && (
                <section className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col">
                        <h2 className="text-base font-semibold text-white">Evaluation Joueur</h2>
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
                        Agilité
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {showVitesse && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <IconeAtelier atelier="vitesse" />
                            <span className="text-sm font-semibold text-white">Joueur - Atelier Vitesse</span>
                          </div>
                          <Link to="/challenge/atelier/vitesse" className="text-emerald-300 hover:text-emerald-200 font-semibold">
                            Voir tout
                          </Link>
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                        {renderTable("Joueur - Atelier Vitesse", applyFilters(groupByAtelier.jour1.vitesse, "vitesse", { limitTop: 3 }), {
                          hideTitle: true,
                        })}
                      </div>
                    )}
                    {showTir && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <IconeAtelier atelier="tir" />
                            <span className="text-sm font-semibold text-white">Joueur - Atelier Tir</span>
                          </div>
                          <Link to="/challenge/atelier/tir" className="text-emerald-300 hover:text-emerald-200 font-semibold">
                            Voir tout
                          </Link>
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                        {renderTable("Joueur - Atelier Tir", applyFilters(groupByAtelier.jour1.tir, "tir", { limitTop: 3 }), { hideTitle: true })}
                      </div>
                    )}
                    {showGlisse && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <IconeAtelier atelier="agilite" />
                            <span className="text-sm font-semibold text-white">Joueur - Atelier Agilité</span>
                          </div>
                          <Link to="/challenge/atelier/glisse_crosse" className="text-emerald-300 hover:text-emerald-200 font-semibold">
                            Voir tout
                          </Link>
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                        {renderTable(
                          "Joueur - Atelier Agilité",
                          applyFilters(groupByAtelier.jour1.glisse_crosse, "glisse_crosse", { limitTop: 3 }),
                          { hideTitle: true }
                        )}
                      </div>
                    )}
                  </div>

                </section>
              )}

              {showEvaluationGardien && sections.evaluationGardien > 0 && (
                <section className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-white">Evaluation Gardien</h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <button
                        className={`rounded-full border px-3 py-1 ${showEvalGardienVitesse ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowEvalGardienVitesse((v) => !v)}
                      >Vitesse</button>
                      <button
                        className={`rounded-full border px-3 py-1 ${showEvalGardienAgilite ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60" : "bg-slate-800 text-slate-300 border-slate-700"}`}
                        onClick={() => setShowEvalGardienAgilite((v) => !v)}
                      >Agilité</button>
                    </div>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {showEvalGardienVitesse && groupByAtelier.jour1.gardien_vitesse.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <IconeAtelier atelier="vitesse" />
                            <span className="text-sm font-semibold text-white">Gardien - Challenge Vitesse</span>
                          </div>
                          <Link to="/challenge/atelier/gardien_vitesse" className="text-emerald-300 hover:text-emerald-200 font-semibold">
                            Voir tout
                          </Link>
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                        {renderTable("Gardien - Challenge Vitesse", applyFilters(groupByAtelier.jour1.gardien_vitesse, "vitesse", { limitTop: 3 }), { hideTitle: true })}
                      </div>
                    )}
                    {showEvalGardienAgilite && groupByAtelier.jour1.gardien_arret.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-200">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">Gardien - Gammes chronométrées</span>
                          </div>
                          <Link to="/challenge/atelier/gardien_arret" className="text-emerald-300 hover:text-emerald-200 font-semibold">
                            Voir tout
                          </Link>
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Top 3</div>
                        {renderTable("Gardien - Gammes chronométrées", applyFilters(groupByAtelier.jour1.gardien_arret, "gardien_arret", { limitTop: 3 }), { hideTitle: true })}
                      </div>
                    )}
                  </div>
                </section>
              )}

            </>
          )}
        </div>
      </div>
    </div>
  );
}

function GardienTotalTable({
  attempts,
  teamMap,
}: {
  attempts: Attempt[];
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
                  <td className={`py-1 pr-3 font-semibold ${idx < 3 ? "text-emerald-200" : "text-slate-100"}`}>
                    <span className="inline-flex items-center gap-2">
                      {a.equipeLogoUrl || equipe?.logoUrl ? (
                        <img
                          src={(a.equipeLogoUrl as string) || (equipe?.logoUrl as string)}
                          alt={a.equipeName || equipe?.name || "Équipe"}
                          className="h-6 w-6 rounded-full object-cover"
                        />
                      ) : null}
                      <span>{a.joueurName}</span>
                    </span>
                  </td>
                  <td className="py-1 text-right text-slate-100">{m ? m.nbButs : "-"}</td>
                  <td className="py-1 text-right pl-3 text-slate-100">
                    {m && m.tempsTotal > 0 ? `${(m.tempsTotal / 1000).toFixed(2)} s` : "-"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function GardienSlotCard({
  label,
  players,
  teamMap,
  buildLogoUrl,
  statusBadgeClass,
  statusLabel,
  renderPlace,
  vide = "Aucun gardien.",
}: {
  label?: string;
  players: GardienFinalesPlayer[];
  teamMap: Map<string, { id: string; name: string; logoUrl?: string | null }>;
  buildLogoUrl: (name: string) => string;
  statusBadgeClass: (status?: GardienFinalesPlayer["status"]) => string;
  statusLabel: (status?: GardienFinalesPlayer["status"]) => string;
  /** Place d'arrivée d'une course validée. */
  renderPlace: (player: GardienFinalesPlayer) => React.ReactNode;
  vide?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2">
      {label && (
        <span className="text-sm font-semibold text-white">{label}</span>
      )}
      {players.length === 0 ? (
        <p className="text-slate-300 text-xs">{vide}</p>
      ) : (
        <ul className="space-y-2">
          {players.map((player) => {
            const equipe = teamMap.get(player.teamId.toLowerCase());
            const displayTeamName = player.teamName ?? equipe?.name ?? null;
            const nomLogo = nomPourLogoDeSecours(equipe, player.teamName);
            const fallbackLogo = nomLogo ? buildLogoUrl(nomLogo) : null;
            const logo = equipe?.logoUrl ?? fallbackLogo;
            const isWinner = player.status === "winner";
            return (
              <li key={player.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  {logo ? (
                    <img src={logo} alt={displayTeamName ?? "Équipe"} className="h-6 w-6 rounded-full object-cover" />
                  ) : null}
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold truncate ${isWinner ? "text-amber-200" : "text-slate-100"}`}>
                      {player.name}
                    </p>
                    {player.teamName && (
                      <p className="text-xs text-slate-400 truncate">{player.teamName}</p>
                    )}
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-2">
                  {renderPlace(player)}
                  {player.status ? (
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(player.status)}`}>
                      {statusLabel(player.status)}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ChallengeMomentumSlider({
  items,
  focusId,
}: {
  items: ChallengeMomentumItem[];
  focusId: string | null;
}) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const cardRefs = React.useRef<Record<string, HTMLAnchorElement | null>>({});

  React.useEffect(() => {
    if (!trackRef.current || !focusId) return;
    const target = cardRefs.current[focusId];
    if (!target) return;
    const container = trackRef.current;
    const targetCenter = target.offsetLeft + target.offsetWidth / 2;
    const scrollLeft = Math.max(targetCenter - container.clientWidth / 2, 0);
    container.scrollTo({ left: scrollLeft, behavior: "smooth" });
  }, [focusId, items]);

  if (items.length === 0) return null;

  const centerLabel = (item: ChallengeMomentumItem) => {
    if (item.status === "ongoing") return "En cours";
    if (item.status === "finished") return "Terminé";
    return new Date(item.startAt).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="relative">
      <div
        ref={trackRef}
        className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory md:grid md:grid-cols-3 md:overflow-visible md:snap-none"
      >
        {items.map((item) => {
          const isFocused = item.id === focusId;
          return (
            <Link
              key={item.id}
              ref={(el) => {
                cardRefs.current[item.id] = el;
              }}
              to={`/challenge`}
              className={`relative snap-center min-w-[220px] max-w-[240px] flex-shrink-0 rounded-2xl border border-slate-800 bg-slate-900/70 p-3 shadow-inner shadow-slate-950 transition hover:-translate-y-0.5 md:min-w-0 md:max-w-none md:w-full md:flex-shrink ${
                isFocused ? "border-slate-600/80" : ""
              } ${item.status === "ongoing" ? "live-pulse-card border-amber-300/70 ring-2 ring-amber-300/40" : ""}`}
            >
              <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
                <div
                  className="absolute inset-y-0 left-0 w-2/5 opacity-20"
                  style={{
                    backgroundImage: item.teamLogoUrl ? `url(${item.teamLogoUrl})` : undefined,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    maskImage: "linear-gradient(90deg, rgba(0,0,0,0.8), rgba(0,0,0,0))",
                    WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0.8), rgba(0,0,0,0))",
                    transform: "skewX(-10deg)",
                    transformOrigin: "left",
                  }}
                />
              </div>
              <div className="relative">
                <div className="text-xs text-slate-400 text-center">
                  {item.activityLabel}
                </div>
                <div className={`mt-1 text-sm font-semibold text-center ${item.status === "ongoing" ? "text-amber-200" : "text-slate-100"}`}>
                  {centerLabel(item)}
                </div>
                <div className="mt-3 flex items-center justify-center gap-2 min-w-0">
                  {item.teamLogoUrl ? (
                    <img
                      src={item.teamLogoUrl}
                      alt={item.teamName}
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : null}
                  <span className="text-[13px] font-semibold text-slate-100 truncate">
                    {item.teamName}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}



