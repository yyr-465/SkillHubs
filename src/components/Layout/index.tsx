import { NavLink } from "react-router-dom";
import { Home, Layers, Settings, AlertCircle, BookOpen, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { useTranslation } from "@/i18n";
import { useSkillStore } from "@/store/skillStore";
import { IS_TAURI } from "@/lib/runtime";
import WebControls from "@/components/WebControls";

const desktopNavItems = [
  { to: "/", labelKey: "nav.dashboard", icon: Home },
  { to: "/skills", labelKey: "nav.skills", icon: Layers },
  { to: "/settings", labelKey: "nav.settings", icon: Settings },
  { to: "/error-log", labelKey: "nav.errorLog", icon: AlertCircle },
];

// The Web build is read-only: settings and error log are desktop features.
const webNavItems = desktopNavItems.slice(0, 2);

function Sidebar() {
  const { t } = useTranslation();
  const { conflictCount, fetchConflictCount } = useSkillStore();
  const items = IS_TAURI ? desktopNavItems : webNavItems;
  const [navigationOpen, setNavigationOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => { fetchConflictCount(); }, [fetchConflictCount]);

  function closeNavigation() {
    const button = toggle.current;
    if (!navigationOpen || !button?.getClientRects().length) return;
    setNavigationOpen(false);
    button.focus();
  }

  function followLink(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    closeNavigation();
  }

  return (
    <aside
      className={"flex flex-col border-[--color-border] bg-[--color-background] " + (IS_TAURI
        ? "fixed left-0 top-0 z-40 h-screen w-40 border-r sm:w-56"
        : "border-b max-sm:border-border max-sm:bg-background sm:fixed sm:left-0 sm:top-0 sm:z-40 sm:h-screen sm:w-56 sm:border-r sm:border-b-0")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) closeNavigation();
      }}
    >
      <div className={"flex h-14 items-center gap-2 border-[--color-border] px-4 " + (IS_TAURI ? "border-b" : "sm:border-b")}>
        <BookOpen className="h-5 w-5 text-[--color-primary]" />
        <span className="font-semibold text-sm tracking-tight">{t("app.name")}</span>
        {!IS_TAURI && (
          <button
            ref={toggle}
            type="button"
            aria-controls="sidebar-navigation"
            aria-expanded={navigationOpen}
            className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring sm:hidden"
            onClick={() => navigationOpen ? closeNavigation() : setNavigationOpen(true)}
          >
            {navigationOpen ? <X aria-hidden="true" className="size-4" /> : <Menu aria-hidden="true" className="size-4" />}
            {t(navigationOpen ? "web.hideNavigation" : "web.showNavigation")}
          </button>
        )}
      </div>
      <div
        id="sidebar-navigation"
        className={"flex-1 flex-col " + (IS_TAURI || navigationOpen ? "flex" : "hidden sm:flex")}
      >
        <nav className="flex flex-col gap-1 p-2">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={followLink}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${conflictCount > 0 && item.to === "/" ? "animate-pulse-red " : ""}${
                  isActive
                    ? "bg-[--color-primary] text-[--color-primary-foreground]"
                    : "text-[--color-muted-foreground] hover:bg-[--color-accent] hover:text-[--color-accent-foreground]"
                }`
              }
            >
              <item.icon className="h-4 w-4" />
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>
        {!IS_TAURI && (
          <div className="mt-auto">
            <WebControls />
          </div>
        )}
      </div>
    </aside>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[--color-background]">
      <Sidebar />
      <main className={(IS_TAURI ? "ml-40 " : "min-w-0 ") + "p-4 sm:ml-56 sm:p-6"}>{children}</main>
    </div>
  );
}
