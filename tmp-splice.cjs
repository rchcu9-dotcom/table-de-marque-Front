const fs = require("fs");
const f = "src/components/tableDeMarque/ecran/__tests__/composants-ecran.test.tsx";
let s = fs.readFileSync(f, "utf8");
const a = s.indexOf('describe("PaveSaisie"');
const b = s.indexOf('describe("ModeEntreDeux"');
if (a < 0 || b < 0) throw new Error("marqueurs introuvables");
s = s.slice(0, a) + fs.readFileSync("tmp-bloc-saisie.txt", "utf8") + s.slice(b);
s = s.replace(
  'import { describe, it, expect, vi, beforeEach } from "vitest";',
  'import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";',
);
fs.writeFileSync(f, s);
console.log("ok");
