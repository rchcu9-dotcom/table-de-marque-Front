import type { EquipeCandidate } from '../../../api/formatGraphe';

type Props = {
  tetesDeSerie: number[];
  candidates: EquipeCandidate[];
  onChange: (liste: number[]) => void;
  disabled?: boolean;
};

/**
 * Saisie du classement final de l'édition précédente (têtes de série). Faute
 * de classement stocké en base, l'organisateur l'indique ici ; il est envoyé
 * avec la demande de proposition.
 */
export default function TetesDeSerieEditor({
  tetesDeSerie,
  candidates,
  onChange,
  disabled = false,
}: Props) {
  const nomParRef = new Map(candidates.map((c) => [c.equipeRefId, c.nom]));
  const disponibles = candidates
    .filter((c) => !tetesDeSerie.includes(c.equipeRefId))
    .sort((a, b) => Number(b.retenue) - Number(a.retenue) || a.nom.localeCompare(b.nom));

  function deplacer(index: number, delta: number) {
    const cible = index + delta;
    if (cible < 0 || cible >= tetesDeSerie.length) return;
    const copie = [...tetesDeSerie];
    [copie[index], copie[cible]] = [copie[cible], copie[index]];
    onChange(copie);
  }

  return (
    <section
      aria-label="Têtes de série"
      data-testid="tetes-de-serie"
      className="bg-slate-900 border border-slate-700 rounded-lg p-3 space-y-2"
    >
      <h2 className="text-slate-100 text-sm font-semibold">Têtes de série</h2>
      <p className="text-xs text-slate-500">
        Classement final de l'édition précédente (1er en tête), réparti en serpentin entre les
        poules. Gardé sur ce navigateur uniquement.
      </p>
      {tetesDeSerie.length > 0 && (
        <ol className="space-y-1">
          {tetesDeSerie.map((id, i) => {
            const nom = nomParRef.get(id) ?? `Équipe #${id}`;
            return (
              <li key={id} className="flex items-center gap-2 text-xs text-slate-200">
                <span className="font-mono text-amber-300 w-6">#{i + 1}</span>
                <span className="flex-1 truncate">{nom}</span>
                <button
                  type="button"
                  aria-label={`Monter ${nom}`}
                  onClick={() => deplacer(i, -1)}
                  disabled={disabled || i === 0}
                  className="px-1 text-slate-400 hover:text-white disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Descendre ${nom}`}
                  onClick={() => deplacer(i, 1)}
                  disabled={disabled || i === tetesDeSerie.length - 1}
                  className="px-1 text-slate-400 hover:text-white disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Retirer ${nom} des têtes de série`}
                  onClick={() => onChange(tetesDeSerie.filter((x) => x !== id))}
                  disabled={disabled}
                  className="px-1 text-slate-500 hover:text-red-400 disabled:opacity-30"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <select
        aria-label="Ajouter une tête de série"
        value=""
        disabled={disabled || disponibles.length === 0}
        onChange={(e) => {
          const id = Number(e.target.value);
          if (id) onChange([...tetesDeSerie, id]);
        }}
        className="w-full text-xs bg-slate-800 border border-slate-600 rounded px-2 py-1 text-slate-200 disabled:opacity-50"
      >
        <option value="">+ Ajouter (rang {tetesDeSerie.length + 1})…</option>
        {disponibles.map((c) => (
          <option key={c.equipeRefId} value={c.equipeRefId}>
            {c.nom}
          </option>
        ))}
      </select>
    </section>
  );
}
