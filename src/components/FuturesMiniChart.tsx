/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AreaChart, Area, Tooltip, ResponsiveContainer, YAxis } from 'recharts';

interface FuturesMiniChartProps {
  symbol: string;
  sparkline: number[];
  isChangePositive: boolean;
}

export const FuturesMiniChart: React.FC<FuturesMiniChartProps> = React.memo(
  ({ symbol, sparkline, isChangePositive }) => {
    const data = React.useMemo(
      () => sparkline.map((val, i) => ({ Tick: `T${i}`, Price: val })),
      [sparkline]
    );

    const gradientId = React.useMemo(
      () => `colorPrice-${symbol.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      [symbol]
    );

    return (
      <div className="h-32 w-full bg-[var(--bg-surface)] rounded-lg p-2.5 border border-[var(--border-subtle)]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <YAxis domain={['auto', 'auto']} hide={true} />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
              }}
              labelStyle={{
                color: 'var(--text-secondary)',
                fontSize: '12px',
                fontFamily: 'var(--font-mono)',
              }}
              itemStyle={{
                color: isChangePositive ? 'var(--status-bull)' : 'var(--status-bear)',
                fontSize: '12px',
                fontFamily: 'var(--font-mono)',
              }}
            />
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor={isChangePositive ? '#16A34A' : '#DC2626'}
                  stopOpacity={0.22}
                />
                <stop
                  offset="95%"
                  stopColor={isChangePositive ? '#16A34A' : '#DC2626'}
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey="Price"
              stroke={isChangePositive ? '#16A34A' : '#DC2626'}
              strokeWidth={1.75}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }
);
