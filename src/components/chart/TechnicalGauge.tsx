/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { Instrument } from '../../types';
import { Candle } from './indicators';

export const NativeTechnicalGauge: React.FC<{
  candles: Candle[];
  activeAsset: Instrument;
  height?: number;
}> = React.memo(({ candles, activeAsset, height = 220 }) => {
  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];

  const metrics = useMemo(() => {
    if (!lastCandle) {
      return {
        score: 0,
        label: 'Neutral',
        summaryText: 'Waiting for sufficient candle samples.',
        color: 'text-[var(--status-warn)]',
        strokeColor: '#D97706',
        emaStatus: 'Neutral',
        smaStatus: 'Neutral',
        bbStatus: 'Neutral',
        momentumStatus: 'Neutral',
      };
    }

    const ltp = activeAsset.ltp;
    let score = 0;

    let emaStatus = 'Neutral';
    if (lastCandle.ema) {
      if (ltp > lastCandle.ema) {
        score += 30;
        emaStatus = 'Bullish';
      } else if (ltp < lastCandle.ema) {
        score -= 30;
        emaStatus = 'Bearish';
      }
    }

    let smaStatus = 'Neutral';
    if (lastCandle.sma) {
      if (ltp > lastCandle.sma) {
        score += 30;
        smaStatus = 'Bullish';
      } else if (ltp < lastCandle.sma) {
        score -= 30;
        smaStatus = 'Bearish';
      }
    }

    let bbStatus = 'Neutral';
    if (lastCandle.bbUpper && lastCandle.bbLower && lastCandle.bbBasis) {
      const range = lastCandle.bbUpper - lastCandle.bbLower;
      if (range > 0) {
        const percent = (ltp - lastCandle.bbLower) / range;
        if (percent > 0.8) {
          score += 25;
          bbStatus = 'Overbought';
        } else if (percent < 0.2) {
          score -= 25;
          bbStatus = 'Oversold';
        } else if (ltp > lastCandle.bbBasis) {
          score += 15;
          bbStatus = 'Bullish';
        } else {
          score -= 15;
          bbStatus = 'Bearish';
        }
      }
    }

    let momentumStatus = 'Neutral';
    if (prevCandle) {
      if (lastCandle.close > prevCandle.close) {
        score += 15;
        momentumStatus = 'Bullish';
      } else {
        score -= 15;
        momentumStatus = 'Bearish';
      }
    }

    score = Math.max(-100, Math.min(100, score));

    let label = 'Neutral (Consolidating)';
    let summaryText = 'Price is moving sideways within its normal range.';
    let color = 'text-[var(--status-warn)]';
    let strokeColor = '#D97706';

    if (score >= 60) {
      label = 'Strong Uptrend';
      summaryText = 'Buying volume holds price above key moving averages.';
      color = 'text-[var(--status-bull)]';
      strokeColor = '#16A34A';
    } else if (score >= 20) {
      label = 'Uptrend';
      summaryText = 'Upward price momentum testing resistance zones.';
      color = 'text-[var(--status-bull)]';
      strokeColor = '#22C55E';
    } else if (score <= -60) {
      label = 'Strong Downtrend';
      summaryText = 'Selling pressure holds price below key moving averages.';
      color = 'text-[var(--status-bear)]';
      strokeColor = '#DC2626';
    } else if (score <= -20) {
      label = 'Downtrend';
      summaryText = 'Downward momentum testing nearby support zones.';
      color = 'text-[var(--status-bear)]';
      strokeColor = '#EF4444';
    }

    return {
      score,
      label,
      summaryText,
      color,
      strokeColor,
      emaStatus:
        emaStatus === 'Bullish' ? 'Upward' : emaStatus === 'Bearish' ? 'Downward' : 'Neutral',
      smaStatus:
        smaStatus === 'Bullish' ? 'Above Avg' : smaStatus === 'Bearish' ? 'Below Avg' : 'At Avg',
      bbStatus:
        bbStatus === 'Overbought'
          ? 'Near Resistance'
          : bbStatus === 'Oversold'
          ? 'Near Support'
          : bbStatus === 'Bullish'
          ? 'Upper Band'
          : bbStatus === 'Bearish'
          ? 'Lower Band'
          : 'Normal',
      momentumStatus: momentumStatus === 'Bullish' ? 'Positive' : 'Negative',
    };
  }, [lastCandle, prevCandle, activeAsset.ltp]);

  const rotationAngle = (metrics.score / 100) * 90;

  return (
    <div
      className="w-full rounded-xl overflow-hidden bg-[var(--bg-elevated)] p-4 border border-[var(--border-subtle)] flex flex-col justify-between"
      style={{ minHeight: `${height}px` }}
    >
      <div className="text-center">
        <span className="text-xs text-[var(--text-secondary)] block mb-1 font-medium">
          Market Direction
        </span>
        <span className={`text-sm font-bold tracking-tight block ${metrics.color}`}>
          {metrics.label}
        </span>
      </div>

      <div className="flex flex-col items-center justify-center py-2">
        <svg className="w-28 h-14 overflow-visible" viewBox="0 0 100 50">
          <path
            d="M 10 50 A 40 40 0 0 1 90 50"
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M 10 50 A 40 40 0 0 1 35 15"
            fill="none"
            stroke="#DC2626"
            strokeWidth="8"
            opacity="0.22"
          />
          <path
            d="M 35 15 A 40 40 0 0 1 65 15"
            fill="none"
            stroke="#D97706"
            strokeWidth="8"
            opacity="0.22"
          />
          <path
            d="M 65 15 A 40 40 0 0 1 90 50"
            fill="none"
            stroke="#16A34A"
            strokeWidth="8"
            opacity="0.22"
          />
          <path
            d="M 10 50 A 40 40 0 0 1 90 50"
            fill="none"
            stroke={metrics.strokeColor}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray="126"
            strokeDashoffset={126 - 126 * ((metrics.score + 100) / 200)}
            className="transition-all duration-500 ease-out"
          />
          <circle cx="50" cy="50" r="3.5" fill="var(--brand-primary)" />
          <line
            x1="50"
            y1="50"
            x2="50"
            y2="18"
            stroke="var(--text-primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
            style={{
              transform: `rotate(${rotationAngle}deg)`,
              transformOrigin: '50px 50px',
            }}
            className="transition-transform duration-500 ease-out"
          />
        </svg>

        <p className="mt-2.5 text-xs text-[var(--text-secondary)] text-center leading-relaxed max-w-xs">
          {metrics.summaryText}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs mt-2 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex items-center justify-between bg-[var(--bg-surface)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] min-w-0">
          <span className="text-[var(--text-secondary)] shrink-0 mr-1">Trend:</span>
          <span
            className={`font-semibold truncate ${
              metrics.emaStatus === 'Upward'
                ? 'text-[var(--status-bull)]'
                : 'text-[var(--status-bear)]'
            }`}
          >
            {metrics.emaStatus}
          </span>
        </div>
        <div className="flex items-center justify-between bg-[var(--bg-surface)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] min-w-0">
          <span className="text-[var(--text-secondary)] shrink-0 mr-1">Average:</span>
          <span
            className={`font-semibold truncate ${
              metrics.smaStatus === 'Above Avg'
                ? 'text-[var(--status-bull)]'
                : 'text-[var(--status-bear)]'
            }`}
          >
            {metrics.smaStatus}
          </span>
        </div>
        <div className="flex items-center justify-between bg-[var(--bg-surface)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] min-w-0">
          <span className="text-[var(--text-secondary)] shrink-0 mr-1">Bands:</span>
          <span className="font-semibold text-[var(--text-primary)] truncate">
            {metrics.bbStatus}
          </span>
        </div>
        <div className="flex items-center justify-between bg-[var(--bg-surface)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] min-w-0">
          <span className="text-[var(--text-secondary)] shrink-0 mr-1">Momentum:</span>
          <span
            className={`font-semibold truncate ${
              metrics.momentumStatus === 'Positive'
                ? 'text-[var(--status-bull)]'
                : 'text-[var(--status-bear)]'
            }`}
          >
            {metrics.momentumStatus}
          </span>
        </div>
      </div>
    </div>
  );
});
