import { useState, type ReactNode } from "react";
import type { SourceTemps } from "../../../../api/challengeSaisie";
import { useChrono } from "../../../../hooks/useChrono";
import { formatSecondes, parseSecondes } from "../../../../utils/chrono/formatChrono";

export type ControleTempsChrono = { ok: true } | { ok: false; message: string };

type Props = {
  /** Suffixe des data-testid (`chrono-${id}`, `chrono-champ-${id}`…). */
  id: string;
  /** Clé du chrono dans le store de module (il survit au changement d'écran). */
  cleChrono: string;
  libelle: ReactNode;
  /** Temps retenu affiché à l'arrêt (atelier déjà saisi). */
  tempsRetenuMs: number | null;
  saisi: boolean;
  actif: boolean;
  enregistrement: boolean;
  erreurServeur: string | null;
  controler: (tempsMs: number | null) => ControleTempsChrono;
  /** Appelé avec le temps contrôlé ; `termine()` réinitialise le chrono après succès. */
  onEnregistrer: (tempsMs: number, source: SourceTemps, termine: () => void) => void;
  /** Efface l'erreur de la mutation parente (nouveau départ, annulation). */
  onReinitialiser?: () => void;
  /** Contenu affiché entre le champ et « Enregistrer » (ex. compteur de portes). */
  complement?: ReactNode;
};

/**
 * Champ de temps avec son chrono ⏱ Départ / ■ Stop, commun aux gardiens
 * (feature 2) et aux joueurs de champ (feature 1).
 * - en course : le temps défile dans le champ (lecture seule) ;
 * - à l'arrêt : il reste affiché pour vérification, corrigeable à la main,
 *   puis « Enregistrer » ;
 * - atelier déjà saisi : « Repasser » relance un chrono, le dernier
 *   enregistrement l'emporte.
 */
export default function ChampTempsChrono({
  id,
  cleChrono,
  libelle,
  tempsRetenuMs,
  saisi,
  actif,
  enregistrement,
  erreurServeur,
  controler,
  onEnregistrer,
  onReinitialiser,
  complement,
}: Props) {
  const chrono = useChrono(cleChrono);
  // Correction manuelle après Stop (null = valeur du chrono).
  const [correction, setCorrection] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const valeurChrono = formatSecondes(chrono.ecouleMs);
  let valeurChamp: string;
  if (chrono.etat === "en_cours") valeurChamp = valeurChrono;
  else if (chrono.etat === "arrete") valeurChamp = correction ?? valeurChrono;
  else valeurChamp = saisi ? formatSecondes(tempsRetenuMs) : "";

  const basculer = () => {
    setErreur(null);
    onReinitialiser?.();
    if (chrono.etat === "en_cours") {
      chrono.arreter();
    } else {
      setCorrection(null);
      chrono.demarrer();
    }
  };

  const annuler = () => {
    setCorrection(null);
    setErreur(null);
    onReinitialiser?.();
    chrono.reinitialiser();
  };

  const enregistrer = () => {
    const manuel = correction !== null && correction !== valeurChrono;
    const tempsMs = manuel ? parseSecondes(correction) : chrono.ecouleMs;
    const controle = controler(tempsMs);
    if (!controle.ok || tempsMs === null) {
      setErreur(controle.ok ? null : controle.message);
      return;
    }
    setErreur(null);
    onEnregistrer(tempsMs, manuel ? "MANUEL" : "CHRONO", () => {
      setCorrection(null);
      chrono.reinitialiser();
    });
  };

  const libelleBouton =
    chrono.etat === "en_cours" ? "■ Stop" : saisi && chrono.etat === "pret" ? "⏱ Repasser" : "⏱ Départ";
  const messageErreur = erreur ?? erreurServeur;

  return (
    <div className="space-y-1 min-w-0" data-testid={`chrono-${id}`} data-etat={chrono.etat}>
      <label htmlFor={`chrono-champ-${id}`} className="block text-xs text-[var(--tdm-attenue)]">
        {libelle}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={`chrono-champ-${id}`}
          data-testid={`chrono-champ-${id}`}
          inputMode="decimal"
          placeholder="—"
          value={valeurChamp}
          readOnly={chrono.etat !== "arrete"}
          onChange={(e) => setCorrection(e.target.value)}
          aria-invalid={!!erreur}
          className={`w-24 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 text-right font-mono tabular-nums text-lg ${
            chrono.etat === "en_cours" ? "text-amber-500" : "text-[var(--tdm-texte)]"
          }`}
        />
        <span className="text-xs text-[var(--tdm-attenue)]">s</span>
        <button
          type="button"
          data-testid={`chrono-toggle-${id}`}
          onClick={basculer}
          disabled={!actif || enregistrement}
          className={`shrink-0 rounded px-3 py-1 text-sm font-semibold disabled:opacity-50 ${
            chrono.etat === "en_cours"
              ? "bg-red-600 text-white"
              : "border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] text-[var(--tdm-texte)]"
          }`}
        >
          {libelleBouton}
        </button>
        {complement}
        {chrono.etat === "arrete" && (
          <>
            <button
              type="button"
              data-testid={`chrono-enregistrer-${id}`}
              onClick={enregistrer}
              disabled={enregistrement}
              className="shrink-0 rounded bg-emerald-600 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
            >
              {enregistrement ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button
              type="button"
              data-testid={`chrono-annuler-${id}`}
              onClick={annuler}
              disabled={enregistrement}
              className="shrink-0 text-xs text-[var(--tdm-attenue)] underline disabled:opacity-50"
            >
              Annuler
            </button>
          </>
        )}
      </div>
      {messageErreur && (
        <p role="alert" className="text-xs text-red-500">
          {messageErreur}
        </p>
      )}
    </div>
  );
}
