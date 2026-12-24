import {
  MESSAGE_DETAIL_NON_DISPONIBLE,
  type JournalFeuille,
  type LignePenalite,
} from "../../../utils/feuilleMatch";
import TableVierge from "./TableVierge";

type Props = {
  penalites: JournalFeuille<LignePenalite>;
  equipes: [string, string];
};

const COLONNES_VIERGES = [
  { libelle: "Temps", className: "fm-court" },
  { libelle: "Joueur n°", className: "fm-court" },
  { libelle: "Type" },
  { libelle: "Durée", className: "fm-court" },
];

/** Pénalités : lignes vierges par équipe (avant), journal trié (après). */
export default function FeuillePenalites({ penalites, equipes }: Props) {
  return (
    <section className="fm-bloc" aria-label="Pénalités" data-testid="feuille-penalites">
      <h2 className={`fm-bloc-titre${penalites.statut === "vierge" ? " sr-only" : ""}`}>Pénalités</h2>
      {penalites.statut === "vierge" && (
        <div className="fm-deux-colonnes">
          {equipes.map((nom, i) => (
            <TableVierge
              key={i}
              titre={`Pénalités · ${nom}`}
              colonnes={COLONNES_VIERGES}
              lignes={penalites.lignesParEquipe}
              testId={`feuille-penalites-vierges-${i + 1}`}
            />
          ))}
        </div>
      )}
      {/* Résultat hérité : la mention est déjà portée par le bloc Buts. */}
      {penalites.statut === "non-disponible" && <p className="fm-mention">{MESSAGE_DETAIL_NON_DISPONIBLE}</p>}
      {penalites.statut === "vide" && <p className="fm-mention">Aucune pénalité</p>}
      {penalites.statut === "rempli" && (
        <table className="fm-table">
          <thead>
            <tr>
              <th className="fm-court">Temps</th>
              <th className="fm-equipe">Équipe</th>
              <th>Joueur n°</th>
              <th>Type</th>
              <th className="fm-court">Durée</th>
            </tr>
          </thead>
          <tbody>
            {penalites.lignes.map((p) => (
              <tr key={p.id} data-testid="feuille-penalite">
                <td className="fm-court">{p.temps}</td>
                <td className="fm-equipe">{p.equipe}</td>
                <td>{p.joueur}</td>
                <td>{p.type}</td>
                <td className="fm-court">{p.duree}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
