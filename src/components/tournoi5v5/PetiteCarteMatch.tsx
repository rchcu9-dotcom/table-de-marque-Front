/* eslint-disable react-hooks/immutability -- refMap (registre de refs du parent), comme avant l'extraction */
import React, { useState } from "react";
import type { Match } from "../../api/match";
import { resolveTeamLabel } from "../../utils/amicalTeams";
import { heureCreneau } from "../../utils/formatCreneau";
import { estLibellePlaceholder, libelleEquipe, libellePlaceholder } from "../../utils/libelles";
import PastilleAttente from "../ds/PastilleAttente";

/**
 * Logo d'équipe et petite carte de match de la page Tournoi 5v5 (extraits de
 * `Tournament5v5Page`, partagés par le rendu graphe et le repli legacy 2026).
 */
export function Logo({ name, url, size = 32 }: { name: string; url?: string | null; size?: number }) {
  // R2 (spec ux-libelles-placeholders-groupes-statuts) : pas d'initiales pour une équipe à déterminer.
  if (estLibellePlaceholder(name)) return <PastilleAttente size={size} titre={libellePlaceholder(name)} />;
  return <LogoEquipe name={name} url={url} size={size} />;
}

function LogoEquipe({ name, url, size = 32 }: { name: string; url?: string | null; size?: number }) {
  const [errored, setErrored] = useState(false);
  const initials = (name ?? "?").slice(0, 2).toUpperCase();
  if (url && !errored) {
    return (
      <img
        src={url}
        alt={name}
        className="rounded-full object-cover bg-slate-800 shrink-0"
        style={{ width: size, height: size }}
        onError={() => setErrored(true)}
      />
    );
  }
  return (
    <div
      className="rounded-full bg-slate-800 text-slate-200 flex items-center justify-center text-[10px] font-semibold shrink-0"
      style={{ width: size, height: size }}
    >
      {initials}
    </div>
  );
}

export function SmallMatchCard({
  match,
  onSelect,
  refMap,
  testId,
  horaire,
}: {
  match: Match;
  onSelect?: (id: string) => void;
  refMap?: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  testId?: string;
  /** Libellé horaire déjà formaté (spec ux-dates-heures-multi-jours, Arch D4), HH:mm Paris par défaut. */
  horaire?: string;
}) {
  const time = horaire ?? heureCreneau(match.date);
  const nomA = libelleEquipe(resolveTeamLabel(match.teamA, match.date, match.jour));
  const nomB = libelleEquipe(resolveTeamLabel(match.teamB, match.date, match.jour));
  // Pas de fond de logo pour une équipe à déterminer (l'URL est dérivée du libellé d'attente).
  const fondA = estLibellePlaceholder(match.teamA) ? null : match.teamALogo;
  const fondB = estLibellePlaceholder(match.teamB) ? null : match.teamBLogo;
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

  return (
    <div
      className={`relative overflow-hidden rounded-lg border bg-slate-900/80 px-3 py-1 shadow-inner shadow-slate-950 cursor-pointer ${
        match.status === "ongoing"
          ? "border-amber-400 live-pulse-card ring-2 ring-amber-300/60"
          : "border-slate-800"
      }`}
      data-testid={testId}
      ref={(el) => {
        if (refMap) {
          refMap.current[match.id] = el;
        }
      }}
      onClick={() => onSelect?.(match.id)}
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-lg opacity-25">
        <div
          className="absolute inset-y-0 left-0 w-1/3"
          style={{
            backgroundImage: fondA ? `url(${fondA})` : undefined,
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
            backgroundImage: fondB ? `url(${fondB})` : undefined,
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
          <Logo name={nomA} url={match.teamALogo} size={20} />
          <span className={`text-[12px] leading-tight font-normal truncate block whitespace-nowrap ${winnerClass("A")}`}>
            {nomA}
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
            className={`text-[12px] leading-tight font-normal truncate text-right block whitespace-nowrap ${winnerClass("B")}`}
          >
            {nomB}
          </span>
          <Logo name={nomB} url={match.teamBLogo} size={20} />
        </div>
      </div>
    </div>
  );
}
