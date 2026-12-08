import { describe, it, expect } from "vitest";
import ts from "typescript";

/**
 * Spec ux-dates-heures-multi-jours, CA4 (Arch D7) : aucune date jj/mm ni aucun jour de semaine
 * abrégé codé en dur dans `front/src` (hors tests). Seuls les littéraux de chaîne, les gabarits
 * et le texte JSX sont inspectés : commentaires et identifiants (`repasSamedi`) sont ignorés.
 */

// Sources lues telles quelles via Vite (pas de types Node dans tsconfig.app : le build les compile).
const SOURCES: Record<string, string> = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/__tests__/**"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Exceptions explicites « chemin relatif : texte » — vide au départ. */
const EXCEPTIONS = new Set<string>([]);

const DATE_JJ_MM = /\b\d{2}\/\d{2}\b/;
const JOUR_ABREGE = /\b(Sam|Dim|Lun|Mar|Mer|Jeu|Ven)\b\.?/;

/** Chemins relatifs à front/src, hors tests et déclarations. */
function fichiersSource(): string[] {
  return Object.keys(SOURCES)
    .map((k) => k.replace(/^\.\.\//, ""))
    .filter((f) => !f.includes("__tests__") && !/\.(test|spec)\.tsx?$/.test(f) && !f.endsWith(".d.ts"));
}

/** Textes littéraux d'un fichier : chaînes, morceaux de gabarits, texte JSX. */
function textesLitteraux(chemin: string): string[] {
  const source = ts.createSourceFile(
    chemin,
    SOURCES[`../${chemin}`],
    ts.ScriptTarget.Latest,
    true,
    chemin.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const textes: string[] = [];
  const visiter = (n: ts.Node) => {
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
    // Les imports ne sont pas du texte affiché.
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return;
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return textes;
}

// Analyse unique de toutes les sources, partagée par les deux règles (≈ 300 fichiers).
let cacheTextes: Array<[string, string]> | null = null;
function tousLesTextes(): Array<[string, string]> {
  if (!cacheTextes) {
    cacheTextes = fichiersSource().flatMap((rel) => textesLitteraux(rel).map((t): [string, string] => [rel, t]));
  }
  return cacheTextes;
}

function violations(regle: RegExp): string[] {
  return tousLesTextes()
    .filter(([rel, texte]) => regle.test(texte) && !EXCEPTIONS.has(`${rel} : ${texte}`))
    .map(([rel, texte]) => `${rel} : ${texte}`);
}

// Délai élargi : l'analyse TypeScript de tout front/src dépasse 5 s sous couverture, suite complète.
describe("Garde-fou CA4 — aucune date ni jour de semaine en dur dans front/src", { timeout: 60_000 }, () => {
  it("parcourt bien les sources (sanity check)", () => {
    const fichiers = fichiersSource();
    expect(fichiers).toContain("pages/TournamentTimelinePage.tsx");
    expect(fichiers.some((f) => f.includes("__tests__"))).toBe(false);
  });

  it("détecte un littéral fautif et ignore commentaires et identifiants", () => {
    const source = ts.createSourceFile(
      "x.tsx",
      `// Sam 23/05 dans un commentaire\nconst repasSamedi = 1;\nconst a = <b>Dim 24/05</b>;\nconst c = "Lun. 25/05";`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const textes: string[] = [];
    const visiter = (n: ts.Node) => {
      if (ts.isStringLiteral(n)) textes.push(n.text);
      else if (ts.isJsxText(n)) textes.push(n.getText());
      ts.forEachChild(n, visiter);
    };
    visiter(source);
    expect(textes).toEqual(["Dim 24/05", "Lun. 25/05"]);
    expect(textes.every((t) => DATE_JJ_MM.test(t) && JOUR_ABREGE.test(t))).toBe(true);
  });

  it("aucune date jj/mm dans un littéral", () => {
    expect(violations(DATE_JJ_MM)).toEqual([]);
  });

  it("aucun jour de semaine abrégé (Sam, Dim, Lun…) dans un littéral", () => {
    expect(violations(JOUR_ABREGE)).toEqual([]);
  });
});
