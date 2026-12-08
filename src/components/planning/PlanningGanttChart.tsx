import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { SimulationResult, ViolationPlanning } from "../../api/planning";
import { cleElement, violationsParCle } from "../../utils/violationsPlanning";
import type { CibleAjustement } from "../../utils/ajustementPlanning";
import { COULEUR_MATCH_HEX, PALETTE_ACTIVITES_HEX } from "../../utils/structureTournoi";

type Props = {
  simulation: SimulationResult;
  /**
   * Violation sélectionnée dans le bandeau (spec planning-violations-3, S10) :
   * le Gantt passe sur son jour, surligne ses barres et défile jusqu'à la ligne.
   */
  selection?: ViolationPlanning | null;
  /**
   * Spec planning-violations-4 (J14) : clic (ou Entrée / Espace) sur la barre
   * d'un match ou d'une activité. Sans cette prop, les barres sont inertes.
   */
  onAjuster?: (cible: CibleAjustement) => void;
};

type Barre = {
  /** Clé de l'élément (S5/S11) : relie la barre aux violations qui la concernent. */
  cle: string;
  debut: number;
  fin: number;
  couleur: string;
  label: string;
  tooltip: string;
  /** Élément déplaçable (spec planning-violations-4, J14) ; absent pour un surfaçage. */
  cible?: CibleAjustement;
  /** Libellé de l'élément pour le nom accessible « Ajuster … ». */
  libelleCible?: string;
  /** Heure de début « HH:MM » affichée au survol (matchs et activités). */
  heureDebut?: string;
};

type Ligne = {
  ref: string;
  nom: string;
  fictive: boolean;
  placeholder: boolean;
  /** Ligne d'occupation d'une patinoire (matchs et surfaçages), pas une équipe. */
  glace?: boolean;
  barres: Barre[];
};

// Spec ux-planning-calendaire-et-timeline R2 : même teinte 5v5 que le site public.
const COULEUR_MATCH = COULEUR_MATCH_HEX["5v5"];
const COULEUR_SURFACAGE = "#64748b";
const COULEUR_BLOQUANTE = "#ef4444";
const COULEUR_AVERTISSEMENT = "#f59e0b";

/** Même libellé que `libelleCible` : « Match n°14 — Lyon / Cergy ». */
function libelleMatch(m: { numMatch: number; equipe1Nom: string; equipe2Nom: string }): string {
  return `Match n°${m.numMatch} — ${m.equipe1Nom} / ${m.equipe2Nom}`;
}

/** Clé d'un surfaçage, identique à `cleElement` (date ISO normalisée). */
function cleSurfacage(s: { jour: number; patinoire: number; debut: string }): string {
  return `s:${s.jour}:${s.patinoire}:${new Date(s.debut).toISOString()}`;
}
// Catalogue d'Activités ouvert (plus de REPAS/CHALLENGE figés) : palette
// cyclique par activiteId plutôt que deux couleurs fixes. Palette commune au site
// public (sans vert ni indigo, réservés aux matchs ; spec ux-planning-calendaire-et-timeline R2).
function couleurActivite(activiteId: number): string {
  const n = PALETTE_ACTIVITES_HEX.length;
  return PALETTE_ACTIVITES_HEX[((activiteId % n) + n) % n];
}

// Échelle par défaut quand le jour affiché n'a aucune barre ; sinon elle
// s'ajuste aux heures pleines encadrant les barres du jour.
const T_START_DEFAUT = 8 * 60;
const T_END_DEFAUT = 22 * 60;
const LEFT = 130;
const ROW_H = 44;
const BAR_H = 22;
const BAR_Y = (ROW_H - BAR_H) / 2;
const CHART_W = 1000;
const HEADER_H = 28;

/** Date locale (AAAA-MM-JJ) d'un instant : même fuseau que les heures affichées. */
function dateLocale(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Heure locale « HH:MM » d'un instant (heure réelle, 00:10 après minuit). */
function heureLocale(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Minutes depuis minuit de la date de référence du jour : un match commencé
 * après minuit reste à droite de l'axe (24:10) au lieu de revenir à 00:10.
 */
function minutesDepuisMinuit(iso: string, dateRef?: string): number {
  const d = new Date(iso);
  let min = d.getHours() * 60 + d.getMinutes();
  if (dateRef) {
    const ecartJours = Math.round(
      (Date.parse(`${dateLocale(iso)}T00:00:00Z`) -
        Date.parse(`${dateRef}T00:00:00Z`)) /
        86_400_000,
    );
    min += ecartJours * 24 * 60;
  }
  return min;
}

type JourAffiche = {
  cle: string;
  libelle: string;
  numero: number | null;
  date: string;
};

/**
 * Jours présents dans la simulation. Les matchs et surfaçages portent leur
 * numéro de jour ; les activités n'ont qu'une date, rattachée au jour dont
 * les matchs tombent à cette date (sinon, jour identifié par sa date seule).
 */
function joursDeLaSimulation(simulation: SimulationResult): {
  jours: JourAffiche[];
  cleActivite: (iso: string) => string;
} {
  const dateParJour = new Map<number, string>();
  const premiers = [
    ...simulation.matches.map((m) => ({ jour: m.jour, iso: m.dateHeure })),
    ...(simulation.surfacages ?? []).map((s) => ({
      jour: s.jour,
      iso: s.debut,
    })),
  ].sort((a, b) => Date.parse(a.iso) - Date.parse(b.iso));
  for (const { jour, iso } of premiers) {
    if (!dateParJour.has(jour)) dateParJour.set(jour, dateLocale(iso));
  }
  const jourParDate = new Map(
    [...dateParJour].map(([jour, date]) => [date, jour]),
  );
  const cleActivite = (iso: string) => {
    const date = dateLocale(iso);
    const jour = jourParDate.get(date);
    return jour != null ? `j${jour}` : `d${date}`;
  };

  const jours = new Map<string, JourAffiche>();
  for (const [numero, date] of dateParJour)
    jours.set(`j${numero}`, {
      cle: `j${numero}`,
      libelle: `J${numero}`,
      numero,
      date,
    });
  for (const a of simulation.activites) {
    const cle = cleActivite(a.debut);
    if (!jours.has(cle)) {
      const date = dateLocale(a.debut);
      const [, mois, jourMois] = date.split("-");
      jours.set(cle, {
        cle,
        libelle: `${jourMois}/${mois}`,
        numero: null,
        date,
      });
    }
  }
  return {
    jours: [...jours.values()].sort((a, b) => a.date.localeCompare(b.date)),
    cleActivite,
  };
}

/**
 * Jour du Gantt où afficher une violation (S10) : son numéro de jour, sinon
 * celui de son premier élément.
 */
function cleJourDeViolation(
  violation: ViolationPlanning,
  simulation: SimulationResult,
  cleActivite: (iso: string) => string,
): string | null {
  if (violation.jour != null) return `j${violation.jour}`;
  const premier = violation.elements[0];
  if (!premier) return null;
  if (premier.kind === "surfacage") return `j${premier.jour}`;
  if (premier.kind === "match") {
    const match = simulation.matches.find((m) => m.numMatch === premier.numMatch);
    return match ? `j${match.jour}` : cleActivite(premier.debut);
  }
  return cleActivite(premier.debut);
}

export default function PlanningGanttChart({ simulation, selection = null, onAjuster }: Props) {
  const { jours, cleActivite } = joursDeLaSimulation(simulation);
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);

  // Nouvelle sélection : bascule sur son jour. État ajusté pendant le rendu
  // (et non dans un effet) quand la prop change, cf. react-hooks/set-state-in-effect.
  const idSelection = selection?.id ?? null;
  const [idSelectionAppliquee, setIdSelectionAppliquee] = useState<string | null>(null);
  if (idSelection !== idSelectionAppliquee) {
    setIdSelectionAppliquee(idSelection);
    if (selection) {
      const cleJour = cleJourDeViolation(selection, simulation, cleActivite);
      if (cleJour != null && jours.some((j) => j.cle === cleJour)) setJourChoisi(cleJour);
    }
  }

  const jour = jours.find((j) => j.cle === jourChoisi) ?? jours[0] ?? null;
  const duJour = (cle: string) => jour == null || cle === jour.cle;
  const minutes = (iso: string) => minutesDepuisMinuit(iso, jour?.date);

  const violationsDeCle = violationsParCle(simulation.violationsDetail ?? []);
  const clesSelection = new Set(selection?.elements.map(cleElement) ?? []);

  const infoParRef = new Map(
    simulation.equipes.map((e) => [e.ref, { nom: e.nom, fictive: e.fictive }]),
  );
  const lignesParRef = new Map<string, Ligne>();

  const ligne = (ref: string, nomFallback: string): Ligne => {
    if (!lignesParRef.has(ref)) {
      const info = infoParRef.get(ref);
      lignesParRef.set(ref, {
        ref,
        nom: info?.nom ?? nomFallback,
        fictive: info?.fictive ?? false,
        // Convention déjà utilisée côté matchs (GenerationMatchsService) :
        // une ref "placeholder:..." est une place qualifiée pas encore
        // connue (ex. "1er Poule A"), à distinguer visuellement d'une
        // équipe fictive de simulation (ni la même origine, ni le même
        // impact sur la confirmation).
        placeholder: ref.startsWith("placeholder:"),
        barres: [],
      });
    }
    return lignesParRef.get(ref)!;
  };

  // Lignes « Glace » en tête (spec planning-ordonnancement-patinoire-et-
  // surfacage) : une par jour et par patinoire, avec les matchs et les
  // surfaçages. Absentes quand la simulation ne renseigne pas la patinoire.
  const surfacages = simulation.surfacages ?? [];
  const glaces = new Map<string, { jour: number; patinoire: number }>();
  for (const g of [
    ...simulation.matches
      .filter((m) => m.patinoire != null)
      .map((m) => ({ jour: m.jour, patinoire: m.patinoire as number })),
    ...surfacages.map((s) => ({ jour: s.jour, patinoire: s.patinoire })),
  ]) {
    glaces.set(`glace:${g.jour}:${g.patinoire}`, g);
  }
  const glacesTriees = [...glaces.entries()].sort(
    ([, a], [, b]) => a.jour - b.jour || a.patinoire - b.patinoire,
  );
  for (const [ref, { jour: jourGlace, patinoire }] of glacesTriees) {
    if (!duJour(`j${jourGlace}`)) continue;
    const glace = ligne(ref, `Glace J${jourGlace} · P${patinoire}`);
    glace.glace = true;
    for (const m of simulation.matches) {
      if (m.jour !== jourGlace || m.patinoire !== patinoire) continue;
      const debut = minutes(m.dateHeure);
      glace.barres.push({
        cle: `m:${m.numMatch}`,
        debut,
        fin: debut + m.dureeMin,
        couleur: COULEUR_MATCH,
        label: String(m.numMatch),
        tooltip: `Match n°${m.numMatch} : ${m.equipe1Nom} – ${m.equipe2Nom}`,
        cible: { kind: "match", numMatch: m.numMatch },
        libelleCible: libelleMatch(m),
        heureDebut: heureLocale(m.dateHeure),
      });
    }
    for (const s of surfacages) {
      if (s.jour !== jourGlace || s.patinoire !== patinoire) continue;
      const debut = minutes(s.debut);
      glace.barres.push({
        cle: cleSurfacage(s),
        debut,
        fin: debut + s.dureeMin,
        couleur: COULEUR_SURFACAGE,
        label: "S",
        tooltip: "Surfaçage",
      });
    }
  }

  for (const m of simulation.matches) {
    if (!duJour(`j${m.jour}`)) continue;
    const debut = minutes(m.dateHeure);
    const fin = debut + m.dureeMin;
    const cibleMatch = { kind: "match" as const, numMatch: m.numMatch };
    ligne(m.equipe1Ref, m.equipe1Nom).barres.push({
      cle: `m:${m.numMatch}`,
      debut,
      fin,
      couleur: COULEUR_MATCH,
      label: "M",
      tooltip: `Match vs ${m.equipe2Nom}`,
      cible: cibleMatch,
      libelleCible: libelleMatch(m),
      heureDebut: heureLocale(m.dateHeure),
    });
    ligne(m.equipe2Ref, m.equipe2Nom).barres.push({
      cle: `m:${m.numMatch}`,
      debut,
      fin,
      couleur: COULEUR_MATCH,
      label: "M",
      tooltip: `Match vs ${m.equipe1Nom}`,
      cible: cibleMatch,
      libelleCible: libelleMatch(m),
      heureDebut: heureLocale(m.dateHeure),
    });
  }
  for (const a of simulation.activites) {
    if (!duJour(cleActivite(a.debut))) continue;
    const debut = minutes(a.debut);
    const fin = minutes(a.fin);
    ligne(a.equipeRef, a.equipeNom).barres.push({
      cle: `a:${a.creneauId}:${a.equipeRef}`,
      debut,
      fin,
      couleur: couleurActivite(a.activiteId),
      label: a.activiteLabel.slice(0, 1).toUpperCase(),
      tooltip: a.activiteLabel,
      cible: { kind: "activite", creneauId: a.creneauId, equipeRef: a.equipeRef },
      libelleCible: `${a.activiteLabel} — ${a.equipeNom}`,
      heureDebut: heureLocale(a.debut),
    });
  }

  const lignes = [...lignesParRef.values()];

  // Ligne vers laquelle défiler : celle de l'équipe de la violation, sinon la
  // première ligne portant une barre concernée.
  const refCible = !selection
    ? null
    : selection.equipe && lignesParRef.has(selection.equipe.ref)
      ? selection.equipe.ref
      : (lignes.find((l) => l.barres.some((b) => clesSelection.has(b.cle)))?.ref ?? null);
  const lignesDom = useRef(new Map<string, SVGGElement>());
  useEffect(() => {
    if (idSelection == null || refCible == null) return;
    // scrollIntoView absent de jsdom : appel facultatif.
    lignesDom.current.get(refCible)?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [idSelection, refCible]);
  const barres = lignes.flatMap((l) => l.barres);
  const T_START = barres.length
    ? Math.floor(Math.min(...barres.map((b) => b.debut)) / 60) * 60
    : T_START_DEFAUT;
  const T_END = barres.length
    ? Math.max(
        Math.ceil(Math.max(...barres.map((b) => b.fin)) / 60) * 60,
        T_START + 60,
      )
    : T_END_DEFAUT;
  const T_RANGE = T_END - T_START;
  const xOf = (min: number) => LEFT + ((min - T_START) / T_RANGE) * CHART_W;
  const wOf = (debut: number, fin: number) =>
    Math.max(((fin - debut) / T_RANGE) * CHART_W, 4);

  const svgH = HEADER_H + lignes.length * ROW_H + 10;
  const svgW = LEFT + CHART_W + 10;
  const heures = [];
  for (let m = T_START; m <= T_END; m += 60) heures.push(m);

  return (
    <div className="space-y-2">
      {jours.length > 1 && (
        <div role="group" aria-label="Jour affiché" className="flex gap-2">
          {jours.map((j) => {
            const actif = j.cle === jour?.cle;
            return (
              <button
                key={j.cle}
                type="button"
                aria-pressed={actif}
                onClick={() => setJourChoisi(j.cle)}
                className={`px-3 py-1 rounded text-sm font-medium border ${
                  actif
                    ? "bg-blue-700 border-blue-500 text-white"
                    : "bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {j.libelle}
                <span className="ml-1 text-xs opacity-75">
                  {j.date.slice(8, 10)}/{j.date.slice(5, 7)}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="overflow-x-auto bg-slate-950 rounded-lg border border-slate-700 p-2">
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label="Gantt du planning simulé"
        >
          <rect x={0} y={0} width={svgW} height={svgH} fill="#0f172a" />
          {heures.map((m) => (
            <g key={m}>
              <line
                x1={xOf(m)}
                y1={HEADER_H}
                x2={xOf(m)}
                y2={svgH - 10}
                stroke="#1e3a5f"
                strokeWidth={1}
              />
              <text
                x={xOf(m)}
                y={HEADER_H - 6}
                fill="#64748b"
                fontSize={11}
                textAnchor="middle"
              >
                {String(Math.floor(m / 60)).padStart(2, "0")}:00
              </text>
            </g>
          ))}
          {lignes.map((row, i) => {
            const y = HEADER_H + i * ROW_H;
            return (
              <g
                key={row.ref}
                data-ligne={row.ref}
                ref={(el) => {
                  if (el) lignesDom.current.set(row.ref, el);
                  else lignesDom.current.delete(row.ref);
                }}
              >
                <rect
                  x={0}
                  y={y}
                  width={svgW}
                  height={ROW_H}
                  fill={i % 2 === 0 ? "#111827" : "#0f172a"}
                />
                <text
                  x={LEFT - 8}
                  y={y + ROW_H / 2 + 4}
                  fill={
                    row.glace
                      ? "#7dd3fc"
                      : row.fictive
                        ? "#94a3b8"
                        : row.placeholder
                          ? "#fbbf24"
                          : "#cbd5e1"
                  }
                  fontSize={12}
                  textAnchor="end"
                  fontWeight={row.glace ? 700 : 500}
                  fontStyle={row.fictive ? "italic" : "normal"}
                >
                  {row.fictive
                    ? `${row.nom} (fictive)`
                    : row.placeholder
                      ? `${row.nom} (à déterminer)`
                      : row.nom}
                </text>
                <line
                  x1={0}
                  y1={y + ROW_H}
                  x2={svgW}
                  y2={y + ROW_H}
                  stroke="#1e293b"
                  strokeWidth={1}
                />
                {row.barres.map((barre, idx) => {
                  const concernees = violationsDeCle.get(barre.cle) ?? [];
                  const gravite =
                    concernees.length === 0
                      ? undefined
                      : concernees.some((v) => v.gravite === "bloquante")
                        ? "bloquante"
                        : "avertissement";
                  const surlignee = clesSelection.has(barre.cle);
                  const attenuee = selection != null && !surlignee;
                  const opaciteBase = row.fictive ? 0.55 : 1;
                  const tooltip = [
                    barre.tooltip,
                    ...(barre.heureDebut ? [`Début : ${barre.heureDebut}`] : []),
                    ...concernees.map((v) => `⚠ ${v.message}`),
                  ].join("\n");
                  const cible = barre.cible;
                  const ajustable = onAjuster != null && cible != null;
                  const interaction = ajustable
                    ? {
                        role: "button",
                        tabIndex: 0,
                        "aria-label": `Ajuster ${barre.libelleCible ?? barre.tooltip}`,
                        "data-ajustable": "true",
                        style: { cursor: "pointer" },
                        onClick: () => onAjuster(cible),
                        onKeyDown: (e: KeyboardEvent<SVGRectElement>) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onAjuster(cible);
                          }
                        },
                      }
                    : {};
                  return (
                  <g key={idx}>
                    <rect
                      x={xOf(barre.debut)}
                      y={y + BAR_Y}
                      width={wOf(barre.debut, barre.fin)}
                      height={BAR_H}
                      fill={barre.couleur}
                      rx={4}
                      opacity={attenuee ? 0.3 : opaciteBase}
                      strokeDasharray={row.fictive && !surlignee ? "2,2" : undefined}
                      stroke={surlignee || row.fictive ? "#fff" : undefined}
                      strokeWidth={surlignee ? 3 : undefined}
                      data-cle={barre.cle}
                      data-violation={gravite}
                      data-surbrillance={surlignee ? "true" : undefined}
                      {...interaction}
                    >
                      <title>{tooltip}</title>
                    </rect>
                    {gravite && (
                      <circle
                        cx={xOf(barre.debut) + wOf(barre.debut, barre.fin) - 4}
                        cy={y + BAR_Y + 4}
                        r={4}
                        fill={gravite === "bloquante" ? COULEUR_BLOQUANTE : COULEUR_AVERTISSEMENT}
                        stroke="#0f172a"
                        strokeWidth={1}
                        pointerEvents="none"
                        data-marqueur={gravite}
                      />
                    )}
                    {wOf(barre.debut, barre.fin) > 28 && (
                      <text
                        x={xOf(barre.debut) + wOf(barre.debut, barre.fin) / 2}
                        y={y + BAR_Y + BAR_H / 2 + 4}
                        fill="#fff"
                        fontSize={10}
                        textAnchor="middle"
                        fontWeight={600}
                        pointerEvents="none"
                      >
                        {barre.label}
                      </text>
                    )}
                  </g>
                  );
                })}
              </g>
            );
          })}
          <line
            x1={LEFT}
            y1={HEADER_H}
            x2={LEFT}
            y2={svgH - 10}
            stroke="#334155"
            strokeWidth={1}
          />
        </svg>
      </div>
    </div>
  );
}
