type Colonne = { libelle: string; className?: string };

type Props = {
  titre: string;
  colonnes: Colonne[];
  lignes: number;
  testId?: string;
};

/** Tableau à remplir à la main (version avant). */
export default function TableVierge({ titre, colonnes, lignes, testId }: Props) {
  return (
    <div data-testid={testId}>
      <h3 className="fm-sous-titre">{titre}</h3>
      <table className="fm-table">
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th key={c.libelle} className={c.className}>
                {c.libelle}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: lignes }, (_, i) => (
            <tr key={i} data-vierge="true">
              {colonnes.map((c) => (
                <td key={c.libelle} className={c.className} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
