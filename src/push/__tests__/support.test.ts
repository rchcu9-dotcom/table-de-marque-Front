import { afterEach, describe, expect, it, vi } from "vitest";
import { detecterSupport } from "../support";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14) Chrome/130";

function regler(o: { ua: string; tactile?: number; push?: boolean; standalone?: boolean; displayMode?: boolean }) {
  vi.stubGlobal("navigator", {
    userAgent: o.ua,
    maxTouchPoints: o.tactile ?? 0,
    standalone: o.standalone,
    ...(o.push === false ? {} : { serviceWorker: {} }),
  });
  if (o.push !== false) {
    vi.stubGlobal("PushManager", class {});
    vi.stubGlobal("Notification", class {});
  }
  vi.stubGlobal("matchMedia", () => ({ matches: o.displayMode === true }));
}

describe("detecterSupport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["Android", { ua: ANDROID }, "DISPONIBLE"],
    ["Mac", { ua: MAC }, "DISPONIBLE"],
    ["navigateur intégré sans Web Push", { ua: ANDROID, push: false }, "INCOMPATIBLE"],
    ["iPhone dans Safari, même si l'API existe", { ua: IPHONE }, "IOS_A_INSTALLER"],
    ["iPad, qui se présente comme un Mac", { ua: MAC, tactile: 5 }, "IOS_A_INSTALLER"],
    ["iPhone installé (navigator.standalone)", { ua: IPHONE, standalone: true }, "DISPONIBLE"],
    ["iPad installé (display-mode)", { ua: MAC, tactile: 5, displayMode: true }, "DISPONIBLE"],
    ["iPhone installé avant iOS 16.4", { ua: IPHONE, standalone: true, push: false }, "IOS_TROP_ANCIEN"],
  ])("%s", (_cas, reglage, attendu) => {
    regler(reglage);
    expect(detecterSupport()).toBe(attendu);
  });

  it("sans matchMedia : ne lève pas", () => {
    regler({ ua: IPHONE });
    vi.stubGlobal("matchMedia", undefined);
    expect(detecterSupport()).toBe("IOS_A_INSTALLER");
  });
});
