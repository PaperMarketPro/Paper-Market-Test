/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, Suspense, lazy } from 'react';
import { useMainApp, useMarketData } from '../store';
import { Instrument, OptionChainItem } from '../types';
import { Search, Plus, Trash2, X, Percent, Activity, ShieldCheck } from 'lucide-react';
import { getWeeklyExpiriesForUnderlier } from '../derivativesUtils';
import { SebiRiskModal } from './SebiRiskModal';
import { formatINR, formatNumberIN, formatVolumeIN, formatPercent } from '../utils/currency';
import {
  Button,
  Panel,
  SegmentedControl,
  UnderlineTabs,
  Modal,
  EmptyState,
} from './ui';

const LazyStockChart = lazy(() =>
  import('./StockChart').then((m) => ({ default: m.StockChart }))
);
const LazyFuturesMiniChart = lazy(() =>
  import('./FuturesMiniChart').then((m) => ({ default: m.FuturesMiniChart }))
);

const ChartSkeleton: React.FC<{ heightClass?: string }> = ({ heightClass = 'h-32' }) => (
  <div
    className={`${heightClass} w-full rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-pulse flex items-center justify-center text-xs text-[var(--text-muted)]`}
  >
    Loading chart...
  </div>
);

const PRIORITY_UNDERLIERS = new Set([
  'NIFTY 50',
  'BANKNIFTY',
  'FINNIFTY',
  'SENSEX',
  'MIDCPNIFTY',
  'RELIANCE',
  'TCS',
  'INFY',
  'HDFCBANK',
  'ICICIBANK',
  'SBIN',
  'TATAMOTORS',
  'LT',
  'AXISBANK',
  'KOTAKBANK',
  'BHARTIARTL',
  'ITC',
  'BAJFINANCE',
  'MARUTI',
  'SUNPHARMA',
  'HINDUNILVR',
  'WIPRO',
]);

const UNDERLIER_DISPLAY_NAMES: Record<string, string> = {
  'NIFTY 50': 'Nifty 50',
  BANKNIFTY: 'Bank Nifty',
  FINNIFTY: 'Fin Nifty',
  SENSEX: 'Sensex',
  MIDCPNIFTY: 'Midcap Nifty',
};

const getFutureLotSize = (symbol: string): number => {
  if (symbol.includes('NIFTY')) {
    return symbol.includes('BANKNIFTY') ? 15 : 25;
  }
  if (symbol.includes('RELIANCE')) return 250;
  if (symbol.includes('TCS')) return 175;
  if (symbol.includes('INFY')) return 400;
  return 1500;
};

const buildSparklinePath = (pts?: number[]): string => {
  if (!pts || pts.length === 0) return '';
  let minV = pts[0];
  let maxV = pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i] < minV) minV = pts[i];
    if (pts[i] > maxV) maxV = pts[i];
  }
  const range = maxV - minV || 1;
  const n = pts.length - 1 || 1;
  let d = '';
  for (let idx = 0; idx < pts.length; idx++) {
    const x = (idx / n) * 80;
    const y = 30 - ((pts[idx] - minV) / range) * 28;
    d += `${idx === 0 ? 'M' : ' L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
};

const getDynamicOptionChain = (indexSymbol: string, spot: number): OptionChainItem[] => {
  let strikeStep = 50;
  if (indexSymbol === 'BANKNIFTY' || indexSymbol === 'SENSEX' || indexSymbol === 'FINNIFTY') {
    strikeStep = 100;
  } else if (indexSymbol === 'MIDCPNIFTY') {
    strikeStep = 50;
  } else if (spot > 3000) {
    strikeStep = 100;
  } else if (spot > 1000) {
    strikeStep = 50;
  } else if (spot > 500) {
    strikeStep = 20;
  } else if (spot > 100) {
    strikeStep = 10;
  } else {
    strikeStep = 5;
  }

  const atmStrike = Math.round(spot / strikeStep) * strikeStep;
  const strikes = [
    atmStrike - strikeStep * 5,
    atmStrike - strikeStep * 4,
    atmStrike - strikeStep * 3,
    atmStrike - strikeStep * 2,
    atmStrike - strikeStep * 1,
    atmStrike,
    atmStrike + strikeStep * 1,
    atmStrike + strikeStep * 2,
    atmStrike + strikeStep * 3,
    atmStrike + strikeStep * 4,
    atmStrike + strikeStep * 5,
  ];

  return strikes.map((strike, idx) => {
    const distance = strike - spot;

    const callIntrinsic = Math.max(0, spot - strike);
    const callTimeValue = spot * 0.006 * Math.exp(-Math.pow(distance / (strikeStep * 2.5), 2));
    const callLtp = Number((callIntrinsic + callTimeValue).toFixed(2));

    const putIntrinsic = Math.max(0, strike - spot);
    const putTimeValue = spot * 0.0055 * Math.exp(-Math.pow(distance / (strikeStep * 2.5), 2));
    const putLtp = Number((putIntrinsic + putTimeValue).toFixed(2));

    const callDelta = Number((1 / (1 + Math.exp(distance / (strikeStep * 1.5)))).toFixed(2));
    const putDelta = Number((callDelta - 1).toFixed(2));

    const baseOi = 50000;
    const baseVol = 1000000;
    const factor = Math.exp(-Math.pow(distance / (strikeStep * 2), 2));

    return {
      strike,
      calls: {
        ltp: callLtp < 1.0 ? 1.05 : callLtp,
        oi: Math.round(baseOi * factor * (1 + (idx % 3) * 0.2)),
        volume: Math.round(baseVol * factor * (1 + (idx % 5) * 0.15)),
        iv: Number((12.0 + Math.abs(distance) / 200).toFixed(1)),
        delta: callDelta,
        theta: Number((-8.0 - (idx % 3) * 0.5).toFixed(1)),
      },
      puts: {
        ltp: putLtp < 1.0 ? 1.05 : putLtp,
        oi: Math.round(baseOi * 1.2 * factor * (1 + (idx % 4) * 0.1)),
        volume: Math.round(baseVol * 1.1 * factor * (1 + (idx % 7) * 0.1)),
        iv: Number((12.5 + Math.abs(distance) / 200).toFixed(1)),
        delta: putDelta,
        theta: Number((-6.0 - (idx % 3) * 0.5).toFixed(1)),
      },
    };
  });
};

interface EquityRowProps {
  inst: Instrument;
  isMyItem: boolean;
  showWatchlistBadge: boolean;
  isExpanded: boolean;
  onTap: (inst: Instrument) => void;
  onQuickTrade: (symbol: string) => void;
  onAddWatchlist: (symbol: string) => void;
  onRemoveWatchlist: (symbol: string, e: React.MouseEvent) => void;
}

const EquityRowCard: React.FC<EquityRowProps> = React.memo(
  ({
    inst,
    isMyItem,
    showWatchlistBadge,
    isExpanded,
    onTap,
    onQuickTrade,
    onAddWatchlist,
    onRemoveWatchlist,
  }) => {
    const isChangePositive = inst.change >= 0;
    const sparkPath = React.useMemo(() => buildSparklinePath(inst.sparkline), [inst.sparkline]);

    return (
      <Panel padding="none" className="overflow-hidden">
        <div
          onClick={() => onTap(inst)}
          className="p-4 flex justify-between items-center gap-4 cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-sm text-[var(--text-primary)]">
                {inst.symbol}
              </span>
              {showWatchlistBadge && isMyItem && (
                <span className="bg-[var(--brand-subtle)] text-xs text-[var(--brand-primary)] font-medium px-2 py-0.5 rounded-md">
                  Watchlist
                </span>
              )}
            </div>
            <span className="text-xs text-[var(--text-secondary)] block truncate max-w-[160px] sm:max-w-xs">
              {inst.name}
            </span>
          </div>

          <div className="w-24 h-8 hidden sm:block shrink-0">
            <svg className="w-full h-full" viewBox="0 0 80 32">
              <path
                d={sparkPath}
                fill="none"
                stroke={isChangePositive ? 'var(--status-bull)' : 'var(--status-bear)'}
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="text-right space-y-0.5 shrink-0">
            <span className="block text-sm font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {formatINR(inst.ltp)}
            </span>
            <span
              className={`text-xs font-mono font-semibold block tabular-nums ${
                isChangePositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
              }`}
            >
              {formatPercent(inst.change)}
            </span>
          </div>
        </div>

        {isExpanded && (
          <div className="bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] p-4 space-y-4">
            <Suspense fallback={<ChartSkeleton heightClass="h-[220px]" />}>
              <LazyStockChart asset={inst} height={220} showControls={true} />
            </Suspense>

            <div className="grid grid-cols-3 gap-3 text-center text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-3">
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">High</span>
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatINR(inst.high)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Low</span>
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatINR(inst.low)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Volume</span>
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatVolumeIN(inst.volume)}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onQuickTrade(inst.symbol)}
                className="flex-1"
              >
                Execute Trade
              </Button>

              {isMyItem ? (
                <Button
                  variant="danger-subtle"
                  size="sm"
                  onClick={(e) => onRemoveWatchlist(inst.symbol, e)}
                  title="Remove from Watchlist"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onAddWatchlist(inst.symbol)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Watch</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </Panel>
    );
  }
);

interface FuturesRowProps {
  inst: Instrument;
  isExpanded: boolean;
  onTap: (inst: Instrument) => void;
  onQuickTrade: (symbol: string) => void;
}

const FuturesRowCard: React.FC<FuturesRowProps> = React.memo(
  ({ inst, isExpanded, onTap, onQuickTrade }) => {
    const isChangePositive = inst.change >= 0;
    const lotSize = getFutureLotSize(inst.symbol);
    const sparkPath = React.useMemo(() => buildSparklinePath(inst.sparkline), [inst.sparkline]);

    return (
      <Panel padding="none" className="overflow-hidden">
        <div
          onClick={() => onTap(inst)}
          className="p-4 flex justify-between items-center gap-4 cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-sm text-[var(--text-primary)]">
                {inst.symbol}
              </span>
              <span className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] px-2 py-0.5 rounded-md font-mono">
                Lot: {lotSize}
              </span>
            </div>
            <span className="text-xs text-[var(--text-secondary)] block truncate">
              {inst.name}
            </span>
          </div>

          <div className="w-24 h-8 hidden sm:block shrink-0">
            <svg className="w-full h-full" viewBox="0 0 80 32">
              <path
                d={sparkPath}
                fill="none"
                stroke={isChangePositive ? 'var(--status-bull)' : 'var(--status-bear)'}
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="text-right space-y-0.5 shrink-0">
            <span className="block text-sm font-bold text-[var(--text-primary)] font-mono tabular-nums">
              {formatINR(inst.ltp)}
            </span>
            <span
              className={`text-xs font-mono font-semibold block tabular-nums ${
                isChangePositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
              }`}
            >
              {formatPercent(inst.change)}
            </span>
          </div>
        </div>

        {isExpanded && (
          <div className="bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] p-4 space-y-4">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                <span>Intraday Price Trend</span>
              </span>
              <Suspense fallback={<ChartSkeleton heightClass="h-32" />}>
                <LazyFuturesMiniChart
                  symbol={inst.symbol}
                  sparkline={inst.sparkline}
                  isChangePositive={isChangePositive}
                />
              </Suspense>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-3">
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">High</span>
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatINR(inst.high)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Low</span>
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatINR(inst.low)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Volume</span>
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatVolumeIN(inst.volume)}
                </span>
              </div>
            </div>

            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={() => onQuickTrade(inst.symbol)}
            >
              Execute Futures Trade
            </Button>
          </div>
        )}
      </Panel>
    );
  }
);

interface OptionChainRowProps {
  item: OptionChainItem;
  spotPrice: number;
  showGreeks: boolean;
  hideCe: boolean;
  hidePe: boolean;
  underlierName: string;
  expiryFormatted: string;
  onQuickTrade: (symbol: string) => void;
}

const OptionChainRow: React.FC<OptionChainRowProps> = React.memo(
  ({
    item,
    spotPrice,
    showGreeks,
    hideCe,
    hidePe,
    underlierName,
    expiryFormatted,
    onQuickTrade,
  }) => {
    const isCallItm = item.strike < spotPrice;
    const isPutItm = item.strike > spotPrice;

    return (
      <div className="grid grid-cols-7 text-center items-center py-2 text-xs font-mono tabular-nums hover:bg-[var(--bg-elevated)] transition-colors">
        <div className={`py-1.5 ${isCallItm ? 'bg-[var(--status-bull-bg)]' : ''} ${hideCe ? 'opacity-25' : ''}`}>
          <span className="text-[var(--text-secondary)]">
            {showGreeks ? item.calls.delta.toFixed(2) : formatVolumeIN(item.calls.oi)}
          </span>
        </div>
        <div className={`py-1.5 ${isCallItm ? 'bg-[var(--status-bull-bg)]' : ''} ${hideCe ? 'opacity-25' : ''}`}>
          <span className="text-[var(--text-secondary)]">
            {showGreeks ? item.calls.theta.toFixed(1) : formatVolumeIN(item.calls.volume)}
          </span>
        </div>
        <button
          type="button"
          disabled={hideCe}
          onClick={() =>
            !hideCe && onQuickTrade(`${underlierName} ${expiryFormatted} ${item.strike} CE`)
          }
          className={`py-1.5 font-semibold text-[var(--status-bull)] cursor-pointer hover:underline ${
            isCallItm ? 'bg-[var(--status-bull-bg)]' : ''
          } ${hideCe ? 'opacity-25 pointer-events-none' : ''}`}
        >
          {formatINR(item.calls.ltp, { decimals: 1 })}
        </button>

        <div className="bg-[var(--bg-elevated)] text-[var(--text-primary)] border-x border-[var(--border-subtle)] font-bold py-1.5 text-center">
          {formatNumberIN(item.strike)}
        </div>

        <button
          type="button"
          disabled={hidePe}
          onClick={() =>
            !hidePe && onQuickTrade(`${underlierName} ${expiryFormatted} ${item.strike} PE`)
          }
          className={`py-1.5 font-semibold text-[var(--status-bear)] cursor-pointer hover:underline ${
            isPutItm ? 'bg-[var(--status-bear-bg)]' : ''
          } ${hidePe ? 'opacity-25 pointer-events-none' : ''}`}
        >
          {formatINR(item.puts.ltp, { decimals: 1 })}
        </button>
        <div className={`py-1.5 ${isPutItm ? 'bg-[var(--status-bear-bg)]' : ''} ${hidePe ? 'opacity-25' : ''}`}>
          <span className="text-[var(--text-secondary)]">
            {showGreeks ? item.puts.theta.toFixed(1) : formatVolumeIN(item.puts.volume)}
          </span>
        </div>
        <div className={`py-1.5 ${isPutItm ? 'bg-[var(--status-bear-bg)]' : ''} ${hidePe ? 'opacity-25' : ''}`}>
          <span className="text-[var(--text-secondary)]">
            {showGreeks ? item.puts.delta.toFixed(2) : formatVolumeIN(item.puts.oi)}
          </span>
        </div>
      </div>
    );
  }
);

interface MarketsProps {
  onNavigate: (tab: string, arg?: any) => void;
  mode?: 'equity' | 'fno';
}

export const Markets: React.FC<MarketsProps> = React.memo(({ onNavigate, mode }) => {
  const { sebiFnoAccepted, confirmSebiRiskDisclosure } = useMainApp();
  const { instruments, futures, setSelectedAssetBySymbol } = useMarketData();
  const [activeTab, setActiveTab] = useState<'watchlist' | 'options'>(
    mode === 'fno' ? 'options' : 'watchlist'
  );
  const [fnoSection, setFnoSection] = useState<'futures' | 'options'>('futures');
  const [selectedList, setSelectedList] = useState<'All' | 'My Watchlist'>('All');

  const [myWatchlist, setMyWatchlist] = useState<string[]>(() => {
    const saved = localStorage.getItem('upstox_custom_watchlist');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback to default
      }
    }
    return ['RELIANCE', 'TCS', 'HDFCBANK'];
  });

  React.useEffect(() => {
    localStorage.setItem('upstox_custom_watchlist', JSON.stringify(myWatchlist));
  }, [myWatchlist]);

  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showSebiModal, setShowSebiModal] = useState(false);

  const [equitySearchQuery, setEquitySearchQuery] = useState('');
  const [fnoFuturesSearchQuery, setFnoFuturesSearchQuery] = useState('');
  const [fnoOptionsSearchQuery, setFnoOptionsSearchQuery] = useState('');

  const [selectedOptionIndex, setSelectedOptionIndex] = useState('NIFTY 50');
  const [expandedSymbol, setExpandedSymbol] = useState<string | null>(null);

  const formatExpiryForSymbol = (expiryStr: string) => {
    const parts = expiryStr.split('-');
    if (parts.length === 3) {
      return `${parts[0]}-${parts[1]}-${parts[2].substring(2)}`;
    }
    return expiryStr;
  };

  const expiries = React.useMemo(() => {
    return getWeeklyExpiriesForUnderlier(selectedOptionIndex);
  }, [selectedOptionIndex]);

  const [selectedExpiry, setSelectedExpiry] = useState(expiries[0] || '16-JUL-2026');

  const expiryKey = expiries.join(',');
  React.useEffect(() => {
    if (expiries.length > 0 && !expiries.includes(selectedExpiry)) {
      setSelectedExpiry(expiries[0]);
    }
  }, [expiryKey, selectedExpiry, expiries]);

  const [showGreeks, setShowGreeks] = useState(false);
  const [optionChainApproved, setOptionChainApproved] = useState(true);

  React.useEffect(() => {
    if (mode === 'fno') {
      setActiveTab('options');
    } else if (mode === 'equity') {
      setActiveTab('watchlist');
    }
  }, [mode]);

  const indicesList = React.useMemo(
    () => ['NIFTY 50', 'BANKNIFTY', 'FINNIFTY', 'SENSEX', 'MIDCPNIFTY'],
    []
  );

  const selectedIndexInstrument = React.useMemo(() => {
    if (activeTab !== 'options' || fnoSection !== 'options') return undefined;
    return instruments.find((i) => i.symbol === selectedOptionIndex) || instruments[0];
  }, [instruments, selectedOptionIndex, activeTab, fnoSection]);

  const spotPrice = selectedIndexInstrument ? selectedIndexInstrument.ltp : 25920.0;

  const currentOptionChain = React.useMemo(() => {
    if (activeTab !== 'options' || fnoSection !== 'options') return [];
    const roundedSpot = Math.round(spotPrice / 5) * 5;
    return getDynamicOptionChain(selectedOptionIndex, roundedSpot);
  }, [selectedOptionIndex, spotPrice, activeTab, fnoSection]);

  const filteredOptionsUnderliers = React.useMemo(() => {
    if (activeTab !== 'options' || fnoSection !== 'options') return [];
    const q = fnoOptionsSearchQuery.trim().toLowerCase();
    if (!q) {
      const priority = instruments.filter(
        (inst) => PRIORITY_UNDERLIERS.has(inst.symbol) || inst.symbol === selectedOptionIndex
      );
      return priority.slice(0, 30);
    }
    const matches = instruments.filter(
      (inst) =>
        inst.symbol.toLowerCase().includes(q) || inst.name.toLowerCase().includes(q)
    );
    if (
      selectedOptionIndex &&
      !matches.some((m) => m.symbol === selectedOptionIndex)
    ) {
      const sel = instruments.find((i) => i.symbol === selectedOptionIndex);
      if (sel) return [sel, ...matches.slice(0, 29)];
    }
    return matches.slice(0, 30);
  }, [instruments, fnoOptionsSearchQuery, selectedOptionIndex, activeTab, fnoSection]);

  const filteredOptionChain = React.useMemo(() => {
    if (activeTab !== 'options' || fnoSection !== 'options') return [];
    return currentOptionChain.filter((item) => {
      if (!fnoOptionsSearchQuery) return true;
      const q = fnoOptionsSearchQuery.trim().toLowerCase();
      const numbers = q.match(/\d+/);
      if (numbers) {
        return item.strike.toString().includes(numbers[0]);
      }
      if (
        q.includes('ce') ||
        q.includes('pe') ||
        q.includes('call') ||
        q.includes('put')
      ) {
        return true;
      }
      return (
        item.strike.toString().includes(q) ||
        selectedOptionIndex.toLowerCase().includes(q)
      );
    });
  }, [currentOptionChain, fnoOptionsSearchQuery, selectedOptionIndex, activeTab, fnoSection]);

  const filteredInstruments = React.useMemo(() => {
    if (activeTab !== 'watchlist') return [];
    const q = equitySearchQuery.toLowerCase();
    return instruments.filter((inst) => {
      if (mode === 'equity' && indicesList.includes(inst.symbol)) {
        if (selectedList === 'My Watchlist' && myWatchlist.includes(inst.symbol)) {
          // keep user-added index
        } else {
          return false;
        }
      }
      const matchesWatchlist =
        selectedList === 'My Watchlist' ? myWatchlist.includes(inst.symbol) : true;
      const matchesSearch =
        !q ||
        inst.symbol.toLowerCase().includes(q) ||
        inst.name.toLowerCase().includes(q);
      return matchesWatchlist && matchesSearch;
    });
  }, [instruments, mode, selectedList, myWatchlist, equitySearchQuery, indicesList, activeTab]);

  const [visibleCount, setVisibleCount] = useState(25);
  React.useEffect(() => {
    setVisibleCount(25);
  }, [equitySearchQuery, selectedList]);

  const [futuresVisibleCount, setFuturesVisibleCount] = useState(30);
  React.useEffect(() => {
    setFuturesVisibleCount(30);
  }, [fnoFuturesSearchQuery, fnoSection]);

  const searchResults = React.useMemo(() => {
    if (!showSearchModal) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return instruments.slice(0, 60);
    return instruments
      .filter(
        (inst) =>
          inst.symbol.toLowerCase().includes(q) ||
          inst.name.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [instruments, searchQuery, showSearchModal]);

  const addToWatchlist = React.useCallback((symbol: string) => {
    setMyWatchlist((prev) => (prev.includes(symbol) ? prev : [...prev, symbol]));
    setShowSearchModal(false);
    setSearchQuery('');
  }, []);

  const removeFromWatchlist = React.useCallback((symbol: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setMyWatchlist((prev) => prev.filter((s) => s !== symbol));
  }, []);

  const handleAssetTap = React.useCallback((inst: Instrument) => {
    setExpandedSymbol((prev) => (prev === inst.symbol ? null : inst.symbol));
  }, []);

  const handleQuickTrade = React.useCallback(
    (symbol: string) => {
      setSelectedAssetBySymbol(symbol);
      onNavigate('trade');
    },
    [setSelectedAssetBySymbol, onNavigate]
  );

  const filteredFutures = React.useMemo(() => {
    if (activeTab !== 'options' || fnoSection !== 'futures') return [];
    const q = fnoFuturesSearchQuery.trim().toLowerCase();
    if (!q) return futures;
    return futures.filter(
      (inst) =>
        inst.symbol.toLowerCase().includes(q) ||
        inst.name.toLowerCase().includes(q)
    );
  }, [futures, fnoFuturesSearchQuery, activeTab, fnoSection]);

  const myWatchlistSet = React.useMemo(() => new Set(myWatchlist), [myWatchlist]);
  const visibleEquities = React.useMemo(
    () => filteredInstruments.slice(0, visibleCount),
    [filteredInstruments, visibleCount]
  );
  const visibleFutures = React.useMemo(
    () => filteredFutures.slice(0, futuresVisibleCount),
    [filteredFutures, futuresVisibleCount]
  );

  const optionFilterState = React.useMemo(() => {
    const q = fnoOptionsSearchQuery.toLowerCase();
    const hasCe = q.includes('ce') || q.includes('call');
    const hasPe = q.includes('pe') || q.includes('put');
    return {
      hideCe: hasPe && !hasCe,
      hidePe: hasCe && !hasPe,
      underlierName: selectedOptionIndex.split(' ')[0],
      expiryFormatted: formatExpiryForSymbol(selectedExpiry),
    };
  }, [fnoOptionsSearchQuery, selectedOptionIndex, selectedExpiry]);

  return (
    <div className="space-y-6 pb-20 w-full">
      {/* Header Tabs or Segment Header */}
      {!mode ? (
        <UnderlineTabs
          value={activeTab}
          onChange={(tab) => {
            if (tab === 'options' && !sebiFnoAccepted) {
              setShowSebiModal(true);
            } else {
              setActiveTab(tab);
            }
          }}
          items={[
            { key: 'watchlist', label: 'Watchlists' },
            { key: 'options', label: 'Futures & Options' },
          ]}
        />
      ) : (
        <Panel padding="sm" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-[var(--brand-primary)] block">
              {mode === 'equity' ? 'Equity Segment' : 'F&O Derivatives Segment'}
            </span>
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              {mode === 'equity' ? 'Stock Watchlist' : 'Futures & Option Chain'}
            </h2>
          </div>
          {(mode === 'fno' || activeTab === 'options') && (
            <button
              type="button"
              onClick={() => setShowSebiModal(true)}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--status-warn-bg)] border border-[var(--border-subtle)] text-[var(--status-warn)] hover:opacity-90 transition cursor-pointer self-start sm:self-auto"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>SEBI Risk Disclosure</span>
            </button>
          )}
        </Panel>
      )}

      {activeTab === 'watchlist' && (
        <div className="space-y-4">
          {/* Sub Navigation */}
          <div className="flex flex-wrap justify-between items-center gap-3">
            <SegmentedControl
              value={selectedList}
              onChange={setSelectedList}
              items={[
                { key: 'All', label: 'All Stocks' },
                { key: 'My Watchlist', label: 'My Watchlist' },
              ]}
            />

            <Button variant="secondary" size="sm" onClick={() => setShowSearchModal(true)}>
              <Plus className="w-4 h-4 text-[var(--brand-primary)]" />
              <span>Add Stock</span>
            </Button>
          </div>

          {/* Equity Search Bar */}
          <div className="relative">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Filter equity stocks (e.g. RELIANCE, TCS, INFY)..."
              value={equitySearchQuery ?? ''}
              onChange={(e) => setEquitySearchQuery(e.target.value)}
              className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--brand-primary)] rounded-lg pl-10 pr-16 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none transition-colors"
            />
            {equitySearchQuery && (
              <button
                type="button"
                onClick={() => setEquitySearchQuery('')}
                className="absolute inset-y-0 right-3.5 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Instruments List */}
          <div className="space-y-2">
            {visibleEquities.map((inst) => (
              <EquityRowCard
                key={inst.symbol}
                inst={inst}
                isMyItem={myWatchlistSet.has(inst.symbol)}
                showWatchlistBadge={selectedList === 'All'}
                isExpanded={expandedSymbol === inst.symbol}
                onTap={handleAssetTap}
                onQuickTrade={handleQuickTrade}
                onAddWatchlist={addToWatchlist}
                onRemoveWatchlist={removeFromWatchlist}
              />
            ))}

            {filteredInstruments.length > visibleCount && (
              <div className="flex justify-center pt-2 pb-4">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setVisibleCount((prev) => prev + 25)}
                >
                  <Activity className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  <span>
                    Load More Stocks ({filteredInstruments.length - visibleCount} remaining)
                  </span>
                </Button>
              </div>
            )}

            {filteredInstruments.length === 0 && (
              <EmptyState
                title="No equity stocks match your search"
                description="Try searching for a different ticker symbol or company name."
              />
            )}
          </div>
        </div>
      )}

      {activeTab === 'options' && (
        <div className="space-y-4">
          <SegmentedControl
            value={fnoSection}
            onChange={setFnoSection}
            fullWidth
            items={[
              { key: 'futures', label: 'Futures' },
              { key: 'options', label: 'Option Chain' },
            ]}
          />

          {fnoSection === 'futures' ? (
            <div className="relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Filter futures contracts (e.g. NIFTY, BANKNIFTY, RELIANCE, FUT)..."
                value={fnoFuturesSearchQuery ?? ''}
                onChange={(e) => setFnoFuturesSearchQuery(e.target.value)}
                className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--brand-primary)] rounded-lg pl-10 pr-16 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none transition-colors"
              />
              {fnoFuturesSearchQuery && (
                <button
                  type="button"
                  onClick={() => setFnoFuturesSearchQuery('')}
                  className="absolute inset-y-0 right-3.5 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          ) : optionChainApproved ? (
            <div className="relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search options (e.g. NIFTY 24300, TCS CE, PE, strike price)..."
                value={fnoOptionsSearchQuery ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setFnoOptionsSearchQuery(val);

                  const lowerVal = val.toLowerCase();
                  const allUnderliers = [
                    { key: 'NIFTY 50', terms: ['nifty 50', 'nifty', 'nifty50', 'nf'] },
                    { key: 'BANKNIFTY', terms: ['banknifty', 'bank nifty', 'bank', 'bnf'] },
                    { key: 'FINNIFTY', terms: ['finnifty', 'fin nifty', 'fin'] },
                    { key: 'SENSEX', terms: ['sensex', 'sen', 'sx'] },
                    { key: 'MIDCPNIFTY', terms: ['midcpnifty', 'midcap', 'mid'] },
                    { key: 'RELIANCE', terms: ['reliance', 'rel'] },
                    { key: 'TCS', terms: ['tcs'] },
                    { key: 'INFY', terms: ['infy', 'infosys'] },
                    { key: 'HDFCBANK', terms: ['hdfcbank', 'hdfc'] },
                    { key: 'ICICIBANK', terms: ['icici'] },
                    { key: 'SBIN', terms: ['sbin', 'sbi'] },
                    { key: 'TATAMOTORS', terms: ['tatamotors', 'tata'] },
                  ];

                  const matched = allUnderliers.find((u) =>
                    u.terms.some((term) => lowerVal.includes(term))
                  );
                  if (matched && matched.key !== selectedOptionIndex) {
                    setSelectedOptionIndex(matched.key);
                  }
                }}
                className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--brand-primary)] rounded-lg pl-10 pr-16 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none transition-colors"
              />
              {fnoOptionsSearchQuery && (
                <button
                  type="button"
                  onClick={() => setFnoOptionsSearchQuery('')}
                  className="absolute inset-y-0 right-3.5 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          ) : null}

          {fnoSection === 'futures' ? (
            <div className="space-y-4">
              <div className="text-xs text-[var(--text-secondary)] bg-[var(--brand-subtle)] border border-[var(--border-subtle)] px-4 py-3 rounded-lg leading-relaxed">
                <strong>Futures contracts</strong> allow you to trade indices or stock baskets with leverage using standardized lot sizes. Margin requirements are calculated dynamically at order entry.
              </div>

              <div className="space-y-2">
                {visibleFutures.map((inst) => (
                  <FuturesRowCard
                    key={inst.symbol}
                    inst={inst}
                    isExpanded={expandedSymbol === inst.symbol}
                    onTap={handleAssetTap}
                    onQuickTrade={handleQuickTrade}
                  />
                ))}

                {filteredFutures.length > futuresVisibleCount && (
                  <div className="flex justify-center pt-2 pb-4">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setFuturesVisibleCount((prev) => prev + 30)}
                    >
                      <Activity className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                      <span>
                        Load More Contracts ({filteredFutures.length - futuresVisibleCount} remaining)
                      </span>
                    </Button>
                  </div>
                )}

                {filteredFutures.length === 0 && (
                  <EmptyState
                    title="No futures contracts match your search"
                    description="Try searching for a different contract symbol such as NIFTY or TCS."
                  />
                )}
              </div>
            </div>
          ) : !optionChainApproved ? (
            <Panel padding="lg" className="space-y-6">
              <div className="space-y-1">
                <span className="text-xs font-medium text-[var(--brand-primary)] block">
                  Options Chain Setup
                </span>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Configure Underlier, Expiry &amp; Greeks
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Choose an index or equity underlier, select weekly expiry, and optionally enable Delta and Theta sensitivities.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Select Underlier
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { symbol: 'NIFTY 50', name: 'Nifty 50' },
                    { symbol: 'BANKNIFTY', name: 'Bank Nifty' },
                    { symbol: 'FINNIFTY', name: 'Fin Nifty' },
                    { symbol: 'SENSEX', name: 'Sensex' },
                    { symbol: 'MIDCPNIFTY', name: 'Midcap Nifty' },
                    { symbol: 'RELIANCE', name: 'Reliance' },
                    { symbol: 'TCS', name: 'TCS' },
                    { symbol: 'INFY', name: 'Infosys' },
                    { symbol: 'HDFCBANK', name: 'HDFC Bank' },
                    { symbol: 'SBIN', name: 'SBI' },
                    { symbol: 'TATAMOTORS', name: 'Tata Motors' },
                  ].map((idxObj) => {
                    const active = selectedOptionIndex === idxObj.symbol;
                    const ltp = instruments.find((i) => i.symbol === idxObj.symbol)?.ltp || 25920.0;
                    return (
                      <button
                        key={idxObj.symbol}
                        type="button"
                        onClick={() => setSelectedOptionIndex(idxObj.symbol)}
                        className={`px-3 py-2.5 rounded-lg text-xs font-semibold text-left transition-colors border cursor-pointer ${
                          active
                            ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-[var(--brand-fg)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span className="block font-semibold">{idxObj.name}</span>
                        <span
                          className={`block text-xs font-mono tabular-nums mt-0.5 ${
                            active ? 'opacity-90' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {formatINR(ltp)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Select Weekly Expiry
                </label>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {expiries.map((exp) => (
                    <button
                      key={exp}
                      type="button"
                      onClick={() => setSelectedExpiry(exp)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                        selectedExpiry === exp
                          ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-[var(--brand-fg)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {exp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-4 rounded-xl flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Calculate Option Greeks
                  </span>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Display real-time Delta and Theta columns inside the option chain grid
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGreeks(!showGreeks)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                    showGreeks ? 'bg-[var(--brand-primary)]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      showGreeks ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => setOptionChainApproved(true)}
              >
                Load Option Chain &amp; Greeks
              </Button>
            </Panel>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-center bg-[var(--brand-subtle)] border border-[var(--border-subtle)] p-3 rounded-lg gap-3">
                <span className="text-xs font-semibold text-[var(--brand-primary)]">
                  Options Chain Active
                </span>
                <Button variant="secondary" size="sm" onClick={() => setOptionChainApproved(false)}>
                  Reconfigure Setup
                </Button>
              </div>

              <Panel padding="sm" className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Select Underlier (Indices &amp; Stocks)
                  </span>
                  <div className="relative w-full sm:w-60">
                    <input
                      type="text"
                      placeholder="Filter underlier (e.g. RELIANCE)..."
                      value={fnoOptionsSearchQuery ?? ''}
                      onChange={(e) => setFnoOptionsSearchQuery(e.target.value)}
                      className="w-full h-9 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg pl-8 pr-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                    />
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    {fnoOptionsSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setFnoOptionsSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {filteredOptionsUnderliers.map((inst) => {
                    const displayName = UNDERLIER_DISPLAY_NAMES[inst.symbol] || inst.symbol;
                    const active = selectedOptionIndex === inst.symbol;
                    return (
                      <button
                        key={inst.symbol}
                        type="button"
                        onClick={() => setSelectedOptionIndex(inst.symbol)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border cursor-pointer ${
                          active
                            ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-[var(--brand-fg)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {displayName}
                      </button>
                    );
                  })}
                </div>
              </Panel>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] block">
                  Weekly Expiry
                </span>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {expiries.map((exp) => (
                    <button
                      key={exp}
                      type="button"
                      onClick={() => setSelectedExpiry(exp)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border cursor-pointer ${
                        selectedExpiry === exp
                          ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-[var(--brand-fg)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {exp}
                    </button>
                  ))}
                </div>
              </div>

              <Panel padding="sm" className="flex flex-wrap justify-between items-center gap-3">
                <div className="space-y-0.5">
                  <span className="font-mono text-xs font-medium text-[var(--text-secondary)] block">
                    {selectedOptionIndex} Spot Price
                  </span>
                  <span className="block text-base font-bold text-[var(--text-primary)] font-mono tabular-nums">
                    {formatINR(spotPrice)}
                  </span>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setShowGreeks(!showGreeks)}>
                  <Percent className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  <span>{showGreeks ? 'Hide Greeks' : 'Show Greeks'}</span>
                </Button>
              </Panel>

              <Panel padding="none" className="overflow-hidden">
                <div className="overflow-x-auto w-full">
                  <div className="min-w-[600px] md:min-w-full">
                    <div className="grid grid-cols-7 text-center py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-xs font-semibold">
                      <div className="col-span-3 text-[var(--status-bull)]">Calls (CE)</div>
                      <div className="text-[var(--text-primary)] border-x border-[var(--border-subtle)]">
                        Strike
                      </div>
                      <div className="col-span-3 text-[var(--status-bear)]">Puts (PE)</div>
                    </div>

                    <div className="grid grid-cols-7 text-center py-2 border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                      {showGreeks ? (
                        <>
                          <div>Delta</div>
                          <div>Theta</div>
                          <div>LTP</div>
                        </>
                      ) : (
                        <>
                          <div>OI</div>
                          <div>Vol</div>
                          <div>LTP</div>
                        </>
                      )}
                      <div className="border-x border-[var(--border-subtle)] text-[var(--text-primary)]">
                        Price
                      </div>
                      {showGreeks ? (
                        <>
                          <div>LTP</div>
                          <div>Theta</div>
                          <div>Delta</div>
                        </>
                      ) : (
                        <>
                          <div>LTP</div>
                          <div>Vol</div>
                          <div>OI</div>
                        </>
                      )}
                    </div>

                    <div className="divide-y divide-[var(--border-subtle)]">
                      {filteredOptionChain.length === 0 ? (
                        <div className="text-center py-10 text-[var(--text-secondary)] text-xs space-y-1">
                          <p className="font-semibold text-[var(--text-primary)]">
                            No option strikes match your search
                          </p>
                          <p>Try entering a strike price such as 24300 or switch underlier.</p>
                        </div>
                      ) : (
                        filteredOptionChain.map((item) => (
                          <OptionChainRow
                            key={item.strike}
                            item={item}
                            spotPrice={spotPrice}
                            showGreeks={showGreeks}
                            hideCe={optionFilterState.hideCe}
                            hidePe={optionFilterState.hidePe}
                            underlierName={optionFilterState.underlierName}
                            expiryFormatted={optionFilterState.expiryFormatted}
                            onQuickTrade={handleQuickTrade}
                          />
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </Panel>

              <div className="p-3 bg-[var(--brand-subtle)] rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                <strong>ITM contracts</strong> are highlighted with subtle directional shading. Tap any{' '}
                <strong>LTP value</strong> to pre-fill and open the order ticket directly.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add Instrument Modal */}
      <Modal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        title="Add Instrument"
        subtitle="Add equities or indices to your custom watchlist"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search RELIANCE, TCS, INFY..."
              value={searchQuery ?? ''}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg pl-10 pr-4 text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)] placeholder:text-[var(--text-muted)]"
              autoFocus
            />
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {searchResults.map((inst) => (
              <div key={inst.symbol} className="flex justify-between items-center py-2.5 gap-3">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-xs text-[var(--text-primary)] block">
                    {inst.symbol}
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)] truncate">
                    {inst.name}
                  </span>
                </div>
                {myWatchlistSet.has(inst.symbol) ? (
                  <Button
                    variant="danger-subtle"
                    size="sm"
                    onClick={(e) => removeFromWatchlist(inst.symbol, e)}
                  >
                    Remove
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={() => addToWatchlist(inst.symbol)}>
                    Add
                  </Button>
                )}
              </div>
            ))}

            {searchResults.length === 0 && (
              <div className="text-center py-6 text-[var(--text-secondary)] text-xs">
                No matching symbols found.
              </div>
            )}
          </div>
        </div>
      </Modal>

      <SebiRiskModal
        isOpen={showSebiModal}
        onConfirm={() => {
          confirmSebiRiskDisclosure();
          setShowSebiModal(false);
          setActiveTab('options');
        }}
      />
    </div>
  );
});
