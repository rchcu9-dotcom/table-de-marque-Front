import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type React from "react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";

import { useFiltresMatchs } from "../useFiltresMatchs";
import type { FiltresMatchs } from "../../utils/filtresMatchs";

/** Spec ux-liste-matchs-mobile — Arch D4 : filtres de /matches dans l'URL, écritures en `replace`. */
function rendre(url: string, initial?: Partial<FiltresMatchs>) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter initialEntries={["/autre", url]} initialIndex={1}>
      {children}
    </MemoryRouter>
  );
  return renderHook(
    () => {
      const hook = useFiltresMatchs(initial);
      const location = useLocation();
      const navigate = useNavigate();
      return { ...hook, location, navigate };
    },
    { wrapper },
  );
}

describe("useFiltresMatchs", () => {
  it("lit q, jour, groupe, equipe dans l'URL ; absents = vides", () => {
    const { result } = rendre("/matches?q=rennes&jour=J2&groupe=groupe%3A12&equipe=brest");
    expect(result.current.filtres).toEqual({ q: "rennes", jour: "J2", groupe: "groupe:12", equipe: "brest" });

    const vide = rendre("/matches");
    expect(vide.result.current.filtres).toEqual({ q: "", jour: null, groupe: null, equipe: null });
  });

  it("paramètres vides = « tous »", () => {
    const { result } = rendre("/matches?jour=&groupe=&equipe=");
    expect(result.current.filtres).toEqual({ q: "", jour: null, groupe: null, equipe: null });
  });

  it("modifier : écrit seulement les clés du patch, supprime les valeurs vides, garde les autres paramètres", () => {
    const { result } = rendre("/matches?jour=J1&autre=x");
    act(() => result.current.modifier({ groupe: "phase:1", jour: null }));
    const p = new URLSearchParams(result.current.location.search);
    expect(p.get("groupe")).toBe("phase:1");
    expect(p.has("jour")).toBe(false);
    expect(p.get("autre")).toBe("x");
    expect(result.current.filtres.groupe).toBe("phase:1");
  });

  it("écritures en replace : un retour arrière quitte /matches au lieu de défaire une frappe", () => {
    const { result } = rendre("/matches");
    act(() => result.current.modifier({ q: "r" }));
    act(() => result.current.modifier({ q: "re" }));
    act(() => result.current.modifier({ jour: "J1" }));
    expect(result.current.location.search).toBe("?q=re&jour=J1");
    act(() => result.current.navigate(-1));
    expect(result.current.location.pathname).toBe("/autre");
  });

  it("valeur initiale (prop historique) seulement si l'URL ne porte pas q ; l'effacer écrit q=", () => {
    const sansQ = rendre("/matches", { q: "paris" });
    expect(sansQ.result.current.filtres.q).toBe("paris");
    act(() => sansQ.result.current.modifier({ q: "" }));
    expect(sansQ.result.current.location.search).toBe("?q=");
    expect(sansQ.result.current.filtres.q).toBe("");

    const avecQ = rendre("/matches?q=brest", { q: "paris" });
    expect(avecQ.result.current.filtres.q).toBe("brest");
  });

  it("reinitialiser : retire tous les filtres", () => {
    const { result } = rendre("/matches?q=a&jour=J1&groupe=groupe%3A1&equipe=b");
    act(() => result.current.reinitialiser());
    expect(result.current.location.search).toBe("");
    expect(result.current.filtres).toEqual({ q: "", jour: null, groupe: null, equipe: null });
  });
});
