/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useMainApp, useMarketData } from '../store';
import { Shield, Calculator, ArrowRight, RefreshCw, CheckCircle2, Search, ChevronDown } from 'lucide-react';
import { formatINR, formatNumberIN } from '../utils/currency';
import { Button, Panel, SectionHeader, SegmentedControl, Input } from './ui';

export const RiskManagement: React.FC = React.memo(() => {
  const { user } = useMainApp();
  const { instruments, futures, setSelectedAssetBySymbol } = useMarketData();

  const [selectedSymbol, setSelectedSymbol] = useState<string>(() => instruments[0]?.symbol || '');
  const [entryPrice, setEntryPrice] = useState<number>(100);
  const [customBalance, setCustomBalance] = useState<number>(user?.virtualBalance || 500000);
  const [riskPercent, setRiskPercent] = useState<number>(1);
  const [stopLossMode, setStopLossMode] = useState<'price' | 'percent'>('percent');
  const [stopLossValue, setStopLossValue] = useState<number>(2);
  const [targetPrice, setTargetPrice] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [assetQuery, setAssetQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const instrumentsRef = useRef(instruments);
  instrumentsRef.current = instruments;
  const futuresRef = useRef(futures);
  futuresRef.current = futures;

  useEffect(() => {
    if (!selectedSymbol && instruments.length > 0) {
      setSelectedSymbol(instruments[0].symbol);
    }
  }, [selectedSymbol, instruments.length]);

  useEffect(() => {
    if (!selectedSymbol) return;
    const asset =
      instrumentsRef.current.find((a) => a.symbol === selectedSymbol) ||
      futuresRef.current.find((a) => a.symbol === selectedSymbol);
    if (asset) {
      setEntryPrice(asset.ltp);
      if (stopLossMode === 'percent') {
        setStopLossValue(2);
      } else {
        setStopLossValue(Number((asset.ltp * 0.98).toFixed(2)));
      }
    }
  }, [selectedSymbol, stopLossMode]);

  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  const selectedAssetObj = useMemo(() => {
    return (
      instruments.find((a) => a.symbol === selectedSymbol) ||
      futures.find((a) => a.symbol === selectedSymbol) ||
      instruments[0]
    );
  }, [instruments, futures, selectedSymbol]);

  const filteredAssets = useMemo(() => {
    if (!isDropdownOpen) return [];
    const q = assetQuery.trim().toLowerCase();
    const matches: typeof instruments = [];
    const limit = 50;

    for (let i = 0; i < instruments.length && matches.length < limit; i++) {
      const a = instruments[i];
      if (!q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)) {
        matches.push(a);
      }
    }
    if (matches.length < limit) {
      for (let i = 0; i < futures.length && matches.length < limit; i++) {
        const a = futures[i];
        if (!q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)) {
          matches.push(a);
        }
      }
    }
    return matches;
  }, [isDropdownOpen, assetQuery, instruments, futures]);

  if (!user) return null;

  const totalBalance = customBalance || user.virtualBalance;
  const maxRiskCapital = (totalBalance * riskPercent) / 100;

  let finalStopLossPrice = 0;
  let riskPerShare = 0;

  if (stopLossMode === 'percent') {
    finalStopLossPrice = entryPrice * (1 - stopLossValue / 100);
    riskPerShare = entryPrice * (stopLossValue / 100);
  } else {
    finalStopLossPrice = stopLossValue;
    riskPerShare = Math.max(0.01, Math.abs(entryPrice - stopLossValue));
  }

  const recommendedQuantity = riskPerShare > 0 ? Math.floor(maxRiskCapital / riskPerShare) : 0;
  const totalCapitalRequired = recommendedQuantity * entryPrice;

  let riskRewardRatio = '—';
  const targetNum = parseFloat(targetPrice);
  if (targetNum && targetNum > 0 && riskPerShare > 0) {
    const rewardPerShare = Math.abs(targetNum - entryPrice);
    riskRewardRatio = `1 : ${(rewardPerShare / riskPerShare).toFixed(1)}`;
  }

  const handleInitiateTrade = () => {
    setSelectedAssetBySymbol(selectedSymbol);
    localStorage.setItem('risk_calc_qty', recommendedQuantity.toString());
    localStorage.setItem('risk_calc_sl', finalStopLossPrice.toFixed(2));
    if (targetPrice && targetNum > 0) localStorage.setItem('risk_calc_target', targetNum.toFixed(2));

    const event = new CustomEvent('navigate_tab', { detail: 'trade' });
    window.dispatchEvent(event);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto w-full pb-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Position Size Calculator */}
        <Panel padding="md" className="lg:col-span-8 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[var(--brand-subtle)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                <Calculator className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Position Size Calculator
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Compute safe share quantity based on stop-loss distance and risk tolerance
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCustomBalance(user.virtualBalance);
                setRiskPercent(1);
                setStopLossValue(2);
                setStopLossMode('percent');
                setTargetPrice('');
              }}
              className="p-2 hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg transition cursor-pointer"
              title="Reset calculator"
              aria-label="Reset calculator"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 relative" ref={dropdownRef}>
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Instrument
              </label>
              <button
                type="button"
                aria-expanded={isDropdownOpen}
                aria-label="Select Instrument"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-lg px-3 text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)] flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="truncate font-mono">
                  {selectedSymbol} ({formatINR(selectedAssetObj?.ltp ?? entryPrice)})
                </span>
                <ChevronDown className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {isDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-xl shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-[var(--border-subtle)] relative">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-4.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={assetQuery}
                      onChange={(e) => setAssetQuery(e.target.value)}
                      placeholder="Search stock or futures..."
                      autoFocus
                      className="w-full h-8 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-md pl-8 pr-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                    />
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {filteredAssets.length > 0 ? (
                      filteredAssets.map((asset) => (
                        <button
                          key={asset.symbol}
                          type="button"
                          onClick={() => {
                            setSelectedSymbol(asset.symbol);
                            setIsDropdownOpen(false);
                            setAssetQuery('');
                          }}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer ${
                            asset.symbol === selectedSymbol ? 'bg-[var(--brand-subtle)]/40 text-[var(--brand-primary)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold block truncate">{asset.symbol}</span>
                            <span className="text-[11px] text-[var(--text-muted)] block truncate">{asset.name}</span>
                          </div>
                          <span className="font-mono tabular-nums shrink-0 text-[var(--text-secondary)]">
                            {formatINR(asset.ltp)}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                        No matching instruments
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Account Capital (₹)
                </label>
                <button
                  type="button"
                  onClick={() => setCustomBalance(user.virtualBalance)}
                  className="text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
                >
                  Use Current
                </button>
              </div>
              <input
                type="number"
                value={customBalance}
                onChange={(e) => setCustomBalance(parseFloat(e.target.value) || 0)}
                className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-[13px] text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Risk Per Trade ({riskPercent}%)
              </label>
              <div className="flex gap-1.5">
                {[0.5, 1, 1.5, 2].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setRiskPercent(p)}
                    className={`flex-1 h-10 text-xs font-semibold font-mono rounded-lg border transition cursor-pointer ${
                      riskPercent === p
                        ? 'bg-[var(--brand-primary)] text-[var(--brand-fg)] border-transparent'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {p}%
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Stop-Loss Mode
              </label>
              <SegmentedControl
                value={stopLossMode}
                onChange={setStopLossMode}
                fullWidth
                items={[
                  { key: 'percent', label: 'Percent (%)' },
                  { key: 'price', label: 'Price (₹)' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={stopLossMode === 'percent' ? 'Stop-Loss Distance (%)' : 'Stop-Loss Price (₹)'}
              type="number"
              step={stopLossMode === 'percent' ? '0.25' : '0.5'}
              value={stopLossValue}
              onChange={(e) => setStopLossValue(parseFloat(e.target.value) || 0)}
              className="font-mono tabular-nums"
            />

            <Input
              label="Target Price (Optional ₹)"
              type="number"
              placeholder={`e.g. ${(entryPrice * 1.04).toFixed(0)}`}
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="font-mono tabular-nums"
            />
          </div>

          {/* Flat Summary Strip */}
          <div className="border-t border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 rounded-lg px-4 py-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Recommended Qty</span>
                <span className="text-base font-bold text-[var(--brand-primary)] font-mono tabular-nums mt-0.5 block">
                  {formatNumberIN(recommendedQuantity)}{' '}
                  <span className="text-xs font-sans font-normal text-[var(--text-muted)]">shares</span>
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Max Risk</span>
                <span className="text-base font-bold text-[var(--status-bear)] font-mono tabular-nums mt-0.5 block">
                  {formatINR(maxRiskCapital, { decimals: 0 })}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Capital Needed</span>
                <span className="text-base font-bold text-[var(--text-primary)] font-mono tabular-nums mt-0.5 block">
                  {formatINR(totalCapitalRequired, { decimals: 0 })}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Reward : Risk</span>
                <span className="text-base font-bold text-[var(--status-bull)] font-mono tabular-nums mt-0.5 block">
                  {riskRewardRatio}
                </span>
              </div>
            </div>
          </div>

          <Button variant="primary" size="lg" fullWidth onClick={handleInitiateTrade}>
            <span className="truncate">
              Trade {selectedSymbol} with {formatNumberIN(recommendedQuantity)} Qty
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Button>
        </Panel>

        {/* Core Risk Rules */}
        <Panel padding="md" className="lg:col-span-4 space-y-4">
          <SectionHeader
            title="Core Risk Rules"
            action={<Shield className="w-4 h-4 text-[var(--brand-primary)]" />}
          />

          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            <div className="flex items-start gap-2.5 pb-3.5">
              <CheckCircle2 className="w-4 h-4 text-[var(--status-bull)] shrink-0 mt-0.5" />
              <div>
                <h4 className="font-semibold text-[var(--text-primary)]">1% – 2% Max Risk</h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  Never risk more than 2% of your total account capital on any single setup.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 py-3.5">
              <CheckCircle2 className="w-4 h-4 text-[var(--status-bull)] shrink-0 mt-0.5" />
              <div>
                <h4 className="font-semibold text-[var(--text-primary)]">Predefined Stop-Loss</h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  Define your exact invalidation price before clicking Buy or Sell to prevent emotional losses.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 pt-3.5">
              <CheckCircle2 className="w-4 h-4 text-[var(--status-bull)] shrink-0 mt-0.5" />
              <div>
                <h4 className="font-semibold text-[var(--text-primary)]">Target 1:2 Risk-Reward</h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  Aim for at least twice your risk distance so your edge remains profitable even below 50% win rate.
                </p>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
});
