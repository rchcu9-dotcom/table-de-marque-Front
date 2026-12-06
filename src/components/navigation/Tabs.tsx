import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { tabsConfig } from "./tabsConfig";
import { useInscriptionSession } from "../../hooks/useInscriptionSession";
import { getInscriptionMenuItems, getTournamentTabItems } from "../../utils/inscriptionMenus";
import { useStructureTournoi } from "../../hooks/useStructureTournoi";

type Props = {
  variant: "top" | "bottom";
};

export default function Tabs({ variant }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const { role, etape, hasDossierAccess, edition } = useInscriptionSession();
  const { data: structure } = useStructureTournoi();
  const items = [
    ...getTournamentTabItems(
      tabsConfig,
      role,
      etape,
      edition?.affichagePlanningPublic === true,
      structure ?? null,
    ),
    ...getInscriptionMenuItems(role, etape, hasDossierAccess),
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <nav
      className={`flex items-center ${
        // Barre du bas : jusqu'à 9 onglets (organisateur, tournoi construit) pour 360 px.
        // justify-between + overflow-x-auto : en cas de débordement, la liste repart
        // du bord gauche et défile, au lieu d'être coupée des deux côtés (justify-around).
        variant === "bottom"
          ? "justify-between gap-1 overflow-x-auto px-2 py-2"
          : "justify-start gap-1 px-3 py-2"
      }`}
    >
      {items.map((tab) => {
        const active = isActive(tab.path);
        const commonClasses =
          variant === "bottom"
            ? "flex flex-col items-center justify-center rounded-md w-12 h-12 shrink-0 transition-colors"
            : "flex items-center justify-center rounded-md px-3 py-2 text-sm transition-colors";
        const activeClasses = "bg-slate-800 text-white border border-slate-700";
        const inactiveClasses = "text-slate-200 hover:bg-slate-800/60 border border-transparent";
        const label = variant === "bottom" ? tab.shortLabel : tab.label;

        return (
          <button
            key={tab.id}
            onClick={() => navigate(tab.path)}
            className={`${commonClasses} ${active ? activeClasses : inactiveClasses} ${
              variant === "bottom" ? "gap-1" : "gap-2"
            }`}
            aria-label={tab.label}
          >
            <div
              className={`flex items-center justify-center ${
                variant === "bottom" ? "h-7 w-7" : "h-6 w-6"
              } rounded-md overflow-hidden`}
            >
              {tab.iconUrl ? (
                <img
                  src={tab.iconUrl}
                  alt=""
                  className="h-full w-full object-cover"
                  style={{ transform: "scale(1.4)" }}
                />
              ) : (
                <span className="text-[10px] font-semibold">{label.slice(0, 2)}</span>
              )}
            </div>
            <span
              className={
                variant === "bottom"
                  ? "text-[10px] leading-none text-slate-200"
                  : "whitespace-nowrap"
              }
            >
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
