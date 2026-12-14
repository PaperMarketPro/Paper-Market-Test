/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useMainApp, useMarketData } from '../store';
import {
  TrendingUp,
  ArrowRight,
  Search,
  Briefcase,
  BrainCircuit,
  BookOpen,
  Shield,
} from 'lucide-react';
import { getWeeklyExpiriesForUnderlier } from '../derivativesUtils';
import { formatINR, formatSignedINR, formatPercent } from '../utils/currency';
import {
  Button,
  Panel,
  SectionHeader,
  SegmentedControl,
  Modal,
  EmptyState,
} from './ui';

interface DashboardProps {
  onNavigate: (tab: string, arg?: any) => void;
}

export const Dashboard: React.FC<DashboardProps> = React.memo(({ onNavigate }) => {
  const { user, positions: basePositions = [], exitPosition } = useMainApp();
  const { livePositions, instruments = [], futures = [], setSelectedAssetBySymbol } = useMarketData();
  const positions = livePositions && livePositions.length > 0 ? livePositions : basePositions;

  const indicesList = React.useMemo(() => {
    return (instruments || []).filter((inst) =>
      ['NIFTY 50', 'BANKNIFTY', 'SENSEX', 'FINNIFTY'].includes(inst.symbol)
    );
  }, [instruments]);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSearchTab, setSelectedSearchTab] = useState<'All' | 'Stocks' | 'Futures' | 'Options'>('All');

  const instrumentsRef = React.useRef(instruments);
  instrumentsRef.current = instruments;
  const futuresRef = React.useRef(futures);
  futuresRef.current = futures;

  const searchableAssets = React.useMemo(() => {
    if (!isSearchOpen) return [];
    const currentInst = instrumentsRef.current || [];
    const currentFut = futuresRef.current || [];
    return [
      ...currentInst.map((inst) => ({
        symbol: inst.symbol,
        name: inst.name,
        ltp: inst.ltp,
        change: inst.change,
        type: 'Stock' as const,
      })),
      ...currentFut.map((fut) => ({
        symbol: fut.symbol,
        name: fut.name,
        ltp: fut.ltp,
        change: fut.change,
        type: 'Future' as const,
      })),
      ...['NIFTY', 'BANKNIFTY', 'RELIANCE', 'TCS', 'INFY', 'SBIN', 'HDFCBANK', 'ICICIBANK', 'TATAMOTORS'].flatMap((underlier) => {
        const underlierInst = currentInst.find((i) => i.symbol === (underlier === 'NIFTY' ? 'NIFTY 50' : underlier));
        const spot = underlierInst ? underlierInst.ltp : underlier === 'BANKNIFTY' ? 52410.5 : 2980.4;
        let strikeStep = 50;
        if (underlier === 'BANKNIFTY' || spot > 3000) strikeStep = 100;
        else if (spot <= 500) strikeStep = 20;

        const atmStrike = Math.round(spot / strikeStep) * strikeStep;
        const strikes = [atmStrike - strikeStep, atmStrike, atmStrike + strikeStep];
        const expiries = getWeeklyExpiriesForUnderlier(underlier === 'NIFTY' ? 'NIFTY 50' : underlier)
          .slice(0, 2)
          .map((exp) => {
            const parts = exp.split('-');
            return parts.length === 3 ? `${parts[0]}-${parts[1]}-${parts[2].substring(2)}` : exp;
          });
        const underlierNameFull =
          underlier === 'NIFTY' ? 'Nifty 50' : underlier === 'BANKNIFTY' ? 'Bank Nifty' : underlier;

        return expiries.flatMap((exp) =>
          strikes.flatMap((strike) => {
            const distance = strike - spot;
            const callIntrinsic = Math.max(0, spot - strike);
            const callTimeValue = spot * 0.006 * Math.exp(-Math.pow(distance / (strikeStep * 2.5), 2));
            const callLtp = Number((callIntrinsic + callTimeValue).toFixed(2));

            const putIntrinsic = Math.max(0, strike - spot);
            const putTimeValue = spot * 0.0055 * Math.exp(-Math.pow(distance / (strikeStep * 2.5), 2));
            const putLtp = Number((putIntrinsic + putTimeValue).toFixed(2));

            const callDelta = Number((1 / (1 + Math.exp(distance / (strikeStep * 1.5)))).toFixed(2));
            const putDelta = Number((callDelta - 1).toFixed(2));

            return [
              {
                symbol: `${underlier} ${exp} ${strike} CE`,
                name: `${underlierNameFull} ${strike} Call (${exp})`,
                ltp: callLtp < 1.0 ? 1.05 : callLtp,
                change: callDelta * 100,
                type: 'Option (CE)' as const,
              },
              {
                symbol: `${underlier} ${exp} ${strike} PE`,
                name: `${underlierNameFull} ${strike} Put (${exp})`,
                ltp: putLtp < 1.0 ? 1.05 : putLtp,
                change: putDelta * 100,
                type: 'Option (PE)' as const,
              },
            ];
          })
        );
      }),
    ];
  }, [isSearchOpen]);

  const finalResults = React.useMemo(() => {
    if (!isSearchOpen) return [];
    const tabFiltered = searchableAssets.filter((asset) => {
      if (selectedSearchTab === 'Stocks') return asset.type === 'Stock';
      if (selectedSearchTab === 'Futures') return asset.type === 'Future';
      if (selectedSearchTab === 'Options') return asset.type.startsWith('Option');
      return true;
    });
    return searchQuery.trim() === ''
      ? tabFiltered.slice(0, 12)
      : tabFiltered.filter(
          (asset) =>
            asset.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
            asset.name.toLowerCase().includes(searchQuery.toLowerCase())
        );
  }, [isSearchOpen, searchableAssets, selectedSearchTab, searchQuery]);

  const openPositions = React.useMemo(() => (positions || []).filter((p) => p.status === 'Open'), [positions]);

  const { winRate, winsCount, totalClosedCount, openPositionsPnl, realizedPnl } = React.useMemo(() => {
    const closedPositions = (positions || []).filter((p) => p.status === 'Closed');
    const wins = closedPositions.filter((p) => (p.realizedPnl || 0) > 0).length;
    const total = closedPositions.length;
    const winRateVal = total > 0 ? Math.round((wins / total) * 100) : 0;
    const closedPnl = closedPositions.reduce((acc, p) => acc + (p.realizedPnl || 0), 0);

    const openPnl = openPositions.reduce((acc, p) => {
      const singlePnl = p.direction === 'Long' ? p.currentPrice - p.entryPrice : p.entryPrice - p.currentPrice;
      return acc + singlePnl * p.quantity;
    }, 0);

    return {
      winRate: winRateVal,
      winsCount: wins,
      totalClosedCount: total,
      openPositionsPnl: openPnl,
      realizedPnl: closedPnl,
    };
  }, [positions, openPositions]);

  if (!user) return null;

  const totalAccountValue = user.virtualBalance + openPositionsPnl;

  return (
    <div className="space-y-6 w-full">
      {/* 1. PORTFOLIO SUMMARY STRIP */}
      <Panel padding="md" className="space-y-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="text-xs font-medium text-[var(--text-secondary)] block">
              Total Account Value
            </span>
            <div className="flex items-baseline gap-3 mt-1 flex-wrap">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] font-mono tabular-nums tracking-tight">
                {formatINR(totalAccountValue)}
              </span>
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  openPositionsPnl >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                }`}
              >
                {formatSignedINR(openPositionsPnl)} live P&amp;L
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setIsSearchOpen(true)}
              className="flex-1 sm:flex-none"
            >
              <Search className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
              <span>Search Instrument</span>
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => onNavigate('trade')}
              className="flex-1 sm:flex-none"
            >
              Place Trade
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <span className="text-xs text-[var(--text-secondary)] block">Cash Available</span>
            <span className="text-sm sm:text-base font-semibold text-[var(--text-primary)] font-mono tabular-nums mt-0.5 block">
              {formatINR(user.virtualBalance)}
            </span>
          </div>
          <div>
            <span className="text-xs text-[var(--text-secondary)] block">Live Trades P&amp;L</span>
            <span
              className={`text-sm sm:text-base font-semibold font-mono tabular-nums mt-0.5 block ${
                openPositionsPnl >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
              }`}
            >
              {formatSignedINR(openPositionsPnl)}
            </span>
          </div>
          <div>
            <span className="text-xs text-[var(--text-secondary)] block">Closed Trades P&amp;L</span>
            <span
              className={`text-sm sm:text-base font-semibold font-mono tabular-nums mt-0.5 block ${
                realizedPnl >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
              }`}
            >
              {formatSignedINR(realizedPnl)}
            </span>
          </div>
          <div>
            <span className="text-xs text-[var(--text-secondary)] block">Win Rate</span>
            <span className="text-sm sm:text-base font-semibold text-[var(--brand-primary)] font-mono tabular-nums mt-0.5 block">
              {winRate}%
            </span>
            <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums block">
              {winsCount}/{totalClosedCount} winning trades
            </span>
          </div>
        </div>
      </Panel>

      {/* 2. MARKET BENCHMARKS */}
      <div className="space-y-3">
        <SectionHeader
          title="Market Benchmarks"
          subtitle="Select any index to inspect live price action or place a trade"
        />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {indicesList.map((idxAsset) => {
            const isPositive = idxAsset.change >= 0;
            return (
              <button
                key={idxAsset.symbol}
                type="button"
                onClick={() => {
                  setSelectedAssetBySymbol(idxAsset.symbol);
                  onNavigate('trade');
                }}
                className="bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] rounded-xl p-4 transition-colors cursor-pointer flex flex-col justify-between gap-2 text-left shadow-[var(--shadow-surface)]"
              >
                <div className="flex justify-between items-center gap-2 w-full">
                  <span className="text-xs font-mono font-semibold text-[var(--text-secondary)] truncate">
                    {idxAsset.symbol}
                  </span>
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                      isPositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                    }`}
                  >
                    {formatPercent(idxAsset.change)}
                  </span>
                </div>
                <span className="text-base sm:text-lg font-mono font-bold text-[var(--text-primary)] tabular-nums">
                  {formatINR(idxAsset.ltp)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. WORKSPACE: ACTIVE POSITIONS & QUICK TOOLS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Open Positions (2 cols) */}
        <Panel padding="md" className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap justify-between items-center border-b border-[var(--border-subtle)] pb-3 gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[var(--brand-primary)]" />
              <span>Active Positions ({openPositions.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('positions')}
              className="text-xs text-[var(--brand-primary)] hover:underline font-semibold cursor-pointer"
            >
              View All Orders &amp; History
            </button>
          </div>

          {openPositions.length === 0 ? (
            <EmptyState
              title="No active positions"
              description="Explore stocks or derivatives to open your first simulated market position."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="primary" size="sm" onClick={() => onNavigate('equity')}>
                    Browse Stocks
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('fno')}>
                    Trade F&amp;O
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {openPositions.map((pos) => {
                const pnlValue =
                  pos.direction === 'Long'
                    ? (pos.currentPrice - pos.entryPrice) * pos.quantity
                    : (pos.entryPrice - pos.currentPrice) * pos.quantity;

                return (
                  <div
                    key={pos.id}
                    className="flex flex-wrap justify-between items-center gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-[var(--text-primary)]">
                          {pos.symbol}
                        </span>
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                            pos.direction === 'Long'
                              ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                              : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
                          }`}
                        >
                          {pos.direction}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--text-secondary)] font-mono tabular-nums block mt-0.5">
                        {pos.quantity} Qty · Avg {formatINR(pos.entryPrice)} · LTP {formatINR(pos.currentPrice)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`text-sm font-semibold font-mono tabular-nums ${
                          pnlValue >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                        }`}
                      >
                        {formatSignedINR(pnlValue)}
                      </span>
                      <Button
                        variant="danger-subtle"
                        size="sm"
                        onClick={() => exitPosition(pos.id)}
                      >
                        Exit
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* Quick Tools (1 col) */}
        <div className="space-y-3">
          <SectionHeader title="Quick Tools" />

          {[
            {
              tab: 'equity',
              title: 'Equity & F&O Markets',
              desc: 'Live watchlists & option chain',
              icon: TrendingUp,
              accentClass: 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]',
            },
            {
              tab: 'ai-coach',
              title: 'AI Trading Coach',
              desc: 'Setup analysis & trading discipline',
              icon: BrainCircuit,
              accentClass: 'bg-[var(--bg-elevated)] text-[var(--text-primary)]',
            },
            {
              tab: 'risk-management',
              title: 'Position Size Calculator',
              desc: 'Calculate safe trade quantities',
              icon: Shield,
              accentClass: 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]',
            },
            {
              tab: 'academy',
              title: 'Trading Academy',
              desc: 'Interactive courses & practice labs',
              icon: BookOpen,
              accentClass: 'bg-[var(--status-warn-bg)] text-[var(--status-warn)]',
            },
          ].map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.tab}
                type="button"
                onClick={() => onNavigate(tool.tab)}
                className="w-full bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] rounded-xl p-4 text-left flex items-center justify-between transition-colors shadow-[var(--shadow-surface)] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2.5 rounded-lg shrink-0 ${tool.accentClass}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[13px] font-semibold text-[var(--text-primary)] block truncate">
                      {tool.title}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)] block truncate">
                      {tool.desc}
                    </span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 ml-2" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Universal Search Modal */}
      <Modal
        isOpen={isSearchOpen}
        onClose={() => {
          setIsSearchOpen(false);
          setSearchQuery('');
        }}
        title="Search Instruments"
        subtitle="Stocks, index futures, and option contracts"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search stocks, futures, or options (e.g. RELIANCE, NIFTY CE)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg pl-10 pr-4 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
              autoFocus
            />
          </div>

          <SegmentedControl
            value={selectedSearchTab}
            onChange={setSelectedSearchTab}
            fullWidth
            items={[
              { key: 'All', label: 'All' },
              { key: 'Stocks', label: 'Stocks' },
              { key: 'Futures', label: 'Futures' },
              { key: 'Options', label: 'Options' },
            ]}
          />

          <div className="max-h-[48vh] overflow-y-auto divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl">
            {finalResults.length > 0 ? (
              <>
                {finalResults.slice(0, 60).map((asset) => {
                  const isChangePositive = asset.change >= 0;
                  return (
                    <div
                      key={asset.symbol}
                      className="p-3.5 flex justify-between items-center gap-3 hover:bg-[var(--bg-elevated)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-xs sm:text-[13px] text-[var(--text-primary)] truncate">
                            {asset.symbol}
                          </span>
                          <span className="text-xs text-[var(--brand-primary)] font-mono shrink-0">
                            {asset.type}
                          </span>
                        </div>
                        <span className="text-xs text-[var(--text-secondary)] block truncate">
                          {asset.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className="block text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] font-mono tabular-nums">
                            {formatINR(asset.ltp)}
                          </span>
                          <span
                            className={`text-xs font-mono tabular-nums ${
                              isChangePositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                            }`}
                          >
                            {formatPercent(asset.change)}
                          </span>
                        </div>

                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setSelectedAssetBySymbol(asset.symbol);
                            setIsSearchOpen(false);
                            onNavigate('trade');
                          }}
                        >
                          Trade
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {finalResults.length > 60 && (
                  <div className="px-3.5 py-2.5 text-center text-xs text-[var(--text-muted)]">
                    Showing top 60 of {finalResults.length} matches — refine your search to narrow results.
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-10 text-[var(--text-secondary)] text-xs">
                No matching instruments found.
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
});
