import { libellePlaceholder } from "./libelles";

type AmicalSlot = {
  jour: string;
  amical: string;
  parisHour: number;
  designated: string;
};

const AMICAL_SLOTS: AmicalSlot[] = [
  // J1
  { jour: "J1", amical: "Amical 1", parisHour: 10, designated: "Champigny" },
  { jour: "J1", amical: "Amical 1", parisHour: 13, designated: "La Roche" },
  { jour: "J1", amical: "Amical 1", parisHour: 17, designated: "Rouen" },
  { jour: "J1", amical: "Amical 2", parisHour: 11, designated: "Orléans" },
  { jour: "J1", amical: "Amical 2", parisHour: 16, designated: "Tours" },
  { jour: "J1", amical: "Amical 2", parisHour: 19, designated: "Dammarie" },
  // J2
  { jour: "J2", amical: "Amical 2", parisHour: 11, designated: "Le Havre" },
  { jour: "J2", amical: "Amical 1", parisHour: 12, designated: "Rennes" },
  { jour: "J2", amical: "Amical 1", parisHour: 15, designated: "Neuilly" },
  { jour: "J2", amical: "Amical 2", parisHour: 16, designated: "Les Volants" },
  { jour: "J2", amical: "Amical 2", parisHour: 20, designated: "Cholet" },
  { jour: "J2", amical: "Amical 1", parisHour: 20, designated: "Courbevoie" },
];

function getParisHour(isoDate: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: false,
    timeZone: "Europe/Paris",
  }).formatToParts(new Date(isoDate));
  const hourPart = parts.find((p) => p.type === "hour");
  return hourPart ? parseInt(hourPart.value, 10) : NaN;
}

export function resolveTeamLabel(
  name: string,
  matchDate: string,
  jour?: string | null,
): string {
  // Spec ux-libelles-placeholders-groupes-statuts (R1) : « 1er Groupe Poule A » → « 1er Poule A ».
  if (!name || !name.startsWith("Amical")) return libellePlaceholder(name ?? "");
  if (!matchDate) return name;
  const parisHour = getParisHour(matchDate);
  if (!Number.isFinite(parisHour)) return name;
  const slot = AMICAL_SLOTS.find(
    (s) =>
      s.amical === name &&
      s.parisHour === parisHour &&
      (!jour || s.jour === jour),
  );
  return slot ? `${name} (${slot.designated})` : name;
}
