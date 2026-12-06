import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMatchesFiltered, useMomentumMatches } from "../hooks/useMatches";
import type { Match } from "../api/match";
import type { StructureTournoi } from "../api/tournoi";
import HorizontalMatchSlider from "../components/collections/HorizontalMatchSlider";
import fiveV5Icon from "../assets/icons/nav/fivev5.png";
import { useSelectedTeam } from "../providers/SelectedTeamProvider";
import { pickTournamentState, tournamentStateLabel } from "./utils/tournamentState";
import { usePartenaires } from "../hooks/usePartenaires";
import SponsorFooter from "../components/sponsors/SponsorFooter";
import { useStructureTournoi } from "../hooks/useStructureTournoi";
import { useClassementsGroupes } from "../hooks/useClassementsGroupes";
import { aCompetition, joursCompetition, libelleJour } from "../utils/structureTournoi";
import {
  construireSections,
  estModeGraphe,
  filtrerSections,
  jourDuMatch,
  phaseInitiale,
  sectionDuJour,
} from "../utils/tableau5v5";
import CompetitionAbsente from "../components/tournoi/CompetitionAbsente";
import Tournoi5v5Legacy2026 from "../components/tournoi5v5/legacy2026/Tournoi5v5Legacy2026";
import BadgesTournoi5v5 from "../components/tournoi5v5/BadgesTournoi5v5";
import SectionPhase from "../components/tournoi5v5/SectionPhase";

/**
 * Page Tournoi 5v5 (spec tournoi-5v5-selon-formule-sportive §3.4) : coquille qui
 * choisit le rendu. Mode « graphe » si les matchs 5v5 sont rattachés aux groupes
 * de la structure (Arch A7), sinon repli legacy 2026, inchangé.
 */
export default function Tournament5v5Page() {
  const { data: structure } = useStructureTournoi();
  const { data: allMatches5v5 } = useMatchesFiltered({ competitionType: "5v5", surface: "GG" });

  // Spec §2.5 (planning) : accès direct par URL sans 5v5 dans l'édition → état vide explicite.
  if (structure && !aCompetition(structure, "5v5")) {
    return <CompetitionAbsente type="5v5" iconUrl={fiveV5Icon} />;
  }
  if (!structure || !allMatches5v5 || !estModeGraphe(structure, allMatches5v5)) {
    return <Tournoi5v5Legacy2026 />;
  }
  return <Tournoi5v5Graphe structure={structure} allMatches5v5={allMatches5v5} />;
}

const byDateAsc = (a: Match, b: Match) => new Date(a.date).getTime() - new Date(b.date).getTime();

function Tournoi5v5Graphe({ structure, allMatches5v5 }: { structure: StructureTournoi; allMatches5v5: Match[] }) {
  const navigate = useNavigate();
  const { selectedTeam } = useSelectedTeam();
  const { data: partenairesData } = usePartenaires();
  const namingPartners = (partenairesData ?? []).filter((p) => p.type === "naming");
  const generalPartners = (partenairesData ?? []).filter((p) => p.type === "general");
  const { data: classementsData, isLoading: classementsEnChargement } = useClassementsGroupes();
  const classements = React.useMemo(() => classementsData ?? [], [classementsData]);
  const { data: momentum5v5 } = useMomentumMatches({
    competitionType: "5v5",
    teamId: selectedTeam?.id,
  });

  const [nowMs] = useState<number>(() => Date.now());

  // --- Momentum (inchangé par rapport au legacy) ---
  const momentumSorted = React.useMemo(() => (momentum5v5 ? [...momentum5v5].sort(byDateAsc) : []), [momentum5v5]);
  const momentumFocus = React.useMemo(() => {
    if (momentumSorted.length === 0) return null;
    const ongoing = momentumSorted.filter((m) => m.status === "ongoing");
    if (ongoing.length > 0) return ongoing[ongoing.length - 1];
    const now = nowMs ?? 0;
    const next = momentumSorted.find((m) => m.status === "planned" || new Date(m.date).getTime() > now);
    return next ?? momentumSorted[momentumSorted.length - 1];
  }, [momentumSorted, nowMs]);
  const momentumWindow = React.useMemo(() => {
    if (momentumSorted.length <= 3) return momentumSorted;
    const targetIdx = momentumFocus ? momentumSorted.findIndex((m) => m.id === momentumFocus.id) : 0;
    let start = Math.max(0, targetIdx - 1);
    let end = start + 3;
    if (end > momentumSorted.length) {
      end = momentumSorted.length;
      start = Math.max(0, end - 3);
    }
    return momentumSorted.slice(start, end);
  }, [momentumSorted, momentumFocus]);
  const momentumAlign = React.useMemo(() => {
    if (momentumSorted.length === 0) return "center";
    return momentumSorted.every((m) => m.status === "finished") ? "end" : "center";
  }, [momentumSorted]);
  const momentumLabel = React.useMemo(
    () => tournamentStateLabel(pickTournamentState(allMatches5v5 ?? momentumSorted)),
    [allMatches5v5, momentumSorted],
  );
  const matchEnDirect = React.useMemo(() => momentum5v5?.find((m) => m.status === "ongoing") ?? null, [momentum5v5]);
  const highlightTeams = React.useMemo(
    () => (matchEnDirect ? new Set([matchEnDirect.teamA, matchEnDirect.teamB]) : new Set<string>()),
    [matchEnDirect],
  );

  // --- Sections et filtres (A8-A10) ---
  const sections = React.useMemo(() => construireSections(structure, allMatches5v5), [structure, allMatches5v5]);
  const equipeSuivie = selectedTeam?.id ?? selectedTeam?.name ?? null;
  const sectionsEquipe = React.useMemo(
    () => filtrerSections(sections, { phaseId: null, equipe: equipeSuivie, classements }),
    [sections, equipeSuivie, classements],
  );
  // A9 : `undefined` = pas encore choisi par l'utilisateur → valeur initiale dérivée du focus.
  const [phaseChoisie, setPhaseChoisie] = useState<number | null | undefined>(undefined);
  const [jourChoisi, setJourChoisi] = useState<string | null | undefined>(undefined);
  const focusGlobal = React.useMemo(() => {
    // Focus sur l'ensemble des matchs 5v5 : en direct, sinon prochain, sinon dernier joué.
    const tri = [...allMatches5v5].sort(byDateAsc);
    const enCours = tri.filter((m) => m.status === "ongoing").pop();
    if (enCours) return enCours;
    const prochain = tri.find((m) => m.status === "planned");
    return prochain ?? tri.filter((m) => m.status === "finished").pop() ?? null;
  }, [allMatches5v5]);

  const focus = momentumFocus ?? focusGlobal;
  const phaseVoulue = phaseChoisie !== undefined ? phaseChoisie : phaseInitiale(sectionsEquipe, focus);
  // Une phase retirée par le filtre d'équipe ne reste pas sélectionnée.
  const phaseSelectionnee =
    phaseVoulue != null && sectionsEquipe.some((s) => s.phaseId === phaseVoulue) ? phaseVoulue : null;
  const jourSelectionne = jourChoisi !== undefined ? jourChoisi : jourDuMatch(structure, focus);

  const sectionsAffichees = React.useMemo(
    () => filtrerSections(sectionsEquipe, { phaseId: phaseSelectionnee, equipe: null, classements }),
    [sectionsEquipe, phaseSelectionnee, classements],
  );

  const badgesJours = React.useMemo(
    () => joursCompetition(structure, "5v5").map((code) => ({ code, libelle: libelleJour(structure, code) })),
    [structure],
  );
  const badgesPhases = React.useMemo(
    () =>
      [...sectionsEquipe]
        .sort((a, b) => a.ordre - b.ordre)
        .map((s) => ({ phaseId: s.phaseId, nom: s.nom })),
    [sectionsEquipe],
  );
  // --- Défilement ---
  const sectionRefs = useRef<Record<number, HTMLElement | null>>({});
  const matchRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const aDefileVersMatch = useRef(false);
  useEffect(() => {
    if (aDefileVersMatch.current || !momentumFocus) return;
    const el = matchRefs.current[momentumFocus.id];
    if (!el) return;
    requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" }));
    aDefileVersMatch.current = true;
  }, [momentumFocus, sectionsAffichees]);

  const handleSelectJour = (code: string) => {
    setJourChoisi(code);
    setPhaseChoisie(null);
    const cible = sectionDuJour(sectionsEquipe, code);
    if (cible == null) return;
    // Après le rendu « Toutes » : la section visée peut ne pas être encore montée.
    setTimeout(() => {
      sectionRefs.current[cible]?.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
    }, 0);
  };

  // --- Mise en page (même principe que le legacy : bloc haut fixe, zone défilante) ---
  const [layout, setLayout] = useState<{ topOffset: number; paddingTop: number }>({ topOffset: 64, paddingTop: 320 });
  const topBlockRef = useRef<HTMLDivElement | null>(null);
  const recomputeLayout = React.useCallback(() => {
    const header = document.querySelector("header");
    const headerHeight = header ? header.getBoundingClientRect().height : 64;
    const topHeight = topBlockRef.current ? topBlockRef.current.getBoundingClientRect().height : 220;
    const gap = 8;
    const topOffset = headerHeight + gap;
    setLayout({ topOffset, paddingTop: topOffset + topHeight + gap });
  }, []);
  // Mesure du DOM (hauteur de l'en-tête et du bloc haut) : setState légitime après rendu.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mesure du DOM
    recomputeLayout();
    window.addEventListener("resize", recomputeLayout);
    return () => window.removeEventListener("resize", recomputeLayout);
  }, [recomputeLayout]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mesure du DOM après changement des badges
    recomputeLayout();
  }, [recomputeLayout, badgesPhases.length, badgesJours.length, selectedTeam?.id]);

  return (
    <div className="fixed inset-0 overflow-hidden" data-testid="tournoi-5v5-graphe">
      <div className="absolute left-0 right-0 px-4" style={{ top: `${layout.topOffset}px` }}>
        <div className="max-w-6xl mx-auto space-y-3" ref={topBlockRef}>
          <section className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md shadow-slate-950">
            <div className="flex flex-col items-start gap-3 relative">
              <div className="flex items-center gap-2">
                <div className="h-12 w-12 rounded-full overflow-hidden bg-slate-800/80 flex-shrink-0">
                  <img src={fiveV5Icon} alt="Tournoi 5v5" className="h-full w-full object-cover scale-150" loading="lazy" />
                </div>
                <h2 className="text-lg font-semibold text-white">Tournoi 5v5</h2>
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
              <BadgesTournoi5v5
                jours={badgesJours}
                jourSelectionne={jourSelectionne}
                onSelectJour={handleSelectJour}
                phases={badgesPhases}
                phaseSelectionnee={phaseSelectionnee}
                onSelectPhase={setPhaseChoisie}
              />
            </div>
          </section>
        </div>
      </div>

      <div
        className="absolute inset-x-4 bottom-4"
        style={{ top: `${layout.paddingTop}px`, height: `calc(100vh - ${layout.paddingTop}px - 24px)` }}
      >
        <div className="max-w-6xl mx-auto h-full overflow-y-auto space-y-6 pb-24 md:pb-6">
          <section
            className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-md shadow-slate-950"
            data-testid="tournament-momentum"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-white">{momentumLabel}</h3>
            </div>
            <HorizontalMatchSlider
              matches={momentumWindow}
              currentMatchId={momentumFocus?.id}
              onSelect={(id) => navigate(`/matches/${id}`)}
              testIdPrefix="tournament-momentum-card"
              focusTestId="tournament-momentum-focus"
              withDiagonalBg
              focusAlign={momentumAlign}
              desktopJustify
            />
          </section>

          {sectionsAffichees.map((section) => (
            <SectionPhase
              key={section.phaseId}
              section={section}
              classements={classements}
              classementsEnChargement={classementsEnChargement}
              namingPartners={namingPartners}
              highlightTeams={highlightTeams}
              highlightGroupeId={matchEnDirect?.groupeId ?? null}
              matchRefMap={matchRefs}
              sectionRef={(el) => {
                sectionRefs.current[section.phaseId] = el;
              }}
              onSelectMatch={(id) => navigate(`/matches/${id}`)}
            />
          ))}
          {sectionsAffichees.length === 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm text-slate-300">
              Aucun match à afficher.
            </section>
          )}

          {generalPartners.length > 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <SponsorFooter partenaires={generalPartners} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
