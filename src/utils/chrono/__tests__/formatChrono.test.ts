import { describe, expect, it } from "vitest";
import { formatSecondes, parseSecondes } from "../formatChrono";

describe("formatSecondes", () => {
  it.each([
    [14_660, "14,66"],
    [14_669, "14,66"], // centièmes tronqués pendant la course
    [8_000, "8,00"],
    [0, "0,00"],
    [62_500, "1:02,50"],
    [600_000, "10:00,00"],
  ])("%i ms → %s", (ms, attendu) => {
    expect(formatSecondes(ms)).toBe(attendu);
  });

  it.each([[null], [undefined], [NaN], [-1]])("%p → chaîne vide", (v) => {
    expect(formatSecondes(v as number)).toBe("");
  });
});

describe("parseSecondes", () => {
  it.each([
    ["14,66", 14_660],
    ["14.66", 14_660],
    [" 14,66 ", 14_660],
    ["14", 14_000],
    ["14,6", 14_600],
    ["14,666", 14_666],
    ["1:02,5", 62_500],
    ["1:02", 62_000],
  ])("%s → %i ms", (s, attendu) => {
    expect(parseSecondes(s)).toBe(attendu);
  });

  it.each([[""], ["abc"], ["14,6666"], ["1:75"], ["14,,6"], ["-14"], ["14 s"]])("%p → null", (s) => {
    expect(parseSecondes(s)).toBeNull();
  });

  it("aller-retour format → lecture au centième", () => {
    expect(parseSecondes(formatSecondes(21_340))).toBe(21_340);
    expect(parseSecondes(formatSecondes(62_500))).toBe(62_500);
  });
});
