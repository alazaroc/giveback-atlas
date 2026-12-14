import type { Metadata } from "next";
import { SandboxWorkspace } from "@/components/workspace/Workspaces";

export const metadata: Metadata = { title: "Try it", robots: { index: false, follow: true } };

export default function TryLayout({ children }: { children: React.ReactNode }) {
  return <SandboxWorkspace>{children}</SandboxWorkspace>;
}
