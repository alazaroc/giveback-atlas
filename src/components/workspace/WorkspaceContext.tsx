"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Contribution, Profile } from "@/lib/domain/types";
import { resolveStaleCandidates } from "@/lib/store/catalogDecisions";
import type { CatalogStore } from "@/lib/store/types";

interface WorkspaceValue {
  store: CatalogStore;
  basePath: "/dashboard" | "/try";
  profile: Profile | null;
  contributions: Contribution[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  setProfile: (profile: Profile | null) => void;
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({
  store,
  basePath,
  children,
}: {
  store: CatalogStore;
  basePath: WorkspaceValue["basePath"];
  children: React.ReactNode;
}) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([store.getProfile(), store.listContributions()]);
      setProfile(p);
      setContributions(c);
      setError(null);
      void resolveStaleCandidates(store, c).catch((e) => console.error("could not close stale candidates", e));
    } catch (e) {
      console.error("workspace load failed", e);
      setError((e as Error).message || "We couldn't load your catalog.");
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([store.getProfile(), store.listContributions()])
      .then(([p, c]) => {
        if (cancelled) return;
        setProfile(p);
        setContributions(c);
        void resolveStaleCandidates(store, c).catch((e) => console.error("could not close stale candidates", e));
      })
      .catch((e: Error) => {
        console.error("workspace load failed", e);
        if (!cancelled) setError(e.message || "We couldn't load your catalog.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [store]);

  const value = useMemo(
    () => ({ store, basePath, profile, contributions, loading, error, reload, setProfile }),
    [store, basePath, profile, contributions, loading, error, reload],
  );
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return value;
}
