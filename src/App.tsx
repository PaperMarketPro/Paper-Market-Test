/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, Component, ErrorInfo, ReactNode, Suspense, lazy } from 'react';
import { AppProvider, useMainApp } from './store';
import { Navigation } from './components/Navigation';
import { AuthAndOnboarding } from './components/AuthAndOnboarding';
import { Position } from './types';

const Dashboard = lazy(() => import('./components/Dashboard').then((m) => ({ default: m.Dashboard })));
const Markets = lazy(() => import('./components/Markets').then((m) => ({ default: m.Markets })));
const TradeScreen = lazy(() => import('./components/TradeScreen').then((m) => ({ default: m.TradeScreen })));
const PositionsList = lazy(() => import('./components/PositionsList').then((m) => ({ default: m.PositionsList })));
const Journal = lazy(() => import('./components/Journal').then((m) => ({ default: m.Journal })));
const AICoach = lazy(() => import('./components/AICoach').then((m) => ({ default: m.AICoach })));
const StrategyBuilder = lazy(() => import('./components/StrategyBuilder').then((m) => ({ default: m.StrategyBuilder })));
const Academy = lazy(() => import('./components/Academy').then((m) => ({ default: m.Academy })));
const Profile = lazy(() => import('./components/Profile').then((m) => ({ default: m.Profile })));
const Analytics = lazy(() => import('./components/Analytics').then((m) => ({ default: m.Analytics })));
const RiskManagement = lazy(() => import('./components/RiskManagement').then((m) => ({ default: m.RiskManagement })));

const ViewFallback: React.FC = () => (
  <div className="space-y-4 animate-pulse py-4" aria-busy="true" aria-label="Loading workspace">
    <div className="h-28 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="h-20 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
      <div className="h-20 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
      <div className="h-20 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
      <div className="h-20 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
    </div>
    <div className="h-64 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
  </div>
);

function MainAppCoordinator() {
  const { user, isAuthLoading, logoutUser } = useMainApp();
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [journalPosition, setJournalPosition] = useState<Position | null>(null);

  const handleNavigate = useCallback((tab: string) => {
    setCurrentTab(tab);
  }, []);

  React.useEffect(() => {
    const handleNavigateEvent = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        handleNavigate(customEvent.detail);
      }
    };
    window.addEventListener('navigate_tab', handleNavigateEvent);
    return () => {
      window.removeEventListener('navigate_tab', handleNavigateEvent);
    };
  }, [handleNavigate]);

  const handleJournalShortcut = useCallback(
    (pos: Position) => {
      setJournalPosition(pos);
      handleNavigate('journal');
    },
    [handleNavigate]
  );

  const handleClearPreselected = useCallback(() => {
    setJournalPosition(null);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await logoutUser();
    } catch (err) {
      console.error('Error logging out:', err);
    }
    handleNavigate('dashboard');
  }, [logoutUser, handleNavigate]);

  const handleTradeSuccess = useCallback(() => {
    handleNavigate('positions');
  }, [handleNavigate]);

  if (isAuthLoading) {
    return (
      <div className="fixed inset-0 bg-[var(--bg-app)] flex flex-col items-center justify-center text-[var(--text-primary)] z-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-2 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Loading workspace...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthAndOnboarding onComplete={() => {}} />;
  }

  return (
    <Navigation currentTab={currentTab} onNavigate={handleNavigate}>
      <Suspense fallback={<ViewFallback />}>
        {currentTab === 'dashboard' && <Dashboard onNavigate={handleNavigate} />}
        {currentTab === 'equity' && <Markets mode="equity" onNavigate={handleNavigate} />}
        {currentTab === 'fno' && <Markets mode="fno" onNavigate={handleNavigate} />}
        {currentTab === 'trade' && <TradeScreen onSuccess={handleTradeSuccess} />}
        {currentTab === 'positions' && <PositionsList onJournalShortcut={handleJournalShortcut} />}
        {currentTab === 'analytics' && <Analytics />}
        {currentTab === 'journal' && (
          <Journal
            preselectedPosition={journalPosition}
            onClearPreselected={handleClearPreselected}
          />
        )}
        {currentTab === 'ai-coach' && <AICoach />}
        {currentTab === 'strategy' && <StrategyBuilder />}
        {currentTab === 'risk-management' && <RiskManagement />}
        {currentTab === 'academy' && <Academy />}
        {currentTab === 'profile' && <Profile onLogout={handleLogout} initialSubTab="stats" />}
        {currentTab === 'settings' && <Profile onLogout={handleLogout} initialSubTab="settings" />}
      </Suspense>
    </Navigation>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('App Error Boundary caught error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    localStorage.clear();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-[var(--shadow-modal)] space-y-4">
            <div className="w-10 h-10 bg-[var(--status-bear-bg)] text-[var(--status-bear)] rounded-full flex items-center justify-center mx-auto text-base font-bold">
              !
            </div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Something went wrong</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              An unexpected error occurred. You can reload the application or reset local cache to recover.
            </p>
            {this.state.error && (
              <div className="p-3 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg text-left text-xs font-mono text-[var(--status-bear)] overflow-x-auto max-h-32">
                {this.state.error.toString()}
              </div>
            )}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 h-10 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 h-10 bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Reset Cache
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainAppCoordinator />
      </AppProvider>
    </ErrorBoundary>
  );
}
