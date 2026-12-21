import type { ReactNode } from "react";

export default function WorkspaceTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-futeone-page-enter">{children}</div>;
}
