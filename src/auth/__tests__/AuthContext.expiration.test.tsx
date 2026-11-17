import "@testing-library/jest-dom/vitest";
import React from "react";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "../AuthContext";
import { getToken, setToken } from "../authToken";

function base64url(obj: object): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fakeJwt(payload: object): string {
  return `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url(payload)}.signature`;
}

function Probe() {
  const { user, token } = useAuth();
  return <div data-testid="probe">{user ? `connecté:${user.uid}:${token ? "token" : "-"}` : "anonyme"}</div>;
}

const nowSec = () => Math.floor(Date.now() / 1000);

describe("AuthProvider — expiration du JWT stocké", () => {
  beforeEach(() => localStorage.clear());

  it("restaure la session quand le JWT n'est pas expiré", () => {
    setToken(fakeJwt({ sub: "uid-1", exp: nowSec() + 3600 }));
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(screen.getByTestId("probe")).toHaveTextContent("connecté:uid-1:token");
  });

  it("ignore et efface un JWT expiré (sinon /auth/me → 401 → écran pseudo à tort)", () => {
    setToken(fakeJwt({ sub: "uid-1", exp: nowSec() - 10 }));
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(screen.getByTestId("probe")).toHaveTextContent("anonyme");
    expect(getToken()).toBeNull();
  });

  it("garde un JWT sans claim exp (le backend tranche)", () => {
    setToken(fakeJwt({ sub: "uid-1" }));
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(screen.getByTestId("probe")).toHaveTextContent("connecté:uid-1");
  });
});
