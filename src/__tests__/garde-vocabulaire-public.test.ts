import { describe, it, expect } from "vitest";
import ts from "typescript";

/**
 * Spec ux-etats-vides-et-microcopie, CA2 (Arch D2) : aucun texte public ne contient « Momentum »,
 * « Focus », « Precedent » ni « Aucune donnee ». Périmètre : `pages/` et `components/` hors écrans
 * d'administration (`admin/`, `tableDeMarque/`). Seuls les littéraux de chaîne, les gabarits et le
 * texte JSX sont inspectés : commentaires, identifiants (`useChallengeJ1Momentum`) et imports sont
 * ignorés. Motif sensible à la casse : `autoFocus`, `home-momentum-focus` ne sont pas visés.
 */

const SOURCES: Record<string, string> = import.meta.glob<string>(
  ["../pages/**/*.{ts,tsx}", "../components/**/*.{ts,tsx}", "../router/**/*.{ts,tsx}", "!../**/__tests__/**"],
  { query: "?raw", import: "default", eager: true },
);

const VOCABULAIRE_INTERNE = /\bMomentum\b|\bFocus\b|Aucune donnee|\bPrecedent\b/;

/** Exceptions explicites « chemin relatif : texte » — vide. */
const EXCEPTIONS = new Set<string>([]);

function estPublic(rel: string): boolean {
  return (
    !rel.includes("__tests__") &&
    !/\.(test|spec)\.tsx?$/.test(rel) &&
    !rel.endsWith(".d.ts") &&
    !/(^|\/)admin\//i.test(rel) &&
    !/(^|\/)tableDeMarque\//i.test(rel)
  );
}

function fichiersPublics(): string[] {
  return Object.keys(SOURCES)
    .map((k) => k.replace(/^\.\.\//, ""))
    .filter(estPublic);
}

function textesLitteraux(nom: string, contenu: string): string[] {
  const source = ts.createSourceFile(
    nom,
    contenu,
    ts.ScriptTarget.Latest,
    true,
    nom.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const textes: string[] = [];
  const visiter = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return;
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n)
    ) {
      textes.push(n.text);
    } else if (ts.isJsxText(n)) {
      textes.push(n.getText());
    }
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return textes;
}

describe("Garde-fou CA2 — vocabulaire public (ux-etats-vides-et-microcopie)", { timeout: 60_000 }, () => {
  it("parcourt les pages publiques et exclut l'administration (sanity check)", () => {
    const fichiers = fichiersPublics();
    expect(fichiers).toContain("pages/ChallengePage.tsx");
    expect(fichiers).toContain("pages/Accueil2Page.tsx");
    expect(fichiers).toContain("components/layout/TopBar.tsx");
    expect(fichiers.some((f) => /(^|\/)admin\//i.test(f))).toBe(false);
    expect(fichiers.some((f) => /(^|\/)tableDeMarque\//i.test(f))).toBe(false);
  });

  it("détecte les littéraux fautifs et ignore commentaires, identifiants et casse différente", () => {
    const textes = textesLitteraux(
      "x.tsx",
      [
        "// Momentum dans un commentaire",
        "import { useChallengeJ1Momentum } from './m';",
        "const autoFocus = true;",
        'const id = "home-momentum-focus";',
        "const a = <h2>Momentum Challenge</h2>;",
        'const b = "Focus: match";',
        "const c = `Precedent: ${x}`;",
        'const d = "Aucune donnee.";',
      ].join("\n"),
    ).filter((t) => VOCABULAIRE_INTERNE.test(t));
    expect(textes).toEqual(["Momentum Challenge", "Focus: match", "Precedent: ", "Aucune donnee."]);
  });

  it("aucun texte public ne contient Momentum, Focus, Precedent ni « Aucune donnee »", () => {
    const fautes = fichiersPublics().flatMap((rel) =>
      textesLitteraux(rel, SOURCES[`../${rel}`])
        .filter((t) => VOCABULAIRE_INTERNE.test(t) && !EXCEPTIONS.has(`${rel} : ${t}`))
        .map((t) => `${rel} : ${t.trim()}`),
    );
    expect(fautes).toEqual([]);
  });
});

/**
 * Spec ux-libelles-placeholders-groupes-statuts — CA1 et CA3 (Arch D9).
 * CA3 : aucune chaîne visible sans accent (« Planifie », « A venir », « donnee », « equipes »…).
 * Les identifiants techniques collés à `/` ou `-` (routes `/equipes`, `nb-equipes-cible`) ne sont pas visés.
 * CA1 : aucun libellé doublé « Groupe Poule », « Groupe Demi », « Poule Poule », « Poule Finale ».
 */
const SANS_ACCENT =
  /(?<![\w/-])(?:Planifie|Termine|Supprime|A venir|donnee|equipes?|Equipes?|Edition speciale)(?![\w/-])/;
const LIBELLE_DOUBLE = /Groupe Poule|Groupe Demi|Poule Poule|Poule Finale/i;

describe("Garde-fou CA1/CA3 — libellés et accents (ux-libelles-placeholders-groupes-statuts)", { timeout: 60_000 }, () => {
  it("le périmètre inclut le routeur (recherche globale) et les composants 5v5", () => {
    const fichiers = fichiersPublics();
    expect(fichiers).toContain("router/index.tsx");
    expect(fichiers).toContain("pages/MatchListPage.tsx");
    expect(fichiers).toContain("components/tournoi5v5/PetiteCarteMatch.tsx");
  });

  it("le motif CA3 vise le texte visible, pas les routes ni les identifiants", () => {
    const vise = ["Planifie", "A venir", "Aucune donnee.", "Les equipes", "Equipe", "Mon equipe", "Termine", "Edition speciale"];
    const ignore = ["/equipes", "nb-equipes-cible", "equipes-candidates", "Planifié", "À venir", "Les équipes", "Équipe", "Terminé", "Terminer"];
    expect(vise.filter((t) => SANS_ACCENT.test(t))).toEqual(vise);
    expect(ignore.filter((t) => SANS_ACCENT.test(t))).toEqual([]);
  });

  it("le motif CA1 détecte les préfixes doublés", () => {
    expect(["1er Groupe Poule A", "Vainqueur Groupe Demi 1", "Poule Poule A", "POULE FINALE"].every((t) => LIBELLE_DOUBLE.test(t))).toBe(true);
    expect(["1er Poule A", "Vainqueur Demi-finale 1", "Poule A", "Finale", "Groupe 1"].some((t) => LIBELLE_DOUBLE.test(t))).toBe(false);
  });

  it("CA3 : aucune chaîne publique sans accent", () => {
    const fautes = fichiersPublics().flatMap((rel) =>
      textesLitteraux(rel, SOURCES[`../${rel}`])
        .filter((t) => SANS_ACCENT.test(t))
        .map((t) => `${rel} : ${t.trim()}`),
    );
    expect(fautes).toEqual([]);
  });

  it("CA1 : aucune chaîne publique ne contient un libellé de groupe doublé", () => {
    const fautes = fichiersPublics().flatMap((rel) =>
      textesLitteraux(rel, SOURCES[`../${rel}`])
        .filter((t) => LIBELLE_DOUBLE.test(t))
        .map((t) => `${rel} : ${t.trim()}`),
    );
    expect(fautes).toEqual([]);
  });
});
