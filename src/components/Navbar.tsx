"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Leaf, MapPin, Moon, PlusCircle, Sun } from "lucide-react";
import { useAppContext } from "./ThemeAndToastProvider";

export function Navbar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useAppContext();

  const triggerOpenReport = () => {
    window.dispatchEvent(new CustomEvent("gc:open-report-modal"));
  };

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-500/15 bg-white/80 dark:bg-[#07110d]/85 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-md shadow-emerald-600/20 group-hover:scale-105 transition-transform">
              <Leaf className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                Green<span className="text-emerald-600 dark:text-emerald-400">Connect</span>
              </span>
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 hidden sm:block">
                Civic Eco-Intelligence
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-1 rounded-xl bg-slate-100/90 dark:bg-white/5 p-1 border border-slate-200/70 dark:border-white/10">
            <Link
              href="/"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                pathname === "/"
                  ? "bg-white dark:bg-emerald-950/90 text-emerald-700 dark:text-emerald-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>Command Hub</span>
            </Link>
            <Link
              href="/analytics"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                pathname === "/analytics"
                  ? "bg-white dark:bg-emerald-950/90 text-emerald-700 dark:text-emerald-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Impact &amp; Eco-Squads</span>
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark or light theme"
            className="h-9 w-9 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {pathname === "/" ? (
            <button
              type="button"
              onClick={triggerOpenReport}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Report Issue</span>
            </button>
          ) : (
            <Link
              href="/?report=1"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold shadow-md shadow-emerald-600/20 transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Report Issue</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
