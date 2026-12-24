import { MESSAGE_DETAIL_NON_DISPONIBLE, type JournalFeuille, type LigneBut } from "../../../utils/feuilleMatch";
import TableVierge from "./TableVierge";

type Props = {
  buts: JournalFeuille<LigneBut>;
  equipes: [string, string];
};

const COLONNES_VIERGES = [
  { libelle: "Temps", className: "fm-court" },
  { libelle: "Buteur n°", className: "fm-court" },
  { libelle: "Passe 1 n°", className: "fm-court" },
  { libelle: "Passe 2 n°", className: "fm-court" },
];

/** Buts : lignes vierges par équipe (avant), journal trié avec score cumulé (après). */
export default function FeuilleButs({ buts, equipes }: Props) {
  return (
    <section className="fm-bloc" aria-label="Buts" data-testid="feuille-buts">
      {/* Version avant : le titre est porté par chaque tableau (« Buts · Angers »), pour tenir sur une page. */}
      <h2 className={`fm-bloc-titre${buts.statut === "vierge" ? " sr-only" : ""}`}>Buts</h2>
      {buts.statut === "vierge" && (
        <div className="fm-deux-colonnes">
          {equipes.map((nom, i) => (
            <TableVierge
              key={i}
              titre={`Buts · ${nom}`}
              colonnes={COLONNES_VIERGES}
              lignes={buts.lignesParEquipe}
              testId={`feuille-buts-vierges-${i + 1}`}
            />
          ))}
        </div>
      )}
      {buts.statut === "non-disponible" && <p className="fm-mention">{MESSAGE_DETAIL_NON_DISPONIBLE}</p>}
      {buts.statut === "vide" && <p className="fm-mention">Aucun but</p>}
      {buts.statut === "rempli" && (
        <table className="fm-table">
          <thead>
            <tr>
              <th className="fm-court">Temps</th>
              <th className="fm-equipe">Équipe</th>
              <th>Buteur n°</th>
              <th>Passeurs n°</th>
              <th className="fm-court">Score</th>
            </tr>
          </thead>
          <tbody>
            {buts.lignes.map((b) => (
              <tr key={b.id} data-testid="feuille-but">
                <td className="fm-court">{b.temps}</td>
                <td className="fm-equipe">{b.equipe}</td>
                <td>{b.buteur}</td>
                <td>{b.passeurs.join(", ")}</td>
                <td className="fm-court" data-testid="feuille-but-score">
                  {b.score}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
