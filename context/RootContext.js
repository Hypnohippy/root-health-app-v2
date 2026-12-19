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
  const publicSafety = usePathname() === "/safety";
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
    // A Workplace capability can outlive a particular selection. Recheck the
    // signed-in account and selected organisation before changing experiences.
    const current = await refreshIdentity();
    if (!current || current.user.id !== identity?.user?.id) return;
    if (experience === "workplace") {
      if (!current.capabilities.canUseWorkplace) return;
      const selected = current.workplace.activeOrganisation;
      if (!selected?.covered ||
          selected.organisation_id !== identity.organisationContext?.activeMembership?.organisation_id) {
        window.location.assign("/choose-organisation");
        return;
      }
    } else if (experience !== "personal" || !current.capabilities.canUsePersonal) {
      return;
    }
    setActiveExperience(experience);
    window.location.assign(experience === "workplace" ? "/org-insights" : "/");
  }

  useEffect(() => {
    // Safety renders immediately. Only verified sessions enhance its menu.
    if (publicSafety) {
      let current = true;
      setLoading(true);
      getRootIdentity().catch(() => null).then(latest => {
        if (!current) return;
        setIdentity(latest);
        setLoading(false);
      });
      return () => { current = false; };
    }
    async function initialise() {
      const stored = getStoredRootIdentity();

      if (stored) {
        setIdentity(stored);
      }

      await refreshIdentity();
    }

    initialise();
  }, [publicSafety]);

  // Revalidate long-lived tabs without remounting Personal forms on focus.
  useEffect(() => {
    if (!identity || loading || !window.addEventListener) return;
    let disposed = false;
    let checking = false;
    const signature = value => JSON.stringify([
      value?.user?.id, value?.capabilities?.canUsePersonal,
      value?.workplace?.activeOrganisation?.id,
      value?.workplace?.billingMemberships?.map(m => m.id).sort(),
      value?.organisations?.map(m => m.id + ":" + m.role).sort(),
    ]);
    async function recheck() {
      if (checking || disposed || document.hidden) return;
      checking = true;
      try {
        const latest = await getRootIdentity();
        if (disposed || signature(identity) === signature(latest)) return;
        if (publicSafety) {
          setIdentity(latest);
          return;
        }
        const previous = identity.workplace?.activeOrganisation;
        const next = latest?.workplace?.activeOrganisation;
        if (identity.user.id !== latest?.user?.id ||
            (previous && (previous.id !== next?.id || previous.role !== next?.role) &&
              identity.activeExperience === "workplace")) {
          setLoading(true);
          window.location.replace("/");
          return;
        }
        setIdentity(latest);
      } catch {
        if (!disposed && identity.activeExperience === "workplace") setIdentity(null);
      } finally {
        checking = false;
      }
    }
    const original = window.fetch;
    async function checkedFetch(...args) {
      const response = await original.apply(window, args);
      if (response.status === 401 || response.status === 403) {
        const url = new URL(response.url || window.location.href);
        if ((url.origin === window.location.origin && url.pathname.startsWith("/api/")) ||
            url.origin === process.env.NEXT_PUBLIC_SUPABASE_URL) void recheck();
      }
      return response;
    }
    window.fetch = checkedFetch;
    window.addEventListener("focus", recheck);
    window.addEventListener("pageshow", recheck);
    document.addEventListener("visibilitychange", recheck);
    const timer = window.setInterval(recheck, 30000);
    return () => {
      disposed = true;
      if (window.fetch === checkedFetch) window.fetch = original;
      window.clearInterval(timer);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("pageshow", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [identity, loading, publicSafety]);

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
