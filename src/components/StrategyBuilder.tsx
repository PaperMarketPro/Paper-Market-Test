/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useMainApp } from '../store';
import { getApiUrl } from '../config';
import { getAiRequestHeaders } from '../utils/aiHeaders';
import { Strategy, StrategyCondition } from '../types';
import {
  Plus,
  Play,
  Sparkles,
  Trash2,
  Cpu,
  ToggleLeft,
  ToggleRight,
  TrendingUp,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Zap,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { formatINR, formatSignedINR, formatNumberIN, formatPercent } from '../utils/currency';
import { Button, Panel, SegmentedControl, EmptyState } from './ui';

export const StrategyBuilder: React.FC = React.memo(() => {
  const {
    strategies,
    addStrategy,
    deleteStrategy,
    updateStrategyRiskParams,
    runBacktest,
    toggleAutoTrade,
  } = useMainApp();
  const [activeTab, setActiveTab] = useState<'create' | 'saved'>('saved');

  const [aiPrompt, setAiPrompt] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [createTargetSymbol, setCreateTargetSymbol] = useState('NIFTY 50');
  const [targetSymbols, setTargetSymbols] = useState<Record<string, string>>({});

  const TARGET_ASSETS = [
    { symbol: 'NIFTY 50', name: 'NIFTY 50' },
    { symbol: 'BANKNIFTY', name: 'BANKNIFTY' },
    { symbol: 'RELIANCE', name: 'Reliance' },
    { symbol: 'TCS', name: 'TCS' },
    { symbol: 'HDFCBANK', name: 'HDFC Bank' },
    { symbol: 'INFY', name: 'Infosys' },
    { symbol: 'ICICIBANK', name: 'ICICI Bank' },
    { symbol: 'SBIN', name: 'SBI' },
  ];

  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [stopLoss, setStopLoss] = useState<number>(2.0);
  const [takeProfit, setTakeProfit] = useState<number>(4.5);
  const [maxPosSize, setMaxPosSize] = useState<number>(100000);
  const [entryConditions, setEntryConditions] = useState<StrategyCondition[]>([
    { id: 'c-1', indicator: 'RSI', params: '14', operator: 'less than', compareWith: 'value', value: 38 },
  ]);
  const [exitConditions, setExitConditions] = useState<StrategyCondition[]>([
    { id: 'c-2', indicator: 'RSI', params: '14', operator: 'greater than', compareWith: 'value', value: 68 },
  ]);

  const [backtestingId, setBacktestingId] = useState<string | null>(null);
  const [backtestStepText, setBacktestStepText] = useState<string>('Initializing...');
  const [showTradesId, setShowTradesId] = useState<string | null>(null);

  const INDICATORS = ['RSI', 'EMA', 'SMA', 'MACD', 'Volume', 'Price'] as const;
  const OPERATORS = ['crosses above', 'crosses below', 'greater than', 'less than'] as const;

  const handleGenerateStrategyWithAI = async (promptToUse?: string) => {
    const text = (promptToUse ?? aiPrompt).trim();
    if (!text || isGeneratingAi) return;

    setIsGeneratingAi(true);
    setAiError(null);
    try {
      const headers = await getAiRequestHeaders();
      const res = await fetch(getApiUrl('/api/strategy/generate'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: text }),
      });
      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch (_) {}
      if (res.ok && data.success && data.strategy) {
        const s = data.strategy;
        if (s.name) setName(s.name);
        if (s.description) setDesc(s.description);
        if (s.stopLossPercent) setStopLoss(s.stopLossPercent);
        if (s.takeProfitPercent) setTakeProfit(s.takeProfitPercent);
        if (s.maxPositionSize) setMaxPosSize(s.maxPositionSize);
        if (s.entryConditions?.length > 0) setEntryConditions(s.entryConditions);
        if (s.exitConditions?.length > 0) setExitConditions(s.exitConditions);
      } else {
        throw new Error(data.error || 'Could not build strategy configuration from prompt.');
      }
    } catch (err: any) {
      setAiError(err?.message || 'Failed to generate strategy. Please refine your prompt and retry.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleAddCondition = (type: 'entry' | 'exit') => {
    const newCond: StrategyCondition = {
      id: `cond-${Date.now()}`,
      indicator: 'EMA',
      params: '9',
      operator: 'crosses above',
      compareWith: 'indicator',
      compareIndicator: 'EMA 20',
      value: 20,
    };
    if (type === 'entry') setEntryConditions([...entryConditions, newCond]);
    else setExitConditions([...exitConditions, newCond]);
  };

  const handleRemoveCondition = (type: 'entry' | 'exit', id: string) => {
    if (type === 'entry') setEntryConditions(entryConditions.filter((c) => c.id !== id));
    else setExitConditions(exitConditions.filter((c) => c.id !== id));
  };

  const handleUpdateCondition = (
    type: 'entry' | 'exit',
    id: string,
    updates: Partial<StrategyCondition>
  ) => {
    const list = type === 'entry' ? entryConditions : exitConditions;
    const updated = list.map((c) => {
      if (c.id !== id) return c;
      const next = { ...c, ...updates };
      if (updates.indicator === 'EMA' || updates.indicator === 'SMA') {
        next.params = next.params || '9';
      } else if (updates.indicator === 'RSI') {
        next.params = '14';
        next.compareWith = 'value';
        if (!next.value || next.value > 95) next.value = type === 'entry' ? 35 : 70;
      }
      return next;
    });
    if (type === 'entry') setEntryConditions(updated);
    else setExitConditions(updated);
  };

  const executeRealTimeBacktestWithSteps = async (
    id: string,
    symbol: string,
    stratOverride?: Strategy
  ) => {
    setBacktestingId(id);
    setBacktestStepText(`Fetching 12M NSE historical candles for ${symbol}...`);
    const t1 = setTimeout(
      () => setBacktestStepText('Calculating RSI(14), EMA(9/20/50), MACD & ATR...'),
      450
    );
    const t2 = setTimeout(
      () => setBacktestStepText('Simulating trades, slippage & drawdown curve...'),
      950
    );
    const t3 = setTimeout(
      () => setBacktestStepText('Evaluating quantitative performance & parameter tuning...'),
      1500
    );

    try {
      await runBacktest(id, symbol, stratOverride);
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      setBacktestingId(null);
    }
  };

  const handleSaveStrategy = async (e: React.FormEvent, runImmediateBacktest: boolean = false) => {
    e.preventDefault();
    const finalName = name.trim() || 'Custom Quant Strategy';
    const finalDesc = desc.trim() || `Automated ${createTargetSymbol} technical setup`;

    const stratPayload = {
      name: finalName,
      description: finalDesc,
      entryConditions,
      exitConditions,
      isActive: true,
      stopLossPercent: stopLoss,
      takeProfitPercent: takeProfit,
      maxPositionSize: maxPosSize,
    };

    const newId = addStrategy(stratPayload);
    setTargetSymbols((prev) => ({ ...prev, [newId]: createTargetSymbol }));
    setName('');
    setDesc('');
    setActiveTab('saved');

    if (runImmediateBacktest) {
      const fullStrat: Strategy = {
        ...stratPayload,
        id: newId,
        isAutoTradeActive: false,
      };
      await executeRealTimeBacktestWithSteps(newId, createTargetSymbol, fullStrat);
    }
  };

  const handleApplyAiOptimization = async (
    s: Strategy,
    suggestedSl: number,
    suggestedTp: number
  ) => {
    updateStrategyRiskParams(s.id, suggestedSl, suggestedTp, s.maxPositionSize);
    const symbolToTest = targetSymbols[s.id] || s.backtestResults?.testedSymbol || 'NIFTY 50';
    const updatedStrat: Strategy = {
      ...s,
      stopLossPercent: suggestedSl,
      takeProfitPercent: suggestedTp,
    };
    await executeRealTimeBacktestWithSteps(s.id, symbolToTest, updatedStrat);
  };

  const formatConditionLabel = (c: StrategyCondition) => {
    const indLabel =
      c.indicator === 'EMA' || c.indicator === 'SMA' || c.indicator === 'RSI'
        ? `${c.indicator}(${c.params || (c.indicator === 'RSI' ? '14' : '20')})`
        : c.indicator;
    const targetLabel =
      c.compareWith === 'indicator' && c.compareIndicator
        ? c.compareIndicator
        : (c.indicator === 'EMA' || c.indicator === 'SMA') &&
          (c.value === undefined || c.value <= 200)
        ? `EMA(${c.value || 20})`
        : `${c.value ?? 50}`;
    return `${indLabel} ${c.operator} ${targetLabel}`;
  };

  return (
    <div className="space-y-5 pb-20 max-w-5xl mx-auto w-full">
      <SegmentedControl
        value={activeTab}
        onChange={setActiveTab}
        fullWidth
        items={[
          { key: 'saved', label: `Saved Strategies (${strategies.length})` },
          { key: 'create', label: 'Create New Strategy' },
        ]}
      />

      {activeTab === 'create' && (
        <form onSubmit={(e) => handleSaveStrategy(e, true)} className="space-y-5">
          {/* AI Quick Strategy Architect */}
          <Panel padding="md" className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--brand-primary)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  AI Strategy Architect
                </h3>
              </div>
              <span className="text-xs font-mono text-[var(--brand-primary)] bg-[var(--brand-subtle)] px-2.5 py-0.5 rounded-md">
                NSE Price Action Models
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe strategy in plain English (e.g. Buy when RSI < 35, Exit when RSI > 70)..."
                className="w-full sm:flex-1 min-w-0 h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
              <Button
                variant="primary"
                size="md"
                disabled={isGeneratingAi || !aiPrompt.trim()}
                onClick={() => handleGenerateStrategyWithAI()}
              >
                {isGeneratingAi ? 'Generating...' : 'Auto-Build with AI'}
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              {[
                'RSI Oversold Swing (Buy RSI < 38, Sell RSI > 68)',
                'EMA 9/20 Trend Crossover',
                'High Volume Momentum Breakout',
              ].map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isGeneratingAi}
                  onClick={() => {
                    setAiPrompt(p);
                    handleGenerateStrategyWithAI(p);
                  }}
                  className="bg-[var(--bg-elevated)] hover:bg-[var(--brand-subtle)] hover:text-[var(--brand-primary)] disabled:opacity-50 text-[var(--text-secondary)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-lg text-xs text-left max-w-full transition-colors cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>

            {aiError && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/30 text-[var(--status-bear)] rounded-lg px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="break-words">{aiError}</span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleGenerateStrategyWithAI()}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </Button>
              </div>
            )}
          </Panel>

          {/* Strategy Name, Target & Objective */}
          <Panel padding="md">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Strategy Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Nifty RSI Swing"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Target Market Asset
                </label>
                <select
                  value={createTargetSymbol}
                  onChange={(e) => setCreateTargetSymbol(e.target.value)}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                >
                  {TARGET_ASSETS.map((a) => (
                    <option key={a.symbol} value={a.symbol}>
                      {a.symbol} ({a.name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Notes / Objective
                </label>
                <input
                  type="text"
                  placeholder="e.g. Captures oversold pullbacks"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            </div>
          </Panel>

          {/* Entry & Exit Rules */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Panel padding="md" className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-[var(--status-bull)]">
                  Buy / Entry Rules
                </span>
                <button
                  type="button"
                  onClick={() => handleAddCondition('entry')}
                  aria-label="Add entry condition"
                  className="p-1.5 bg-[var(--status-bull-bg)] text-[var(--status-bull)] rounded-lg hover:opacity-85 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                {entryConditions.map((cond) => (
                  <div
                    key={cond.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-[var(--bg-input)] p-2 rounded-lg border border-[var(--border-subtle)] text-xs"
                  >
                    <select
                      value={cond.indicator}
                      onChange={(e) =>
                        handleUpdateCondition('entry', cond.id, { indicator: e.target.value as any })
                      }
                      className="bg-transparent text-[var(--text-primary)] font-semibold focus:outline-none shrink-0"
                    >
                      {INDICATORS.map((i) => (
                        <option key={i} value={i}>
                          {i}
                        </option>
                      ))}
                    </select>
                    <select
                      value={cond.operator}
                      onChange={(e) =>
                        handleUpdateCondition('entry', cond.id, { operator: e.target.value as any })
                      }
                      className="bg-transparent text-[var(--text-secondary)] flex-1 min-w-[110px] focus:outline-none"
                    >
                      {OPERATORS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        value={cond.value ?? 20}
                        onChange={(e) =>
                          handleUpdateCondition('entry', cond.id, {
                            value: parseFloat(e.target.value) || 0,
                            compareWith: 'value',
                          })
                        }
                        className="w-16 h-8 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded px-2 text-center font-mono tabular-nums text-[var(--text-primary)]"
                      />
                      {entryConditions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCondition('entry', cond.id)}
                          aria-label="Remove entry condition"
                          className="text-[var(--status-bear)] hover:opacity-80 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel padding="md" className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-[var(--status-bear)]">
                  Sell / Exit Rules
                </span>
                <button
                  type="button"
                  onClick={() => handleAddCondition('exit')}
                  aria-label="Add exit condition"
                  className="p-1.5 bg-[var(--status-bear-bg)] text-[var(--status-bear)] rounded-lg hover:opacity-85 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                {exitConditions.map((cond) => (
                  <div
                    key={cond.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-[var(--bg-input)] p-2 rounded-lg border border-[var(--border-subtle)] text-xs"
                  >
                    <select
                      value={cond.indicator}
                      onChange={(e) =>
                        handleUpdateCondition('exit', cond.id, { indicator: e.target.value as any })
                      }
                      className="bg-transparent text-[var(--text-primary)] font-semibold focus:outline-none shrink-0"
                    >
                      {INDICATORS.map((i) => (
                        <option key={i} value={i}>
                          {i}
                        </option>
                      ))}
                    </select>
                    <select
                      value={cond.operator}
                      onChange={(e) =>
                        handleUpdateCondition('exit', cond.id, { operator: e.target.value as any })
                      }
                      className="bg-transparent text-[var(--text-secondary)] flex-1 min-w-[110px] focus:outline-none"
                    >
                      {OPERATORS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        value={cond.value ?? 70}
                        onChange={(e) =>
                          handleUpdateCondition('exit', cond.id, {
                            value: parseFloat(e.target.value) || 0,
                            compareWith: 'value',
                          })
                        }
                        className="w-16 h-8 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded px-2 text-center font-mono tabular-nums text-[var(--text-primary)]"
                      />
                      {exitConditions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCondition('exit', cond.id)}
                          aria-label="Remove exit condition"
                          className="text-[var(--status-bear)] hover:opacity-80 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          {/* Risk Limits */}
          <Panel padding="md">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
              <div className="space-y-1.5">
                <label className="text-[var(--text-secondary)] block font-medium">
                  Stop-Loss (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(parseFloat(e.target.value) || 1)}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[var(--text-secondary)] block font-medium">
                  Take-Profit (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={takeProfit}
                  onChange={(e) => setTakeProfit(parseFloat(e.target.value) || 2)}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[var(--text-secondary)] block font-medium">
                  Max Capital (₹)
                </label>
                <input
                  type="number"
                  step="5000"
                  value={maxPosSize}
                  onChange={(e) => setMaxPosSize(parseFloat(e.target.value) || 10000)}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            </div>
          </Panel>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button type="submit" variant="primary" size="lg" className="w-full sm:flex-1">
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>Save &amp; Run Backtest</span>
            </Button>
            <Button
              variant="secondary"
              size="lg"
              className="w-full sm:w-auto"
              onClick={(e) => handleSaveStrategy(e, false)}
            >
              Save Only
            </Button>
          </div>
        </form>
      )}

      {activeTab === 'saved' && (
        <div className="space-y-5">
          {strategies.length === 0 && (
            <EmptyState
              title="No saved strategies yet"
              description="Create a technical strategy using indicators or AI prompts and test it against 12 months of NSE historical candles."
              action={
                <Button variant="primary" size="sm" onClick={() => setActiveTab('create')}>
                  Create Strategy
                </Button>
              }
            />
          )}

          {strategies.map((s) => {
            const results = s.backtestResults;
            const isBacktested = Boolean(
              results &&
                ((results.equityCurve && results.equityCurve.length > 0) ||
                  (results.totalTrades && results.totalTrades > 0) ||
                  results.winRate > 0)
            );
            const isRunInProgress = backtestingId === s.id;
            const showTrades = showTradesId === s.id;
            const initialCap = results?.initialBalance || 500000;
            const finalCap =
              results?.finalBalance ||
              Math.round(initialCap * (1 + (results?.totalReturn || 0) / 100));
            const eqCurve =
              results?.equityCurve && results.equityCurve.length > 1
                ? results.equityCurve
                : [initialCap, finalCap];

            const minEq = Math.min(...eqCurve);
            const maxEq = Math.max(...eqCurve);
            const eqRange = Math.max(1000, maxEq - minEq);
            const svgPoints = eqCurve
              .map((val, idx) => {
                const x = (idx / Math.max(1, eqCurve.length - 1)) * 100;
                const y = 36 - ((val - minEq) / eqRange) * 30;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');

            const netPnl = finalCap - initialCap;
            const isPositive = (results?.totalReturn ?? 0) >= 0;

            return (
              <Panel key={s.id} padding="md" className="space-y-5 relative overflow-hidden">
                {isRunInProgress && (
                  <div className="absolute inset-0 bg-[var(--bg-surface)]/95 z-20 flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <div className="w-9 h-9 border-2 border-[var(--brand-primary)]/25 border-t-[var(--brand-primary)] rounded-full animate-spin" />
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-[var(--brand-primary)] block">
                        Running Quantitative Backtest
                      </span>
                      <p className="text-xs font-mono text-[var(--text-secondary)]">
                        {backtestStepText}
                      </p>
                    </div>
                  </div>
                )}

                {/* Strategy Header & Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Cpu className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                      <h3 className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                        {s.name}
                      </h3>
                      {results?.testedSymbol && (
                        <span className="text-xs font-mono font-semibold bg-[var(--brand-subtle)] text-[var(--brand-primary)] px-2 py-0.5 rounded-md">
                          {results.testedSymbol}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{s.description}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap max-w-full">
                    <select
                      value={targetSymbols[s.id] || results?.testedSymbol || 'NIFTY 50'}
                      onChange={(e) =>
                        setTargetSymbols({ ...targetSymbols, [s.id]: e.target.value })
                      }
                      className="h-9 max-w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold rounded-lg px-2.5 focus:outline-none focus:border-[var(--brand-primary)]"
                    >
                      {TARGET_ASSETS.map((asset) => (
                        <option key={asset.symbol} value={asset.symbol}>
                          {asset.symbol}
                        </option>
                      ))}
                    </select>

                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        executeRealTimeBacktestWithSteps(
                          s.id,
                          targetSymbols[s.id] || results?.testedSymbol || 'NIFTY 50'
                        )
                      }
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isBacktested ? 'Re-Run Backtest' : 'Run Backtest'}</span>
                    </Button>

                    <button
                      type="button"
                      onClick={() => deleteStrategy(s.id)}
                      className="p-2 text-[var(--text-muted)] hover:text-[var(--status-bear)] rounded-lg hover:bg-[var(--status-bear-bg)] transition-colors cursor-pointer"
                      title="Delete Strategy"
                      aria-label="Delete Strategy"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Strategy Rules Strip */}
                <div className="flex flex-wrap items-center gap-2 text-xs bg-[var(--bg-elevated)]/60 p-3 rounded-lg border border-[var(--border-subtle)]">
                  <span className="font-semibold text-[var(--status-bull)]">Entry:</span>
                  <span className="font-mono text-[var(--text-primary)]">
                    {s.entryConditions.map(formatConditionLabel).join(' AND ')}
                  </span>
                  <span className="text-[var(--border-strong)] mx-1">|</span>
                  <span className="font-semibold text-[var(--status-bear)]">Exit:</span>
                  <span className="font-mono text-[var(--text-primary)]">
                    {s.exitConditions.map(formatConditionLabel).join(' OR ')}
                  </span>
                  <span className="text-[var(--border-strong)] mx-1">|</span>
                  <span className="font-mono text-[var(--text-secondary)]">
                    SL{' '}
                    <strong className="text-[var(--status-bear)]">
                      {s.stopLossPercent ?? 2.5}%
                    </strong>{' '}
                    · TP{' '}
                    <strong className="text-[var(--status-bull)]">
                      {s.takeProfitPercent ?? 5.0}%
                    </strong>
                  </span>
                </div>

                {/* Real-Time Backtest Results */}
                {isBacktested && results ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="flex items-center gap-1.5 font-mono">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-bull)]" />
                        {results.dataFeedSource || '12-Month NSE Historical Candle Simulation'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatINR(initialCap, { decimals: 0 })} →{' '}
                        <strong
                          className={
                            isPositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                          }
                        >
                          {formatINR(finalCap, { decimals: 0 })}
                        </strong>
                      </span>
                    </div>

                    {/* 6-Metric Quantitative Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] p-3 rounded-lg">
                        <span className="text-xs text-[var(--text-secondary)] block">Win Rate</span>
                        <span className="text-base font-bold font-mono tabular-nums text-[var(--text-primary)]">
                          {results.winRate}%
                        </span>
                        {results.totalTrades !== undefined && (
                          <span className="text-xs text-[var(--text-muted)] block font-mono tabular-nums">
                            {results.profitableTrades ??
                              Math.round((results.winRate / 100) * results.totalTrades)}
                            /{results.totalTrades} wins
                          </span>
                        )}
                      </div>

                      <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] p-3 rounded-lg">
                        <span className="text-xs text-[var(--text-secondary)] block">
                          Net Return
                        </span>
                        <span
                          className={`text-base font-bold font-mono tabular-nums ${
                            isPositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                          }`}
                        >
                          {formatPercent(results.totalReturn)}
                        </span>
                        <span
                          className={`text-xs block font-mono tabular-nums ${
                            netPnl >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                          }`}
                        >
                          {formatSignedINR(netPnl, 0)}
                        </span>
                      </div>

                      <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] p-3 rounded-lg">
                        <span className="text-xs text-[var(--text-secondary)] block">
                          Profit Factor
                        </span>
                        <span className="text-base font-bold font-mono tabular-nums text-[var(--brand-primary)]">
                          {results.profitFactor}x
                        </span>
                        <span className="text-xs text-[var(--text-muted)] block font-mono">
                          {results.profitFactor >= 1.5
                            ? 'Strong Edge'
                            : results.profitFactor >= 1.0
                            ? 'Positive'
                            : 'Weak'}
                        </span>
                      </div>

                      <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] p-3 rounded-lg">
                        <span className="text-xs text-[var(--text-secondary)] block">
                          Max Drawdown
                        </span>
                        <span className="text-base font-bold font-mono tabular-nums text-[var(--status-warn)]">
                          -{results.maxDrawdown}%
                        </span>
                        <span className="text-xs text-[var(--text-muted)] block">
                          Peak-to-valley
                        </span>
                      </div>

                      <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] p-3 rounded-lg">
                        <span className="text-xs text-[var(--text-secondary)] block">
                          Avg Win / Loss
                        </span>
                        <span className="text-xs font-bold font-mono tabular-nums text-[var(--status-bull)] block mt-0.5">
                          {formatSignedINR(results.avgWin ?? 0, 0)}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[var(--status-bear)] block">
                          -{formatINR(results.avgLoss ?? 0, { decimals: 0 })}
                        </span>
                      </div>

                      <div className="bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] p-3 rounded-lg">
                        <span className="text-xs text-[var(--text-secondary)] block">
                          Expectancy
                        </span>
                        <span
                          className={`text-base font-bold font-mono tabular-nums ${
                            (results.expectancy ?? 0) >= 0
                              ? 'text-[var(--status-bull)]'
                              : 'text-[var(--status-bear)]'
                          }`}
                        >
                          {formatSignedINR(results.expectancy ?? 0, 0)}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] block">per trade</span>
                      </div>
                    </div>

                    {/* Equity Curve Sparkline */}
                    <div className="bg-[var(--bg-elevated)]/40 border border-[var(--border-subtle)] rounded-xl p-4 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-[var(--status-bull)]" />
                          <span>12-Month Equity Growth Curve</span>
                        </span>
                        <span className="text-xs font-mono text-[var(--text-muted)]">
                          {formatNumberIN(eqCurve.length)} checkpoints
                        </span>
                      </div>
                      <div className="h-24 w-full">
                        <svg
                          viewBox="0 0 100 40"
                          preserveAspectRatio="none"
                          className="w-full h-full overflow-visible"
                        >
                          <defs>
                            <linearGradient id={`eq-grad-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                              <stop
                                offset="0%"
                                stopColor={isPositive ? '#16A34A' : '#DC2626'}
                                stopOpacity="0.28"
                              />
                              <stop
                                offset="100%"
                                stopColor={isPositive ? '#16A34A' : '#DC2626'}
                                stopOpacity="0.0"
                              />
                            </linearGradient>
                          </defs>
                          <polygon points={`0,40 ${svgPoints} 100,40`} fill={`url(#eq-grad-${s.id})`} />
                          <polyline
                            fill="none"
                            stroke={isPositive ? '#16A34A' : '#DC2626'}
                            strokeWidth="1.5"
                            points={svgPoints}
                          />
                        </svg>
                      </div>
                    </div>

                    {/* AI Quantitative Audit */}
                    <div className="bg-[var(--brand-subtle)] border border-[var(--brand-primary)]/20 rounded-xl p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <BrainCircuit className="w-4 h-4 text-[var(--brand-primary)]" />
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            AI Quantitative Strategy Audit
                          </span>
                        </div>

                        {results.aiOptimization && (
                          <Button
                            variant="primary"
                            size="sm"
                            className="max-w-full"
                            onClick={() =>
                              handleApplyAiOptimization(
                                s,
                                results.aiOptimization!.suggestedStopLoss,
                                results.aiOptimization!.suggestedTakeProfit
                              )
                            }
                          >
                            <Zap className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              Apply Tuning (SL {results.aiOptimization.suggestedStopLoss}% / TP{' '}
                              {results.aiOptimization.suggestedTakeProfit}%)
                            </span>
                          </Button>
                        )}
                      </div>

                      <div className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                        {s.backtestAudit ||
                          `• Strategy achieved a ${results.winRate}% win rate and ${results.profitFactor} profit factor on ${
                            results.testedSymbol || 'NIFTY 50'
                          }.\n• Maintaining a disciplined 1:2+ risk-to-reward ratio preserves positive expectancy across volatile sessions.`}
                      </div>
                    </div>

                    {/* Simulated Trades Ledger */}
                    {s.backtestTrades && s.backtestTrades.length > 0 && (
                      <div className="border-t border-[var(--border-subtle)] pt-3">
                        <button
                          type="button"
                          onClick={() => setShowTradesId(showTrades ? null : s.id)}
                          className="flex items-center justify-between w-full text-xs text-[var(--brand-primary)] font-semibold hover:underline cursor-pointer"
                        >
                          <span>
                            Executed Backtest Trades ({s.backtestTrades.length} recent trades)
                          </span>
                          {showTrades ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>

                        {showTrades && (
                          <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] text-xs font-mono">
                            {s.backtestTrades.map((t, idx) => (
                              <div
                                key={idx}
                                className="p-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-elevated)]/40"
                              >
                                <div>
                                  <span className="text-[var(--text-primary)] font-semibold">
                                    {t.entryDate} → {t.exitDate}
                                  </span>
                                  <span className="text-xs text-[var(--text-secondary)] block mt-0.5">
                                    {formatNumberIN(t.quantity)} qty · Entry {formatINR(t.entryPrice)}{' '}
                                    → Exit {formatINR(t.exitPrice)} ({t.exitReason})
                                  </span>
                                </div>
                                <div className="text-right tabular-nums">
                                  <span
                                    className={
                                      t.pnl >= 0
                                        ? 'text-[var(--status-bull)] font-semibold'
                                        : 'text-[var(--status-bear)] font-semibold'
                                    }
                                  >
                                    {formatSignedINR(t.pnl)}
                                  </span>
                                  <span
                                    className={`block text-xs ${
                                      t.pnlPercent >= 0
                                        ? 'text-[var(--status-bull)]'
                                        : 'text-[var(--status-bear)]'
                                    }`}
                                  >
                                    {formatPercent(t.pnlPercent)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-[var(--bg-elevated)]/40 border border-dashed border-[var(--border-strong)] rounded-xl p-6 text-center space-y-1.5">
                    <p className="text-xs text-[var(--text-primary)] font-semibold">
                      Ready for 12-Month Historical Backtest
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Select an instrument above and click{' '}
                      <strong className="text-[var(--text-primary)]">Run Backtest</strong> to evaluate
                      historical performance and trade logs.
                    </p>
                  </div>
                )}

                {/* Auto-Trade Footer */}
                <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Paper Auto-Execution on Live Ticks
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleAutoTrade(s.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition border flex items-center gap-1.5 cursor-pointer ${
                      s.isAutoTradeActive
                        ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)] border-[var(--status-bull)]/30'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {s.isAutoTradeActive ? (
                      <>
                        <ToggleRight className="w-4 h-4 text-[var(--status-bull)]" />
                        <span>Auto-Trade: ON</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="w-4 h-4" />
                        <span>Auto-Trade: OFF</span>
                      </>
                    )}
                  </button>
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
});
