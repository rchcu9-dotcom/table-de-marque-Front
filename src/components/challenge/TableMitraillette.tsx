import type { ClasseMitraillettePublic } from "../../api/challenge";

type Props = {
  lignes: ClasseMitraillettePublic[];
  teamMap: Map<string, { name: string; logoUrl?: string | null }>;
};

/** Classement public de la mitraillette ; le rang est toujours celui du classement général. */
export default function TableMitraillette({ lignes, teamMap }: Props) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-3" data-testid="table-mitraillette">
      <div className="overflow-auto">
        <table className="min-w-full text-xs text-slate-100">
          <thead className="text-[11px] uppercase text-slate-400">
            <tr>
              <th className="py-1 pr-3 text-left w-10">Rang</th>
              <th className="py-1 pr-3 text-left">Gardien</th>
              <th className="py-1 text-right">Buts</th>
              <th className="py-1 text-right pl-3">Temps</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-[12px]">
            {lignes.map((l) => {
              const logo = teamMap.get(l.teamId.toLowerCase())?.logoUrl;
              return (
                <tr key={l.id}>
                  <td className="py-1 pr-3 text-slate-200">{l.rang}</td>
                  <td className={`py-1 pr-3 font-semibold ${l.rang <= 3 ? "text-emerald-200" : "text-slate-100"}`}>
                    <span className="inline-flex items-center gap-2">
                      {logo ? <img src={logo} alt={l.teamName} className="h-6 w-6 rounded-full object-cover" /> : null}
                      <span>{l.name}</span>
                      <span className="text-slate-400 text-[11px]">({l.teamName})</span>
                    </span>
                  </td>
                  <td className="py-1 text-right text-slate-100">{l.buts}</td>
                  <td className="py-1 text-right pl-3 text-slate-100">{Math.round(l.resultatMs / 1000)} s</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
