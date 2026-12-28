import React from "react";
import Tabs from "../navigation/Tabs";
import { useSelectedTeam } from "../../providers/SelectedTeamProvider";
import { useEquipesTournoi } from "../../hooks/useEquipesTournoi";
import { useInscriptionSession } from "../../hooks/useInscriptionSession";
import { useNotifications } from "../../providers/NotificationsProvider";
import { NOM_TOURNOI_PAR_DEFAUT, titreCourt } from "../../utils/navigation";
import AuthButton from "./AuthButton";
import MenuEquipeSuivie, { LARGEUR_MENU_PX } from "./equipeSuivie/MenuEquipeSuivie";

/**
 * En-tête (spec ux-nav-onglets-debordement-vers-plus) : titre, onglets « priority+ » (≥ md),
 * suivre une équipe, compte. « Plus » vit désormais dans les onglets (haut ≥ md, bas < md) ;
 * la TopBar n'accepte plus de contenu injecté (R5).
 */
export default function TopBar() {
  const [selectorOpen, setSelectorOpen] = React.useState(false);
  const [selectorPos, setSelectorPos] = React.useState<{ top: number; right: number }>({ top: 64, right: 12 });
  const [menuOpen, setMenuOpen] = React.useState(false);
  const selectorBtnRef = React.useRef<HTMLDivElement | null>(null);
  const selectorPanelRef = React.useRef<HTMLDivElement | null>(null);
  const menuId = React.useId();
  const { selectedTeam, setSelectedTeam } = useSelectedTeam();
  const { notifications } = useNotifications();
  const { data: equipesTournoi } = useEquipesTournoi();
  const { edition, planningPublie } = useInscriptionSession();
  const nomTournoi = edition?.nom ?? NOM_TOURNOI_PAR_DEFAUT;
  // R7 : sous 480 px, nom sans « Tournoi » (Arch D8).
  const nomCourt = titreCourt(edition?.nom, edition?.annee);

  // Mesuré à l'ouverture, une fois l'en-tête à jour : le logo remplace le bouton texte.
  React.useLayoutEffect(() => {
    if (!selectorOpen && !menuOpen) return;
    const rect = selectorBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const right = window.innerWidth - rect.right - 4;
    // Le menu, plus large, ne doit pas sortir de l'écran par la gauche.
    const rightMax = menuOpen ? window.innerWidth - LARGEUR_MENU_PX - 8 : Infinity;
    setSelectorPos({ top: rect.bottom + 4, right: Math.max(8, Math.min(right, rightMax)) });
  }, [selectorOpen, menuOpen]);

  // Équipe retirée ailleurs (déconnexion) : le menu ne doit pas se rouvrir avec la suivante.
  if (menuOpen && !selectedTeam) setMenuOpen(false);

  const focusDeclencheur = () => selectorBtnRef.current?.querySelector("button")?.focus();

  // Le bouton de la barre change avec l'équipe suivie : le focus se rend une fois le nouveau affiché.
  const focusARendre = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!focusARendre.current) return;
    focusARendre.current = false;
    focusDeclencheur();
  });

  const fermerMenu = React.useCallback(() => {
    setMenuOpen(false);
    focusDeclencheur();
  }, []);

  React.useEffect(() => {
    if (!edition?.nom) return;
    document.title = edition.nom;
  }, [edition?.nom]);

  React.useEffect(() => {
    if (!selectorOpen) return;
    // `mousedown` et non `click` : « Changer d'équipe » ouvre le sélecteur pendant son propre clic,
    // qui le refermerait aussitôt.
    const onPointer = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (selectorBtnRef.current?.contains(cible) || selectorPanelRef.current?.contains(cible)) return;
      setSelectorOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSelectorOpen(false);
      focusDeclencheur();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [selectorOpen]);

  const onSelectTeam = (id: string | null) => {
    setSelectorOpen(false);
    // Si le menu s'ouvre ensuite, il prend lui-même le focus.
    focusARendre.current = true;
    if (!id) {
      setSelectedTeam(null);
      return;
    }
    const team = equipesTournoi.find((t) => t.id === id);
    if (team) {
      setSelectedTeam({ id: team.id, name: team.name, logoUrl: team.logoUrl ?? undefined });
      // Montre « Me prévenir » sans autre clic.
      setMenuOpen(notifications.etat !== "MASQUE");
    }
  };

  return (
    <header className="h-14 md:h-16 border-b border-slate-800 flex items-center px-3 md:px-4 bg-slate-950/80 backdrop-blur relative">
      <div className="flex items-center justify-between w-full gap-2 min-[480px]:gap-4 max-w-6xl mx-auto">
        {/* R6 (spec ux-etats-vides-et-microcopie) : seul le titre se tronque, l'en-tête tient sur une ligne.
            ≥ md (Arch D8) : le titre cède la largeur restante aux onglets, dont le conteneur
            `flex-1 min-w-0` a une largeur indépendante de son contenu (pas de boucle mesure ↔ mise en page). */}
        <div className="flex items-center min-w-0 flex-1 md:flex-none md:max-w-[16rem] lg:max-w-xs">
          <div
            className="min-w-0 text-sm md:text-base font-semibold text-white truncate"
            data-testid="topbar-titre"
            title={nomTournoi}
          >
            <span className="min-[480px]:hidden" data-testid="topbar-titre-court">{nomCourt}</span>
            <span className="max-[479px]:hidden">{nomTournoi}</span>
          </div>
        </div>
        <Tabs variant="top" />
        <div className="flex items-center gap-2 min-[480px]:gap-3 min-w-0 shrink-0">
          {planningPublie ? (
            <div className="flex items-center gap-2 shrink-0" ref={selectorBtnRef}>
              {selectedTeam ? (
                <button
                  type="button"
                  onClick={() => {
                    if (menuOpen) fermerMenu();
                    else if (selectorOpen) setSelectorOpen(false);
                    else setMenuOpen(true);
                  }}
                  aria-label={`Équipe suivie : ${selectedTeam.name}`}
                  aria-haspopup="dialog"
                  aria-expanded={menuOpen}
                  aria-controls={menuOpen ? menuId : undefined}
                  data-testid="topbar-equipe-suivie"
                  className="h-10 w-10 rounded-full overflow-hidden border border-slate-700 bg-slate-800/70 hover:border-amber-400 transition relative"
                  title={`Équipe suivie : ${selectedTeam.name}`}
                >
                  {selectedTeam.logoUrl ? (
                    <img
                      src={selectedTeam.logoUrl}
                      alt={selectedTeam.name}
                      className="h-full w-full object-cover"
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
                  onClick={() => setSelectorOpen((v) => !v)}
                  aria-label="Suivre une équipe"
                  data-testid="topbar-suivre-equipe"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-300 hover:text-white px-2 py-1 rounded hover:bg-slate-800/70 transition max-[479px]:h-10 max-[479px]:w-10 max-[479px]:justify-center max-[479px]:rounded-full max-[479px]:border max-[479px]:border-slate-700"
                  title="Suivre une équipe"
                >
                  <svg className="h-4 w-4 shrink-0 text-amber-300" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95L12 2.5z" />
                  </svg>
                  <span className="max-[479px]:sr-only">Suivre une équipe</span>
                </button>
              )}
            </div>
          ) : null}
          <AuthButton />
        </div>
      </div>
      {planningPublie && selectorOpen ? (
        <TeamSelectorDropdown
          panneauRef={selectorPanelRef}
          top={selectorPos.top}
          right={selectorPos.right}
          teams={equipesTournoi}
          onSelect={onSelectTeam}
          selectedId={selectedTeam?.id ?? null}
        />
      ) : null}
      {planningPublie && menuOpen && selectedTeam ? (
        <MenuEquipeSuivie
          id={menuId}
          equipe={selectedTeam}
          ancre={selectorPos}
          declencheurRef={selectorBtnRef}
          onChanger={() => {
            fermerMenu();
            setSelectorOpen(true);
          }}
          onNePlusSuivre={() => {
            setMenuOpen(false);
            focusARendre.current = true;
            setSelectedTeam(null);
          }}
          onClose={fermerMenu}
        />
      ) : null}
    </header>
  );
}

type TeamSelectorProps = {
  teams: { id: string; name: string; logoUrl?: string | null }[];
  onSelect: (id: string | null) => void;
  selectedId: string | null;
  top: number;
  right: number;
  panneauRef: React.Ref<HTMLDivElement>;
};

function TeamSelectorDropdown({ teams, onSelect, selectedId, top, right, panneauRef }: TeamSelectorProps) {
  return (
    <div ref={panneauRef} className="fixed z-[998]" style={{ top: `${top}px`, right: `${right}px` }}>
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
