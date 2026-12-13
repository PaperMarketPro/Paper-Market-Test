/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Instrument } from '../../types';

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '1D';

export interface StockChartProps {
  asset?: Instrument;
  height?: number;
  showControls?: boolean;
}

export interface Candle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema?: number;
  sma?: number;
  bbUpper?: number;
  bbLower?: number;
  bbBasis?: number;
  ema50?: number;
  ema200?: number;
  vwap?: number;
  supertrend?: number;
  supertrendDirection?: 'up' | 'down';
}

export interface MACDResult {
  time: string;
  timestamp?: number;
  macd: number;
  signal: number;
  histogram: number;
}

const baseTimeCache: Record<string, number> = {};
const lastLengthCache: Record<string, number> = {};

export const enrichCandlesWithTimestamps = (
  rawCandles: Candle[],
  tf: string,
  symbol: string = 'DEFAULT'
) => {
  const n = rawCandles.length;
  if (n === 0) return [];

  const cacheKey = `${symbol}_${tf}`;
  if (!baseTimeCache[cacheKey] || lastLengthCache[cacheKey] !== n) {
    baseTimeCache[cacheKey] = Math.floor(Date.now() / 1000);
    lastLengthCache[cacheKey] = n;
  }
  const stableNow = baseTimeCache[cacheKey];

  const intervalSeconds =
    {
      '1m': 60,
      '5m': 300,
      '15m': 900,
      '1h': 3600,
      '1D': 86400,
    }[tf] || 300;

  return rawCandles.map((candle, idx) => {
    const timestamp = stableNow - (n - 1 - idx) * intervalSeconds;
    return {
      ...candle,
      timestamp,
    };
  });
};

export function calculateRSI(
  data: (Candle & { timestamp?: number })[],
  period: number = 14
): { time: string; timestamp?: number; value: number }[] {
  if (data.length < period + 1) return [];
  const rsiData: { time: string; timestamp?: number; value: number }[] = [];

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = data[i].close - data[i - 1].close;
    if (diff > 0) {
      gains += diff;
    } else {
      losses -= diff;
    }
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  let rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);

  rsiData.push({
    time: data[period].time,
    timestamp: data[period].timestamp,
    value: Number(rsi.toFixed(2)),
  });

  for (let i = period + 1; i < data.length; i++) {
    const diff = data[i].close - data[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);

    rsiData.push({
      time: data[i].time,
      timestamp: data[i].timestamp,
      value: Number(rsi.toFixed(2)),
    });
  }

  return rsiData;
}

function computeEMAValues(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const ema: number[] = [];
  if (values.length === 0) return [];
  ema[0] = values[0];
  for (let i = 1; i < values.length; i++) {
    ema[i] = values[i] * k + ema[i - 1] * (1 - k);
  }
  return ema;
}

export function calculateMACD(data: (Candle & { timestamp?: number })[]): MACDResult[] {
  if (data.length < 26) return [];

  const closes = data.map((c) => c.close);
  const ema12 = computeEMAValues(closes, 12);
  const ema26 = computeEMAValues(closes, 26);

  const macdValues: number[] = [];
  for (let i = 0; i < data.length; i++) {
    macdValues.push(ema12[i] - ema26[i]);
  }

  const signalValues = computeEMAValues(macdValues, 9);

  const macdResults: MACDResult[] = [];
  for (let i = 0; i < data.length; i++) {
    const macd = macdValues[i];
    const signal = signalValues[i];
    const histogram = macd - signal;
    macdResults.push({
      time: data[i].time,
      timestamp: data[i].timestamp,
      macd: Number(macd.toFixed(2)),
      signal: Number(signal.toFixed(2)),
      histogram: Number(histogram.toFixed(2)),
    });
  }

  return macdResults;
}

export function findSupportResistanceLevels(
  candles: Candle[],
  windowSize: number = 5
): { support: number[]; resistance: number[] } {
  const support: number[] = [];
  const resistance: number[] = [];

  if (candles.length < windowSize * 2 + 1) return { support, resistance };

  for (let i = windowSize; i < candles.length - windowSize; i++) {
    const currentHigh = candles[i].high;
    const currentLow = candles[i].low;

    let isSwingHigh = true;
    let isSwingLow = true;

    for (let j = -windowSize; j <= windowSize; j++) {
      if (j === 0) continue;
      if (candles[i + j].high > currentHigh) {
        isSwingHigh = false;
      }
      if (candles[i + j].low < currentLow) {
        isSwingLow = false;
      }
    }

    if (isSwingHigh) {
      resistance.push(Number(currentHigh.toFixed(2)));
    }
    if (isSwingLow) {
      support.push(Number(currentLow.toFixed(2)));
    }
  }

  const filterLevels = (levels: number[]) => {
    if (levels.length === 0) return [];
    levels.sort((a, b) => a - b);
    const clustered: number[] = [levels[0]];
    for (let i = 1; i < levels.length; i++) {
      const prev = clustered[clustered.length - 1];
      const diffPercent = Math.abs(levels[i] - prev) / prev;
      if (diffPercent > 0.015) {
        clustered.push(levels[i]);
      } else {
        clustered[clustered.length - 1] = Number(((prev + levels[i]) / 2).toFixed(2));
      }
    }
    return clustered.slice(-3);
  };

  return {
    support: filterLevels(support),
    resistance: filterLevels(resistance),
  };
}

export function computeAllIndicators(
  rawCandles: Candle[],
  emaPeriod: number,
  smaPeriod: number,
  bbPeriod: number,
  inPlace = false
): Candle[] {
  if (rawCandles.length === 0) return [];

  const data = inPlace ? rawCandles : rawCandles.map((c) => ({ ...c }));

  if (inPlace && data.length > 0) {
    const i = data.length - 1;
    const prev = data[i - 1];
    const current = data[i];

    if (prev) {
      const k = 2 / (emaPeriod + 1);
      const prevEma = prev.ema !== undefined ? prev.ema : prev.close;
      current.ema = Number((current.close * k + prevEma * (1 - k)).toFixed(2));

      if (i < smaPeriod - 1) {
        current.sma = current.close;
      } else {
        let sum = 0;
        for (let j = 0; j < smaPeriod; j++) sum += data[i - j].close;
        current.sma = Number((sum / smaPeriod).toFixed(2));
      }

      if (i < bbPeriod - 1) {
        current.bbBasis = current.close;
        current.bbUpper = current.close;
        current.bbLower = current.close;
      } else {
        let sum = 0;
        for (let j = 0; j < bbPeriod; j++) sum += data[i - j].close;
        const basis = sum / bbPeriod;
        current.bbBasis = Number(basis.toFixed(2));
        let varianceSum = 0;
        for (let j = 0; j < bbPeriod; j++) varianceSum += Math.pow(data[i - j].close - basis, 2);
        const stdDev = Math.sqrt(varianceSum / bbPeriod);
        current.bbUpper = Number((basis + 2 * stdDev).toFixed(2));
        current.bbLower = Number((basis - 2 * stdDev).toFixed(2));
      }

      const k50 = 2 / (50 + 1);
      const prevEma50 = prev.ema50 !== undefined ? prev.ema50 : prev.close;
      current.ema50 = Number((current.close * k50 + prevEma50 * (1 - k50)).toFixed(2));

      const k200 = 2 / (200 + 1);
      const prevEma200 = prev.ema200 !== undefined ? prev.ema200 : prev.close;
      current.ema200 = Number((current.close * k200 + prevEma200 * (1 - k200)).toFixed(2));

      const typicalPrice = (current.high + current.low + current.close) / 3;
      current.vwap = current.vwap !== undefined ? current.vwap : Number(typicalPrice.toFixed(2));

      current.supertrend = current.supertrend !== undefined ? current.supertrend : prev.supertrend;
      current.supertrendDirection =
        current.supertrendDirection !== undefined
          ? current.supertrendDirection
          : prev.supertrendDirection;
    }
    return data;
  }

  const k = 2 / (emaPeriod + 1);
  let emaVal = data[0].close;
  data[0].ema = Number(emaVal.toFixed(2));

  for (let i = 1; i < data.length; i++) {
    emaVal = data[i].close * k + emaVal * (1 - k);
    data[i].ema = Number(emaVal.toFixed(2));
  }

  for (let i = 0; i < data.length; i++) {
    if (i < smaPeriod - 1) {
      data[i].sma = data[i].close;
    } else {
      let sum = 0;
      for (let j = 0; j < smaPeriod; j++) {
        sum += data[i - j].close;
      }
      data[i].sma = Number((sum / smaPeriod).toFixed(2));
    }
  }

  const stdDevMultiplier = 2;
  for (let i = 0; i < data.length; i++) {
    if (i < bbPeriod - 1) {
      data[i].bbBasis = data[i].close;
      data[i].bbUpper = data[i].close;
      data[i].bbLower = data[i].close;
    } else {
      let sum = 0;
      for (let j = 0; j < bbPeriod; j++) {
        sum += data[i - j].close;
      }
      const basis = sum / bbPeriod;
      data[i].bbBasis = Number(basis.toFixed(2));

      let varianceSum = 0;
      for (let j = 0; j < bbPeriod; j++) {
        varianceSum += Math.pow(data[i - j].close - basis, 2);
      }
      const stdDev = Math.sqrt(varianceSum / bbPeriod);

      data[i].bbUpper = Number((basis + stdDevMultiplier * stdDev).toFixed(2));
      data[i].bbLower = Number((basis - stdDevMultiplier * stdDev).toFixed(2));
    }
  }

  const k50 = 2 / (50 + 1);
  let emaVal50 = data[0].close;
  data[0].ema50 = Number(emaVal50.toFixed(2));
  for (let i = 1; i < data.length; i++) {
    emaVal50 = data[i].close * k50 + emaVal50 * (1 - k50);
    data[i].ema50 = Number(emaVal50.toFixed(2));
  }

  const k200 = 2 / (200 + 1);
  let emaVal200 = data[0].close;
  data[0].ema200 = Number(emaVal200.toFixed(2));
  for (let i = 1; i < data.length; i++) {
    emaVal200 = data[i].close * k200 + emaVal200 * (1 - k200);
    data[i].ema200 = Number(emaVal200.toFixed(2));
  }

  let cumulativeTypicalPriceVolume = 0;
  let cumulativeVolume = 0;
  for (let i = 0; i < data.length; i++) {
    const typicalPrice = (data[i].high + data[i].low + data[i].close) / 3;
    cumulativeTypicalPriceVolume += typicalPrice * data[i].volume;
    cumulativeVolume += data[i].volume;
    data[i].vwap = Number(
      (cumulativeVolume === 0 ? typicalPrice : cumulativeTypicalPriceVolume / cumulativeVolume).toFixed(2)
    );
  }

  const stPeriod = 10;
  const stMultiplier = 3;
  if (data.length >= stPeriod) {
    const tr: number[] = [];
    const atr: number[] = [];

    for (let i = 0; i < data.length; i++) {
      if (i === 0) {
        tr.push(data[i].high - data[i].low);
      } else {
        const prevClose = data[i - 1].close;
        const t1 = data[i].high - data[i].low;
        const t2 = Math.abs(data[i].high - prevClose);
        const t3 = Math.abs(data[i].low - prevClose);
        tr.push(Math.max(t1, t2, t3));
      }
    }

    let trSum = 0;
    for (let i = 0; i < stPeriod; i++) {
      trSum += tr[i];
    }
    let currentAtr = trSum / stPeriod;
    atr[stPeriod - 1] = currentAtr;

    for (let i = stPeriod; i < data.length; i++) {
      currentAtr = (atr[i - 1] * (stPeriod - 1) + tr[i]) / stPeriod;
      atr.push(currentAtr);
    }

    let prevUpperBand = 0;
    let prevLowerBand = 0;
    let prevSupertrend = 0;

    for (let i = 0; i < data.length; i++) {
      if (i < stPeriod) {
        data[i].supertrend = data[i].close;
        data[i].supertrendDirection = 'up';
        continue;
      }

      const hl2 = (data[i].high + data[i].low) / 2;
      const currentAtrVal = atr[i];

      const basicUpperBand = hl2 + stMultiplier * currentAtrVal;
      const basicLowerBand = hl2 - stMultiplier * currentAtrVal;

      const prevClose = data[i - 1].close;
      const finalUpperBand =
        basicUpperBand < prevUpperBand || prevClose > prevUpperBand
          ? basicUpperBand
          : prevUpperBand;
      const finalLowerBand =
        basicLowerBand > prevLowerBand || prevClose < prevLowerBand
          ? basicLowerBand
          : prevLowerBand;

      let supertrendVal = 0;
      let direction: 'up' | 'down' = 'up';

      if (i === stPeriod) {
        supertrendVal = data[i].close > finalUpperBand ? finalLowerBand : finalUpperBand;
        direction = data[i].close > finalUpperBand ? 'up' : 'down';
      } else if (prevSupertrend === prevUpperBand) {
        if (data[i].close > finalUpperBand) {
          supertrendVal = finalLowerBand;
          direction = 'up';
        } else {
          supertrendVal = finalUpperBand;
          direction = 'down';
        }
      } else {
        if (data[i].close < finalLowerBand) {
          supertrendVal = finalUpperBand;
          direction = 'down';
        } else {
          supertrendVal = finalLowerBand;
          direction = 'up';
        }
      }

      data[i].supertrend = Number(supertrendVal.toFixed(2));
      data[i].supertrendDirection = direction;

      prevUpperBand = finalUpperBand;
      prevLowerBand = finalLowerBand;
      prevSupertrend = supertrendVal;
    }
  } else {
    for (let i = 0; i < data.length; i++) {
      data[i].supertrend = data[i].close;
      data[i].supertrendDirection = 'up';
    }
  }

  return data;
}
