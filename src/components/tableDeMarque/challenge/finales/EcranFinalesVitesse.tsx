import { useState } from "react";
import type { DisciplineFinale, RefCourse, TourFinale } from "../../../../api/challengeSaisie";
import {
  useFinalesVitesse,
  useRouvrirCourseFinale,
  useValiderCourseFinale,
} from "../../../../hooks/useChallengeSaisie";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import Spinner from "../../../ds/Spinner";
import { CONFIG_FINALES } from "./configFinales";
import FicheCourse from "./FicheCourse";
import ListeCourses from "./ListeCourses";
import RouvrirCourseDialog from "./RouvrirCourseDialog";
import TableauQualifies from "./TableauQualifies";
import ToursFinales from "./ToursFinales";

type Props = { token: string; discipline?: DisciplineFinale };

/**
 * Finales vitesse du J2. Joueurs : quarts 8×3, demies 2×4, finale à 4.
 * Gardiens : demies 4×3, finale à 4 (différences dans configFinales).
 * Sans choix de l'opérateur, l'écran suit la prochaine course à jouer.
 */
export default function EcranFinalesVitesse({ token, discipline = "vitesse_joueurs" }: Props) {
  const config = CONFIG_FINALES[discipline];
  const finales = useFinalesVitesse(token, discipline);
  const valider = useValiderCourseFinale(token, discipline);
  const rouvrir = useRouvrirCourseFinale(token, discipline);
  const [tourChoisi, setTourChoisi] = useState<TourFinale | null>(null);
  const [courseChoisie, setCourseChoisie] = useState<RefCourse | null>(null);
  const [confirmation, setConfirmation] = useState(false);

  if (finales.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Spinner />
        <span>Chargement des finales…</span>
      </div>
    );
  }
  const f = finales.data;
  // Une relecture en échec garde l'affichage, sauf sans aucune donnée.
  if (!f) {
    return (
      <p role="alert" data-testid="finales-erreur" className="text-sm text-amber-500">
        {finales.error instanceof Error ? finales.error.message : "Finales indisponibles."}
      </p>
    );
  }

  const parDefaut: RefCourse = f.prochaineCourse ?? { tour: "F", numero: 1 };
  const tour = tourChoisi ?? parDefaut.tour;
  const courses = f.tours[tour].courses;
  const ouverte =
    courseChoisie?.tour === tour
      ? courseChoisie
      : parDefaut.tour === tour
        ? parDefaut
        : null;
  const course = courses.find((c) => c.numero === ouverte?.numero && c.statut !== "EN_ATTENTE") ?? null;
  const enCours = valider.isPending || rouvrir.isPending;
  const erreur = valider.error ?? rouvrir.error;
  const vainqueur = f.classementFinal?.find((c) => c.place === 1) ?? null;

  const ouvrir = (t: TourFinale | null, c: RefCourse | null) => {
    valider.reset();
    rouvrir.reset();
    setTourChoisi(t);
    setCourseChoisie(c);
  };

  return (
    <div data-testid="ecran-finales-vitesse" data-discipline={discipline} className="space-y-4">
      <h1 className="text-xl font-bold">{config.titre}</h1>
      {!f.saisieOuverte && (
        <p data-testid="challenge-saisie-fermee" className="text-sm text-amber-500">
          Le tournoi n'est pas démarré : la saisie du challenge n'est pas ouverte.
        </p>
      )}
      {vainqueur && (
        <p data-testid="vainqueur-finale" className="rounded-lg bg-emerald-600/15 px-3 py-2 font-semibold">
          Vainqueur : {nomJoueur(vainqueur)} · {vainqueur.equipeNom}
        </p>
      )}
      <ToursFinales tours={f.tours} affiches={config.tours} tour={tour} onChoisir={(t) => ouvrir(t, null)} />
      {erreur && (
        <p role="alert" data-testid="finales-refus" className="text-sm text-red-500">
          {erreur instanceof Error ? erreur.message : "Enregistrement impossible."}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <ListeCourses courses={courses} ouverte={course} onOuvrir={(c) => ouvrir(c.tour, c)} />
        {course ? (
          <FicheCourse
            key={`${course.tour}${course.numero}-${course.statut}-${course.partants.map((p) => p.taJoueurId).join("-")}`}
            course={course}
            qualifiesDuTour={config.qualifiesParTour[course.tour]}
            saisieOuverte={f.saisieOuverte}
            enCours={enCours}
            onValider={(arrivees) => {
              rouvrir.reset();
              valider.mutate(
                { course: { tour: course.tour, numero: course.numero }, arrivees },
                {
                  // Retour au suivi automatique : la prochaine course à jouer s'ouvre.
                  onSuccess: () => {
                    setTourChoisi(null);
                    setCourseChoisie(null);
                  },
                },
              );
            }}
            onRouvrir={() => setConfirmation(true)}
          />
        ) : (
          <p className="text-sm text-[var(--tdm-attenue)]">
            {courses.every((c) => c.statut === "EN_ATTENTE")
              ? "Ce tour attend les résultats du tour précédent."
              : "Choisis une course."}
          </p>
        )}
      </div>
      <TableauQualifies finales={f} config={config} />
      {confirmation && course?.statut === "VALIDEE" && (
        <RouvrirCourseDialog
          course={course}
          enCours={enCours}
          onFermer={() => setConfirmation(false)}
          onConfirmer={() => {
            const ref: RefCourse = { tour: course.tour, numero: course.numero };
            valider.reset();
            rouvrir.mutate(ref, {
              // La course rouverte reste affichée, prête à être ressaisie.
              onSuccess: () => {
                setTourChoisi(ref.tour);
                setCourseChoisie(ref);
              },
              onSettled: () => setConfirmation(false),
            });
          }}
        />
      )}
    </div>
  );
}
