import type { Metadata } from "next";
import { AccountWorkspace } from "@/components/workspace/Workspaces";

export const metadata: Metadata = { title: "Your workspace", robots: { index: false, follow: false } };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AccountWorkspace>{children}</AccountWorkspace>;
}
