import { Menu, Plus } from "lucide-react";
import { Link } from "react-router-dom";

interface TopBarProps {
  onOpenSidebar: () => void;
}

export function TopBar({ onOpenSidebar }: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-civic-border/80 bg-civic-bg/92 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onOpenSidebar} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-civic-border bg-white text-civic-text shadow-sm lg:hidden"><Menu className="h-5 w-5" /></button>
          <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-muted">Municipal engineering</p><p className="font-display text-lg font-extrabold text-civic-text">Road Survey Console</p></div>
        </div>
        <Link to="/surveys/new" className="primary-button hidden px-4 py-2.5 sm:inline-flex"><Plus className="mr-2 h-4 w-4" />New Survey</Link>
      </div>
    </header>
  );
}
