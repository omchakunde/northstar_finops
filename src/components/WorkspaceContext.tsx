"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export interface Workspace {
  token: string;
  name: string;
  currency: string;
}

interface WorkspaceContextValue {
  workspaces: Workspace[];
  activeWorkspace: string;
  setActiveWorkspace: (token: string) => void;
  refreshWorkspaces: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  workspaces: [],
  activeWorkspace: "wrkspc_acme_prod01",
  setActiveWorkspace: () => {},
  refreshWorkspaces: async () => {},
});

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([
    { token: "wrkspc_acme_prod01", name: "Acme Software", currency: "USD" },
  ]);
  const [activeWorkspace, setActiveWorkspaceState] = useState<string>("wrkspc_acme_prod01");

  const refreshWorkspaces = async () => {
    try {
      const res = await fetch("/api/v2/workspaces");
      if (!res.ok) return;
      const data = (await res.json()) as { workspaces: Workspace[] };
      if (data.workspaces?.length) {
        setWorkspaces(data.workspaces);
        if (!data.workspaces.some((w) => w.token === activeWorkspace)) {
          setActiveWorkspaceState(data.workspaces[0].token);
        }
      }
    } catch {
      // ignore initial network race
    }
  };

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("northstar_ws") : null;
    if (saved) setActiveWorkspaceState(saved);
    void refreshWorkspaces();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setActiveWorkspace = (token: string) => {
    setActiveWorkspaceState(token);
    if (typeof window !== "undefined") {
      localStorage.setItem("northstar_ws", token);
    }
  };

  return (
    <WorkspaceContext.Provider
      value={{ workspaces, activeWorkspace, setActiveWorkspace, refreshWorkspaces }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
