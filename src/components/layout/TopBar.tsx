import React from "react";
import { useNavigate } from "react-router-dom";
import Tabs from "../navigation/Tabs";
import { menuConfig } from "../navigation/tabsConfig";
import type { TabItem } from "../navigation/tabsConfig";
import { useSelectedTeam } from "../../providers/SelectedTeamProvider";
import { useEquipesTournoi } from "../../hooks/useEquipesTournoi";
import { useInscriptionSession } from "../../hooks/useInscriptionSession";
import { getTournamentTabItems } from "../../utils/inscriptionMenus";
import { useStructureTournoi } from "../../hooks/useStructureTournoi";
import AuthButton from "./AuthButton";

type Props = {
  children?: React.ReactNode;
};

export default function TopBar({ children }: Props) {
  const [open, setOpen] = React.useState(false);
  const [selectorOpen, setSelectorOpen] = React.useState(false);
  const [menuPos, setMenuPos] = React.useState<{ top: number; left: number }>({ top: 64, left: 12 });
  const [selectorPos, setSelectorPos] = React.useState<{ top: number; right: number }>({ top: 64, right: 12 });
  const navigate = useNavigate();
  const menuBtnRefMobile = React.useRef<HTMLButtonElement | null>(null);
  const menuBtnRefDesktop = React.useRef<HTMLButtonElement | null>(null);
  const selectorBtnRef = React.useRef<HTMLElement | null>(null);
  const { selectedTeam, setSelectedTeam, toggleMuted } = useSelectedTeam();
  const { data: equipesTournoi } = useEquipesTournoi();
  const { role, etape, edition, planningPublie } = useInscriptionSession();
  const nomTournoi = edition?.nom ?? "Tournoi RCHC U11 2026";
  // Le hamburger ne porte que menuConfig : les items d'inscription (Inscription, Admin, Table)
  // et tabsConfig sont déjà dans la barre visible (Tabs), pas de doublon.
  const { data: structure } = useStructureTournoi();
  const allMenuItems = getTournamentTabItems(
    menuConfig,
    role,
    etape,
    edition?.affichagePlanningPublic === true,
    structure ?? null,
  );
  const hasMenuItems = allMenuItems.length > 0;

  const updateMenuPos = React.useCallback((ref: React.RefObject<HTMLButtonElement | null>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuPos({
      top: rect.bottom + 4,
      left: rect.left,
    });
  }, []);

  const updateSelectorPos = React.useCallback(() => {
    const rect = selectorBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    setSelectorPos({
      top: rect.bottom + 4,
      right: Math.max(8, window.innerWidth - rect.right - 4),
    });
  }, []);

  React.useEffect(() => {
    if (!edition?.nom) return;
    document.title = edition.nom;
  }, [edition?.nom]);

  React.useEffect(() => {
    if (!selectorOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (selectorBtnRef.current && selectorBtnRef.current.contains(e.target as Node)) return;
      setSelectorOpen(false);
    };
    document.addEventListener("click", onClickOutside);
    return () => document.removeEventListener("click", onClickOutside);
  }, [selectorOpen]);

  const onSelectTeam = (id: string | null) => {
    setSelectorOpen(false);
    if (!id) {
      setSelectedTeam(null);
      return;
    }
    const team = equipesTournoi.find((t) => t.id === id);
    if (team) {
      setSelectedTeam({ id: team.id, name: team.name, logoUrl: team.logoUrl ?? undefined, muted: false });
    }
  };

  return (
    <header className="h-14 md:h-16 border-b border-slate-800 flex items-center px-3 md:px-4 bg-slate-950/80 backdrop-blur relative">
      <div className="flex items-center justify-between w-full gap-4 max-w-6xl mx-auto">
        <div className="flex items-center gap-3 min-w-0">
          {hasMenuItems ? (
            <button
              type="button"
              aria-label="Ouvrir le menu"
              className="md:hidden rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-slate-100 hover:bg-slate-800 flex items-center gap-2"
              onClick={() => {
                setOpen((v) => !v);
                updateMenuPos(menuBtnRefMobile);
              }}
              ref={menuBtnRefMobile}
            >
              <span className="flex flex-col gap-1">
                <span className="block w-5 h-0.5 bg-slate-100" />
                <span className="block w-5 h-0.5 bg-slate-100" />
                <span className="block w-5 h-0.5 bg-slate-100" />
              </span>
              <span className="text-xs font-semibold">Plus</span>
            </button>
          ) : null}
          <div className="text-sm md:text-base font-semibold text-white truncate">
            {nomTournoi}
          </div>
        </div>
        <div className="flex items-center gap-3 min-w-0">
          {children ?? null}
          {/* min-w-0 + défilement interne : entre 768 et ~1100 px, les onglets
              élargissaient la page (débordement horizontal sur toutes les pages). */}
          <div className="hidden md:flex min-w-0 overflow-x-auto">
            <Tabs variant="top" />
          </div>
          {hasMenuItems ? (
            <button
              type="button"
              aria-label="Ouvrir le menu"
              className="hidden md:flex shrink-0 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-slate-100 hover:bg-slate-800 items-center gap-2"
              onClick={() => {
                setOpen((v) => !v);
                updateMenuPos(menuBtnRefDesktop);
              }}
              ref={menuBtnRefDesktop}
            >
              <span className="flex flex-col gap-1">
                <span className="block w-5 h-0.5 bg-slate-100" />
                <span className="block w-5 h-0.5 bg-slate-100" />
                <span className="block w-5 h-0.5 bg-slate-100" />
              </span>
              <span className="text-xs font-semibold">Plus</span>
            </button>
          ) : null}
          {planningPublie ? (
            <div className="flex items-center gap-2" ref={(node) => { selectorBtnRef.current = node; }}>
              {selectedTeam ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTeam(null);
                    setSelectorOpen(false);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    toggleMuted();
                  }}
                  className="h-10 w-10 rounded-full overflow-hidden border border-slate-700 bg-slate-800/70 hover:border-amber-400 transition relative"
                  title={`Ne plus suivre : ${selectedTeam.name}`}
                >
                  {selectedTeam.logoUrl ? (
                    <img
                      src={selectedTeam.logoUrl}
                      alt={selectedTeam.name}
                      className={`h-full w-full object-cover ${selectedTeam.muted ? "grayscale opacity-70" : ""}`}
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-xs font-semibold text-white">
                      {selectedTeam.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectorOpen((v) => !v);
                    updateSelectorPos();
                  }}
                  className="text-xs text-slate-300 hover:text-white px-2 py-1 rounded hover:bg-slate-800/70 transition"
                  title="Suivre une équipe"
                >
                  Suivre une équipe
                </button>
              )}
            </div>
          ) : null}
          <AuthButton />
        </div>
      </div>
      {open && hasMenuItems ? (
        <MobileMenu
          top={menuPos.top}
          left={menuPos.left}
          items={allMenuItems}
          onSelect={(path) => {
            setOpen(false);
            navigate(path);
          }}
        />
      ) : null}
      {planningPublie && selectorOpen ? (
        <TeamSelectorDropdown
          top={selectorPos.top}
          right={selectorPos.right}
          teams={equipesTournoi}
          onSelect={onSelectTeam}
          selectedId={selectedTeam?.id ?? null}
        />
      ) : null}
    </header>
  );
}

function MobileMenu({ onSelect, top, left, items }: { onSelect: (path: string) => void; top: number; left: number; items: TabItem[] }) {
  const [menuWidth, setMenuWidth] = React.useState<number>(360);

  React.useEffect(() => {
    const compute = () => {
      const maxLabel = items.reduce((acc, t) => Math.max(acc, t.label.length), 0);
      const estimated = maxLabel * 12 + 48; // char width estimate + padding
      const clamped = Math.max(220, Math.min(estimated, Math.floor(window.innerWidth * 0.95)));
      setMenuWidth(clamped);
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, [items]);

  return (
    <div className="fixed z-[999]" style={{ top: `${top}px`, left: `${left}px` }}>
      <div
        className="border border-slate-800 bg-slate-950/95 backdrop-blur px-4 pb-3 shadow-lg rounded-b-xl max-h-[70vh] overflow-auto"
        style={{ width: `${menuWidth}px` }}
      >
        <nav className="flex flex-col gap-2 pt-2">
          {items.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.path)}
              className="text-left rounded-lg px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-800/70 border border-slate-800 flex items-center gap-3"
            >
              <span className="h-7 w-7 rounded-md overflow-hidden flex items-center justify-center bg-slate-900">
                {tab.iconUrl ? (
                  <img
                    src={tab.iconUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    style={{ transform: "scale(1.4)" }}
                  />
                ) : (
                  <span className="text-[10px] font-semibold">{tab.label.slice(0, 2)}</span>
                )}
              </span>
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

type TeamSelectorProps = {
  teams: { id: string; name: string; logoUrl?: string | null }[];
  onSelect: (id: string | null) => void;
  selectedId: string | null;
  top: number;
  right: number;
};

function TeamSelectorDropdown({ teams, onSelect, selectedId, top, right }: TeamSelectorProps) {
  return (
    <div className="fixed z-[998]" style={{ top: `${top}px`, right: `${right}px` }}>
      <div className="border border-slate-800 bg-slate-950/95 backdrop-blur px-3 py-2 shadow-lg rounded-lg max-h-[70vh] overflow-auto min-w-[220px]">
        <div className="text-xs font-semibold text-slate-300 mb-2 px-1">Quelle équipe suivre ?</div>
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => onSelect(null)}
            className={`h-10 w-10 rounded-full border border-slate-700 bg-slate-800/70 flex items-center justify-center text-white font-bold hover:border-slate-400 ${
              selectedId === null ? "ring-2 ring-amber-400" : ""
            }`}
            title="Aucune sélection"
          >
            ?
          </button>
          {teams.map((team) => (
            <button
              key={team.id}
              type="button"
              onClick={() => onSelect(team.id)}
              className={`h-10 w-10 rounded-full border border-slate-700 bg-slate-800/70 overflow-hidden hover:border-slate-400 ${
                selectedId === team.id ? "ring-2 ring-amber-400" : ""
              }`}
              title={team.name}
            >
              {team.logoUrl ? (
                <img src={team.logoUrl} alt={team.name} className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-xs text-white font-semibold">
                  {/^[A-H][1-4]$/.test(team.name) ? "?" : team.name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
