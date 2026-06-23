import type { LucideIcon } from "lucide-react";
import { ClipboardList, FileText, LayoutDashboard, Map, Radio, Settings2, ShieldAlert, Wrench } from "lucide-react";

export interface NavigationItem {
  label: string;
  path: string;
  icon: LucideIcon;
  title: string;
}

export const navigationItems: NavigationItem[] = [
  { label: "Dashboard",       path: "/dashboard",       icon: LayoutDashboard, title: "Operations Dashboard" },
  { label: "Survey Tasks",    path: "/",                icon: ClipboardList,   title: "Survey Tasks" },
  { label: "Live Inspection", path: "/live-inspection", icon: Radio,           title: "Live Road Inspection" },
  { label: "Map View",        path: "/map",             icon: Map,             title: "Defect Map" },
  { label: "Defects",         path: "/defects",         icon: ShieldAlert,     title: "Defect Records" },
  { label: "Repair Tasks",    path: "/repair-tasks",    icon: Wrench,          title: "Repair Tasks" },
  { label: "Reports",         path: "/reports",         icon: FileText,        title: "Reports" },
  { label: "System Setup",    path: "/system",          icon: Settings2,       title: "System Setup" },
];
