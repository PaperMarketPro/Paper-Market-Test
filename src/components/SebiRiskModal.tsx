/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';

interface SebiRiskModalProps {
  isOpen: boolean;
  onConfirm: () => void;
  onClose?: () => void;
}

export const SebiRiskModal: React.FC<SebiRiskModalProps> = ({ isOpen, onConfirm }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div
          key="sebi-modal-backdrop"
          className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sebi-risk-title"
        >
          <motion.div
            key="sebi-modal-content"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="relative w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-modal)] overflow-hidden p-6 sm:p-7 text-[var(--text-primary)]"
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-lg bg-[var(--status-warn-bg)] text-[var(--status-warn)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 id="sebi-risk-title" className="text-lg font-semibold text-[var(--text-primary)] leading-snug">
                  Risk Disclosure for Futures & Options
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Mandatory regulatory disclosure as required by SEBI.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 mb-6 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="font-mono text-xs font-semibold text-[var(--text-muted)] mt-0.5">01</span>
                <p>
                  <strong className="text-[var(--text-primary)] font-semibold">9 out of 10</strong> individual traders in equity Futures and Options segment incurred net losses.
                </p>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="font-mono text-xs font-semibold text-[var(--text-muted)] mt-0.5">02</span>
                <p>
                  On average, loss makers registered net trading loss close to <strong className="text-[var(--text-primary)] font-semibold font-mono">₹50,000</strong>.
                </p>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="font-mono text-xs font-semibold text-[var(--text-muted)] mt-0.5">03</span>
                <p>
                  Over and above net trading losses incurred, loss makers expended an additional <strong className="text-[var(--text-primary)] font-semibold font-mono">28%</strong> of net trading losses as transaction costs.
                </p>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="font-mono text-xs font-semibold text-[var(--text-muted)] mt-0.5">04</span>
                <p>
                  Those making net trading profits incurred between <strong className="text-[var(--text-primary)] font-semibold font-mono">15% to 50%</strong> of such profits as transaction cost.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 text-xs font-medium text-[var(--brand-primary)] mb-5 bg-[var(--brand-subtle)] border border-[var(--border-subtle)] py-2.5 px-4 rounded-lg">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Mandatory educational notice required by SEBI</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onConfirm();
              }}
              className="w-full h-11 px-5 rounded-lg font-semibold text-sm text-[var(--brand-fg)] bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>I Understand, Continue</span>
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
