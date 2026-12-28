import { useState } from "react";
import type { ArriveePayload, CourseFinale } from "../../../../api/challengeSaisie";
import {
  controlerArrivees,
  libelleCourse,
} from "../../../../utils/challengeSaisie/controlesCourse";
import CouloirCourse, { type ChoixCouloir } from "./CouloirCourse";

type Props = {
  course: CourseFinale;
  /** Qualifiés par course de ce tour (0 : finale). */
  qualifiesDuTour: number;
  saisieOuverte: boolean;
  enCours: boolean;
  onValider: (arrivees: ArriveePayload[]) => void;
  onRouvrir: () => void;
};

function choixEnregistres(course: CourseFinale): Record<number, ChoixCouloir> {
  return Object.fromEntries((course.arrivees ?? []).map((a) => [a.taJoueurId, a.abandon ? "AB" : a.place]));
}

/**
 * Fiche d'une course : une place par couloir, puis « Valider la course ».
 * Course validée : lecture seule, avec « Rouvrir la course ».
 * Le parent la remonte (`key`) quand la course, son statut ou ses partants changent.
 */
export default function FicheCourse({
  course,
  qualifiesDuTour,
  saisieOuverte,
  enCours,
  onValider,
  onRouvrir,
}: Props) {
  const [choix, setChoix] = useState<Record<number, ChoixCouloir>>(() => choixEnregistres(course));
  const validee = course.statut === "VALIDEE";

  const arrivees: ArriveePayload[] = course.partants.map((p) => {
    const c = choix[p.taJoueurId] ?? null;
    return { taJoueurId: p.taJoueurId, place: c === "AB" ? null : c, abandon: c === "AB" };
  });
  const controle = controlerArrivees(
    course.partants.map((p) => p.taJoueurId),
    arrivees,
    qualifiesDuTour,
  );
  const placesPrises = new Set(arrivees.flatMap((a) => (a.place === null ? [] : [a.place])));

  return (
    <section data-testid="fiche-course" className="min-w-0 space-y-3">
      <h2 className="text-base font-semibold">{libelleCourse(course)}</h2>
      <ol className="space-y-2">
        {course.partants.map((p, i) => (
          <CouloirCourse
            key={p.taJoueurId}
            couloir={i + 1}
            coureur={p}
            nbPlaces={course.partants.length}
            choix={choix[p.taJoueurId] ?? null}
            placesPrises={placesPrises}
            lectureSeule={validee || !saisieOuverte || enCours}
            onChoisir={(c) => setChoix((prev) => ({ ...prev, [p.taJoueurId]: c }))}
          />
        ))}
      </ol>
      {validee ? (
        <button
          type="button"
          data-testid="rouvrir-course"
          disabled={!saisieOuverte || enCours}
          onClick={onRouvrir}
          className="rounded-lg border border-[var(--tdm-bord)] px-4 py-2 text-sm font-semibold disabled:opacity-40"
        >
          Rouvrir la course
        </button>
      ) : (
        <div className="space-y-1">
          <button
            type="button"
            data-testid="valider-course"
            disabled={!saisieOuverte || enCours || !controle.ok}
            onClick={() => onValider(arrivees)}
            className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {enCours ? "Enregistrement…" : "Valider la course"}
          </button>
          {!controle.ok && (
            <p data-testid="controle-course" className="text-xs text-[var(--tdm-attenue)]">
              {controle.message}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
