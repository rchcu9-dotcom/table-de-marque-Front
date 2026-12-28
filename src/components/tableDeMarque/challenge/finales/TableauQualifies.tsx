import type { FinalesVitesse } from "../../../../api/challengeSaisie";
import { formatSecondes } from "../../../../utils/chrono/formatChrono";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import type { ConfigFinales } from "./configFinales";

type Props = { finales: FinalesVitesse; config: ConfigFinales };

function dateHeure(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
}

/** Les meilleurs temps J1 de chaque équipe, leur rang et la course attribuée. */
export default function TableauQualifies({ finales, config }: Props) {
  const { qualifies, fige, figeLe, anomalies } = finales;
  return (
    <section data-testid="tableau-qualifies" className="space-y-2">
      <h2 className="text-base font-semibold">Qualifiés ({qualifies.length})</h2>
      <p className="text-xs text-[var(--tdm-attenue)]">
        {fige
          ? `Figé${figeLe ? ` le ${dateHeure(figeLe)}` : ""}.`
          : "Provisoire : figé à la 1re course validée."}
      </p>
      {anomalies.equipesIncompletes.length > 0 && (
        <p data-testid="equipes-incompletes" className="text-xs text-amber-500">
          {config.equipesIncompletes(anomalies.equipesIncompletes)}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="text-left text-xs text-[var(--tdm-attenue)]">
            <tr>
              <th className="py-1 pr-3">Rang J1</th>
              <th className="py-1 pr-3">{config.libelleCoureur}</th>
              <th className="py-1 pr-3">Équipe</th>
              <th className="py-1 pr-3 text-right">Temps</th>
              <th className="py-1 text-right">{config.libelleCourseInitiale}</th>
            </tr>
          </thead>
          <tbody>
            {qualifies.map((q) => (
              <tr key={q.taJoueurId} className="border-t border-[var(--tdm-bord)]">
                <td className="py-1 pr-3 font-mono">{q.rangJ1}</td>
                <td className="py-1 pr-3">{nomJoueur(q)}</td>
                <td className="py-1 pr-3">{q.equipeNom}</td>
                <td className="py-1 pr-3 text-right font-mono">{formatSecondes(q.tempsJ1Ms)} s</td>
                <td className="py-1 text-right font-mono">{q.quart}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
