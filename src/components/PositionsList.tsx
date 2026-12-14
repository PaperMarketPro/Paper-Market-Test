/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useMainApp, useMarketData } from '../store';
import { Position } from '../types';
import { CheckCircle2, Clock, Edit3 } from 'lucide-react';
import { formatINR, formatSignedINR } from '../utils/currency';
import { Button, Panel, UnderlineTabs, EmptyState, Input } from './ui';

interface PositionsListProps {
  onJournalShortcut: (pos: Position) => void;
}

export const PositionsList: React.FC<PositionsListProps> = React.memo(({ onJournalShortcut }) => {
  const {
    positions: basePositions,
    orders,
    exitPosition,
    modifySLTarget,
    journals,
    isMarketOpen,
    enforceMarketHours,
  } = useMainApp();
  const { livePositions } = useMarketData();
  const positions = livePositions && livePositions.length > 0 ? livePositions : basePositions;
  const isTradingBlocked = enforceMarketHours && !isMarketOpen;
  const [activeTab, setActiveTab] = useState<'open' | 'closed' | 'orders'>('open');

  const openPositions = React.useMemo(() => positions.filter((p) => p.status === 'Open'), [positions]);
  const closedPositions = React.useMemo(() => positions.filter((p) => p.status === 'Closed'), [positions]);

  const closedTradesStats = React.useMemo(() => {
    const total = closedPositions.length;
    const winningTrades = closedPositions.filter((p) => (p.realizedPnl || 0) > 0);
    const losingTrades = closedPositions.filter((p) => (p.realizedPnl || 0) < 0);
    const winRate = total > 0 ? Math.round((winningTrades.length / total) * 100) : 0;
    const totalRealizedPnl = closedPositions.reduce((sum, p) => sum + (p.realizedPnl || 0), 0);
    const grossWin = winningTrades.reduce((sum, p) => sum + (p.realizedPnl || 0), 0);
    const grossLoss = losingTrades.reduce((sum, p) => sum + Math.abs(p.realizedPnl || 0), 0);
    const avgWin = winningTrades.length > 0 ? grossWin / winningTrades.length : 0;
    const avgLoss = losingTrades.length > 0 ? grossLoss / losingTrades.length : 0;
    const expectancy = total > 0 ? totalRealizedPnl / total : 0;

    return {
      total,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate,
      totalRealizedPnl,
      avgWin,
      avgLoss,
      expectancy,
    };
  }, [closedPositions]);

  const isJournaled = React.useCallback(
    (posId: string) => journals.some((j) => j.positionId === posId),
    [journals]
  );

  const totalUnrealizedPnl = React.useMemo(() => {
    return openPositions.reduce((acc, pos) => {
      const singlePnl =
        pos.direction === 'Long'
          ? pos.currentPrice - pos.entryPrice
          : pos.entryPrice - pos.currentPrice;
      return acc + singlePnl * pos.quantity;
    }, 0);
  }, [openPositions]);

  const handleExit = React.useCallback(
    (id: string) => {
      exitPosition(id);
    },
    [exitPosition]
  );

  const [editingPosId, setEditingPosId] = useState<string | null>(null);
  const [editSL, setEditSL] = useState<string>('');
  const [editTgt, setEditTgt] = useState<string>('');

  const handleEditRiskStart = React.useCallback((p: Position) => {
    setEditingPosId(p.id);
    setEditSL(p.stopLoss?.toString() || '');
    setEditTgt(p.target?.toString() || '');
  }, []);

  const handleEditRiskSave = React.useCallback(
    (id: string) => {
      modifySLTarget(
        id,
        editSL ? parseFloat(editSL) : undefined,
        editTgt ? parseFloat(editTgt) : undefined
      );
      setEditingPosId(null);
    },
    [modifySLTarget, editSL, editTgt]
  );

  return (
    <div className="space-y-6 w-full">
      <UnderlineTabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'open', label: `Open Positions (${openPositions.length})` },
          { key: 'closed', label: `Closed Logs (${closedPositions.length})` },
          { key: 'orders', label: `Order Book (${orders.length})` },
        ]}
      />

      {activeTab === 'open' && (
        <div className="space-y-4">
          <Panel padding="md" className="flex justify-between items-center gap-4">
            <div className="space-y-1">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">
                Total Unrealized P&amp;L
              </span>
              <span
                className={`text-2xl font-bold font-mono tabular-nums block ${
                  totalUnrealizedPnl >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                }`}
              >
                {formatSignedINR(totalUnrealizedPnl)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">
                Active Count
              </span>
              <span className="text-lg font-bold font-mono text-[var(--text-primary)] tabular-nums mt-0.5 block">
                {openPositions.length}
              </span>
            </div>
          </Panel>

          {openPositions.length === 0 ? (
            <EmptyState
              title="No active open positions"
              description="Search watchlists or open the trading terminal to buy or sell simulated assets."
            />
          ) : (
            <div className="space-y-3">
              {openPositions.map((pos) => {
                const pnlValue =
                  pos.direction === 'Long'
                    ? (pos.currentPrice - pos.entryPrice) * pos.quantity
                    : (pos.entryPrice - pos.currentPrice) * pos.quantity;
                const isGreen = pnlValue >= 0;

                return (
                  <Panel key={pos.id} padding="sm" className="space-y-3">
                    <div className="flex flex-wrap justify-between items-start gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-[var(--text-primary)] break-all">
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
                        <span className="text-xs text-[var(--text-secondary)] block font-mono tabular-nums">
                          {pos.quantity} Qty · Entry {formatINR(pos.entryPrice)}
                        </span>
                      </div>

                      <div className="text-right space-y-0.5">
                        <span
                          className={`block text-base font-bold font-mono tabular-nums ${
                            isGreen ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                          }`}
                        >
                          {formatSignedINR(pnlValue)}
                        </span>
                        <span className="block text-xs text-[var(--text-secondary)] tabular-nums font-mono">
                          LTP {formatINR(pos.currentPrice)}
                        </span>
                      </div>
                    </div>

                    {editingPosId === pos.id ? (
                      <div className="bg-[var(--bg-elevated)] p-3.5 rounded-lg space-y-3 border border-[var(--border-subtle)]">
                        <div className="grid grid-cols-2 gap-3">
                          <Input
                            label="Stop-Loss (₹)"
                            type="number"
                            value={editSL ?? ''}
                            onChange={(e) => setEditSL(e.target.value)}
                          />
                          <Input
                            label="Target (₹)"
                            type="number"
                            value={editTgt ?? ''}
                            onChange={(e) => setEditTgt(e.target.value)}
                          />
                        </div>
                        <div className="flex gap-2 justify-end">
                          <Button variant="secondary" size="sm" onClick={() => setEditingPosId(null)}>
                            Cancel
                          </Button>
                          <Button variant="primary" size="sm" onClick={() => handleEditRiskSave(pos.id)}>
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-secondary)] font-mono tabular-nums py-1.5 border-y border-[var(--border-subtle)]">
                        <span>S/L: {pos.stopLoss ? formatINR(pos.stopLoss) : 'None'}</span>
                        <span>Target: {pos.target ? formatINR(pos.target) : 'None'}</span>
                      </div>
                    )}

                    {editingPosId !== pos.id && (
                      <div className="flex flex-wrap sm:flex-nowrap gap-2 pt-0.5">
                        <Button
                          variant={isTradingBlocked ? 'secondary' : 'danger-subtle'}
                          size="sm"
                          onClick={() => handleExit(pos.id)}
                          disabled={isTradingBlocked}
                          className="flex-1 min-w-[140px]"
                          title={
                            isTradingBlocked
                              ? 'Indian markets are currently closed. Exiting positions is disabled.'
                              : 'Exit position at market rate'
                          }
                        >
                          {!isTradingBlocked ? 'Exit Position (Market)' : 'Markets Closed'}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleEditRiskStart(pos)}
                          disabled={isTradingBlocked}
                          title={isTradingBlocked ? 'Markets closed' : 'Modify Stop Loss'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Modify S/L</span>
                        </Button>
                      </div>
                    )}
                  </Panel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'closed' && (
        <div className="space-y-4">
          <Panel padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <span className="text-xs font-medium text-[var(--text-secondary)] block">
                  Trading Win Rate
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-bold text-[var(--brand-primary)] font-mono tabular-nums">
                    {closedTradesStats.winRate}%
                  </span>
                  <span className="text-xs font-mono font-medium text-[var(--text-secondary)] tabular-nums">
                    ({closedTradesStats.winningTrades}/{closedTradesStats.total} winning trades)
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-medium text-[var(--text-secondary)] block">
                  Total Realized P&amp;L
                </span>
                <span
                  className={`text-xl font-bold font-mono tabular-nums mt-0.5 block ${
                    closedTradesStats.totalRealizedPnl >= 0
                      ? 'text-[var(--status-bull)]'
                      : 'text-[var(--status-bear)]'
                  }`}
                >
                  {formatSignedINR(closedTradesStats.totalRealizedPnl)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Avg Win</span>
                <span className="text-xs sm:text-sm font-semibold text-[var(--status-bull)] font-mono tabular-nums">
                  +{formatINR(closedTradesStats.avgWin, { decimals: 0 })}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Avg Loss</span>
                <span className="text-xs sm:text-sm font-semibold text-[var(--status-bear)] font-mono tabular-nums">
                  -{formatINR(closedTradesStats.avgLoss, { decimals: 0 })}
                </span>
              </div>
              <div>
                <span className="text-xs text-[var(--text-secondary)] block">Expectancy</span>
                <span
                  className={`text-xs sm:text-sm font-semibold font-mono tabular-nums ${
                    closedTradesStats.expectancy >= 0
                      ? 'text-[var(--status-bull)]'
                      : 'text-[var(--status-bear)]'
                  }`}
                >
                  {formatSignedINR(closedTradesStats.expectancy, 0)}/trade
                </span>
              </div>
            </div>
          </Panel>

          {closedPositions.length === 0 ? (
            <EmptyState
              title="No closed trade logs"
              description="Complete market exits to populate realized P&L history and performance stats."
            />
          ) : (
            <div className="space-y-3">
              {closedPositions.map((pos) => {
                const isWin = (pos.realizedPnl || 0) > 0;
                const journalLogged = isJournaled(pos.id);

                return (
                  <Panel key={pos.id} padding="sm" className="space-y-3">
                    <div className="flex flex-wrap justify-between items-start gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-[var(--text-primary)] break-all">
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
                        <span className="text-xs text-[var(--text-secondary)] block font-mono tabular-nums">
                          {pos.quantity} Qty · Entry {formatINR(pos.entryPrice)}
                        </span>
                      </div>

                      <div className="text-right space-y-0.5">
                        <span
                          className={`block text-base font-bold font-mono tabular-nums ${
                            isWin ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                          }`}
                        >
                          {formatSignedINR(pos.realizedPnl || 0)}
                        </span>
                        <span className="block text-xs text-[var(--text-secondary)] tabular-nums font-mono">
                          Exit {formatINR(pos.currentPrice)}
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-xs text-[var(--text-secondary)] font-mono pt-2 border-t border-[var(--border-subtle)]">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          Closed{' '}
                          {pos.closedTimestamp
                            ? new Date(pos.closedTimestamp).toLocaleDateString('en-IN')
                            : 'Recently'}
                        </span>
                      </span>
                    </div>

                    {!journalLogged ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth
                        onClick={() => onJournalShortcut(pos)}
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                        <span>Add to Trading Journal</span>
                      </Button>
                    ) : (
                      <div className="w-full py-2 bg-[var(--status-bull-bg)] text-[var(--status-bull)] rounded-lg text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Entry Logged in Journal</span>
                      </div>
                    )}
                  </Panel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <EmptyState
              title="No orders placed"
              description="Orders you execute or queue will appear here with execution timestamps and prices."
            />
          ) : (
            orders.map((ord) => (
              <Panel key={ord.id} padding="sm" className="flex flex-wrap justify-between items-center gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[var(--text-primary)] break-all">
                      {ord.symbol}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                        ord.direction === 'Buy'
                          ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                          : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
                      }`}
                    >
                      {ord.direction}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-secondary)] block font-mono tabular-nums">
                    {ord.quantity} Qty · {ord.type}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] block font-mono tabular-nums">
                    {new Date(ord.timestamp).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="text-right space-y-1">
                  <span className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] font-mono tabular-nums">
                    {ord.price ? formatINR(ord.price) : 'Market Price'}
                  </span>
                  <span
                    className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md ${
                      ord.status === 'Executed'
                        ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                        : ord.status === 'Pending'
                        ? 'bg-[var(--status-warn-bg)] text-[var(--status-warn)]'
                        : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
                    }`}
                  >
                    {ord.status}
                  </span>
                </div>
              </Panel>
            ))
          )}
        </div>
      )}
    </div>
  );
});
