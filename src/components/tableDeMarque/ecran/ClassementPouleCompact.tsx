import { useClassementForMatch } from "../../../hooks/useClassement";

/** Classement compact de la poule du match (masqué hors poule ou en cas d'erreur). */
export default function ClassementPouleCompact({ numMatch }: { numMatch: number }) {
  const { data, isError } = useClassementForMatch(String(numMatch));
  if (isError || !data || data.equipes.length === 0) return null;

  return (
    <section
      aria-label={`Classement ${data.pouleName}`}
      data-testid="classement-poule"
      className="rounded-xl border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] p-3 min-w-0"
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--tdm-attenue)] mb-2">
        {data.pouleName}
      </h3>
      <table className="w-full table-fixed text-sm">
        <thead className="text-[var(--tdm-attenue)] text-xs">
          <tr>
            <th className="w-8 text-left font-normal">#</th>
            <th className="text-left font-normal">Équipe</th>
            <th className="w-8 text-right font-normal">J</th>
            <th className="w-10 text-right font-normal">Pts</th>
            <th className="w-10 text-right font-normal">Diff</th>
          </tr>
        </thead>
        <tbody>
          {data.equipes.map((e) => (
            <tr key={e.id}>
              <td className="tabular-nums">{e.rang}</td>
              <td className="truncate">{e.name}</td>
              <td className="text-right tabular-nums">{e.joues}</td>
              <td className="text-right tabular-nums font-semibold">{e.points}</td>
              <td className="text-right tabular-nums">{e.diff > 0 ? `+${e.diff}` : e.diff}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
