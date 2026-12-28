import type { CourseFinale, RefCourse, StatutCourse } from "../../../../api/challengeSaisie";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import { libelleCourse, libellePlace } from "../../../../utils/challengeSaisie/controlesCourse";

type Props = {
  courses: CourseFinale[];
  ouverte: RefCourse | null;
  onOuvrir: (course: RefCourse) => void;
};

const BADGE: Record<StatutCourse, { label: string; classe: string }> = {
  EN_ATTENTE: { label: "En attente", classe: "text-[var(--tdm-attenue)]" },
  A_COURIR: { label: "À courir", classe: "text-amber-500" },
  VALIDEE: { label: "Validée", classe: "text-emerald-500" },
};

function ResultatCourse({ course }: { course: CourseFinale }) {
  const parId = new Map(course.partants.map((p) => [p.taJoueurId, p]));
  if (course.tour === "F") {
    return (
      <ol>
        {(course.arrivees ?? []).map((a) => (
          <li key={a.taJoueurId} className="truncate">
            {a.place === null ? "Ab." : libellePlace(a.place)} {nomJoueur(parId.get(a.taJoueurId)!)}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <p>
      {course.qualifies.length > 1 ? "Qualifiés : " : "Qualifié : "}
      <strong>{course.qualifies.map((id) => nomJoueur(parId.get(id)!)).join(", ")}</strong>
    </p>
  );
}

/** Courses du tour : partants, « en attente », ou qualifiés une fois la course validée. */
export default function ListeCourses({ courses, ouverte, onOuvrir }: Props) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2" data-testid="liste-courses">
      {courses.map((c) => {
        const actif = ouverte?.tour === c.tour && ouverte.numero === c.numero;
        const badge = BADGE[c.statut];
        return (
          <li key={`${c.tour}${c.numero}`} className="min-w-0">
            <button
              type="button"
              data-testid={`course-${c.tour}${c.numero}`}
              aria-pressed={actif}
              disabled={c.statut === "EN_ATTENTE"}
              onClick={() => onOuvrir({ tour: c.tour, numero: c.numero })}
              className={`w-full space-y-1 rounded-lg border p-3 text-left text-sm ${
                actif ? "border-[var(--tdm-accent,#2563eb)] ring-1 ring-[var(--tdm-accent,#2563eb)]" : "border-[var(--tdm-bord)]"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">{libelleCourse(c)}</span>
                <span className={`text-xs font-semibold ${badge.classe}`}>{badge.label}</span>
              </span>
              {c.statut === "EN_ATTENTE" && (
                <span className="block text-xs text-[var(--tdm-attenue)]">En attente du tour précédent</span>
              )}
              {c.statut === "A_COURIR" &&
                c.partants.map((p, i) => (
                  <span key={p.taJoueurId} className="block truncate text-xs">
                    {i + 1}. {nomJoueur(p)} <span className="text-[var(--tdm-attenue)]">· {p.equipeNom}</span>
                  </span>
                ))}
            </button>
            {c.statut === "VALIDEE" && (
              <div className="px-3 pt-1 text-xs" data-testid={`resultat-${c.tour}${c.numero}`}>
                <ResultatCourse course={c} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
