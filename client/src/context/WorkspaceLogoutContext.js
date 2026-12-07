import { createContext, useContext } from "react";

export const WorkspaceLogoutContext = createContext(null);

export function useWorkspaceLogout() {
  const context = useContext(WorkspaceLogoutContext);
  if (!context) throw new Error("WorkspaceLogoutProvider is missing");
  return context;
}
