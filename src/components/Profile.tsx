/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useMainApp, useUpstoxStatus } from '../store';
import {
  Flame,
  Award,
  ShieldAlert,
  CheckCircle,
  TrendingUp,
  Activity,
  RefreshCw,
  LogOut,
  Bell,
  Sun,
  Moon,
  Radio,
  Key,
} from 'lucide-react';
import { formatINRCompact, formatNumberIN } from '../utils/currency';
import { Button, Panel, SegmentedControl, EmptyState } from './ui';

interface ProfileProps {
  onLogout: () => void;
  initialSubTab?: 'stats' | 'achievements' | 'subscription' | 'notifications' | 'settings';
}

export const Profile: React.FC<ProfileProps> = React.memo(
  ({ onLogout, initialSubTab = 'stats' }) => {
    const {
      user,
      positions = [],
      badges,
      challenges,
      notifications,
      markNotificationAsRead,
      clearAllNotifications,
      resetAccount,
      updateBalance,
      theme,
      toggleTheme,
    } = useMainApp();

    const profileWinRate = React.useMemo(() => {
      const closed = positions.filter((p) => p.status === 'Closed');
      if (closed.length === 0) return 0;
      const wins = closed.filter((p) => (p.realizedPnl || 0) > 0).length;
      return Math.round((wins / closed.length) * 100);
    }, [positions]);

    const resolveTab = (t?: string): 'overview' | 'notifications' | 'settings' => {
      if (t === 'notifications') return 'notifications';
      if (t === 'settings' || t === 'subscription') return 'settings';
      return 'overview';
    };

    const { upstoxStatus, connectUpstoxManually } = useUpstoxStatus();
    const [tokenInput, setTokenInput] = useState('');
    const [tokenMsg, setTokenMsg] = useState<{ text: string; error: boolean } | null>(null);
    const [isUpdatingToken, setIsUpdatingToken] = useState(false);

    const [activeTab, setActiveTab] = useState<'overview' | 'notifications' | 'settings'>(
      resolveTab(initialSubTab)
    );
    const [resetVal, setResetVal] = useState<number>(500000);

    React.useEffect(() => {
      setActiveTab(resolveTab(initialSubTab));
    }, [initialSubTab]);

    if (!user) return null;

    const getBadgeIcon = (iconName: string) => {
      switch (iconName) {
        case 'ShieldAlert':
          return <ShieldAlert className="w-5 h-5" />;
        case 'Flame':
          return <Flame className="w-5 h-5" />;
        case 'CheckCircle':
          return <CheckCircle className="w-5 h-5" />;
        case 'TrendingUp':
          return <TrendingUp className="w-5 h-5" />;
        case 'Activity':
          return <Activity className="w-5 h-5" />;
        default:
          return <Award className="w-5 h-5" />;
      }
    };

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return (
      <div className="space-y-6 pb-20 max-w-4xl mx-auto w-full">
        {/* User Header Card */}
        <Panel padding="md" className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-[var(--brand-primary)] flex items-center justify-center text-[var(--brand-fg)] font-bold text-lg shrink-0">
              {user.name ? user.name.charAt(0).toUpperCase() : 'T'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-base text-[var(--text-primary)]">
                  {user.name}
                </span>
                <span className="bg-[var(--brand-subtle)] text-[var(--brand-primary)] text-xs font-semibold px-2 py-0.5 rounded-md">
                  Level {user.level}
                </span>
              </div>
              <span className="text-xs text-[var(--text-secondary)] block">{user.email}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 border-[var(--border-subtle)] pt-3 sm:pt-0">
            <div className="flex items-center gap-1.5 bg-[var(--brand-subtle)] px-3 py-1.5 rounded-lg border border-[var(--brand-primary)]/20">
              <TrendingUp className="w-3.5 h-3.5 text-[var(--brand-primary)] shrink-0" />
              <span className="text-xs font-semibold font-mono tabular-nums text-[var(--brand-primary)] whitespace-nowrap">
                {profileWinRate}% Win Rate
              </span>
            </div>
            <div className="flex items-center gap-1.5 bg-[var(--status-warn-bg)] px-3 py-1.5 rounded-lg border border-[var(--status-warn)]/20">
              <Flame className="w-3.5 h-3.5 text-[var(--status-warn)] shrink-0" />
              <span className="text-xs font-semibold font-mono tabular-nums text-[var(--status-warn)] whitespace-nowrap">
                {user.streak}d Streak
              </span>
            </div>
            <span className="text-xs text-[var(--text-secondary)] font-mono font-semibold tabular-nums whitespace-nowrap">
              {formatNumberIN(user.xp)} XP
            </span>
          </div>
        </Panel>

        {/* 3-Tab Switcher */}
        <SegmentedControl
          value={activeTab}
          onChange={setActiveTab}
          fullWidth
          items={[
            { key: 'overview', label: 'Progress & Badges' },
            {
              key: 'notifications',
              label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`,
            },
            { key: 'settings', label: 'Settings & Account' },
          ]}
        />

        {/* Tab 1: Overview (Challenges + Badges) */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                Active Challenges
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {challenges.map((ch) => (
                  <Panel key={ch.id} padding="sm" className="space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                          {ch.title}
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {ch.description}
                        </p>
                      </div>
                      <span className="text-xs bg-[var(--brand-subtle)] text-[var(--brand-primary)] font-mono font-semibold px-2 py-0.5 rounded-md shrink-0">
                        +{ch.xpReward} XP
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-[var(--text-muted)] font-mono tabular-nums">
                        <span>Progress</span>
                        <span>
                          {ch.progress}/{ch.target}
                        </span>
                      </div>
                      <div className="h-1.5 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
                        <div
                          className="bg-[var(--brand-primary)] h-full"
                          style={{ width: `${Math.min(100, (ch.progress / ch.target) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </Panel>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">Earned Badges</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {badges.map((bd) => (
                  <div
                    key={bd.id}
                    className={`p-4 rounded-xl border text-center flex flex-col items-center justify-center space-y-2 ${
                      bd.isEarned
                        ? 'bg-[var(--bg-surface)] border-[var(--brand-primary)]/30 shadow-[var(--shadow-surface)]'
                        : 'bg-[var(--bg-elevated)]/40 border-[var(--border-subtle)] opacity-55'
                    }`}
                  >
                    <div
                      className={`p-2.5 rounded-lg ${
                        bd.isEarned
                          ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                      }`}
                    >
                      {getBadgeIcon(bd.icon)}
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-[var(--text-primary)]">{bd.name}</h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                        {bd.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Notifications */}
        {activeTab === 'notifications' && (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Recent Alerts
              </span>
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllNotifications}
                  className="text-xs text-[var(--brand-primary)] hover:underline font-semibold cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="space-y-2">
              {notifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => markNotificationAsRead(notif.id)}
                  className={`w-full text-left p-4 rounded-xl border flex gap-3 transition cursor-pointer ${
                    notif.isRead
                      ? 'bg-[var(--bg-surface)]/70 border-[var(--border-subtle)] opacity-65'
                      : 'bg-[var(--bg-surface)] border-[var(--brand-primary)]/35 shadow-[var(--shadow-surface)]'
                  }`}
                >
                  <div className="p-2 bg-[var(--bg-elevated)] rounded-lg text-[var(--text-secondary)] h-9 shrink-0 flex items-center justify-center">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                      {notif.title}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{notif.body}</p>
                  </div>
                </button>
              ))}

              {notifications.length === 0 && (
                <EmptyState
                  title="No notifications"
                  description="Price alerts, order fills, and academy milestones will appear here."
                  icon={<Bell className="w-5 h-5" />}
                />
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Settings & Account */}
        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Appearance */}
            <Panel padding="md" className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">Appearance</h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Choose light or dark display mode.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (theme === 'dark') toggleTheme();
                  }}
                  className={`h-10 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer border ${
                    theme === 'light'
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-fg)] border-transparent'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sun className="w-4 h-4" /> Light
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (theme === 'light') toggleTheme();
                  }}
                  className={`h-10 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer border ${
                    theme === 'dark'
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-fg)] border-transparent'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Moon className="w-4 h-4" /> Dark
                </button>
              </div>
            </Panel>

            {/* Virtual Capital Reset */}
            <Panel padding="md" className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                  Virtual Capital
                </h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Set your paper trading balance or reset your account.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[100000, 500000, 1000000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setResetVal(val);
                      updateBalance(val);
                    }}
                    className={`h-10 rounded-lg text-xs font-semibold font-mono tabular-nums transition cursor-pointer border ${
                      user.virtualBalance === val
                        ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)] border-[var(--brand-primary)]/40'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {formatINRCompact(val, 0)}
                  </button>
                ))}
              </div>

              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => resetAccount(resetVal)}
                className="text-[var(--status-warn)] border-[var(--status-warn)]/30 hover:bg-[var(--status-warn-bg)]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset Account &amp; Positions</span>
              </Button>
            </Panel>

            {/* Upstox Live Market Feed */}
            <Panel padding="md" className="md:col-span-2 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-lg ${
                      upstoxStatus.isRealUpstox
                        ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                        : 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                    }`}
                  >
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2 flex-wrap">
                      <span>Upstox Market Data Feed</span>
                      {upstoxStatus.isRealUpstox && (
                        <span className="bg-[var(--status-bull-bg)] text-[var(--status-bull)] text-xs font-semibold px-2 py-0.5 rounded-md border border-[var(--status-bull)]/20">
                          Analytics Token Active
                        </span>
                      )}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Streaming NSE and BSE market quotes with live status verification.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="text-xs font-mono text-[var(--text-secondary)]">
                    Account:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {upstoxStatus.user?.userId || 'Not Linked'}
                    </strong>
                  </span>
                  <span
                    className={`text-xs font-semibold flex items-center gap-1 ${
                      upstoxStatus.isRealUpstox
                        ? 'text-[var(--status-bull)]'
                        : upstoxStatus.tokenStatus === 'expired'
                        ? 'text-[var(--status-bear)]'
                        : 'text-[var(--status-warn)]'
                    }`}
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    {upstoxStatus.isRealUpstox
                      ? upstoxStatus.wsConnected
                        ? 'Live Feed (WS)'
                        : 'Live Quotes (REST)'
                      : upstoxStatus.tokenStatus === 'expired'
                      ? 'Token Expired'
                      : 'Disconnected'}
                  </span>
                </div>
              </div>

              {!upstoxStatus.isRealUpstox && upstoxStatus.errorReason && (
                <p className="text-xs text-[var(--status-bear)] bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/20 rounded-lg px-3 py-2">
                  {upstoxStatus.errorReason}
                </p>
              )}

              <div className="pt-3 border-t border-[var(--border-subtle)]">
                <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                  Update Upstox API Analytics Token
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative w-full sm:flex-1 min-w-0">
                    <Key className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      placeholder="Paste Upstox Analytics Token (starts with eyJ...)"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)] transition font-mono"
                    />
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={!tokenInput.trim() || isUpdatingToken}
                    onClick={async () => {
                      if (!tokenInput.trim()) return;
                      setIsUpdatingToken(true);
                      setTokenMsg(null);
                      try {
                        const res = await connectUpstoxManually(tokenInput.trim());
                        if (res.success) {
                          setTokenMsg({
                            text: 'Upstox Analytics Token linked and active.',
                            error: false,
                          });
                          setTokenInput('');
                        } else {
                          setTokenMsg({
                            text: res.error || 'Failed to link token.',
                            error: true,
                          });
                        }
                      } catch (e: any) {
                        setTokenMsg({
                          text: e.message || 'Error updating token.',
                          error: true,
                        });
                      } finally {
                        setIsUpdatingToken(false);
                      }
                    }}
                  >
                    {isUpdatingToken ? 'Updating...' : 'Update Token'}
                  </Button>
                </div>
                {tokenMsg && (
                  <p
                    className={`text-xs mt-1.5 font-medium ${
                      tokenMsg.error ? 'text-[var(--status-bear)]' : 'text-[var(--status-bull)]'
                    }`}
                  >
                    {tokenMsg.text}
                  </p>
                )}
              </div>
            </Panel>

            {/* Sign Out */}
            <Panel
              padding="md"
              className="md:col-span-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">Account Session</h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Signed in as {user.email}
                </p>
              </div>
              <Button variant="danger-subtle" size="md" onClick={onLogout}>
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </Button>
            </Panel>
          </div>
        )}
      </div>
    );
  }
);
