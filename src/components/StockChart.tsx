/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { useMainApp, useActiveAsset, useMarketData } from '../store';
import { getApiUrl } from '../config';
import { Activity, BarChart2, Layers, Maximize2, Minimize2, ShieldCheck } from 'lucide-react';
import {
  Candle,
  StockChartProps,
  Timeframe,
  computeAllIndicators,
} from './chart/indicators';
import { NativeTechnicalGauge } from './chart/TechnicalGauge';
import { TradingViewChart } from './chart/TradingViewChart';
import { formatINR, formatPercent } from '../utils/currency';
import { Button, Panel, SegmentedControl } from './ui';

export { NativeTechnicalGauge } from './chart/TechnicalGauge';
export { TradingViewChart } from './chart/TradingViewChart';
export type { Candle, StockChartProps, Timeframe } from './chart/indicators';

const TickerItem = React.memo<{ symbol: string; ltp: number; change: number }>(
  ({ symbol, ltp, change }) => {
    const isPositive = change >= 0;
    return (
      <div className="inline-flex items-center space-x-2 px-5 border-r border-[var(--border-subtle)] text-xs">
        <span className="font-semibold text-[var(--text-primary)]">{symbol}</span>
        <span className="text-[var(--text-secondary)] font-mono tabular-nums">
          {formatINR(ltp)}
        </span>
        <span
          className={`font-mono font-semibold tabular-nums flex items-center gap-0.5 ${
            isPositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
          }`}
        >
          {isPositive ? '▲' : '▼'}
          {Math.abs(change).toFixed(2)}%
        </span>
      </div>
    );
  }
);

export const NativeTickerTape: React.FC = React.memo(() => {
  const { instruments } = useMarketData();

  const majorInstruments = React.useMemo(() => {
    const list = instruments.filter((inst) =>
      [
        'NIFTY 50',
        'BANKNIFTY',
        'SENSEX',
        'RELIANCE',
        'TCS',
        'HDFCBANK',
        'INFY',
        'SBIN',
        'ICICIBANK',
        'BHARTIARTL',
      ].includes(inst.symbol)
    );
    return list.length > 0 ? list : instruments.slice(0, 8);
  }, [instruments]);

  return (
    <div className="w-full bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] py-1.5 z-40 relative overflow-hidden select-none">
      <div className="flex w-max whitespace-nowrap animate-marquee">
        {[...majorInstruments, ...majorInstruments, ...majorInstruments].map((inst, index) => (
          <TickerItem
            key={`${inst.symbol}-${index}`}
            symbol={inst.symbol}
            ltp={inst.ltp}
            change={inst.change}
          />
        ))}
      </div>
    </div>
  );
});

const StockChartBase: React.FC<StockChartProps> = ({
  asset,
  height = 240,
  showControls = true,
}) => {
  const { theme } = useMainApp();
  const { selectedAsset } = useActiveAsset();

  const activeAsset = asset || selectedAsset;

  const [timeframe, setTimeframe] = useState<Timeframe>('5m');
  const [chartType, setChartType] = useState<'candle' | 'area'>('candle');
  const [isExpanded, setIsExpanded] = useState(false);

  const [showEMA, setShowEMA] = useState(true);
  const [showSMA, setShowSMA] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showSupertrend, setShowSupertrend] = useState(false);
  const [showVWAP, setShowVWAP] = useState(false);
  const [showEma50_200, setShowEma50_200] = useState(false);

  const [emaPeriod, setEmaPeriod] = useState<number>(8);
  const [smaPeriod, setSmaPeriod] = useState<number>(15);
  const [bbPeriod, setBbPeriod] = useState<number>(20);

  const [candles, setCandles] = useState<Candle[]>([]);
  const [candleSource, setCandleSource] = useState<'live' | 'fallback'>('live');
  const containerRef = useRef<HTMLDivElement>(null);
  const previousAssetPrice = useRef<number>(activeAsset.ltp);
  const previousAssetSymbol = useRef<string>(activeAsset.symbol);
  const lastTickTimeRef = useRef<number>(0);

  const computeIndicators = useCallback(
    (rawCandles: Candle[], inPlace = false) =>
      computeAllIndicators(rawCandles, emaPeriod, smaPeriod, bbPeriod, inPlace),
    [emaPeriod, smaPeriod, bbPeriod]
  );

  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExpanded]);

  useEffect(() => {
    let isMounted = true;
    const symbol = activeAsset.symbol;
    const ltp = activeAsset.ltp;
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const loadCandles = async () => {
      try {
        const savedToken = localStorage.getItem('upstox_user_access_token');
        const headers: Record<string, string> = {};
        if (savedToken && savedToken.trim().length > 15) {
          headers['X-Upstox-Access-Token'] = savedToken.trim();
        }
        if (symbol.includes(' CE') || symbol.includes(' PE')) {
          throw new Error('Options use simulated history');
        }
        timeoutId = setTimeout(() => controller.abort(), 12000);
        const res = await fetch(
          getApiUrl(
            `/api/integrations/upstox/candles?symbol=${encodeURIComponent(
              symbol
            )}&timeframe=${timeframe}`
          ),
          { headers, signal: controller.signal }
        );
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        if (!res.ok) throw new Error('Network error loading candles');
        const candlesText = await res.text();
        let data: any = {};
        try {
          data = JSON.parse(candlesText);
        } catch {
          // ignore
        }
        if (data.success && data.candles && data.candles.length > 0) {
          if (isMounted) {
            setCandleSource('live');
            setCandles(computeIndicators(data.candles));
            previousAssetPrice.current = ltp;
            previousAssetSymbol.current = symbol;
          }
          return;
        }
      } catch (err: any) {
        if (!isMounted || controller.signal.aborted && err?.name === 'AbortError') {
          return;
        }
        console.warn('Using reference history fallback for chart candles:', err);
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
      }

      if (!isMounted) return;
      setCandleSource('fallback');

      const timeframeConfig: Record<Timeframe, { seedOffset: number; varianceMultiplier: number }> =
        {
          '1m': { seedOffset: 120, varianceMultiplier: 0.001 },
          '5m': { seedOffset: 340, varianceMultiplier: 0.002 },
          '15m': { seedOffset: 560, varianceMultiplier: 0.0045 },
          '1h': { seedOffset: 780, varianceMultiplier: 0.008 },
          '1D': { seedOffset: 990, varianceMultiplier: 0.018 },
        };

      const config = timeframeConfig[timeframe] || { seedOffset: 0, varianceMultiplier: 0.003 };

      let seed =
        symbol.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + config.seedOffset;
      const random = () => {
        const x = Math.sin(seed++) * 10000;
        return x - Math.floor(x);
      };

      const count = 35;
      const generatedCandles: Candle[] = [];
      const variance = ltp * config.varianceMultiplier;

      const now = new Date();
      let currentClose = ltp;

      for (let i = count - 1; i >= 0; i--) {
        const step = (random() - 0.5) * variance;
        const close = Number(currentClose.toFixed(2));
        let open = Number((currentClose - step).toFixed(2));

        if (open < ltp * 0.7) open = Number((ltp * 0.7).toFixed(2));
        if (open > ltp * 1.3) open = Number((ltp * 1.3).toFixed(2));

        const high = Number((Math.max(open, close) + random() * (variance * 0.4)).toFixed(2));
        const low = Number((Math.min(open, close) - random() * (variance * 0.4)).toFixed(2));
        const volume = Math.round(100000 + random() * 800000);

        let timeStr = '';
        if (timeframe === '1D') {
          const d = new Date(now);
          d.setDate(d.getDate() - (count - 1 - i));
          timeStr = d.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            timeZone: 'Asia/Kolkata',
          });
        } else {
          const m = new Date(now);
          const minsToSubtract =
            (count - 1 - i) *
            (timeframe === '1m' ? 1 : timeframe === '5m' ? 5 : timeframe === '15m' ? 15 : 60);
          m.setMinutes(m.getMinutes() - minsToSubtract);
          timeStr = m.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: 'Asia/Kolkata',
          });
        }

        generatedCandles.unshift({
          time: timeStr,
          open,
          high,
          low,
          close,
          volume,
        });

        currentClose = open;
      }

      setCandles(computeIndicators(generatedCandles));
      previousAssetPrice.current = ltp;
      previousAssetSymbol.current = symbol;
    };

    loadCandles();

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      controller.abort();
    };
  }, [activeAsset.symbol, timeframe, computeIndicators]);

  useEffect(() => {
    const currentLtp = activeAsset.ltp;

    if (typeof currentLtp !== 'number' || isNaN(currentLtp)) {
      return;
    }

    if (activeAsset.symbol !== previousAssetSymbol.current) {
      previousAssetSymbol.current = activeAsset.symbol;
      previousAssetPrice.current = currentLtp;
      return;
    }

    if (Object.is(currentLtp, previousAssetPrice.current)) {
      return;
    }

    const now = performance.now();
    if (now - lastTickTimeRef.current < 350) {
      previousAssetPrice.current = currentLtp;
      return;
    }
    lastTickTimeRef.current = now;
    previousAssetPrice.current = currentLtp;

    startTransition(() => {
      setCandles((prev) => {
        if (prev.length === 0) return prev;
        const lastCandle = prev[prev.length - 1];
        if (
          lastCandle &&
          lastCandle.close === currentLtp &&
          currentLtp <= lastCandle.high &&
          currentLtp >= lastCandle.low
        ) {
          return prev;
        }
        const updated = [...prev];
        const updatedLast = { ...lastCandle };

        updatedLast.close = currentLtp;
        if (currentLtp > updatedLast.high) updatedLast.high = currentLtp;
        if (currentLtp < updatedLast.low) updatedLast.low = currentLtp;

        updated[updated.length - 1] = updatedLast;

        return computeIndicators(updated, true);
      });
    });
  }, [activeAsset.ltp, activeAsset.symbol, computeIndicators]);

  const activeChange = activeAsset.change;
  const isPositive = activeChange >= 0;

  return (
    <Panel ref={containerRef} padding="md" className="space-y-4">
      {/* Top Header - Asset details & Chart engine controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3">
          <div
            className={`p-2 rounded-lg shrink-0 ${
              isPositive
                ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
            }`}
          >
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-[var(--text-primary)] font-mono">
                {activeAsset.symbol}
              </h3>
              <span className="text-xs text-[var(--text-secondary)]">{activeAsset.name}</span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-base font-bold text-[var(--text-primary)] font-mono tabular-nums leading-none">
                {formatINR(activeAsset.ltp)}
              </span>
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  isPositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                }`}
              >
                {formatPercent(activeChange)}
              </span>
              <span
                className={`text-[11px] font-mono px-1.5 py-0.5 rounded border ${
                  candleSource === 'live'
                    ? 'text-[var(--status-bull)] bg-[var(--status-bull-bg)] border-[var(--status-bull)]/20'
                    : 'text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                }`}
              >
                {candleSource === 'live' ? 'Upstox Candles' : 'Reference Candles'}
              </span>
            </div>
          </div>
        </div>

        {/* Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            value={timeframe}
            onChange={setTimeframe}
            items={[
              { key: '1m', label: '1m' },
              { key: '5m', label: '5m' },
              { key: '15m', label: '15m' },
              { key: '1h', label: '1h' },
              { key: '1D', label: '1D' },
            ]}
          />

          <SegmentedControl
            value={chartType}
            onChange={setChartType}
            items={[
              { key: 'candle', label: 'Candles' },
              { key: 'area', label: 'Area' },
            ]}
          />

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsExpanded(true)}
            title="Open Fullscreen Chart Terminal"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
            <span>Maximize</span>
          </Button>
        </div>
      </div>

      {/* Main Chart Viewport + Technical Gauge */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 items-start">
        <div
          className={`col-span-1 ${showControls ? 'xl:col-span-3' : 'xl:col-span-4'} relative`}
          style={{ height: `${height}px` }}
        >
          <TradingViewChart
            theme={theme}
            symbol={activeAsset.symbol}
            timeframe={timeframe}
            candles={candles}
            chartType={chartType}
            showEMA={showEMA}
            showSMA={showSMA}
            showBB={showBB}
            showVolume={showVolume}
            isPositive={isPositive}
            emaPeriod={emaPeriod}
            smaPeriod={smaPeriod}
            bbPeriod={bbPeriod}
            showSupertrend={showSupertrend}
            showVWAP={showVWAP}
            showEma50_200={showEma50_200}
          />
        </div>

        {showControls && (
          <div className="col-span-1 flex flex-col gap-2.5 h-full">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1">
              <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <BarChart2 className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                <span>Technical Gauge</span>
              </span>
              <span className="bg-[var(--brand-subtle)] text-[var(--brand-primary)] font-medium px-2 py-0.5 rounded-md text-xs font-mono">
                {timeframe}
              </span>
            </div>

            <NativeTechnicalGauge
              candles={candles}
              activeAsset={activeAsset}
              height={height - 28}
            />
          </div>
        )}
      </div>

      {/* Indicators Toolbar */}
      {showControls && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[var(--text-secondary)] flex items-center gap-1 mr-1">
              <Layers className="w-3.5 h-3.5" /> Indicators:
            </span>

            {/* EMA */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors ${
                showEMA
                  ? 'bg-[var(--brand-subtle)] border-[var(--brand-primary)] text-[var(--brand-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setShowEMA(!showEMA)}
                className="flex items-center gap-1.5 font-semibold cursor-pointer"
              >
                <span>EMA</span>
              </button>
              <input
                type="number"
                min="2"
                max="200"
                value={emaPeriod ?? 8}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 2 && val <= 200) setEmaPeriod(val);
                }}
                className="w-10 text-center bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded font-mono text-xs text-[var(--text-primary)] focus:outline-none py-0.5"
                title="EMA Period"
                onClick={(e) => e.stopPropagation()}
              />
            </div>

            {/* SMA */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors ${
                showSMA
                  ? 'bg-[var(--status-warn-bg)] border-[var(--status-warn)] text-[var(--status-warn)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setShowSMA(!showSMA)}
                className="flex items-center gap-1.5 font-semibold cursor-pointer"
              >
                <span>SMA</span>
              </button>
              <input
                type="number"
                min="2"
                max="200"
                value={smaPeriod ?? 15}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 2 && val <= 200) setSmaPeriod(val);
                }}
                className="w-10 text-center bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded font-mono text-xs text-[var(--text-primary)] focus:outline-none py-0.5"
                title="SMA Period"
                onClick={(e) => e.stopPropagation()}
              />
            </div>

            {/* Bollinger Bands */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors ${
                showBB
                  ? 'bg-[var(--brand-subtle)] border-[var(--brand-primary)] text-[var(--brand-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setShowBB(!showBB)}
                className="flex items-center gap-1.5 font-semibold cursor-pointer"
              >
                <span>Bollinger</span>
              </button>
              <input
                type="number"
                min="2"
                max="200"
                value={bbPeriod ?? 20}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 2 && val <= 200) setBbPeriod(val);
                }}
                className="w-10 text-center bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded font-mono text-xs text-[var(--text-primary)] focus:outline-none py-0.5"
                title="Bollinger Period"
                onClick={(e) => e.stopPropagation()}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowSupertrend(!showSupertrend)}
              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer font-semibold ${
                showSupertrend
                  ? 'bg-[var(--status-warn-bg)] border-[var(--status-warn)] text-[var(--status-warn)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Supertrend
            </button>

            <button
              type="button"
              onClick={() => setShowVWAP(!showVWAP)}
              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer font-semibold ${
                showVWAP
                  ? 'bg-[var(--brand-subtle)] border-[var(--brand-primary)] text-[var(--brand-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              VWAP
            </button>

            <button
              type="button"
              onClick={() => setShowEma50_200(!showEma50_200)}
              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer font-semibold ${
                showEma50_200
                  ? 'bg-[var(--brand-subtle)] border-[var(--brand-primary)] text-[var(--brand-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              EMA 50 &amp; 200
            </button>

            <button
              type="button"
              onClick={() => setShowVolume(!showVolume)}
              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer font-semibold ${
                showVolume
                  ? 'bg-[var(--brand-subtle)] border-[var(--brand-primary)] text-[var(--brand-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Volume
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[var(--text-secondary)] shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--status-bull)]" />
            <span>Live price feed &amp; indicators</span>
          </div>
        </div>
      )}

      {/* Fullscreen Terminal Modal */}
      {isExpanded && (
        <div className="fixed inset-0 z-50 bg-[var(--bg-app)] flex flex-col p-4 md:p-6 space-y-4 overflow-y-auto md:overflow-hidden">
          <Panel
            padding="sm"
            className="flex flex-col lg:flex-row lg:items-center justify-between shrink-0 gap-4"
          >
            <div className="flex items-center gap-3">
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  isPositive
                    ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                    : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
                }`}
              >
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-base font-bold text-[var(--text-primary)] font-mono leading-none">
                    {activeAsset.symbol}
                  </h3>
                  <span className="text-xs text-[var(--text-secondary)]">{activeAsset.name}</span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-sm font-bold text-[var(--text-primary)] font-mono tabular-nums leading-none">
                    {formatINR(activeAsset.ltp)}
                  </span>
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums ${
                      isPositive ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                    }`}
                  >
                    {formatPercent(activeChange)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <SegmentedControl
                value={timeframe}
                onChange={setTimeframe}
                items={[
                  { key: '1m', label: '1m' },
                  { key: '5m', label: '5m' },
                  { key: '15m', label: '15m' },
                  { key: '1h', label: '1h' },
                  { key: '1D', label: '1D' },
                ]}
              />

              <SegmentedControl
                value={chartType}
                onChange={setChartType}
                items={[
                  { key: 'candle', label: 'Candles' },
                  { key: 'area', label: 'Area' },
                ]}
              />

              <Button
                variant="danger-subtle"
                size="sm"
                onClick={() => setIsExpanded(false)}
                title="Exit Fullscreen (Esc)"
              >
                <Minimize2 className="w-4 h-4" />
                <span>Minimize Chart</span>
                <span className="hidden xl:inline text-xs opacity-70 font-mono">ESC</span>
              </Button>
            </div>
          </Panel>

          <div className="flex-1 min-h-[420px] md:min-h-0">
            <TradingViewChart
              theme={theme}
              symbol={activeAsset.symbol}
              timeframe={timeframe}
              candles={candles}
              chartType={chartType}
              showEMA={showEMA}
              showSMA={showSMA}
              showBB={showBB}
              showVolume={showVolume}
              isPositive={isPositive}
              isExpanded={true}
              onCloseExpanded={() => setIsExpanded(false)}
              showSupertrend={showSupertrend}
              showVWAP={showVWAP}
              showEma50_200={showEma50_200}
              emaPeriod={emaPeriod}
              smaPeriod={smaPeriod}
              bbPeriod={bbPeriod}
            />
          </div>
        </div>
      )}
    </Panel>
  );
};

export const StockChart = React.memo(StockChartBase, (prevProps, nextProps) => {
  if (prevProps.height !== nextProps.height) return false;
  if (prevProps.showControls !== nextProps.showControls) return false;
  if (prevProps.asset?.symbol !== nextProps.asset?.symbol) return false;
  if (prevProps.asset?.ltp !== nextProps.asset?.ltp) return false;
  if (prevProps.asset?.sparkline?.length !== nextProps.asset?.sparkline?.length) return false;
  return true;
});
