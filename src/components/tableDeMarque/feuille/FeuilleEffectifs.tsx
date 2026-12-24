import type { EffectifFeuille, VersionFeuille } from "../../../utils/feuilleMatch";

type Props = {
  effectifs: [EffectifFeuille, EffectifFeuille];
  version: VersionFeuille;
};

function TableEffectif({ effectif, version }: { effectif: EffectifFeuille; version: VersionFeuille }) {
  const avant = version === "avant";
  return (
    <div data-testid={`feuille-effectif-${effectif.cote}`}>
      <h3 className={`fm-sous-titre fm-effectif-nom${effectif.connue ? "" : " fm-non-connue"}`}>{effectif.nom}</h3>
      <table className="fm-table">
        <thead>
          <tr>
            <th className="fm-num">N°</th>
            <th>Nom</th>
            <th>Prénom</th>
            <th className="fm-poste">Poste</th>
            {avant && <th className="fm-case">Présent</th>}
          </tr>
        </thead>
        <tbody>
          {effectif.lignes.map((l, i) =>
            l.vierge ? (
              <tr key={`v${i}`} data-vierge="true">
                <td className="fm-num" />
                <td />
                <td />
                <td className="fm-poste" />
                {avant && <td className="fm-case" />}
              </tr>
            ) : (
              <tr key={`j${i}`} data-testid="feuille-joueur">
                <td className="fm-num">{l.numero ?? ""}</td>
                <td>{l.nom.toUpperCase()}</td>
                <td>{l.prenom}</td>
                <td className="fm-poste">{l.poste}</td>
                {avant && <td className="fm-case" />}
              </tr>
            ),
          )}
        </tbody>
      </table>
      <p className="fm-coachs">
        <strong>Coachs : </strong>
        {effectif.coachs.length ? effectif.coachs.join(", ") : <span className="fm-ligne-vierge" />}
      </p>
    </div>
  );
}

/** Effectifs des deux équipes, côte à côte. */
export default function FeuilleEffectifs({ effectifs, version }: Props) {
  return (
    <section className="fm-bloc" aria-label="Effectifs">
      <h2 className="fm-bloc-titre">Effectifs</h2>
      <div className="fm-deux-colonnes">
        <TableEffectif effectif={effectifs[0]} version={version} />
        <TableEffectif effectif={effectifs[1]} version={version} />
      </div>
    </section>
  );
}
