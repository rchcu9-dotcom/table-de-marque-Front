import type { EquipeEffectifs } from "../../../../api/tableDeMarque";

/** Choix de l'équipe en mode correction (un but attribué à la mauvaise équipe). */
export default function ChoixEquipe({
  equipes,
  equipeId,
  onChoix,
}: {
  equipes: [EquipeEffectifs, EquipeEffectifs];
  equipeId: number;
  onChoix: (equipeId: number) => void;
}) {
  return (
    <div role="group" aria-label="Équipe" className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
      {equipes.map((e) => (
        <button
          key={e.equipeId}
          type="button"
          aria-pressed={e.equipeId === equipeId}
          onClick={() => onChoix(e.equipeId)}
          className={`min-w-0 truncate rounded border px-2 py-1 text-sm ${
            e.equipeId === equipeId
              ? "border-[var(--tdm-accent)] bg-[var(--tdm-accent)] text-white"
              : "border-[var(--tdm-bord)]"
          }`}
        >
          {e.nom}
        </button>
      ))}
    </div>
  );
}
