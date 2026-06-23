import type { LucideIcon } from "lucide-react";
import { ClipboardList, FileText, Settings2 } from "lucide-react";

export interface NavigationItem {
  label: string;
  path: string;
  icon: LucideIcon;
  title: string;
}

export const navigationItems: NavigationItem[] = [
  { label: "Survey Tasks", path: "/", icon: ClipboardList, title: "Survey Tasks" },
  { label: "Reports", path: "/reports", icon: FileText, title: "Reports" },
  { label: "System Setup", path: "/system", icon: Settings2, title: "System Setup" },
];
