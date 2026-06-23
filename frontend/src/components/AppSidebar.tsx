import { clsx } from "clsx";
import { Camera, MapPinned, ShieldCheck } from "lucide-react";
import { NavLink } from "react-router-dom";

import { navigationItems } from "../app/navigation";

interface AppSidebarProps {
  open: boolean;
  onClose: () => void;
}

export function AppSidebar({ open, onClose }: AppSidebarProps) {
  return (
    <>
      <div className={clsx("fixed inset-0 z-30 bg-slate-950/45 transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")} onClick={onClose} />
      <aside className={clsx("fixed inset-y-0 left-0 z-40 flex w-[252px] flex-col bg-[linear-gradient(180deg,#17313e_0%,#10232d_100%)] text-white shadow-2xl transition-transform lg:static lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex items-center gap-3 border-b border-white/10 px-6 py-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500"><MapPinned className="h-6 w-6" /></div>
          <div><p className="font-display text-xl font-extrabold tracking-tight">RoadWatch AI</p><p className="mt-0.5 text-xs text-slate-300">Road survey operations</p></div>
        </div>
        <nav className="flex-1 space-y-2 px-4 py-6">
          {navigationItems.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} to={path} end={path === "/"} onClick={onClose} className={({ isActive }) => clsx("flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition", isActive ? "bg-white text-civic-text shadow-lg" : "text-slate-200 hover:bg-white/10 hover:text-white")}>
              <Icon className="h-5 w-5" />{label}
            </NavLink>
          ))}
        </nav>
        <div className="mx-4 mb-4 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-3"><Camera className="h-5 w-5 text-amber-300" /><div><p className="text-sm font-bold">Hardware bridge</p><p className="text-xs text-slate-300">Simulation mode active</p></div></div>
        </div>
        <div className="mx-4 mb-5 flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4"><ShieldCheck className="h-5 w-5 text-emerald-300" /><div><p className="text-sm font-bold">Government POC</p><p className="text-xs text-slate-300">Engineer verification required</p></div></div>
      </aside>
    </>
  );
}
