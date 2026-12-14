/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useMainApp } from '../store';
import { getApiUrl } from '../config';
import { getAiRequestHeaders } from '../utils/aiHeaders';
import {
  IndianRupee,
  Percent,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  BarChart2,
  PieChart,
  Activity,
  Target,
  TrendingDown,
  Sparkles,
  Brain,
  Info,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatINR, formatSignedINR, formatINRCompact, formatPercent } from '../utils/currency';
import { Button, Panel, SectionHeader, SegmentedControl, EmptyState } from './ui';

export const Analytics: React.FC = React.memo(() => {
  const { positions, journals, user, cognitiveRules } = useMainApp();
  const [timeframe, setTimeframe] = useState<'All' | 'Month' | 'Week'>('All');
  const [assetFilter, setAssetFilter] = useState<'All' | 'Equity' | 'FnO'>('All');

  const [isAiReviewing, setIsAiReviewing] = useState(false);
  const [aiReviewError, setAiReviewError] = useState<string | null>(null);
  const [aiReview, setAiReview] = useState<{
    executiveSummary: string;
    strengths: string[];
    improvementAreas: string[];
    nextSessionFocus: string;
  } | null>(null);

  const closedTrades = useMemo(() => {
    let filtered = positions.filter((p) => p.status === 'Closed');

    if (timeframe === 'Month') {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      filtered = filtered.filter((t) => new Date(t.closedTimestamp || t.timestamp) >= thirtyDaysAgo);
    } else if (timeframe === 'Week') {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      filtered = filtered.filter((t) => new Date(t.closedTimestamp || t.timestamp) >= sevenDaysAgo);
    }

    const isDerivatives = (pos: { symbol: string }) => {
      const sym = pos.symbol.toUpperCase();
      return (
        sym.includes('CE') ||
        sym.includes('PE') ||
        ['NIFTY 50', 'BANKNIFTY', 'FINNIFTY', 'SENSEX', 'MIDCPNIFTY'].includes(sym)
      );
    };

    if (assetFilter === 'Equity') {
      filtered = filtered.filter((t) => !isDerivatives(t));
    } else if (assetFilter === 'FnO') {
      filtered = filtered.filter((t) => isDerivatives(t));
    }

    return [...filtered].sort((a, b) => {
      const timeA = new Date(a.closedTimestamp || a.timestamp).getTime();
      const timeB = new Date(b.closedTimestamp || b.timestamp).getTime();
      return timeA - timeB;
    });
  }, [positions, timeframe, assetFilter]);

  const metrics = useMemo(() => {
    const totalTrades = closedTrades.length;
    const winningTrades = closedTrades.filter((t) => (t.realizedPnl || 0) > 0);
    const losingTrades = closedTrades.filter((t) => (t.realizedPnl || 0) < 0);
    const breakevenTrades = closedTrades.filter((t) => (t.realizedPnl || 0) === 0);

    const winRate = totalTrades > 0 ? Math.round((winningTrades.length / totalTrades) * 100) : 0;
    const netPnl = closedTrades.reduce((sum, t) => sum + (t.realizedPnl || 0), 0);

    const grossWin = closedTrades.reduce(
      (sum, t) => sum + ((t.realizedPnl || 0) > 0 ? t.realizedPnl || 0 : 0),
      0
    );
    const grossLoss = closedTrades.reduce(
      (sum, t) => sum + ((t.realizedPnl || 0) < 0 ? Math.abs(t.realizedPnl || 0) : 0),
      0
    );
    const profitFactor =
      grossLoss > 0 ? parseFloat((grossWin / grossLoss).toFixed(2)) : grossWin > 0 ? 99.9 : 0;

    const averageWin = winningTrades.length > 0 ? grossWin / winningTrades.length : 0;
    const averageLoss = losingTrades.length > 0 ? grossLoss / losingTrades.length : 0;
    const expectancy = totalTrades > 0 ? netPnl / totalTrades : 0;

    const initialBalance = user?.initialBalance || 500000.0;
    let runningBalance = initialBalance;
    let peakBalance = initialBalance;
    let maxDrawdownVal = 0;

    closedTrades.forEach((t) => {
      runningBalance += t.realizedPnl || 0;
      if (runningBalance > peakBalance) {
        peakBalance = runningBalance;
      }
      const dd = peakBalance - runningBalance;
      if (dd > maxDrawdownVal) {
        maxDrawdownVal = dd;
      }
    });

    return {
      totalTrades,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      breakevenTrades: breakevenTrades.length,
      winRate,
      netPnl,
      grossWin,
      grossLoss,
      profitFactor,
      averageWin,
      averageLoss,
      expectancy,
      maxDrawdown: maxDrawdownVal,
    };
  }, [closedTrades, user]);

  const equityCurveData = useMemo(() => {
    const initialBalance = user?.initialBalance || 500000.0;
    let runningBalance = initialBalance;

    const startNode = {
      name: 'Start',
      balance: initialBalance,
      pnl: 0,
      formattedPnl: formatINR(0),
    };

    const nodes = closedTrades.map((t, idx) => {
      runningBalance += t.realizedPnl || 0;
      return {
        name: `Trade ${idx + 1}`,
        balance: runningBalance,
        pnl: t.realizedPnl || 0,
        formattedPnl: formatSignedINR(t.realizedPnl || 0),
      };
    });

    return [startNode, ...nodes];
  }, [closedTrades, user]);

  const directionData = useMemo(() => {
    const longs = closedTrades.filter((t) => t.direction === 'Long');
    const shorts = closedTrades.filter((t) => t.direction === 'Short');

    const longWinRate =
      longs.length > 0
        ? Math.round((longs.filter((t) => (t.realizedPnl || 0) > 0).length / longs.length) * 100)
        : 0;
    const shortWinRate =
      shorts.length > 0
        ? Math.round((shorts.filter((t) => (t.realizedPnl || 0) > 0).length / shorts.length) * 100)
        : 0;

    const longNetPnl = longs.reduce((sum, t) => sum + (t.realizedPnl || 0), 0);
    const shortNetPnl = shorts.reduce((sum, t) => sum + (t.realizedPnl || 0), 0);

    return [
      { name: 'Long Positions', count: longs.length, winRate: longWinRate, netPnl: longNetPnl },
      { name: 'Short Positions', count: shorts.length, winRate: shortWinRate, netPnl: shortNetPnl },
    ];
  }, [closedTrades]);

  const psychologyInsights = useMemo(() => {
    const emotionStats: Record<string, { sumPnl: number; count: number; wins: number }> = {};

    journals.forEach((j) => {
      const relatedPos = positions.find((p) => p.id === j.positionId && p.status === 'Closed');
      if (relatedPos && j.emotionTags) {
        j.emotionTags.forEach((emotion) => {
          if (!emotionStats[emotion]) {
            emotionStats[emotion] = { sumPnl: 0, count: 0, wins: 0 };
          }
          const pnl = relatedPos.realizedPnl || 0;
          emotionStats[emotion].sumPnl += pnl;
          emotionStats[emotion].count += 1;
          if (pnl > 0) {
            emotionStats[emotion].wins += 1;
          }
        });
      }
    });

    return Object.entries(emotionStats)
      .map(([emotion, stat]) => ({
        emotion,
        avgPnl: stat.sumPnl / stat.count,
        winRate: Math.round((stat.wins / stat.count) * 100),
        count: stat.count,
      }))
      .sort((a, b) => b.avgPnl - a.avgPnl);
  }, [journals, positions]);

  const cognitiveAdvice = useMemo(() => {
    if (psychologyInsights.length === 0) {
      return 'Start logging your trades inside the Trading Journal to unlock cognitive psychology insights and discover which mindsets generate your strongest returns.';
    }

    const bestEmotion = psychologyInsights[0];
    const worstEmotion = psychologyInsights[psychologyInsights.length - 1];

    let advice = '';
    if (bestEmotion && bestEmotion.avgPnl > 0) {
      advice += `Your most profitable mindset is **${bestEmotion.emotion}** (Avg. Return: ${formatSignedINR(
        bestEmotion.avgPnl,
        0
      )}), resulting in a **${bestEmotion.winRate}% win rate**. `;
    }
    if (worstEmotion && worstEmotion.avgPnl < 0) {
      advice += `Conversely, trading under **${worstEmotion.emotion}** has caused an average loss of **${formatINR(
        Math.abs(worstEmotion.avgPnl),
        { decimals: 0 }
      )}** per trade. Review your rules or check in with the Trading Coach before placing trades in this state.`;
    }

    return (
      advice ||
      'Continue tagging your trades consistently to surface reliable patterns across emotional states.'
    );
  }, [psychologyInsights]);

  const handleGeneratePerformanceReview = async () => {
    if (isAiReviewing || metrics.totalTrades === 0) return;
    setIsAiReviewing(true);
    setAiReviewError(null);

    try {
      const headers = await getAiRequestHeaders();
      const res = await fetch(getApiUrl('/api/analytics/insights'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          metrics,
          directionStats: directionData,
          emotionCorrelations: psychologyInsights,
          timeframe,
          assetFilter,
          llmConfig: user?.llmConfig,
          cognitiveRules,
        }),
      });
      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch (_) {}

      if (res.ok && data.success && data.executiveSummary) {
        setAiReview({
          executiveSummary: data.executiveSummary,
          strengths: data.strengths || [],
          improvementAreas: data.improvementAreas || [],
          nextSessionFocus: data.nextSessionFocus || '',
        });
      } else {
        throw new Error(data.error || 'Could not generate AI performance review.');
      }
    } catch (err: any) {
      setAiReviewError(err?.message || 'Failed to generate AI performance analysis. Please retry.');
    } finally {
      setIsAiReviewing(false);
    }
  };

  return (
    <div className="space-y-6 w-full" id="analytics-page">
      {/* Header & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-[var(--brand-subtle)] text-[var(--brand-primary)] shrink-0 mt-0.5">
            <BarChart2 className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Performance Analytics
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Realized statistics, capital equity curve, and journal mindset correlations.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
          <SegmentedControl
            value={timeframe}
            onChange={setTimeframe}
            items={[
              { key: 'All', label: 'All-Time' },
              { key: 'Month', label: '30 Days' },
              { key: 'Week', label: '7 Days' },
            ]}
          />
          <SegmentedControl
            value={assetFilter}
            onChange={setAssetFilter}
            items={[
              { key: 'All', label: 'All Assets' },
              { key: 'Equity', label: 'Equity' },
              { key: 'FnO', label: 'F&O' },
            ]}
          />
        </div>
      </div>

      {/* Main Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4" id="stats-grid">
        <Panel padding="md" className="flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Net Realized P&amp;L</span>
            <div
              className={`p-1.5 rounded-lg ${
                metrics.netPnl >= 0
                  ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                  : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
              }`}
            >
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3
              className={`text-base sm:text-xl md:text-2xl font-bold tracking-tight font-mono tabular-nums leading-tight break-words ${
                metrics.netPnl >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
              }`}
            >
              {formatSignedINR(metrics.netPnl, 0)}
            </h3>
            <span className="text-xs text-[var(--text-muted)] mt-1.5 block">Total realized return</span>
          </div>
        </Panel>

        <Panel padding="md" className="flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Win Rate</span>
            <div className="p-1.5 rounded-lg bg-[var(--brand-subtle)] text-[var(--brand-primary)]">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)] leading-none font-mono tabular-nums">
              {metrics.winRate}%
            </h3>
            <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums mt-1.5 block">
              {metrics.winningTrades}W · {metrics.losingTrades}L · {metrics.breakevenTrades}BE
            </span>
          </div>
        </Panel>

        <Panel padding="md" className="flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Profit Factor</span>
            <div
              className={`p-1.5 rounded-lg ${
                metrics.profitFactor >= 1.5
                  ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                  : metrics.profitFactor >= 1.0
                  ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                  : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
              }`}
            >
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3
              className={`text-xl md:text-2xl font-bold tracking-tight leading-none font-mono tabular-nums ${
                metrics.profitFactor >= 1.5
                  ? 'text-[var(--status-bull)]'
                  : metrics.profitFactor >= 1.0
                  ? 'text-[var(--brand-primary)]'
                  : 'text-[var(--status-bear)]'
              }`}
            >
              {metrics.profitFactor}
            </h3>
            <span className="text-xs text-[var(--text-muted)] mt-1.5 block">Gross win / gross loss</span>
          </div>
        </Panel>

        <Panel padding="md" className="flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Expectancy</span>
            <div className="p-1.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3
              className={`text-base sm:text-xl md:text-2xl font-bold tracking-tight leading-tight font-mono tabular-nums break-words ${
                metrics.expectancy >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
              }`}
            >
              {formatSignedINR(metrics.expectancy, 0)}
            </h3>
            <span className="text-xs text-[var(--text-muted)] mt-1.5 block">Average P&amp;L per trade</span>
          </div>
        </Panel>

        <Panel padding="md" className="flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Total Closed Trades</span>
            <div className="p-1.5 rounded-lg bg-[var(--status-warn-bg)] text-[var(--status-warn)]">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)] leading-none font-mono tabular-nums">
              {metrics.totalTrades}
            </h3>
            <span className="text-xs text-[var(--text-muted)] mt-1.5 block">Closed ledger entries</span>
          </div>
        </Panel>

        <Panel padding="md" className="flex flex-col justify-between min-h-[128px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Max Drawdown</span>
            <div className="p-1.5 rounded-lg bg-[var(--status-bear-bg)] text-[var(--status-bear)]">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-[var(--status-bear)] leading-tight font-mono tabular-nums break-words">
              -{formatINR(metrics.maxDrawdown, { decimals: 0 })}
            </h3>
            <span className="text-xs text-[var(--text-muted)] mt-1.5 block">Largest peak-to-trough drop</span>
          </div>
        </Panel>
      </div>

      {/* Auxiliary Statistics Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Panel padding="md" className="flex flex-col justify-between gap-4">
          <SectionHeader title="Gain & Loss Averages" />
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[var(--status-bull-bg)] border border-[var(--status-bull)]/15 p-3.5 rounded-lg space-y-1">
              <span className="text-xs text-[var(--status-bull)] font-semibold flex items-center gap-1">
                <ArrowUpRight className="w-3.5 h-3.5" /> Average Win
              </span>
              <p className="text-lg font-bold text-[var(--status-bull)] font-mono tabular-nums">
                {formatINR(metrics.averageWin, { decimals: 0 })}
              </p>
            </div>
            <div className="bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/15 p-3.5 rounded-lg space-y-1">
              <span className="text-xs text-[var(--status-bear)] font-semibold flex items-center gap-1">
                <ArrowDownRight className="w-3.5 h-3.5" /> Average Loss
              </span>
              <p className="text-lg font-bold text-[var(--status-bear)] font-mono tabular-nums">
                {formatINR(metrics.averageLoss, { decimals: 0 })}
              </p>
            </div>
          </div>
          <div className="text-xs text-[var(--text-secondary)] flex justify-between border-t border-[var(--border-subtle)] pt-3">
            <span>Average Risk-to-Reward</span>
            <span className="font-semibold font-mono tabular-nums text-[var(--text-primary)]">
              1 : {metrics.averageLoss > 0 ? (metrics.averageWin / metrics.averageLoss).toFixed(2) : '0.00'}
            </span>
          </div>
        </Panel>

        <Panel padding="md" className="flex flex-col justify-between gap-4">
          <SectionHeader
            title="Execution Volume Ratio"
            subtitle="Gross winning P&L vs gross losing P&L"
          />
          <div className="space-y-2.5">
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs font-mono font-semibold tabular-nums">
              <span className="text-[var(--status-bull)]">
                Gross Profit (+{formatINR(metrics.grossWin, { decimals: 0 })})
              </span>
              <span className="text-[var(--status-bear)]">
                Gross Loss (-{formatINR(metrics.grossLoss, { decimals: 0 })})
              </span>
            </div>
            <div className="w-full h-2.5 bg-[var(--bg-elevated)] rounded-full overflow-hidden flex">
              {metrics.grossWin === 0 && metrics.grossLoss === 0 ? (
                <div className="w-full h-full bg-[var(--border-strong)]" />
              ) : (
                <>
                  <div
                    className="h-full bg-[var(--status-bull)]"
                    style={{
                      width: `${(metrics.grossWin / (metrics.grossWin + metrics.grossLoss || 1)) * 100}%`,
                    }}
                  />
                  <div
                    className="h-full bg-[var(--status-bear)]"
                    style={{
                      width: `${(metrics.grossLoss / (metrics.grossWin + metrics.grossLoss || 1)) * 100}%`,
                    }}
                  />
                </>
              )}
            </div>
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>
                {metrics.grossWin === 0 && metrics.grossLoss === 0
                  ? '50% Win / 50% Loss'
                  : `${Math.round(
                      (metrics.grossWin / (metrics.grossWin + metrics.grossLoss || 1)) * 100
                    )}% Win / ${Math.round(
                      (metrics.grossLoss / (metrics.grossWin + metrics.grossLoss || 1)) * 100
                    )}% Loss`}
              </span>
              <span className="font-mono font-semibold tabular-nums">PF {metrics.profitFactor}</span>
            </div>
          </div>
        </Panel>
      </div>

      {/* Capital Equity Growth Curve */}
      <Panel padding="md" id="equity-curve">
        <div className="flex items-center justify-between mb-4 gap-3">
          <div>
            <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--brand-primary)]" />
              <span>Simulated Capital Curve</span>
            </h4>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Chronological ledger growth across closed trades
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs text-[var(--text-secondary)] block">Current Balance</span>
            <span className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {formatINR(user?.virtualBalance || 500000.0)}
            </span>
          </div>
        </div>

        <div className="h-64 w-full text-xs">
          {equityCurveData.length <= 1 ? (
            <EmptyState
              title="No closed trades in this period"
              description="Complete your first closed paper trade to plot your capital growth curve."
              icon={<Activity className="w-5 h-5" />}
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={equityCurveData}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#18A974" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#18A974" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="name"
                  stroke="var(--text-muted)"
                  tickLine={false}
                  axisLine={false}
                  dy={8}
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                />
                <YAxis
                  stroke="var(--text-muted)"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => formatINRCompact(val, 0)}
                  width={68}
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      const balanceVal = payload[0].value as number;
                      const base = user?.initialBalance || 500000.0;
                      const changeVal = ((balanceVal - base) / base) * 100;
                      return (
                        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 rounded-xl shadow-[var(--shadow-modal)] space-y-1">
                          <p className="text-xs font-semibold text-[var(--text-secondary)] font-mono">
                            {data.name}
                          </p>
                          <p className="text-sm font-bold text-[var(--text-primary)] font-mono tabular-nums">
                            {formatINR(balanceVal)}
                          </p>
                          <div className="flex items-center gap-2 pt-0.5 text-xs font-mono tabular-nums">
                            <span
                              className={
                                data.pnl >= 0
                                  ? 'text-[var(--status-bull)] font-semibold'
                                  : 'text-[var(--status-bear)] font-semibold'
                              }
                            >
                              {data.formattedPnl}
                            </span>
                            <span className="text-[var(--text-muted)]">|</span>
                            <span
                              className={
                                changeVal >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                              }
                            >
                              {formatPercent(changeVal)}
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="balance"
                  stroke="#18A974"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorBalance)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Panel>

      {/* Direction Stats & Mindset Correlations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Panel padding="md" className="md:col-span-1 space-y-4">
          <SectionHeader
            title="Direction Breakdown"
            subtitle="Performance by long vs short bias"
            action={<PieChart className="w-4 h-4 text-[var(--brand-primary)]" />}
          />

          <div className="space-y-3">
            {directionData.map((dir) => (
              <div
                key={dir.name}
                className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5 rounded-xl space-y-2.5"
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{dir.name}</span>
                  <span className="text-xs bg-[var(--brand-subtle)] text-[var(--brand-primary)] font-mono font-semibold px-2 py-0.5 rounded-md">
                    {dir.count} {dir.count === 1 ? 'trade' : 'trades'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[var(--border-subtle)]">
                  <div>
                    <span className="text-xs text-[var(--text-secondary)] block">Win Rate</span>
                    <span className="font-semibold text-[var(--text-primary)] font-mono tabular-nums">
                      {dir.winRate}%
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-[var(--text-secondary)] block">Net P&amp;L</span>
                    <span
                      className={`font-semibold font-mono tabular-nums ${
                        dir.netPnl >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                      }`}
                    >
                      {formatSignedINR(dir.netPnl, 0)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel padding="md" className="md:col-span-2 space-y-4">
          <SectionHeader
            title="Mindset & Emotion Correlation"
            subtitle="Average trading results categorized by journal emotion tags"
            action={<Brain className="w-4 h-4 text-[var(--status-warn)]" />}
          />

          {psychologyInsights.length === 0 ? (
            <EmptyState
              title="Ready to map your trading psychology?"
              description="Attach mindset tags (FOMO, Patient, Disciplined) inside your Trading Journal to generate correlation statistics."
              icon={<Sparkles className="w-5 h-5" />}
            />
          ) : (
            <div className="space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
              {psychologyInsights.map((item) => {
                const isProfitable = item.avgPnl >= 0;
                return (
                  <div
                    key={item.emotion}
                    className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 rounded-xl text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          item.emotion === 'Disciplined' || item.emotion === 'Patient'
                            ? 'bg-[var(--status-bull)]'
                            : item.emotion === 'FOMO' || item.emotion === 'Greedy' || item.emotion === 'Revenge'
                            ? 'bg-[var(--status-bear)]'
                            : 'bg-[var(--status-warn)]'
                        }`}
                      />
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {item.emotion}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] font-mono shrink-0">
                        ({item.count})
                      </span>
                    </div>

                    <div className="flex items-center gap-5 text-right shrink-0">
                      <div>
                        <span className="text-xs text-[var(--text-secondary)] block">Win Rate</span>
                        <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                          {item.winRate}%
                        </span>
                      </div>
                      <div className="min-w-[84px]">
                        <span className="text-xs text-[var(--text-secondary)] block">Avg. Return</span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            isProfitable ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                          }`}
                        >
                          {formatSignedINR(item.avgPnl, 0)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Cognitive Advisor Callout */}
          <div className="bg-[var(--brand-subtle)] border border-[var(--brand-primary)]/20 rounded-xl p-3.5 flex gap-3 items-start">
            <Info className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[var(--brand-primary)] block">
                Cognitive Mindset Summary
              </span>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {cognitiveAdvice.split(/(\*\*.*?\*\*)/g).map((part, idx) =>
                  part.startsWith('**') && part.endsWith('**') ? (
                    <strong key={idx} className="text-[var(--text-primary)] font-semibold">
                      {part.slice(2, -2)}
                    </strong>
                  ) : (
                    <React.Fragment key={idx}>{part}</React.Fragment>
                  )
                )}
              </p>
            </div>
          </div>
        </Panel>
      </div>

      {/* AI Performance Review (Explains verified computed metrics) */}
      <Panel padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--brand-primary)]" />
            <div>
              <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Performance Review
              </h4>
              <p className="text-xs text-[var(--text-secondary)]">
                Qualitative assessment grounded strictly in your computed statistics above
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={isAiReviewing || metrics.totalTrades === 0}
            onClick={handleGeneratePerformanceReview}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isAiReviewing ? 'Analyzing...' : aiReview ? 'Refresh Review' : 'Explain My Performance'}</span>
          </Button>
        </div>

        {metrics.totalTrades === 0 && (
          <EmptyState
            title="No closed trades to analyze"
            description="Complete at least one paper trade in this filter window to generate an AI performance review."
            icon={<BarChart2 className="w-5 h-5" />}
          />
        )}

        {aiReviewError && (
          <div className="flex items-center justify-between gap-3 bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/30 text-[var(--status-bear)] rounded-xl px-4 py-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{aiReviewError}</span>
            </div>
            <Button variant="secondary" size="sm" onClick={handleGeneratePerformanceReview}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        )}

        {aiReview && (
          <div className="space-y-3 text-xs">
            <p className="text-[var(--text-primary)] leading-relaxed bg-[var(--bg-elevated)]/50 border border-[var(--border-subtle)] rounded-xl p-3.5">
              {aiReview.executiveSummary}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {aiReview.strengths.length > 0 && (
                <div className="bg-[var(--status-bull-bg)] border border-[var(--status-bull)]/15 rounded-xl p-3.5 space-y-1.5">
                  <span className="font-semibold text-[var(--status-bull)] block">Observed Strengths</span>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--text-primary)]">
                    {aiReview.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {aiReview.improvementAreas.length > 0 && (
                <div className="bg-[var(--status-warn-bg)] border border-[var(--status-warn)]/15 rounded-xl p-3.5 space-y-1.5">
                  <span className="font-semibold text-[var(--status-warn)] block">Areas to Tighten</span>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--text-primary)]">
                    {aiReview.improvementAreas.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            {aiReview.nextSessionFocus && (
              <div className="bg-[var(--brand-subtle)] border border-[var(--brand-primary)]/20 rounded-xl p-3.5">
                <span className="font-semibold text-[var(--brand-primary)] block mb-0.5">
                  Next Session Priority
                </span>
                <p className="text-[var(--text-primary)] leading-relaxed">{aiReview.nextSessionFocus}</p>
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
});
