import type { CourseFinale } from "../../../../api/challengeSaisie";
import { libelleCourse } from "../../../../utils/challengeSaisie/controlesCourse";

type Props = {
  course: CourseFinale;
  enCours: boolean;
  onConfirmer: () => void;
  onFermer: () => void;
};

/** Confirmation : liste les courses validées qui seront effacées avec celle-ci. */
export default function RouvrirCourseDialog({ course, enCours, onConfirmer, onFermer }: Props) {
  const dependantes = course.dependantesValidees;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rouvrir-course-titre"
      data-testid="rouvrir-course-dialog"
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 px-3"
    >
      <div className="w-full max-w-[min(100%,28rem)] space-y-3 rounded-xl bg-[var(--tdm-surface)] p-4 text-[var(--tdm-texte)] shadow-lg">
        <h2 id="rouvrir-course-titre" className="text-base font-semibold">
          Rouvrir : {libelleCourse(course)} ?
        </h2>
        <p className="text-sm">Son ordre d'arrivée est effacé et la course est à ressaisir.</p>
        {dependantes.length > 0 && (
          <p className="text-sm text-amber-500">
            Résultats effacés aussi, car ils en dépendent : {dependantes.map(libelleCourse).join(", ")}.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onFermer} className="rounded-lg border border-[var(--tdm-bord)] px-4 py-2">
            Annuler
          </button>
          <button
            type="button"
            data-testid="confirmer-rouvrir-course"
            disabled={enCours}
            onClick={onConfirmer}
            className="rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            Rouvrir la course
          </button>
        </div>
      </div>
    </div>
  );
}
