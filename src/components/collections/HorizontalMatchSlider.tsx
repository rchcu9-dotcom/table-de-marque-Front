import React from "react";
import HexBadge from "../ds/HexBadge";
import type { Match } from "../../api/match";
import { resolveTeamLabel } from "../../utils/amicalTeams";
import { libelleEquipe } from "../../utils/libelles";
import icon5v5 from "../../assets/icons/nav/fivev5.png";
import icon3v3 from "../../assets/icons/nav/threev3.png";
import iconChallenge from "../../assets/icons/nav/challenge.png";
import { abregerJour, heureCreneau, libelleJourDe } from "../../utils/formatCreneau";

type Props = {
  matches: Match[];
  currentMatchId?: string;
  onSelect?: (id: string) => void;
  testIdPrefix?: string;
  focusTestId?: string;
  getCardClassName?: (match: Match) => string;
  centered?: boolean;
  withDiagonalBg?: boolean;
  focusAlign?: "center" | "end";
  desktopJustify?: boolean;
};

const compIcon: Record<string, string> = {
  "5v5": icon5v5,
  "3v3": icon3v3,
  challenge: iconChallenge,
};

function winnerClass(match: Match, side: "A" | "B") {
  if (match.status !== "finished") return "text-slate-100";
  if (match.scoreA === null || match.scoreB === null) return "text-slate-100";
  if (match.scoreA === match.scoreB) return "text-slate-100";
  const isWinner = side === "A" ? match.scoreA > match.scoreB : match.scoreB > match.scoreA;
  return isWinner ? "text-emerald-300" : "text-slate-100";
}

export default function HorizontalMatchSlider({
  matches,
  currentMatchId,
  onSelect,
  testIdPrefix = "poule-slider-card",
  focusTestId,
  getCardClassName,
  centered = false,
  withDiagonalBg = false,
  focusAlign = "center",
  desktopJustify = false,
}: Props) {
  const sliderRef = React.useRef<HTMLDivElement | null>(null);
  const cardRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  const formatInfo = (match: Match) => {
    // Fuseau Europe/Paris (spec ux-dates-heures-multi-jours) ; « Sam. ».
    const day = abregerJour(libelleJourDe(null, match.date));
    const time = heureCreneau(match.date);
    const label = match.pouleName || match.pouleCode || "";
    const isScored = (match.status === "finished" || match.status === "ongoing") && match.scoreA !== null && match.scoreB !== null;
    const headerPrimary = isScored ? `${match.scoreA} - ${match.scoreB}` : time;
    const headerSecondary = isScored ? "" : label ? `${label} • ${day}` : day;
    return { headerPrimary, headerSecondary };
  };

  const selectedBorder = (m: Match) => {
    if (m.status === "ongoing") return "!border-amber-300/80";
    if (m.status === "finished") return "!border-sky-400/80";
    return "!border-slate-600/80";
  };

  React.useEffect(() => {
    if (!sliderRef.current || !currentMatchId) return;
    const target = cardRefs.current[currentMatchId];
    if (!target) return;
    const container = sliderRef.current;
    const targetCenter = target.offsetLeft + target.offsetWidth / 2;
    const scrollLeft =
      focusAlign === "end"
        ? Math.max(target.offsetLeft + target.offsetWidth - container.clientWidth, 0)
        : Math.max(targetCenter - container.clientWidth / 2, 0);
    if (typeof container.scrollTo === "function") {
      container.scrollTo({ left: scrollLeft, behavior: "smooth" });
    } else {
      container.scrollLeft = scrollLeft;
    }
  }, [matches, currentMatchId, focusAlign]);

  if (!matches || matches.length === 0) return null;

  const desktopGridClass = desktopJustify
    ? matches.length <= 1
      ? "md:grid md:grid-cols-1 md:overflow-visible md:snap-none"
      : matches.length === 2
        ? "md:grid md:grid-cols-2 md:overflow-visible md:snap-none"
        : "md:grid md:grid-cols-3 md:overflow-visible md:snap-none"
    : "";

  return (
    // R1 (spec ux-liste-matchs-mobile) : la piste ne déborde jamais de son parent, elle défile.
    <div className="relative min-w-0 max-w-full">
      <div
        ref={sliderRef}
        data-testid={`${testIdPrefix}-track`}
        // Centrage par marges automatiques plutôt que `justify-center` : quand les cartes
        // dépassent la largeur (mobile), `justify-center` rend la 1re carte inatteignable ;
        // des marges `auto` retombent à 0 et la piste défile normalement.
        className={`flex gap-3 overflow-x-auto pb-2 scroll-smooth snap-x snap-mandatory ${centered ? "[&>*:first-child]:ml-auto [&>*:last-child]:mr-auto" : ""} ${desktopGridClass}`}
      >
        {matches.map((m) => (
          <div
            key={m.id}
            data-testid={`${testIdPrefix}-${m.id}`}
            ref={(el) => {
              cardRefs.current[m.id] = el;
            }}
            className={`relative overflow-hidden snap-center min-w-[220px] max-w-[240px] flex-shrink-0 rounded-2xl border border-slate-800 bg-slate-900/70 p-3 shadow-inner shadow-slate-950 cursor-pointer hover:-translate-y-0.5 transition ${
              desktopJustify ? "md:min-w-0 md:max-w-none md:w-full md:flex-shrink" : ""
            } ${
              m.id === currentMatchId ? selectedBorder(m) : ""
            } ${m.status === "ongoing" ? "live-pulse-card" : ""} ${getCardClassName ? getCardClassName(m) : ""}`}
            onClick={() => onSelect?.(m.id)}
          >
            {m.id === currentMatchId && focusTestId ? (
              <span data-testid={focusTestId} />
            ) : null}
            <div className="absolute top-2 right-2 z-10">
              <img
                src={compIcon[(m.competitionType ?? "5v5").toLowerCase()] ?? icon5v5}
                alt={m.competitionType ?? "5v5"}
                className="h-6 w-6 rounded-md bg-slate-800 object-cover"
              />
            </div>
            {withDiagonalBg && (
              <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
                <div
                  className="absolute inset-y-0 left-0 w-1/3 opacity-20"
                  style={{
                    backgroundImage: m.teamALogo ? `url(${m.teamALogo})` : undefined,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    maskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
                    WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0.75), rgba(0,0,0,0))",
                    transform: "skewX(-10deg)",
                    transformOrigin: "left",
                  }}
                />
                <div className="absolute inset-y-0 left-1/3 right-1/3 pointer-events-none" />
                <div
                  className="absolute inset-y-0 right-0 w-1/3 opacity-20"
                  style={{
                    backgroundImage: m.teamBLogo ? `url(${m.teamBLogo})` : undefined,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    maskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
                    WebkitMaskImage: "linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,0.75))",
                    transform: "skewX(-10deg)",
                    transformOrigin: "right",
                  }}
                />
              </div>
            )}
            {(() => {
              const info = formatInfo(m);
              const isScored =
                (m.status === "finished" || m.status === "ongoing") &&
                m.scoreA !== null &&
                m.scoreB !== null;
              const hasWinner =
                m.status === "finished" &&
                m.scoreA !== null &&
                m.scoreB !== null &&
                m.scoreA !== m.scoreB;
              const winnerSide = hasWinner ? (m.scoreA! > m.scoreB! ? "A" : "B") : null;
              return (
                <>
                  <div className="text-sm font-semibold text-slate-100 text-center">
                    {isScored ? (
                      <span className="inline-flex items-center gap-1">
                        <span className={hasWinner && winnerSide === "A" ? "text-emerald-300" : ""}>{m.scoreA}</span>
                        <span className="text-slate-400">-</span>
                        <span className={hasWinner && winnerSide === "B" ? "text-emerald-300" : ""}>{m.scoreB}</span>
                      </span>
                    ) : (
                      info.headerPrimary
                    )}
                  </div>
                  {info.headerSecondary && (
                    <div className="text-xs text-slate-400 text-center">{info.headerSecondary}</div>
                  )}
                </>
              );
            })()}
            <div className="mt-3 flex items-center justify-between gap-2">
              <HexBadge name={libelleEquipe(resolveTeamLabel(m.teamA, m.date, m.jour))} imageUrl={m.teamALogo ?? undefined} size={40} />
              <div className="flex-1 text-center">
                <div className={`text-[13px] font-semibold ${winnerClass(m, "A")}`}>{libelleEquipe(resolveTeamLabel(m.teamA, m.date, m.jour))}</div>
                <div className="text-[11px] text-slate-500">vs</div>
                <div className={`text-[13px] font-semibold ${winnerClass(m, "B")}`}>{libelleEquipe(resolveTeamLabel(m.teamB, m.date, m.jour))}</div>
              </div>
              <HexBadge name={libelleEquipe(resolveTeamLabel(m.teamB, m.date, m.jour))} imageUrl={m.teamBLogo ?? undefined} size={40} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
