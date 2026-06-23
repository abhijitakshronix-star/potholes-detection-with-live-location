import { useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { navigationItems } from "./navigation";
import { AppSidebar } from "../components/AppSidebar";
import { TopBar } from "../components/TopBar";


export function AppShell() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const activeTitle = useMemo(() => {
    const match = navigationItems.find((item) => item.path === location.pathname);
    return match?.title ?? "RoadWatch AI";
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-civic-bg text-civic-text">
      <div className="flex min-h-screen">
        <AppSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar onOpenSidebar={() => setSidebarOpen(true)} />
          <main className="min-w-0 flex-1 px-5 py-6 sm:px-8 lg:px-10">
            <Outlet context={{ activeTitle }} />
          </main>
        </div>
      </div>
    </div>
  );
}
