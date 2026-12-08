import React from "react";
import planningIcon from "../assets/icons/nav/planning.png";
import { useMatchesFiltered } from "../hooks/useMatches";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useCreneauxActivitePublics } from "../hooks/useCreneauxActivitePublics";
import {
  HAUTEUR_ENTETE_CALENDRIER,
  construireCalendrier,
  enMinutes,
  hauteurLigne,
  heureParis,
  jourParDefaut,
  libelleBarre,
  minuteDefilementInitial,
  minuteMaintenant,
  type BarreCalendrier,
} from "../utils/planningCalendaire";
import { tournamentDateKey } from "../utils/tournamentDate";
import { useMaintenant } from "../hooks/useMaintenant";
import Breadcrumbs from "../components/navigation/Breadcrumbs";
import { ACCUEIL_CRUMB, PLANNING_CRUMB } from "../components/navigation/breadcrumbItems";

const TEAM_COL_W = 120;
const HEADER_H = HAUTEUR_ENTETE_CALENDRIER;
const CHART_W = 1500;

const C_NOW = "#ef4444";

type Infobulle = { x: number; y: number; text: string; cle: string | null };

export default function PlanningCalendairePage() {
  const { data: allMatches } = useMatchesFiltered({});
  const { data: structure } = useStructureTournoi();
  const { data: creneaux } = useCreneauxActivitePublics();
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const headerRef = React.useRef<HTMLDivElement>(null);
  const [topOffset, setTopOffset] = React.useState(64);

  // Onglets = jours de la structure (spec §2.4).
  const jours = React.useMemo(() => structure?.jours ?? [], [structure]);
  const [selectedDay, setSelectedDay] = React.useState<string | null>(null);
  const maintenant = useMaintenant();
  const activeDay = selectedDay ?? jourParDefaut(structure, maintenant);

  React.useLayoutEffect(() => {
    const update = () => {
      const appHeader = document.querySelector("header");
      const top = appHeader ? appHeader.getBoundingClientRect().height : 64;
      setTopOffset(top);
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const calendrier = React.useMemo(
    () => construireCalendrier(structure, activeDay, allMatches ?? [], creneaux ?? []),
    [structure, activeDay, allMatches, creneaux],
  );
  const rows = calendrier.lignes;
  const T_START = calendrier.axe.debut;
  const T_END = calendrier.axe.fin;
  const T_RANGE = T_END - T_START;
  const xOf = (min: number) => ((min - T_START) / T_RANGE) * CHART_W;
  const wOf = (a: string, b: string) =>
    Math.max(((enMinutes(b) - enMinutes(a)) / T_RANGE) * CHART_W, 4);
  const HOUR_TICKS = Array.from(
    { length: Math.floor(T_RANGE / 60) + 1 },
    (_, i) => T_START + i * 60,
  );

  // R5 (spec ux-planning-calendaire-et-timeline) : la grille occupe la hauteur disponible.
  const [hauteurDispo, setHauteurDispo] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const mesurer = () => setHauteurDispo(el.clientHeight);
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const ROW_H = hauteurLigne(hauteurDispo, rows.length);
  const BAR_H = Math.round(ROW_H / 2);
  const BAR_Y_OFF = (ROW_H - BAR_H) / 2;

  const SVG_H = HEADER_H + rows.length * ROW_H + 10;
  // R3 : `cle` = barre ouverte au toucher (bascule) ; null = infobulle de survol.
  const [tooltip, setTooltip] = React.useState<Infobulle | null>(null);

  // R1 : position initiale = premier événement du jour (ou l'heure actuelle le jour même).
  // La colonne des équipes est collante : la minute cible se place juste à sa droite.
  const jourAffiche = jours.find((j) => j.code === activeDay) ?? null;
  const estAujourdhui = !!jourAffiche && jourAffiche.date === tournamentDateKey(maintenant);
  const minuteCourante = enMinutes(heureParis(maintenant.toISOString()) ?? "00:00");
  const minuteInitiale = minuteDefilementInitial(calendrier, estAujourdhui, minuteCourante);
  // Repositionné au changement de jour ou de contenu, pas à chaque minute de l'horloge
  // (l'utilisateur a pu faire défiler la grille entre-temps).
  const positionneePourRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!scrollRef.current || rows.length === 0) return;
    const cle = `${activeDay}|${rows.length}|${T_START}|${T_END}`;
    if (positionneePourRef.current === cle) return;
    positionneePourRef.current = cle;
    const x = ((minuteInitiale - T_START) / (T_END - T_START)) * CHART_W;
    scrollRef.current.scrollLeft = Math.max(0, x);
  }, [activeDay, rows.length, T_START, T_END, minuteInitiale]);

  const basculerInfobulle = (e: React.MouseEvent, bar: BarreCalendrier, cle: string) => {
    e.stopPropagation();
    setTooltip((t) => (t?.cle === cle ? null : { x: e.clientX + 14, y: e.clientY - 32, text: bar.infobulle, cle }));
  };
  const survoler = (e: React.MouseEvent, bar: BarreCalendrier) =>
    setTooltip((t) => (t?.cle ? t : { x: e.clientX + 14, y: e.clientY - 32, text: bar.infobulle, cle: null }));

  // R5 (spec ux-dates-heures-multi-jours) : ligne et légende « Maintenant » seulement si le jour
  // affiché est aujourd'hui (Paris) et que l'heure tombe dans l'axe.
  const nowMin = minuteMaintenant(structure, activeDay, maintenant, calendrier.axe);
  const legend = calendrier.legende.map((item) => ({ color: item.couleur, label: item.libelle }));

  return (
    <div
      className="fixed inset-x-0 bottom-20 flex flex-col overflow-hidden md:bottom-4"
      style={{ top: topOffset }}
    >
      <div
        ref={headerRef}
        className="bg-slate-900 border-b border-slate-800 px-4 pt-3 pb-2 shadow-md flex-shrink-0"
      >
        <Breadcrumbs items={[ACCUEIL_CRUMB, PLANNING_CRUMB, { label: "Planning calendaire" }]} />
        <div className="flex items-center gap-3 mb-2 mt-2">
          <div className="h-10 w-10 rounded-full overflow-hidden bg-slate-800/80 flex-shrink-0">
            <img
              src={planningIcon}
              alt=""
              className="h-full w-full object-cover scale-150"
              loading="lazy"
            />
          </div>

          <h1 className="text-lg font-semibold text-white">Planning Calendaire</h1>

          <div className="flex gap-2 ml-auto">
            {jours.map(({ code: key, libelle: label }) => (
              <button
                key={key}
                onClick={() => setSelectedDay(key)}
                className={`text-sm px-3 py-1 rounded-full border transition-colors ${
                  activeDay === key
                    ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300 font-semibold"
                    : "bg-transparent border-slate-600 text-slate-400 hover:text-slate-200 hover:border-slate-400"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-4 flex-wrap">
          {legend.map((item) => (
            <div key={item.label} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: item.color }} />
              <span className="text-xs text-slate-400">{item.label}</span>
            </div>
          ))}

          {nowMin !== null && (
            <div className="flex items-center gap-1.5 ml-2" data-testid="legende-maintenant">
              <div className="w-3 h-0.5 flex-shrink-0" style={{ background: C_NOW }} />
              <span className="text-xs text-slate-400">Maintenant</span>
            </div>
          )}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-auto pb-24 md:pb-6"
        data-testid="calendrier-defilement"
        onMouseLeave={() => setTooltip((t) => (t?.cle ? t : null))}
        onClick={() => setTooltip(null)}
      >
        <div style={{ display: "flex", minWidth: TEAM_COL_W + CHART_W + 10 }}>
          <div
            className="flex-shrink-0 bg-slate-950 border-r border-slate-800 z-10"
            style={{
              position: "sticky",
              left: 0,
              width: TEAM_COL_W,
            }}
          >
            <div
              style={{ height: HEADER_H }}
              className="border-b border-slate-700 bg-slate-900"
            />

            {rows.map((row, i) => (
              <div
                key={row.cle}
                style={{
                  height: ROW_H,
                  background: i % 2 === 0 ? "#111827" : "#0f172a",
                  borderBottom: "1px solid #1e293b",
                }}
                className="flex items-center px-2"
                data-testid={row.type === "groupe" ? "ligne-calendrier-groupe" : "ligne-calendrier-equipe"}
              >
                {/* R3 (spec ux-libelles-placeholders-groupes-statuts) : ligne de groupe atténuée. */}
                <span
                  className={`text-xs truncate leading-tight ${
                    row.type === "groupe" ? "italic text-slate-400" : "text-slate-300 font-medium"
                  }`}
                  title={row.libelle}
                >
                  {row.libelle}
                </span>
              </div>
            ))}
          </div>

          <svg
            width={CHART_W + 10}
            height={SVG_H}
            style={{ display: "block", flexShrink: 0 }}
          >
            <rect x={0} y={0} width={CHART_W + 10} height={SVG_H} fill="#0f172a" />

            {rows.map((_, i) => (
              <rect
                key={i}
                x={0}
                y={HEADER_H + i * ROW_H}
                width={CHART_W + 10}
                height={ROW_H}
                fill={i % 2 === 0 ? "#111827" : "#0f172a"}
              />
            ))}

            {HOUR_TICKS.map((min) => {
              const x = xOf(min);
              const h = String(Math.floor(min / 60)).padStart(2, "0");
              return (
                <g key={min}>
                  <line x1={x} y1={HEADER_H} x2={x} y2={SVG_H - 5} stroke="#1e3a5f" strokeWidth={1} />
                  <text x={x} y={HEADER_H - 6} fill="#64748b" fontSize={11} textAnchor="middle">
                    {h}:00
                  </text>
                </g>
              );
            })}

            <line x1={0} y1={HEADER_H} x2={CHART_W + 10} y2={HEADER_H} stroke="#334155" strokeWidth={1} />

            {rows.map((_, i) => (
              <line
                key={i}
                x1={0}
                y1={HEADER_H + (i + 1) * ROW_H}
                x2={CHART_W + 10}
                y2={HEADER_H + (i + 1) * ROW_H}
                stroke="#1e293b"
                strokeWidth={1}
              />
            ))}

            {rows.map((row, i) => {
              const y = HEADER_H + i * ROW_H;
              return row.barres.map((bar, j) => {
                const x = xOf(enMinutes(bar.debut));
                const w = wOf(bar.debut, bar.fin);
                const cle = `${row.cle}|${j}`;
                const texte = libelleBarre(bar, w);

                return (
                  <g
                    key={j}
                    cursor="pointer"
                    data-testid="barre-calendrier"
                    data-incertain={bar.incertain ? "true" : undefined}
                    onMouseEnter={(e) => survoler(e, bar)}
                    onMouseMove={(e) => survoler(e, bar)}
                    onMouseLeave={() => setTooltip((t) => (t?.cle ? t : null))}
                    // R3 : au toucher, ouvre / referme l'infobulle de cette barre.
                    onClick={(e) => basculerInfobulle(e, bar, cle)}
                  >
                    <title>{bar.infobulle}</title>
                    <rect
                      x={x}
                      y={y + BAR_Y_OFF}
                      width={w}
                      height={BAR_H}
                      fill={bar.couleur}
                      rx={4}
                      {...(bar.incertain
                        ? { stroke: "#fcd34d", strokeWidth: 1.5, strokeDasharray: "3,2" }
                        : {})}
                    />

                    {texte && (
                      <text
                        x={x + w / 2}
                        y={y + BAR_Y_OFF + BAR_H / 2 + 3}
                        fill="#fff"
                        fontSize={9}
                        textAnchor="middle"
                        fontWeight="600"
                        pointerEvents="none"
                      >
                        {texte}
                      </text>
                    )}
                  </g>
                );
              });
            })}

            {nowMin !== null && (
              <line
                data-testid="ligne-maintenant"
                x1={xOf(nowMin)}
                y1={HEADER_H}
                x2={xOf(nowMin)}
                y2={SVG_H - 5}
                stroke={C_NOW}
                strokeWidth={1.5}
                strokeDasharray="4,3"
              />
            )}
          </svg>
        </div>
      </div>

      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none bg-slate-800 border border-slate-600 text-white text-xs rounded px-2 py-1.5 shadow-lg"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          {tooltip.text.split(" · ").map((line, i) => (
            <div key={i} className={i === 0 ? "font-semibold" : "text-slate-300"}>
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
