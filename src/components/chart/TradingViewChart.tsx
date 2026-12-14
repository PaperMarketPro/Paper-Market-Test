/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getApiUrl } from '../../config';
import { getAiRequestHeaders } from '../../utils/aiHeaders';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  Eye,
  BarChart2,
  Layers,
  Sparkles,
  BookOpen,
  Trash2,
  Minimize2,
  Type,
  Target,
  Palette,
  Percent,
  GitCommit,
  X,
} from 'lucide-react';
import {
  createChart,
  ColorType,
  CrosshairMode,
  UTCTimestamp,
  CandlestickSeries,
  AreaSeries,
  HistogramSeries,
  LineSeries,
} from 'lightweight-charts';
import {
  Candle,
  Timeframe,
  enrichCandlesWithTimestamps,
  calculateRSI,
  calculateMACD,
  findSupportResistanceLevels,
} from './indicators';
import { formatINR } from '../../utils/currency';
import { Button } from '../ui';

export interface TradingViewChartProps {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
  chartType: 'candle' | 'area';
  showEMA: boolean;
  showSMA: boolean;
  showBB: boolean;
  showVolume: boolean;
  isPositive: boolean;
  isExpanded?: boolean;
  onCloseExpanded?: () => void;
  emaPeriod?: number;
  smaPeriod?: number;
  bbPeriod?: number;
  showSupertrend: boolean;
  showVWAP: boolean;
  showEma50_200: boolean;
  theme?: 'light' | 'dark';
}

type ChartSurfaceTheme = 'obsidian' | 'forest' | 'graphite' | 'light';

export const TradingViewChart: React.FC<TradingViewChartProps> = React.memo(
  ({
    symbol,
    timeframe,
    candles,
    chartType,
    showEMA,
    showSMA,
    showBB,
    showVolume,
    isPositive,
    isExpanded,
    onCloseExpanded,
    emaPeriod = 20,
    smaPeriod = 50,
    bbPeriod = 20,
    showSupertrend,
    showVWAP,
    showEma50_200,
    theme = 'dark',
  }) => {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const rsiContainerRef = useRef<HTMLDivElement>(null);
    const macdContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<any>(null);
    const rsiChartRef = useRef<any>(null);
    const macdChartRef = useRef<any>(null);
    const candlestickSeriesRef = useRef<any>(null);
    const areaSeriesRef = useRef<any>(null);
    const volumeSeriesRef = useRef<any>(null);
    const emaSeriesRef = useRef<any>(null);
    const smaSeriesRef = useRef<any>(null);
    const bbUpperSeriesRef = useRef<any>(null);
    const bbLowerSeriesRef = useRef<any>(null);
    const bbBasisSeriesRef = useRef<any>(null);
    const lastCandlesRef = useRef<any[]>([]);

    const [activeTool, setActiveTool] = useState<
      | 'cursor'
      | 'draw-support'
      | 'draw-resistance'
      | 'draw-fib-start'
      | 'draw-fib-end'
      | 'draw-marker'
      | 'risk-reward-entry'
      | 'risk-reward-target'
      | 'risk-reward-sl'
      | 'draw-trendline-start'
      | 'draw-trendline-end'
    >('cursor');
    const [customLines, setCustomLines] = useState<
      { id: string; price: number; type: 'support' | 'resistance' }[]
    >([]);
    const [trendlineStart, setTrendlineStart] = useState<{ time: number; price: number } | null>(
      null
    );
    const [trendlines, setTrendlines] = useState<
      { id: string; start: { time: number; price: number }; end: { time: number; price: number } }[]
    >([]);
    const [showAutoSR, setShowAutoSR] = useState(false);
    const [showRSI, setShowRSI] = useState(false);
    const [showMACD, setShowMACD] = useState(false);
    const [chartTheme, setChartTheme] = useState<ChartSurfaceTheme>(
      theme === 'light' ? 'light' : 'obsidian'
    );

    useEffect(() => {
      if (theme === 'light') {
        setChartTheme((prev) => (prev === 'light' ? prev : 'light'));
      } else if (theme === 'dark') {
        setChartTheme((prev) => (prev === 'light' ? 'obsidian' : prev));
      }
    }, [theme]);

    const [fibStartPrice, setFibStartPrice] = useState<number | null>(null);
    const [fibLevelsList, setFibLevelsList] = useState<
      { id: string; start: number; end: number }[]
    >([]);

    const [rrEntryPrice, setRREntryPrice] = useState<number | null>(null);
    const [rrTargetPrice, setRRTargetPrice] = useState<number | null>(null);
    const [rrSetup, setRRSetup] = useState<{ entry: number; target: number; sl: number } | null>(
      null
    );

    const [customMarkers, setCustomMarkers] = useState<any[]>([]);
    const [markerText, setMarkerText] = useState<string>('BREAKOUT');

    const [showPatternMarkers, setShowPatternMarkers] = useState(true);
    const [showAIAdvisor, setShowAIAdvisor] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [analysisResult, setAnalysisResult] = useState<string>('');
    const [advisorQuestion, setAdvisorQuestion] = useState<string>('');
    const [analysisSteps, setAnalysisSteps] = useState<string>('');

    const handleRunChartAnalysis = async (customQuestion?: string) => {
      if (isAnalyzing) return;
      setIsAnalyzing(true);
      setAnalysisResult('');

      const steps = [
        'Gathering latest candle tick feeds...',
        'Calculating technical indicator levels...',
        'Auditing custom support & trendlines...',
        'Analyzing candlestick pattern confluence...',
        'Structuring technical confluence review...',
        'Querying AI Quantitative Analyst...',
      ];

      let stepIdx = 0;
      setAnalysisSteps(steps[0]);
      const stepInterval = setInterval(() => {
        stepIdx++;
        if (stepIdx < steps.length) {
          setAnalysisSteps(steps[stepIdx]);
        }
      }, 1100);

      try {
        const headers = await getAiRequestHeaders();
        const res = await fetch(getApiUrl('/api/coach/analyze-chart'), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            symbol,
            timeframe,
            candles,
            customLines,
            trendlines,
            fibLevelsList,
            rrSetup,
            userQuestion: customQuestion !== undefined ? customQuestion : advisorQuestion,
          }),
        });
        const resText = await res.text();
        let data: any = {};
        try {
          data = JSON.parse(resText);
        } catch {
          // ignore invalid json
        }
        if (!res.ok || !data.analysis) {
          throw new Error(data.error || 'Analysis failed to load.');
        }
        setAnalysisResult(data.analysis);
        if (customQuestion === undefined) {
          setAdvisorQuestion('');
        }
      } catch (e: any) {
        setAnalysisResult(
          `### Analysis Unavailable\n${e?.message || 'Failed to reach the AI Technical Analysis endpoint. Please retry.'}`
        );
      } finally {
        clearInterval(stepInterval);
        setIsAnalyzing(false);
      }
    };

    const themeConfig = useMemo(() => {
      switch (chartTheme) {
        case 'forest':
          return {
            background: '#08140F',
            grid: 'rgba(24, 169, 116, 0.05)',
            textColor: '#A7F3D0',
          };
        case 'graphite':
          return {
            background: '#141716',
            grid: 'rgba(255, 255, 255, 0.03)',
            textColor: '#A3ABA6',
          };
        case 'light':
          return {
            background: '#FFFFFF',
            grid: 'rgba(20, 24, 21, 0.05)',
            textColor: '#4A524D',
          };
        case 'obsidian':
        default:
          return {
            background: '#0D0F0E',
            grid: 'rgba(255, 255, 255, 0.03)',
            textColor: '#9CA39F',
          };
      }
    }, [chartTheme]);

    const activeToolRef = useRef(activeTool);
    useEffect(() => {
      activeToolRef.current = activeTool;
    }, [activeTool]);

    // Reset drawings, AI advisor notes, and candle cache whenever symbol changes
    useEffect(() => {
      lastCandlesRef.current = [];
      setCustomLines([]);
      setTrendlines([]);
      setTrendlineStart(null);
      setFibLevelsList([]);
      setFibStartPrice(null);
      setRRSetup(null);
      setRREntryPrice(null);
      setRRTargetPrice(null);
      setCustomMarkers([]);
      setAnalysisResult('');
      setAnalysisSteps('');
    }, [symbol]);

    useEffect(() => {
      if (!chartContainerRef.current) return;

      const isLight = chartTheme === 'light';
      const borderCol = isLight ? 'rgba(20, 24, 21, 0.1)' : 'rgba(255, 255, 255, 0.08)';
      const crosshairCol = isLight ? 'rgba(20, 24, 21, 0.2)' : 'rgba(255, 255, 255, 0.18)';
      const labelBg = isLight ? '#141815' : '#1E2321';

      const chart = createChart(chartContainerRef.current, {
        layout: {
          background: { type: ColorType.Solid, color: themeConfig.background },
          textColor: themeConfig.textColor,
          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        },
        grid: {
          vertLines: { color: themeConfig.grid },
          horzLines: { color: themeConfig.grid },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: {
            color: crosshairCol,
            width: 1,
            style: 3,
            labelBackgroundColor: labelBg,
          },
          horzLine: {
            color: crosshairCol,
            width: 1,
            style: 3,
            labelBackgroundColor: labelBg,
          },
        },
        rightPriceScale: {
          borderColor: borderCol,
          alignLabels: true,
        },
        timeScale: {
          borderColor: borderCol,
          timeVisible: true,
          secondsVisible: false,
        },
      });

      chartRef.current = chart;

      if (candles.length === 0) {
        const handleResize = () => {
          if (chartContainerRef.current) {
            chart.applyOptions({
              width: chartContainerRef.current.clientWidth,
              height: chartContainerRef.current.clientHeight,
            });
          }
        };
        window.addEventListener('resize', handleResize);
        const resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(chartContainerRef.current);

        return () => {
          window.removeEventListener('resize', handleResize);
          resizeObserver.disconnect();
          chart.remove();
          chartRef.current = null;
        };
      }

      const enrichedCandles = enrichCandlesWithTimestamps(candles, timeframe, symbol);

      const greenColor = '#16A34A';
      const redColor = '#DC2626';
      let activeSeries: any = null;

      if (chartType === 'candle') {
        const candlestickSeries = chart.addSeries(CandlestickSeries, {
          upColor: greenColor,
          downColor: redColor,
          borderUpColor: greenColor,
          borderDownColor: redColor,
          wickUpColor: greenColor,
          wickDownColor: redColor,
        });
        candlestickSeriesRef.current = candlestickSeries;
        activeSeries = candlestickSeries;

        const seriesData = enrichedCandles.map((c) => ({
          time: c.timestamp as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }));
        candlestickSeries.setData(seriesData);
      } else {
        const areaSeries = chart.addSeries(AreaSeries, {
          lineColor: isPositive ? '#18A974' : redColor,
          topColor: isPositive ? 'rgba(24, 169, 116, 0.22)' : 'rgba(220, 38, 38, 0.2)',
          bottomColor: 'rgba(13, 15, 14, 0)',
          lineWidth: 2,
        });
        areaSeriesRef.current = areaSeries;
        activeSeries = areaSeries;

        const seriesData = enrichedCandles.map((c) => ({
          time: c.timestamp as UTCTimestamp,
          value: c.close,
        }));
        areaSeries.setData(seriesData);
      }

      if (showVolume) {
        const volumeSeries = chart.addSeries(HistogramSeries, {
          color: isLight ? 'rgba(20, 24, 21, 0.14)' : 'rgba(255, 255, 255, 0.14)',
          priceFormat: {
            type: 'volume',
          },
          priceScaleId: 'volume',
        });
        volumeSeriesRef.current = volumeSeries;

        chart.priceScale('volume').applyOptions({
          scaleMargins: {
            top: 0.8,
            bottom: 0,
          },
        });

        const volumeData = enrichedCandles.map((c) => ({
          time: c.timestamp as UTCTimestamp,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(22, 163, 74, 0.18)' : 'rgba(220, 38, 38, 0.18)',
        }));
        volumeSeries.setData(volumeData);
      }

      if (showEMA) {
        const emaSeries = chart.addSeries(LineSeries, {
          color: '#18A974',
          lineWidth: 2,
          title: `EMA(${emaPeriod})`,
        });
        emaSeriesRef.current = emaSeries;

        const emaData = enrichedCandles
          .filter((c) => c.ema !== undefined)
          .map((c) => ({
            time: c.timestamp as UTCTimestamp,
            value: c.ema!,
          }));
        emaSeries.setData(emaData);
      }

      if (showSMA) {
        const smaSeries = chart.addSeries(LineSeries, {
          color: '#D97706',
          lineWidth: 2,
          title: `SMA(${smaPeriod})`,
        });
        smaSeriesRef.current = smaSeries;

        const smaData = enrichedCandles
          .filter((c) => c.sma !== undefined)
          .map((c) => ({
            time: c.timestamp as UTCTimestamp,
            value: c.sma!,
          }));
        smaSeries.setData(smaData);
      }

      if (showBB) {
        const bbUpperSeries = chart.addSeries(LineSeries, {
          color: '#8B5CF6',
          lineWidth: 1,
          lineStyle: 1,
          title: 'BB Upper',
        });
        bbUpperSeriesRef.current = bbUpperSeries;

        const bbLowerSeries = chart.addSeries(LineSeries, {
          color: '#8B5CF6',
          lineWidth: 1,
          lineStyle: 1,
          title: 'BB Lower',
        });
        bbLowerSeriesRef.current = bbLowerSeries;

        const bbBasisSeries = chart.addSeries(LineSeries, {
          color: 'rgba(139, 92, 246, 0.5)',
          lineWidth: 1,
          title: 'BB Basis',
        });
        bbBasisSeriesRef.current = bbBasisSeries;

        bbUpperSeries.setData(
          enrichedCandles
            .filter((c) => c.bbUpper !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.bbUpper! }))
        );
        bbLowerSeries.setData(
          enrichedCandles
            .filter((c) => c.bbLower !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.bbLower! }))
        );
        bbBasisSeries.setData(
          enrichedCandles
            .filter((c) => c.bbBasis !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.bbBasis! }))
        );
      }

      if (showEma50_200) {
        const ema50Series = chart.addSeries(LineSeries, {
          color: '#EA580C',
          lineWidth: 2,
          title: 'EMA(50)',
        });
        ema50Series.setData(
          enrichedCandles
            .filter((c) => c.ema50 !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.ema50! }))
        );

        const ema200Series = chart.addSeries(LineSeries, {
          color: '#EC4899',
          lineWidth: 2,
          title: 'EMA(200)',
        });
        ema200Series.setData(
          enrichedCandles
            .filter((c) => c.ema200 !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.ema200! }))
        );
      }

      if (showVWAP) {
        const vwapSeries = chart.addSeries(LineSeries, {
          color: '#0D9488',
          lineWidth: 2,
          title: 'VWAP',
        });
        vwapSeries.setData(
          enrichedCandles
            .filter((c) => c.vwap !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.vwap! }))
        );
      }

      if (showSupertrend) {
        const supertrendSeries = chart.addSeries(LineSeries, {
          color: '#F59E0B',
          lineWidth: 2,
          lineStyle: 1,
          title: 'Supertrend',
        });
        supertrendSeries.setData(
          enrichedCandles
            .filter((c) => c.supertrend !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.supertrend! }))
        );
      }

      if (showAutoSR && activeSeries) {
        const levels = findSupportResistanceLevels(enrichedCandles);
        levels.support.forEach((level) => {
          activeSeries.createPriceLine({
            price: level,
            color: '#16A34A',
            lineWidth: 1.5,
            lineStyle: 2,
            axisLabelVisible: true,
            title: 'Auto Support',
          });
        });
        levels.resistance.forEach((level) => {
          activeSeries.createPriceLine({
            price: level,
            color: '#DC2626',
            lineWidth: 1.5,
            lineStyle: 2,
            axisLabelVisible: true,
            title: 'Auto Resistance',
          });
        });
      }

      if (activeSeries) {
        customLines.forEach((cl) => {
          activeSeries.createPriceLine({
            price: cl.price,
            color: cl.type === 'support' ? '#16A34A' : '#DC2626',
            lineWidth: 2,
            lineStyle: 0,
            axisLabelVisible: true,
            title: cl.type === 'support' ? 'Support' : 'Resistance',
          });
        });
      }

      if (activeSeries) {
        fibLevelsList.forEach((fib) => {
          const diff = fib.start - fib.end;
          const ratios = [
            { ratio: 0, color: '#DC2626', label: '0.000 (End)' },
            { ratio: 0.236, color: '#D97706', label: '0.236' },
            { ratio: 0.382, color: '#16A34A', label: '0.382' },
            { ratio: 0.5, color: '#0D9488', label: '0.500' },
            { ratio: 0.618, color: '#18A974', label: '0.618' },
            { ratio: 0.786, color: '#8B5CF6', label: '0.786' },
            { ratio: 1.0, color: '#EC4899', label: '1.000 (Start)' },
          ];
          ratios.forEach((r) => {
            const price = Number((fib.end + diff * r.ratio).toFixed(2));
            activeSeries.createPriceLine({
              price,
              color: r.color,
              lineWidth: 1.5,
              lineStyle: 1,
              axisLabelVisible: true,
              title: `Fib ${r.label}: ${formatINR(price)}`,
            });
          });
        });
      }

      if (activeSeries && rrSetup) {
        activeSeries.createPriceLine({
          price: rrSetup.entry,
          color: '#D97706',
          lineWidth: 2,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'Entry Price',
        });
        activeSeries.createPriceLine({
          price: rrSetup.target,
          color: '#16A34A',
          lineWidth: 2.5,
          lineStyle: 0,
          axisLabelVisible: true,
          title: 'Take Profit',
        });
        activeSeries.createPriceLine({
          price: rrSetup.sl,
          color: '#DC2626',
          lineWidth: 2.5,
          lineStyle: 0,
          axisLabelVisible: true,
          title: 'Stop Loss',
        });
      }

      if (activeSeries) {
        const supertrendMarkers: any[] = [];
        if (showSupertrend) {
          for (let i = 1; i < enrichedCandles.length; i++) {
            const prev = enrichedCandles[i - 1];
            const curr = enrichedCandles[i];
            if (prev.supertrendDirection === 'down' && curr.supertrendDirection === 'up') {
              supertrendMarkers.push({
                time: curr.timestamp as UTCTimestamp,
                position: 'belowBar',
                color: '#16A34A',
                shape: 'arrowUp',
                text: 'ST BUY',
              });
            } else if (prev.supertrendDirection === 'up' && curr.supertrendDirection === 'down') {
              supertrendMarkers.push({
                time: curr.timestamp as UTCTimestamp,
                position: 'aboveBar',
                color: '#DC2626',
                shape: 'arrowDown',
                text: 'ST SELL',
              });
            }
          }
        }

        const patternMarkers: any[] = [];
        if (showPatternMarkers) {
          for (let i = 1; i < enrichedCandles.length; i++) {
            const prev = enrichedCandles[i - 1];
            const curr = enrichedCandles[i];
            const bodySize = Math.abs(curr.close - curr.open);
            const totalRange = curr.high - curr.low;
            if (totalRange === 0) continue;

            const isCurrGreen = curr.close > curr.open;
            const isPrevGreen = prev.close > prev.open;
            const lowerShadow = isCurrGreen ? curr.open - curr.low : curr.close - curr.low;
            const upperShadow = isCurrGreen ? curr.high - curr.close : curr.high - curr.open;

            if (lowerShadow >= 2 * bodySize && upperShadow <= 0.25 * bodySize && bodySize > 0) {
              patternMarkers.push({
                time: curr.timestamp as UTCTimestamp,
                position: 'belowBar',
                color: '#18A974',
                shape: 'arrowUp',
                text: 'HAMMER (BUY)',
              });
              continue;
            }

            if (upperShadow >= 2 * bodySize && lowerShadow <= 0.25 * bodySize && bodySize > 0) {
              patternMarkers.push({
                time: curr.timestamp as UTCTimestamp,
                position: 'aboveBar',
                color: '#EF4444',
                shape: 'arrowDown',
                text: 'SHOOTING STAR (SELL)',
              });
              continue;
            }

            if (!isPrevGreen && isCurrGreen && curr.close > prev.open && curr.open < prev.close) {
              patternMarkers.push({
                time: curr.timestamp as UTCTimestamp,
                position: 'belowBar',
                color: '#0F6B4A',
                shape: 'arrowUp',
                text: 'ENGULFING (BUY)',
              });
              continue;
            }

            if (isPrevGreen && !isCurrGreen && curr.close < prev.open && curr.open > prev.close) {
              patternMarkers.push({
                time: curr.timestamp as UTCTimestamp,
                position: 'aboveBar',
                color: '#B91C1C',
                shape: 'arrowDown',
                text: 'ENGULFING (SELL)',
              });
              continue;
            }
          }
        }

        const combinedMarkers = [...supertrendMarkers, ...patternMarkers, ...customMarkers];
        if (activeSeries && typeof activeSeries.setMarkers === 'function') {
          if (combinedMarkers.length > 0) {
            combinedMarkers.sort((a, b) => (a.time as number) - (b.time as number));
            activeSeries.setMarkers(combinedMarkers);
          } else {
            activeSeries.setMarkers([]);
          }
        }
      }

      if (activeSeries && trendlines.length > 0) {
        trendlines.forEach((tl) => {
          const trendLineSeries = chart.addSeries(LineSeries, {
            color: '#18A974',
            lineWidth: 2,
            priceLineVisible: false,
            title: 'Trendline',
          });
          const trendLineData = [
            { time: tl.start.time as UTCTimestamp, value: tl.start.price },
            { time: tl.end.time as UTCTimestamp, value: tl.end.price },
          ].sort((a, b) => (a.time as number) - (b.time as number));
          trendLineSeries.setData(trendLineData);
        });
      }

      let rsiChart: any = null;
      if (showRSI && rsiContainerRef.current) {
        rsiChart = createChart(rsiContainerRef.current, {
          layout: {
            background: { type: ColorType.Solid, color: themeConfig.background },
            textColor: themeConfig.textColor,
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
          },
          grid: {
            vertLines: { color: themeConfig.grid },
            horzLines: { color: themeConfig.grid },
          },
          crosshair: {
            mode: CrosshairMode.Normal,
            vertLine: { color: crosshairCol, width: 1, style: 3 },
            horzLine: { color: crosshairCol, width: 1, style: 3 },
          },
          rightPriceScale: { borderColor: borderCol, visible: true },
          timeScale: { borderColor: borderCol, visible: false },
        });
        rsiChartRef.current = rsiChart;

        const rsiSeries = rsiChart.addSeries(LineSeries, {
          color: '#8B5CF6',
          lineWidth: 1.5,
          title: 'RSI(14)',
        });

        rsiSeries.createPriceLine({
          price: 70,
          color: 'rgba(220, 38, 38, 0.35)',
          lineWidth: 1,
          lineStyle: 1,
          axisLabelVisible: true,
          title: '70',
        });
        rsiSeries.createPriceLine({
          price: 50,
          color: isLight ? 'rgba(20, 24, 21, 0.15)' : 'rgba(255, 255, 255, 0.1)',
          lineWidth: 1,
          lineStyle: 1,
          axisLabelVisible: true,
          title: '50',
        });
        rsiSeries.createPriceLine({
          price: 30,
          color: 'rgba(22, 163, 74, 0.35)',
          lineWidth: 1,
          lineStyle: 1,
          axisLabelVisible: true,
          title: '30',
        });

        const rsiDataRaw = calculateRSI(enrichedCandles, 14);
        rsiSeries.setData(
          rsiDataRaw
            .map((r) => ({ time: (r.timestamp || 0) as UTCTimestamp, value: r.value }))
            .filter((d) => d.time > 0)
        );

        chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
          if (range) rsiChart.timeScale().setVisibleLogicalRange(range);
        });
        rsiChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
          if (range) chart.timeScale().setVisibleLogicalRange(range);
        });
      }

      let macdChart: any = null;
      if (showMACD && macdContainerRef.current) {
        macdChart = createChart(macdContainerRef.current, {
          layout: {
            background: { type: ColorType.Solid, color: themeConfig.background },
            textColor: themeConfig.textColor,
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
          },
          grid: {
            vertLines: { color: themeConfig.grid },
            horzLines: { color: themeConfig.grid },
          },
          crosshair: {
            mode: CrosshairMode.Normal,
            vertLine: { color: crosshairCol, width: 1, style: 3 },
            horzLine: { color: crosshairCol, width: 1, style: 3 },
          },
          rightPriceScale: { borderColor: borderCol, visible: true },
          timeScale: { borderColor: borderCol, visible: false },
        });
        macdChartRef.current = macdChart;

        const macdLineSeries = macdChart.addSeries(LineSeries, {
          color: '#18A974',
          lineWidth: 1.5,
          title: 'MACD',
        });
        const signalLineSeries = macdChart.addSeries(LineSeries, {
          color: '#D97706',
          lineWidth: 1.5,
          title: 'Signal',
        });
        const histogramSeries = macdChart.addSeries(HistogramSeries, {
          color: isLight ? 'rgba(20, 24, 21, 0.15)' : 'rgba(255, 255, 255, 0.15)',
          priceFormat: { type: 'volume' },
        });

        const macdDataRaw = calculateMACD(enrichedCandles);
        macdLineSeries.setData(
          macdDataRaw
            .map((r) => ({ time: (r.timestamp || 0) as UTCTimestamp, value: r.macd }))
            .filter((d) => d.time > 0)
        );
        signalLineSeries.setData(
          macdDataRaw
            .map((r) => ({ time: (r.timestamp || 0) as UTCTimestamp, value: r.signal }))
            .filter((d) => d.time > 0)
        );
        histogramSeries.setData(
          macdDataRaw
            .map((r) => ({
              time: (r.timestamp || 0) as UTCTimestamp,
              value: r.histogram,
              color: r.histogram >= 0 ? 'rgba(22, 163, 74, 0.5)' : 'rgba(220, 38, 38, 0.5)',
            }))
            .filter((d) => d.time > 0)
        );

        chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
          if (range) macdChart.timeScale().setVisibleLogicalRange(range);
        });
        macdChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
          if (range) chart.timeScale().setVisibleLogicalRange(range);
        });

        if (rsiChart) {
          rsiChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
            if (range) macdChart.timeScale().setVisibleLogicalRange(range);
          });
          macdChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
            if (range) rsiChart.timeScale().setVisibleLogicalRange(range);
          });
        }
      }

      chart.timeScale().fitContent();

      const clickHandler = (param: any) => {
        if (!param.point || !activeSeries) return;
        const price = activeSeries.coordinateToPrice(param.point.y);
        if (price === null || price === undefined) return;

        if (activeToolRef.current === 'draw-support') {
          const roundedPrice = Number(price.toFixed(2));
          setCustomLines((prev) => [
            ...prev,
            { id: `cl-${Date.now()}`, price: roundedPrice, type: 'support' },
          ]);
          setActiveTool('cursor');
        } else if (activeToolRef.current === 'draw-resistance') {
          const roundedPrice = Number(price.toFixed(2));
          setCustomLines((prev) => [
            ...prev,
            { id: `cl-${Date.now()}`, price: roundedPrice, type: 'resistance' },
          ]);
          setActiveTool('cursor');
        } else if (activeToolRef.current === 'draw-fib-start') {
          setFibStartPrice(Number(price.toFixed(2)));
          setActiveTool('draw-fib-end');
        } else if (activeToolRef.current === 'draw-fib-end') {
          if (fibStartPrice !== null) {
            setFibLevelsList((prev) => [
              ...prev,
              { id: `fib-${Date.now()}`, start: fibStartPrice, end: Number(price.toFixed(2)) },
            ]);
          }
          setFibStartPrice(null);
          setActiveTool('cursor');
        } else if (activeToolRef.current === 'risk-reward-entry') {
          setRREntryPrice(Number(price.toFixed(2)));
          setActiveTool('risk-reward-target');
        } else if (activeToolRef.current === 'risk-reward-target') {
          setRRTargetPrice(Number(price.toFixed(2)));
          setActiveTool('risk-reward-sl');
        } else if (activeToolRef.current === 'risk-reward-sl') {
          if (rrEntryPrice !== null && rrTargetPrice !== null) {
            setRRSetup({
              entry: rrEntryPrice,
              target: rrTargetPrice,
              sl: Number(price.toFixed(2)),
            });
          }
          setRREntryPrice(null);
          setRRTargetPrice(null);
          setActiveTool('cursor');
        } else if (activeToolRef.current === 'draw-marker') {
          const time = param.time;
          if (time) {
            setCustomMarkers((prev) => [
              ...prev,
              {
                time,
                position: 'aboveBar',
                color: '#18A974',
                shape: 'arrowDown',
                text: markerText || 'NOTE',
              },
            ]);
            setActiveTool('cursor');
          }
        } else if (activeToolRef.current === 'draw-trendline-start') {
          const time = param.time;
          if (time) {
            setTrendlineStart({ time: Number(time), price: Number(price.toFixed(2)) });
            setActiveTool('draw-trendline-end');
          }
        } else if (activeToolRef.current === 'draw-trendline-end') {
          const time = param.time;
          if (time && trendlineStart) {
            setTrendlines((prev) => [
              ...prev,
              {
                id: `tl-${Date.now()}`,
                start: trendlineStart,
                end: { time: Number(time), price: Number(price.toFixed(2)) },
              },
            ]);
          }
          setTrendlineStart(null);
          setActiveTool('cursor');
        }
      };
      chart.subscribeClick(clickHandler);

      const handleResize = () => {
        if (chartContainerRef.current) {
          chart.applyOptions({
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight,
          });
        }
        if (rsiChart && rsiContainerRef.current) {
          rsiChart.applyOptions({
            width: rsiContainerRef.current.clientWidth,
            height: rsiContainerRef.current.clientHeight,
          });
        }
        if (macdChart && macdContainerRef.current) {
          macdChart.applyOptions({
            width: macdContainerRef.current.clientWidth,
            height: macdContainerRef.current.clientHeight,
          });
        }
      };

      window.addEventListener('resize', handleResize);
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(chartContainerRef.current);

      return () => {
        window.removeEventListener('resize', handleResize);
        resizeObserver.disconnect();
        chart.unsubscribeClick(clickHandler);
        chart.remove();
        chartRef.current = null;
        if (rsiChart) {
          rsiChart.remove();
          rsiChartRef.current = null;
        }
        if (macdChart) {
          macdChart.remove();
          macdChartRef.current = null;
        }
        candlestickSeriesRef.current = null;
        areaSeriesRef.current = null;
        volumeSeriesRef.current = null;
        emaSeriesRef.current = null;
        smaSeriesRef.current = null;
        bbUpperSeriesRef.current = null;
        bbLowerSeriesRef.current = null;
        bbBasisSeriesRef.current = null;
        lastCandlesRef.current = [];
      };
    }, [
      symbol,
      timeframe,
      chartType,
      showEMA,
      showSMA,
      showBB,
      showVolume,
      showAutoSR,
      showRSI,
      showMACD,
      customLines,
      trendlines,
      trendlineStart,
      fibLevelsList,
      fibStartPrice,
      rrSetup,
      customMarkers,
      chartTheme,
      themeConfig,
      showSupertrend,
      showVWAP,
      showEma50_200,
      showPatternMarkers,
    ]);

    useEffect(() => {
      if (!chartRef.current || candles.length === 0) return;
      const enrichedCandles = enrichCandlesWithTimestamps(candles, timeframe, symbol);

      const isTickUpdate =
        lastCandlesRef.current.length === candles.length &&
        lastCandlesRef.current.length > 0 &&
        lastCandlesRef.current[0].time === candles[0].time;

      lastCandlesRef.current = candles;

      if (isTickUpdate) {
        const last = enrichedCandles[enrichedCandles.length - 1];
        const t = last.timestamp as UTCTimestamp;

        if (chartType === 'candle' && candlestickSeriesRef.current) {
          candlestickSeriesRef.current.update({
            time: t,
            open: last.open,
            high: last.high,
            low: last.low,
            close: last.close,
          });
        } else if (areaSeriesRef.current) {
          areaSeriesRef.current.update({ time: t, value: last.close });
        }
        if (volumeSeriesRef.current) {
          volumeSeriesRef.current.update({
            time: t,
            value: last.volume,
            color:
              last.close >= last.open ? 'rgba(22, 163, 74, 0.18)' : 'rgba(220, 38, 38, 0.18)',
          });
        }
        if (emaSeriesRef.current && last.ema !== undefined) {
          emaSeriesRef.current.update({ time: t, value: last.ema });
        }
        if (smaSeriesRef.current && last.sma !== undefined) {
          smaSeriesRef.current.update({ time: t, value: last.sma });
        }
        if (
          bbUpperSeriesRef.current &&
          bbLowerSeriesRef.current &&
          bbBasisSeriesRef.current &&
          last.bbUpper !== undefined
        ) {
          bbUpperSeriesRef.current.update({ time: t, value: last.bbUpper });
          bbLowerSeriesRef.current.update({ time: t, value: last.bbLower! });
          bbBasisSeriesRef.current.update({ time: t, value: last.bbBasis! });
        }
        return;
      }

      if (chartType === 'candle' && candlestickSeriesRef.current) {
        candlestickSeriesRef.current.setData(
          enrichedCandles.map((c) => ({
            time: c.timestamp as UTCTimestamp,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
          }))
        );
      } else if (areaSeriesRef.current) {
        areaSeriesRef.current.setData(
          enrichedCandles.map((c) => ({
            time: c.timestamp as UTCTimestamp,
            value: c.close,
          }))
        );
      }

      if (volumeSeriesRef.current) {
        volumeSeriesRef.current.setData(
          enrichedCandles.map((c) => ({
            time: c.timestamp as UTCTimestamp,
            value: c.volume,
            color: c.close >= c.open ? 'rgba(22, 163, 74, 0.18)' : 'rgba(220, 38, 38, 0.18)',
          }))
        );
      }

      if (emaSeriesRef.current) {
        emaSeriesRef.current.setData(
          enrichedCandles
            .filter((c) => c.ema !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.ema! }))
        );
      }

      if (smaSeriesRef.current) {
        smaSeriesRef.current.setData(
          enrichedCandles
            .filter((c) => c.sma !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.sma! }))
        );
      }

      if (bbUpperSeriesRef.current && bbLowerSeriesRef.current && bbBasisSeriesRef.current) {
        bbUpperSeriesRef.current.setData(
          enrichedCandles
            .filter((c) => c.bbUpper !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.bbUpper! }))
        );
        bbLowerSeriesRef.current.setData(
          enrichedCandles
            .filter((c) => c.bbLower !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.bbLower! }))
        );
        bbBasisSeriesRef.current.setData(
          enrichedCandles
            .filter((c) => c.bbBasis !== undefined)
            .map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.bbBasis! }))
        );
      }
    }, [candles, symbol, timeframe, chartType]);

    const riskRewardRatio = useMemo(() => {
      if (!rrSetup) return null;
      const targetDiff = Math.abs(rrSetup.target - rrSetup.entry);
      const slDiff = Math.abs(rrSetup.entry - rrSetup.sl);
      if (slDiff === 0) return 0;
      return Number((targetDiff / slDiff).toFixed(2));
    }, [rrSetup]);

    const hasDrawings =
      customLines.length > 0 ||
      trendlines.length > 0 ||
      fibLevelsList.length > 0 ||
      rrSetup !== null ||
      customMarkers.length > 0;

    return (
      <div className="flex h-full w-full bg-[var(--bg-surface)] rounded-xl overflow-hidden border border-[var(--border-subtle)] relative">
        {/* Vertical Drawing & Analysis Toolbar */}
        <div className="w-11 border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col items-center py-3 gap-2 shrink-0 overflow-y-auto max-h-full">
          <button
            type="button"
            onClick={() => setActiveTool('cursor')}
            title="Cursor / Inspect Mode"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTool === 'cursor'
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTool(activeTool === 'draw-support' ? 'cursor' : 'draw-support')
            }
            title="Draw Support Line"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTool === 'draw-support'
                ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--status-bull)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTool(activeTool === 'draw-resistance' ? 'cursor' : 'draw-resistance')
            }
            title="Draw Resistance Line"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTool === 'draw-resistance'
                ? 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--status-bear)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <TrendingDown className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTool(activeTool === 'draw-fib-start' ? 'cursor' : 'draw-fib-start')
            }
            title="Fibonacci Retracement (High to Low)"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTool === 'draw-fib-start' || activeTool === 'draw-fib-end'
                ? 'bg-[var(--status-warn-bg)] text-[var(--status-warn)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--status-warn)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Percent className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTool(
                activeTool === 'draw-trendline-start' || activeTool === 'draw-trendline-end'
                  ? 'cursor'
                  : 'draw-trendline-start'
              )
            }
            title="Draw Trendline Segment"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTool === 'draw-trendline-start' || activeTool === 'draw-trendline-end'
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--brand-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <GitCommit className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTool(
                activeTool === 'risk-reward-entry' ? 'cursor' : 'risk-reward-entry'
              )
            }
            title="Risk/Reward Setup (Entry -> Target -> SL)"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTool === 'risk-reward-entry' ||
              activeTool === 'risk-reward-target' ||
              activeTool === 'risk-reward-sl'
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--brand-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Target className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTool(activeTool === 'draw-marker' ? 'cursor' : 'draw-marker')
            }
            title="Add Text Flag Marker"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTool === 'draw-marker'
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--brand-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Type className="w-4 h-4" />
          </button>

          {hasDrawings && (
            <button
              type="button"
              onClick={() => {
                setCustomLines([]);
                setTrendlines([]);
                setTrendlineStart(null);
                setFibLevelsList([]);
                setRRSetup(null);
                setCustomMarkers([]);
                setActiveTool('cursor');
              }}
              title="Clear All Drawings"
              className="p-2 rounded-lg text-[var(--status-bear)] hover:bg-[var(--status-bear-bg)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <div className="w-5 h-px bg-[var(--border-subtle)] my-1" />

          <button
            type="button"
            onClick={() => setShowAutoSR(!showAutoSR)}
            title="Toggle Auto-S/R Pivot Zones"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showAutoSR
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowRSI(!showRSI)}
            title="Toggle RSI Oscillator Panel"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showRSI
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Activity className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowMACD(!showMACD)}
            title="Toggle MACD Indicator Panel"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showMACD
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <BarChart2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowPatternMarkers(!showPatternMarkers)}
            title="Toggle Candlestick Pattern Scan"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showPatternMarkers
                ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--status-bull)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowAIAdvisor(!showAIAdvisor)}
            title="Toggle AI Chart Analyst"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showAIAdvisor
                ? 'bg-[var(--brand-subtle)] text-[var(--brand-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--brand-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              const themes: ChartSurfaceTheme[] = ['obsidian', 'graphite', 'forest', 'light'];
              const nextIdx = (themes.indexOf(chartTheme) + 1) % themes.length;
              setChartTheme(themes[nextIdx]);
            }}
            title={`Chart Canvas Theme: ${chartTheme}`}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
          >
            <Palette className="w-4 h-4" />
          </button>

          {isExpanded && onCloseExpanded && (
            <button
              type="button"
              onClick={onCloseExpanded}
              title="Minimize (Esc)"
              className="p-2 rounded-lg text-[var(--status-bear)] hover:bg-[var(--status-bear-bg)] transition-colors cursor-pointer mt-auto"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Main Chart Canvas */}
        <div
          className="flex-1 flex flex-col h-full min-w-0"
          style={{ backgroundColor: themeConfig.background }}
        >
          <div className="flex-1 relative min-h-[140px]">
            <div ref={chartContainerRef} className="absolute inset-0" />

            {activeTool !== 'cursor' && (
              <div className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] bg-[var(--bg-surface)] border border-[var(--brand-primary)] px-3 py-1.5 rounded-lg shadow-[var(--shadow-modal)] z-20 pointer-events-none text-xs text-[var(--text-primary)] font-medium">
                {activeTool === 'draw-support' && 'Click chart to place a green Support line'}
                {activeTool === 'draw-resistance' && 'Click chart to place a red Resistance line'}
                {activeTool === 'draw-fib-start' && 'Fibonacci: Click the HIGH / start price'}
                {activeTool === 'draw-fib-end' && 'Fibonacci: Click the LOW / end price'}
                {activeTool === 'risk-reward-entry' && 'Risk/Reward: Click Entry price'}
                {activeTool === 'risk-reward-target' && 'Risk/Reward: Click Target price'}
                {activeTool === 'risk-reward-sl' && 'Risk/Reward: Click Stop-Loss price'}
                {activeTool === 'draw-marker' && 'Enter a flag label below, then click a candle'}
                {activeTool === 'draw-trendline-start' && 'Trendline: Click point A on candle'}
                {activeTool === 'draw-trendline-end' && 'Trendline: Click point B on candle'}
              </div>
            )}

            {activeTool === 'draw-marker' && (
              <div className="absolute top-12 left-3 max-w-[calc(100%-1.5rem)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-lg shadow-[var(--shadow-modal)] z-20 flex items-center gap-2 text-xs text-[var(--text-primary)]">
                <span>Label:</span>
                <input
                  type="text"
                  value={markerText ?? ''}
                  onChange={(e) => setMarkerText(e.target.value.toUpperCase())}
                  className="w-24 bg-[var(--bg-input)] border border-[var(--border-subtle)] px-2 py-0.5 rounded text-[var(--text-primary)] text-xs text-center focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            )}

            {rrSetup && (
              <div
                className={`absolute ${
                  activeTool !== 'cursor' ? 'top-14 md:top-3' : 'top-3'
                } right-3 max-w-[calc(100%-1.5rem)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-lg shadow-[var(--shadow-modal)] z-20 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-primary)]`}
              >
                <span className="flex items-center gap-1.5 font-semibold text-[var(--status-bull)] font-mono">
                  <Target className="w-3.5 h-3.5" />
                  <span>R:R {riskRewardRatio}</span>
                </span>
                <span className="text-[var(--text-secondary)] font-mono">
                  Entry <strong className="text-[var(--status-warn)]">{formatINR(rrSetup.entry)}</strong>
                </span>
                <span className="text-[var(--text-secondary)] font-mono">
                  Target <strong className="text-[var(--status-bull)]">{formatINR(rrSetup.target)}</strong>
                </span>
                <span className="text-[var(--text-secondary)] font-mono">
                  SL <strong className="text-[var(--status-bear)]">{formatINR(rrSetup.sl)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setRRSetup(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--status-bear)] cursor-pointer"
                  aria-label="Clear risk reward overlay"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {showRSI && (
            <div
              className="h-28 border-t border-[var(--border-subtle)] relative shrink-0"
              style={{ backgroundColor: themeConfig.background }}
            >
              <div ref={rsiContainerRef} className="absolute inset-0" />
              <div className="absolute top-2 left-2.5 text-xs font-mono font-semibold text-[var(--text-primary)] bg-[var(--bg-surface)] px-2 py-0.5 rounded border border-[var(--border-subtle)] pointer-events-none select-none">
                RSI (14)
              </div>
            </div>
          )}

          {showMACD && (
            <div
              className="h-28 border-t border-[var(--border-subtle)] relative shrink-0"
              style={{ backgroundColor: themeConfig.background }}
            >
              <div ref={macdContainerRef} className="absolute inset-0" />
              <div className="absolute top-2 left-2.5 text-xs font-mono font-semibold text-[var(--brand-primary)] bg-[var(--bg-surface)] px-2 py-0.5 rounded border border-[var(--border-subtle)] pointer-events-none select-none">
                MACD (12, 26, 9)
              </div>
            </div>
          )}
        </div>

        {/* AI Chart Analyst Sidepanel */}
        {showAIAdvisor && (
          <div className="absolute inset-0 z-30 md:static md:inset-auto md:z-auto w-full md:w-80 md:border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col h-full shrink-0 overflow-hidden select-text">
            <div className="p-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0 bg-[var(--bg-elevated)]">
              <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--brand-primary)]" />
                <span>AI Chart Analyst</span>
              </span>
              <button
                type="button"
                onClick={() => setShowAIAdvisor(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer p-1"
                title="Close Panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {!isAnalyzing && !analysisResult && (
                <div className="flex flex-col items-center justify-center text-center h-full space-y-4 py-8">
                  <div className="w-11 h-11 rounded-full bg-[var(--brand-subtle)] flex items-center justify-center text-[var(--brand-primary)]">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 px-2">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Technical Confluence Audit
                    </h4>
                    <p className="text-[var(--text-secondary)] text-xs leading-relaxed">
                      Evaluate indicators, volume, moving averages, and your chart drawings.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    onClick={() => handleRunChartAnalysis()}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Scan Active Chart</span>
                  </Button>
                </div>
              )}

              {isAnalyzing && (
                <div className="flex flex-col items-center justify-center text-center h-full space-y-4 py-12">
                  <div className="w-12 h-12 rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--brand-primary)] animate-spin" />
                  <div className="space-y-1">
                    <span className="text-[var(--brand-primary)] font-semibold font-mono text-xs block">
                      Analyzing Chart...
                    </span>
                    <p className="text-[var(--text-secondary)] font-mono text-xs max-w-[210px] leading-relaxed">
                      {analysisSteps}
                    </p>
                  </div>
                </div>
              )}

              {!isAnalyzing && analysisResult && (
                <div className="space-y-4">
                  <div className="text-[var(--text-primary)] leading-relaxed text-xs bg-[var(--bg-elevated)] p-3.5 rounded-xl border border-[var(--border-subtle)] space-y-2.5">
                    {analysisResult.split('\n').map((line, idx) => {
                      const trimmed = line.trim();
                      if (trimmed.startsWith('###')) {
                        return (
                          <h3
                            key={idx}
                            className="text-sm font-bold text-[var(--text-primary)] mt-3 first:mt-0"
                          >
                            {trimmed.replace(/###/g, '').trim()}
                          </h3>
                        );
                      }
                      if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
                        return (
                          <div key={idx} className="font-semibold text-[var(--brand-primary)] mt-2">
                            {trimmed.replace(/\*\*/g, '').trim()}
                          </div>
                        );
                      }
                      if (trimmed.startsWith('-')) {
                        return (
                          <li
                            key={idx}
                            className="list-none pl-2.5 border-l-2 border-[var(--brand-primary)] text-[var(--text-secondary)] my-1"
                          >
                            {trimmed.substring(1).trim()}
                          </li>
                        );
                      }
                      if (trimmed.startsWith('>')) {
                        return (
                          <blockquote
                            key={idx}
                            className="border-l-2 border-[var(--status-warn)] bg-[var(--status-warn-bg)] p-2 rounded text-xs text-[var(--status-warn)] my-2"
                          >
                            {trimmed.substring(1).trim()}
                          </blockquote>
                        );
                      }
                      return line ? (
                        <p key={idx} className="my-1">
                          {line}
                        </p>
                      ) : (
                        <div key={idx} className="h-1" />
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        handleRunChartAnalysis(
                          'Based on this chart, what key entry, target, and stop-loss levels stand out?'
                        )
                      }
                    >
                      Trade Levels
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        handleRunChartAnalysis(
                          'Identify key support and resistance zones and current trend strength.'
                        )
                      }
                    >
                      Key Levels
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0 space-y-2">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder={isAnalyzing ? 'Analyzing...' : 'Ask about this chart...'}
                  value={advisorQuestion ?? ''}
                  onChange={(e) => setAdvisorQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && advisorQuestion.trim() && !isAnalyzing) {
                      handleRunChartAnalysis();
                    }
                  }}
                  disabled={isAnalyzing}
                  className="flex-1 min-w-0 h-9 bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 rounded-lg text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)] disabled:opacity-50"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleRunChartAnalysis()}
                  disabled={!advisorQuestion.trim() || isAnalyzing}
                >
                  Ask
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
