/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useMainApp, useActiveAsset } from '../store';
import { Check, ShieldCheck } from 'lucide-react';
import { StockChart } from './StockChart';
import { formatINR, formatPercent } from '../utils/currency';
import { Button, Panel, SegmentedControl, Input } from './ui';

interface TradeScreenProps {
  onSuccess: () => void;
}

export const TradeScreen: React.FC<TradeScreenProps> = React.memo(({ onSuccess }) => {
  const { addOrder, user, isMarketOpen, enforceMarketHours } = useMainApp();
  const { selectedAsset } = useActiveAsset();
  const isTradingBlocked = enforceMarketHours && !isMarketOpen;

  const [direction, setDirection] = useState<'Buy' | 'Sell'>('Buy');
  const [orderType, setOrderType] = useState<'Market' | 'Limit' | 'Stop-Loss'>('Market');
  const [qty, setQty] = useState<number>(50);
  const [limitPrice, setLimitPrice] = useState<string>(selectedAsset.ltp.toFixed(2));
  const [triggerPrice, setTriggerPrice] = useState<string>((selectedAsset.ltp * 0.99).toFixed(2));
  const [stopLoss, setStopLoss] = useState<string>('');
  const [target, setTarget] = useState<string>('');
  const [feedback, setFeedback] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    setLimitPrice(selectedAsset.ltp.toFixed(2));
    setTriggerPrice((selectedAsset.ltp * 0.99).toFixed(2));

    const preQty = localStorage.getItem('risk_calc_qty');
    const preSL = localStorage.getItem('risk_calc_sl');
    const preTarget = localStorage.getItem('risk_calc_target');

    if (preQty) {
      setQty(parseInt(preQty, 10) || 50);
      localStorage.removeItem('risk_calc_qty');
    }
    if (preSL) {
      setStopLoss(preSL);
      localStorage.removeItem('risk_calc_sl');
    } else {
      setStopLoss('');
    }
    if (preTarget) {
      setTarget(preTarget);
      localStorage.removeItem('risk_calc_target');
    } else {
      setTarget('');
    }
  }, [selectedAsset.symbol]);

  const activePrice =
    orderType === 'Market' ? selectedAsset.ltp : parseFloat(limitPrice) || selectedAsset.ltp;

  const { safeQty, autoSLPrice, marginRequired } = React.useMemo(() => {
    const userBalance = user?.virtualBalance || 500000;
    const riskCapital = userBalance * 0.01;
    const slVal = parseFloat(stopLoss);
    const hasSL = !isNaN(slVal) && slVal > 0;
    const slPrice = hasSL
      ? slVal
      : direction === 'Buy'
      ? activePrice * 0.98
      : activePrice * 1.02;

    const riskPerShare = Math.max(0.05, Math.abs(activePrice - slPrice));
    const recommendedQty = Math.max(1, Math.floor(riskCapital / riskPerShare));
    const marginReq = activePrice * qty;

    return {
      safeQty: recommendedQty,
      autoSLPrice: slPrice,
      marginRequired: marginReq,
    };
  }, [user?.virtualBalance, stopLoss, direction, activePrice, qty]);

  const handleApplySafeSizing = () => {
    setQty(safeQty);
    if (!stopLoss) {
      setStopLoss(autoSLPrice.toFixed(2));
    }
  };

  const handleQtyStep = (amt: number) => {
    setQty((prev) => Math.max(1, prev + amt));
  };

  const handleOrderSubmission = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!Number.isFinite(qty) || qty < 1) {
      setFeedback({ success: false, message: 'Quantity must be at least 1.' });
      return;
    }

    const parsedLimit = orderType !== 'Market' ? parseFloat(limitPrice) : undefined;
    if (orderType !== 'Market' && (!Number.isFinite(parsedLimit) || (parsedLimit ?? 0) <= 0)) {
      setFeedback({ success: false, message: 'Please enter a valid positive limit price.' });
      return;
    }

    const parsedTrigger = orderType === 'Stop-Loss' ? parseFloat(triggerPrice) : undefined;
    if (orderType === 'Stop-Loss' && (!Number.isFinite(parsedTrigger) || (parsedTrigger ?? 0) <= 0)) {
      setFeedback({ success: false, message: 'Please enter a valid positive trigger price.' });
      return;
    }

    const parsedSL = stopLoss.trim() ? parseFloat(stopLoss) : undefined;
    if (stopLoss.trim() && (!Number.isFinite(parsedSL) || (parsedSL ?? 0) <= 0)) {
      setFeedback({ success: false, message: 'Stop-Loss price must be a positive number.' });
      return;
    }

    const parsedTarget = target.trim() ? parseFloat(target) : undefined;
    if (target.trim() && (!Number.isFinite(parsedTarget) || (parsedTarget ?? 0) <= 0)) {
      setFeedback({ success: false, message: 'Target price must be a positive number.' });
      return;
    }

    const res = addOrder({
      symbol: selectedAsset.symbol,
      direction,
      type: orderType,
      quantity: Math.floor(qty),
      price: parsedLimit,
      triggerPrice: parsedTrigger,
      stopLoss: parsedSL,
      target: parsedTarget,
    });

    setFeedback(res);

    if (res.success) {
      onSuccess();
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-5 pb-20 w-full">
      {/* Asset Header */}
      <Panel padding="sm" className="flex justify-between items-center gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-bold font-mono text-[var(--text-primary)] truncate">
            {selectedAsset.symbol}
          </h2>
          <span className="text-xs text-[var(--text-secondary)] block truncate">
            {selectedAsset.name}
          </span>
        </div>

        <div className="text-right shrink-0">
          <span className="text-lg sm:text-xl font-bold text-[var(--text-primary)] font-mono tabular-nums block">
            {formatINR(selectedAsset.ltp)}
          </span>
          <span
            className={`text-xs font-mono font-semibold tabular-nums ${
              selectedAsset.change >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
            }`}
          >
            {formatPercent(selectedAsset.change)}
          </span>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Chart */}
        <div className="lg:col-span-7 space-y-4 min-w-0">
          <StockChart height={360} showControls={true} />
        </div>

        {/* Right Column: Sticky Order Ticket */}
        <Panel padding="md" className="lg:col-span-5 lg:sticky lg:top-6 relative overflow-hidden">
          {feedback && (
            <div className="absolute inset-0 bg-[var(--bg-surface)] flex flex-col items-center justify-center z-10 p-6 text-center">
              {feedback.success ? (
                <div className="space-y-3">
                  <div className="w-12 h-12 bg-[var(--status-bull-bg)] rounded-full flex items-center justify-center mx-auto text-[var(--status-bull)]">
                    <Check className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">Order Executed</h3>
                  <p className="text-xs text-[var(--text-secondary)]">{feedback.message}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-12 h-12 bg-[var(--status-bear-bg)] rounded-full flex items-center justify-center mx-auto text-[var(--status-bear)] font-bold text-lg">
                    !
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">Order Rejected</h3>
                  <p className="text-xs text-[var(--status-bear)] max-w-xs">{feedback.message}</p>
                  <Button variant="secondary" size="sm" onClick={() => setFeedback(null)}>
                    Adjust Order
                  </Button>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleOrderSubmission} className="space-y-4">
            {/* Buy / Sell Segmented Toggle */}
            <div className="grid grid-cols-2 bg-[var(--bg-elevated)] rounded-lg p-1 border border-[var(--border-subtle)] gap-1">
              <button
                type="button"
                onClick={() => setDirection('Buy')}
                className={`h-9 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  direction === 'Buy'
                    ? 'bg-[var(--status-bull)] text-white shadow-[var(--shadow-surface)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Buy (Long)
              </button>
              <button
                type="button"
                onClick={() => setDirection('Sell')}
                className={`h-9 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  direction === 'Sell'
                    ? 'bg-[var(--status-bear)] text-white shadow-[var(--shadow-surface)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Sell (Short)
              </button>
            </div>

            {/* Order Type Toggle */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Execution Type
              </label>
              <SegmentedControl
                value={orderType}
                onChange={setOrderType}
                fullWidth
                items={[
                  { key: 'Market', label: 'Market' },
                  { key: 'Limit', label: 'Limit' },
                  { key: 'Stop-Loss', label: 'Stop-Loss' },
                ]}
              />
            </div>

            {/* 1-Click Safe Position Size Helper */}
            <div className="flex items-center justify-between bg-[var(--brand-subtle)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-xs gap-2">
              <span className="text-[var(--text-primary)] flex items-center gap-1.5 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                <span className="truncate">
                  1% Risk Size: <strong className="font-mono tabular-nums">{safeQty} shares</strong>
                </span>
              </span>
              <button
                type="button"
                onClick={handleApplySafeSizing}
                className="text-[var(--brand-primary)] hover:underline font-semibold text-xs cursor-pointer shrink-0"
              >
                Use Safe Qty
              </button>
            </div>

            {/* Quantity & Price */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Quantity
                </label>
                <div className="flex h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-1 items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => handleQtyStep(-10)}
                    className="w-8 h-8 rounded-md hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold cursor-pointer shrink-0"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="flex-1 min-w-0 text-center bg-transparent font-semibold text-sm text-[var(--text-primary)] font-mono tabular-nums focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleQtyStep(10)}
                    className="w-8 h-8 rounded-md hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold cursor-pointer shrink-0"
                  >
                    +
                  </button>
                </div>
              </div>

              <Input
                label={orderType === 'Market' ? 'Market Price' : 'Limit Price (₹)'}
                type="text"
                disabled={orderType === 'Market'}
                value={orderType === 'Market' ? formatINR(selectedAsset.ltp) : limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>

            {/* Stop Loss & Target */}
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Stop-Loss (₹)"
                type="number"
                step="0.05"
                placeholder="Optional S/L"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                className="font-mono tabular-nums"
              />
              <Input
                label="Target Price (₹)"
                type="number"
                step="0.05"
                placeholder="Optional Target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>

            {orderType === 'Stop-Loss' && (
              <Input
                label="Trigger Activation Price (₹)"
                type="number"
                step="0.05"
                required
                value={triggerPrice}
                onChange={(e) => setTriggerPrice(e.target.value)}
                className="font-mono tabular-nums"
              />
            )}

            {/* Order Summary */}
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3.5 space-y-2 text-xs">
              <div className="flex justify-between gap-2 text-[var(--text-secondary)]">
                <span>Order Value</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)] font-semibold text-right">
                  {formatINR(marginRequired)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[var(--text-secondary)]">
                <span>Simulated Brokerage &amp; Taxes</span>
                <span className="font-mono tabular-nums text-[var(--status-bull)] font-semibold text-right">
                  {formatINR(0)} (Paper Trading)
                </span>
              </div>
              <div className="flex justify-between gap-2 font-semibold text-[var(--text-primary)] pt-2 border-t border-[var(--border-subtle)]">
                <span>Cash Needed</span>
                <span className="font-mono tabular-nums text-right">{formatINR(marginRequired)}</span>
              </div>
            </div>

            {isTradingBlocked && (
              <div className="bg-[var(--status-warn-bg)] border border-[var(--border-subtle)] rounded-lg p-3 text-xs text-[var(--status-warn)]">
                Indian markets are currently closed. You can disable &ldquo;Enforce Market Hours&rdquo; in Profile Settings to practice 24/7.
              </div>
            )}

            <Button
              type="submit"
              disabled={isTradingBlocked}
              variant={isTradingBlocked ? 'secondary' : direction === 'Buy' ? 'bull' : 'bear'}
              size="lg"
              fullWidth
            >
              <span className="truncate">
                {isTradingBlocked
                  ? 'Markets Closed'
                  : `Place ${direction} Order (${formatINR(marginRequired, { decimals: 0 })})`}
              </span>
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
});
