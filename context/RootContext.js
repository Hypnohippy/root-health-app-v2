"use client";

import { usePathname } from "next/navigation";

import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  getRootIdentity,
  getStoredRootIdentity,
  setActiveExperience,
} from "../lib/rootIdentity";

const RootContext = createContext(null);

export function RootProvider({ children }) {
  const pathname = usePathname();
  const isPasswordCallback = pathname === "/reset-password";
  const [identity, setIdentity] = useState(null);
  const [loading, setLoading] = useState(true);

  async function refreshIdentity() {
  setLoading(true);

  const latest = await getRootIdentity();
  setIdentity(latest);

  setLoading(false);

  return latest; 
}

  async function switchExperience(experience) {
    setActiveExperience(experience);

    await refreshIdentity();
  }

  useEffect(() => {
    let active = true;
    if (isPasswordCallback) {
      // Do not initialise Supabase in the global provider before the reset
      // page can read its one-time hash. Supabase consumes the callback URL
      // during getSession(), even if no user identity is available yet.
      setIdentity(null);
      setLoading(false);
      return () => { active = false; };
    }

    async function initialise() {
      const stored = getStoredRootIdentity();
      if (active && stored) setIdentity(stored);
      // The public reset-password route is the only one that deliberately
      // defers identity discovery; other routes retain the normal flow.
      await refreshIdentity();
    }

    void initialise();
    return () => { active = false; };
  }, [isPasswordCallback]);

  const value = {
    loading,

    identity,

    refreshIdentity,

    switchExperience,

    isLoggedIn: !!identity,

    canUsePersonal:
      identity?.capabilities?.canUsePersonal ?? false,

    canUseWorkplace:
      identity?.capabilities?.canUseWorkplace ?? false,

    isEmployee:
      identity?.capabilities?.isEmployee ?? false,

    isHR:
      identity?.capabilities?.isHR ?? false,

    activeExperience:
      identity?.activeExperience ?? "personal",
  };

  return (
    <RootContext.Provider value={value}>
      {children}
    </RootContext.Provider>
  );
}

export function useRoot() {
  const context = useContext(RootContext);

  if (!context) {
    throw new Error(
      "useRoot must be used inside RootProvider."
    );
  }

  return context;
}
