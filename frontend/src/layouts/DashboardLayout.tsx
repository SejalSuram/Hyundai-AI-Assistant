import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Car,
  FileText,
  GitCompare,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { documentsApi } from "@/services/api";
import type { DocumentItem } from "@/types";
import { HyundaiLogo } from "@/components/HyundaiLogo";
import { Badge } from "@/components/ui/Badge";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/chat", label: "AI Chat Assistant", icon: MessageSquare },
  { to: "/vehicles", label: "Vehicle Explorer", icon: Car },
  { to: "/compare", label: "Compare Vehicles", icon: GitCompare },
  { to: "/documents", label: "Document Library", icon: FileText },
  { to: "/history", label: "Chat History", icon: History },
  { to: "/settings", label: "Settings", icon: Settings },
];

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/chat": "AI Chat Assistant",
  "/vehicles": "Vehicle Explorer",
  "/compare": "Compare Vehicles",
  "/documents": "Document Library",
  "/history": "Chat History",
  "/settings": "Settings",
};

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentDocs, setRecentDocs] = useState<DocumentItem[]>([]);

  const currentPageTitle = PAGE_TITLES[location.pathname] || "Hyundai AI Assistant";

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    documentsApi
      .list()
      .then((res) => setRecentDocs(res.documents.slice(0, 5)))
      .catch(() => {});
  }, [notifOpen]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const initials = (user?.name || "H")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-hyundai-navy text-white">
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <HyundaiLogo dark />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                isActive
                  ? "bg-hyundai-sky text-white shadow-sm"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen shadow-lg">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <HyundaiLogo compact />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs font-semibold uppercase tracking-wider text-hyundai-sky">
                  Hyundai AI Assistant
                </span>
                <span className="hidden sm:inline text-slate-300">/</span>
                <h1 className="truncate text-base sm:text-lg font-bold text-hyundai-navy">
                  {currentPageTitle}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-hyundai-navy transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-hyundai-sky" />
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl z-40">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="text-xs font-semibold text-hyundai-navy">
                        Recent Brochure Activity
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate("/documents");
                        }}
                        className="text-xs text-hyundai-sky hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="mt-2 space-y-2 max-h-60 overflow-y-auto">
                      {recentDocs.length === 0 ? (
                        <p className="text-xs text-slate-500 py-3 text-center">
                          No recent brochure uploads yet.
                        </p>
                      ) : (
                        recentDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-2 rounded-lg p-2 hover:bg-slate-50 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-800">
                                {doc.document_name}
                              </p>
                              <p className="text-[11px] text-slate-500">{doc.vehicle_model}</p>
                            </div>
                            <Badge
                              variant={
                                doc.processing_status === "Completed"
                                  ? "success"
                                  : doc.processing_status === "Failed"
                                  ? "danger"
                                  : "warning"
                              }
                            >
                              {doc.processing_status}
                            </Badge>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* User Profile */}
            <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-hyundai-navy text-xs font-bold text-white">
                {initials}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-slate-800">{user?.name}</p>
                <p className="text-[11px] text-slate-500 truncate max-w-[140px]">
                  {user?.email}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
