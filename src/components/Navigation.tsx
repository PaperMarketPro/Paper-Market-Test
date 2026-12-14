/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Home,
  TrendingUp,
  Cpu,
  Award,
  Menu,
  X,
  Bell,
  Shield,
  Settings,
  BrainCircuit,
  Library,
  BookOpen,
  Briefcase,
  ArrowLeftRight,
  BarChart2,
  Sun,
  Moon,
} from 'lucide-react';
import { useMainApp } from '../store';
import { BrandLogo } from './BrandLogo';
import { SebiRiskModal } from './SebiRiskModal';
import { formatINR, formatINRCompact } from '../utils/currency';

const prefetchedTabs = new Set<string>();
function prefetchTab(tab: string) {
  if (prefetchedTabs.has(tab)) return;
  prefetchedTabs.add(tab);
  switch (tab) {
    case 'dashboard':
      void import('./Dashboard');
      break;
    case 'equity':
    case 'fno':
      void import('./Markets');
      break;
    case 'trade':
      void import('./TradeScreen');
      break;
    case 'positions':
      void import('./PositionsList');
      break;
    case 'analytics':
      void import('./Analytics');
      break;
    case 'journal':
      void import('./Journal');
      break;
    case 'ai-coach':
      void import('./AICoach');
      break;
    case 'strategy':
      void import('./StrategyBuilder');
      break;
    case 'risk-management':
      void import('./RiskManagement');
      break;
    case 'academy':
      void import('./Academy');
      break;
    case 'profile':
    case 'settings':
      void import('./Profile');
      break;
  }
}

interface NavigationProps {
  currentTab: string;
  onNavigate: (tab: string, arg?: any) => void;
  children: React.ReactNode;
}

export const Navigation: React.FC<NavigationProps> = React.memo(({ currentTab, onNavigate, children }) => {
  const { user, notifications = [], theme, toggleTheme, sebiFnoAccepted, confirmSebiRiskDisclosure } = useMainApp();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showSebiModal, setShowSebiModal] = useState(false);
  const [pendingTab, setPendingTab] = useState<string | null>(null);

  const unreadNotifCount = React.useMemo(
    () => (notifications || []).filter((n) => !n.isRead).length,
    [notifications]
  );

  const handleNavClick = React.useCallback(
    (tab: string) => {
      if (tab === 'fno' && !sebiFnoAccepted) {
        setPendingTab('fno');
        setShowSebiModal(true);
        setIsDrawerOpen(false);
        return;
      }
      setIsDrawerOpen(false);
      onNavigate(tab);
    },
    [onNavigate, sebiFnoAccepted]
  );

  const handleConfirmSebi = React.useCallback(() => {
    confirmSebiRiskDisclosure();
    setShowSebiModal(false);
    const target = pendingTab;
    setPendingTab(null);
    if (target) {
      onNavigate(target);
    }
  }, [confirmSebiRiskDisclosure, pendingTab, onNavigate]);

  const mobileNavItems = React.useMemo(
    () => [
      { key: 'dashboard', label: 'Home', icon: <Home className="w-5 h-5" /> },
      { key: 'positions', label: 'Trades', icon: <Briefcase className="w-5 h-5" /> },
      { key: 'equity', label: 'Markets', icon: <TrendingUp className="w-5 h-5" /> },
      { key: 'fno', label: 'F&O', icon: <ArrowLeftRight className="w-5 h-5" /> },
      { key: 'academy', label: 'Learn', icon: <BookOpen className="w-5 h-5" /> },
    ],
    []
  );

  const sidebarGroups = React.useMemo(
    () => [
      {
        title: 'Markets & Execution',
        items: [
          { key: 'dashboard', label: 'Overview', icon: <Home className="w-4 h-4 shrink-0" /> },
          { key: 'positions', label: 'Positions & Orders', icon: <Briefcase className="w-4 h-4 shrink-0" /> },
          { key: 'equity', label: 'Equities Watchlist', icon: <TrendingUp className="w-4 h-4 shrink-0" /> },
          { key: 'fno', label: 'Futures & Options', icon: <ArrowLeftRight className="w-4 h-4 shrink-0" /> },
        ],
      },
      {
        title: 'Analysis & Discipline',
        items: [
          { key: 'analytics', label: 'Performance Analytics', icon: <BarChart2 className="w-4 h-4 shrink-0" /> },
          { key: 'journal', label: 'Trade Journal', icon: <Library className="w-4 h-4 shrink-0" /> },
          { key: 'strategy', label: 'Strategy Lab', icon: <Cpu className="w-4 h-4 shrink-0" /> },
          { key: 'ai-coach', label: 'Trading Coach', icon: <BrainCircuit className="w-4 h-4 shrink-0" /> },
        ],
      },
      {
        title: 'Risk & Learning',
        items: [
          { key: 'risk-management', label: 'Position Calculator', icon: <Shield className="w-4 h-4 shrink-0" /> },
          { key: 'academy', label: 'Trading Academy', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
          { key: 'profile', label: 'Profile & Settings', icon: <Award className="w-4 h-4 shrink-0" /> },
        ],
      },
    ],
    []
  );

  const currentTabTitle: Record<string, string> = {
    dashboard: 'Portfolio Overview',
    positions: 'Positions & Order Book',
    equity: 'Equities Watchlist',
    fno: 'Futures & Options',
    analytics: 'Performance Analytics',
    journal: 'Trade Journal',
    'ai-coach': 'Trading Coach',
    strategy: 'Strategy Lab & Backtesting',
    'risk-management': 'Position Size & Risk Calculator',
    academy: 'Trading Academy',
    profile: 'Profile & Account',
    settings: 'Account Settings',
    trade: 'Order Terminal',
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col justify-between w-60 bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] p-4 shrink-0 h-screen sticky top-0">
        <div className="space-y-6 flex-1 flex flex-col min-h-0">
          <div className="px-2 pt-1">
            <BrandLogo size="md" />
          </div>

          <nav className="space-y-5 overflow-y-auto flex-1 scrollbar-none" aria-label="Primary navigation">
            {sidebarGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <span className="block px-2.5 text-xs font-medium text-[var(--text-muted)] mb-1.5">
                  {group.title}
                </span>
                {group.items.map((item) => {
                  const isActive =
                    currentTab === item.key || (item.key === 'profile' && currentTab === 'settings');
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onMouseEnter={() => prefetchTab(item.key)}
                      onFocus={() => prefetchTab(item.key)}
                      onClick={() => handleNavClick(item.key)}
                      className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] font-medium'
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* User Footer Summary */}
        <div className="pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            className="w-full bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] rounded-lg p-2.5 flex items-center justify-between transition-colors cursor-pointer text-left"
          >
            <div className="min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)] truncate">
                {user.name}
              </span>
              <span className="block text-xs text-[var(--text-muted)] font-mono">
                Level {user.level} · {user.streak}d streak
              </span>
            </div>
            <Settings className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 bg-[var(--bg-app)]">
        {/* Desktop Top Bar */}
        <header className="hidden md:flex justify-between items-center bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-6 lg:px-8 h-14 sticky top-0 z-30">
          <h1 className="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight whitespace-nowrap truncate">
            {currentTabTitle[currentTab] || 'Trading Workspace'}
          </h1>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 h-9">
              <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">Available Cash</span>
              <span className="text-[13px] font-semibold text-[var(--text-primary)] font-mono tabular-nums whitespace-nowrap">
                {formatINR(user.virtualBalance, { decimals: 0 })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('profile', 'notifications')}
              className="relative w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[var(--status-bear)] rounded-full" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Top Bar */}
        <header className="md:hidden flex justify-between items-center gap-2 bg-[var(--bg-surface)] px-3 sm:px-4 h-14 border-b border-[var(--border-subtle)] sticky top-0 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="w-9 h-9 bg-[var(--bg-elevated)] rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <BrandLogo size="sm" />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg px-2 sm:px-2.5 py-1 text-right">
              <span className="text-xs text-[var(--text-muted)] block leading-none">Cash</span>
              <span className="text-xs font-semibold text-[var(--text-primary)] font-mono tabular-nums">
                {formatINRCompact(user.virtualBalance, 2)}
              </span>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center justify-center shrink-0"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 pb-24 md:pb-8 max-w-[1440px] mx-auto w-full overflow-x-hidden min-w-0">
          {children}
        </main>

        {/* Mobile Bottom Bar */}
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] px-1 py-1 flex justify-around items-center z-40"
          aria-label="Mobile quick navigation"
        >
          {mobileNavItems.map((item) => {
            const isActive = currentTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onMouseEnter={() => prefetchTab(item.key)}
                onTouchStart={() => prefetchTab(item.key)}
                onClick={() => handleNavClick(item.key)}
                className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 min-h-[44px] rounded-lg transition-colors ${
                  isActive
                    ? 'text-[var(--brand-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] font-medium'
                }`}
              >
                {item.icon}
                <span className="text-[11px] leading-tight whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {isDrawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 bg-black/60 z-50"
            />

            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[82vw] bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] h-full p-4 flex flex-col justify-between shadow-2xl overflow-y-auto z-50"
            >
              <div className="space-y-5">
                <div className="flex justify-between items-center">
                  <BrandLogo size="sm" />
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="w-8 h-8 bg-[var(--bg-elevated)] rounded-lg text-[var(--text-secondary)] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3">
                  <span className="block text-[13px] font-semibold text-[var(--text-primary)] truncate">
                    {user.name}
                  </span>
                  <span className="block text-xs text-[var(--text-muted)] font-mono mt-0.5">
                    Level {user.level} · {formatINR(user.virtualBalance, { decimals: 0 })}
                  </span>
                </div>

                <nav className="space-y-4">
                  {sidebarGroups.map((group) => (
                    <div key={group.title} className="space-y-1">
                      <span className="block px-2.5 text-xs font-medium text-[var(--text-muted)] mb-1">
                        {group.title}
                      </span>
                      {group.items.map((item) => {
                        const isActive = currentTab === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleNavClick(item.key)}
                            className={`w-full flex items-center gap-2.5 px-2.5 h-10 rounded-lg text-[13px] transition-colors ${
                              isActive
                                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)] font-semibold'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
                            }`}
                          >
                            {item.icon}
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </nav>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <SebiRiskModal isOpen={showSebiModal} onConfirm={handleConfirmSebi} />
    </div>
  );
});
