import { useEffect, useState } from "react";
import type { ImpactResultat, PlaceImpact } from "../../../../api/tableDeMarque";
import { DUREE_IMPACT_SECONDES, libelleVariation } from "../../../../utils/validation";

type Props = {
  impact: ImpactResultat;
  /** « Passer au match suivant », ou fin du compte à rebours : déclenche la bascule. */
  onTermine: () => void;
  /** Bouton « Rouvrir pour correction » (ouvre RouvrirDialog). */
  onRouvrir?: () => void;
  dureeSecondes?: number;
};

function libellePlace(p: PlaceImpact): string {
  return `N°${p.numMatch} : ${p.libellePlaceholder}${p.equipeNom ? ` → ${p.equipeNom}` : ""}`;
}

/**
 * Onglet « Impact » après validation (spec §2.3) : classement de la poule avant / après
 * (flèches), places attribuées par ce résultat, places encore en attente. Bascule
 * automatique sur le match suivant au bout de 30 s.
 */
export default function ImpactPanel({ impact, onTermine, onRouvrir, dureeSecondes = DUREE_IMPACT_SECONDES }: Props) {
  const [restant, setRestant] = useState(dureeSecondes);

  useEffect(() => {
    const id = setInterval(() => setRestant((r) => r - 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (restant <= 0) onTermine();
  }, [restant, onTermine]);

  return (
    <section aria-label="Impact du résultat" data-testid="panneau-impact" className="space-y-4 min-w-0">
      {impact.erreurResolution && (
        <p role="alert" className="rounded border border-red-500 px-3 py-2 text-sm text-red-500">
          {impact.erreurResolution}
        </p>
      )}

      {impact.classement.length > 0 && (
        <div className="min-w-0 overflow-x-auto">
          <table aria-label={`Classement ${impact.pouleCode ? `Poule ${impact.pouleCode}` : ""}`.trim()} className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-xs text-[var(--tdm-attenue)]">
                <th className="px-1">Rang</th>
                <th className="px-1">Avant</th>
                <th className="px-1">Équipe</th>
                <th className="px-1 text-right">J</th>
                <th className="px-1 text-right">Pts</th>
                <th className="px-1 text-right">Diff</th>
              </tr>
            </thead>
            <tbody>
              {impact.classement.map((l) => {
                const v = libelleVariation(l.variation);
                return (
                  <tr key={l.equipeNom} data-testid={`impact-ligne-${l.equipeNom}`} data-variation={l.variation}>
                    <td className="px-1 font-semibold">
                      {l.rangApres}{" "}
                      <span
                        aria-label={v.libelle}
                        className={
                          l.variation === "monte" ? "text-emerald-500" : l.variation === "descend" ? "text-red-500" : "text-[var(--tdm-attenue)]"
                        }
                      >
                        {v.symbole}
                      </span>
                    </td>
                    <td className="px-1 text-[var(--tdm-attenue)]">{l.rangAvant ?? "–"}</td>
                    <td className="px-1 max-w-[10rem] truncate">{l.equipeNom}</td>
                    <td className="px-1 text-right">{l.joues}</td>
                    <td className="px-1 text-right">{l.points}</td>
                    <td className="px-1 text-right">{l.diff > 0 ? `+${l.diff}` : l.diff}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-1">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--tdm-attenue)]">Places attribuées</h4>
        {impact.placesAttribuees.length === 0 ? (
          <p data-testid="impact-aucune-place" className="text-sm text-[var(--tdm-attenue)]">
            Aucune place attribuée par ce résultat.
          </p>
        ) : (
          <ul data-testid="impact-places-attribuees" className="space-y-0.5 text-sm">
            {impact.placesAttribuees.map((p) => (
              <li key={p.slotId}>{libellePlace(p)}</li>
            ))}
          </ul>
        )}
      </div>

      {impact.placesEnAttente.length > 0 && (
        <div className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--tdm-attenue)]">En attente</h4>
          <ul data-testid="impact-places-en-attente" className="space-y-0.5 text-sm text-[var(--tdm-attenue)]">
            {impact.placesEnAttente.map((p) => (
              <li key={p.slotId}>
                {libellePlace(p)}
                {p.raison ? ` · ${p.raison}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onTermine}
          className="rounded-lg bg-[var(--tdm-accent)] px-4 py-2 font-semibold text-white"
        >
          Passer au match suivant ({Math.max(0, restant)} s)
        </button>
        {onRouvrir && (
          <button type="button" onClick={onRouvrir} className="rounded-lg border border-[var(--tdm-bord)] px-4 py-2">
            Rouvrir pour correction
          </button>
        )}
      </div>
    </section>
  );
}
