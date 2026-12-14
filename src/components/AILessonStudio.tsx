/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Lesson, Course } from '../types';
import {
  Volume2,
  VolumeX,
  ArrowRight,
  Target,
  TrendingUp,
  CheckCircle2,
  Lightbulb,
} from 'lucide-react';
import { formatINR, formatSignedINR, formatNumberIN } from '../utils/currency';
import { Button, SegmentedControl } from './ui';

interface AILessonStudioProps {
  lesson: Lesson;
  course: Course;
  lang: 'English' | 'Hindi';
  onLanguageChange?: (lang: 'English' | 'Hindi') => void;
  onCompleteLesson: () => void;
}

export const AILessonStudio: React.FC<AILessonStudioProps> = ({
  lesson,
  course,
  lang,
  onLanguageChange,
  onCompleteLesson,
}) => {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [hasSpeechSupport, setHasSpeechSupport] = useState(true);
  const [activeTab, setActiveTab] = useState<'notes' | 'practice' | 'quiz'>('notes');

  const [activePattern, setActivePattern] = useState<'hammer' | 'engulfing' | 'breakout'>('hammer');

  const [optionType, setOptionType] = useState<'CALL' | 'PUT'>('CALL');
  const [strikePrice, setStrikePrice] = useState<number>(22000);
  const [optionPremium, setOptionPremium] = useState<number>(200);
  const [spotPrice, setSpotPrice] = useState<number>(22350);

  const [capital, setCapital] = useState<number>(100000);
  const [riskPct, setRiskPct] = useState<number>(1);
  const [entryPrice, setEntryPrice] = useState<number>(500);
  const [stopLossPrice, setStopLossPrice] = useState<number>(490);

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  useEffect(() => {
    setHasSpeechSupport(typeof window !== 'undefined' && 'speechSynthesis' in window);
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    }
    setSelectedOption(null);
    setQuizSubmitted(false);
    setActiveTab('notes');
  }, [lesson.id]);

  const handleToggleAudio = () => {
    if (!hasSpeechSupport) return;

    if (isPlayingAudio) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    } else {
      window.speechSynthesis.cancel();
      const rawText = lang === 'Hindi' && lesson.contentHindi ? lesson.contentHindi : lesson.content;
      const cleanText = `${lesson.title}. ${rawText.replace(/[#\-*]/g, ' ')}`;
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 1.0;
      utterance.onend = () => setIsPlayingAudio(false);
      utterance.onerror = () => setIsPlayingAudio(false);
      window.speechSynthesis.speak(utterance);
      setIsPlayingAudio(true);
    }
  };

  const patternDetails = {
    hammer: {
      name: 'Hammer (Bullish Reversal)',
      open: 100,
      high: 104,
      low: 72,
      close: 103,
      desc: 'Forms after a decline. The long lower wick shows buyers stepped in strongly to push prices back up.',
    },
    engulfing: {
      name: 'Bullish Engulfing',
      open: 85,
      high: 128,
      low: 82,
      close: 124,
      desc: 'Strong upward candle that completely covers the prior red candle, signaling strong buying momentum.',
    },
    breakout: {
      name: 'Momentum Breakout',
      open: 92,
      high: 140,
      low: 90,
      close: 136,
      desc: 'Large green body closing near the high, showing decisive buyer control above resistance.',
    },
  }[activePattern];

  const optionIntrinsic =
    optionType === 'CALL'
      ? Math.max(0, spotPrice - strikePrice)
      : Math.max(0, strikePrice - spotPrice);
  const netPnL = optionIntrinsic - optionPremium;
  const breakEven =
    optionType === 'CALL' ? strikePrice + optionPremium : strikePrice - optionPremium;

  const maxRiskAmount = (capital * riskPct) / 100;
  const riskPerUnit = Math.max(1, Math.abs(entryPrice - stopLossPrice));
  const recommendedQty = Math.floor(maxRiskAmount / riskPerUnit);
  const targetPrice = entryPrice + riskPerUnit * 2;

  const toolType: 'options' | 'candles' | 'risk' =
    course.category === 'Options'
      ? 'options'
      : course.category === 'Price Action' || lesson.title.toLowerCase().includes('candle')
      ? 'candles'
      : 'risk';

  const activeContent =
    lang === 'Hindi' && lesson.contentHindi ? lesson.contentHindi : lesson.content;

  return (
    <div className="space-y-4 max-w-full overflow-hidden">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-elevated)] p-2.5 rounded-xl border border-[var(--border-subtle)]">
        <SegmentedControl
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { key: 'notes', label: 'Lesson Notes' },
            { key: 'practice', label: 'Interactive Tool' },
            { key: 'quiz', label: 'Quick Quiz' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          {lesson.contentHindi && onLanguageChange && (
            <SegmentedControl
              value={lang}
              onChange={onLanguageChange}
              items={[
                { key: 'English', label: 'English' },
                { key: 'Hindi', label: 'हिंदी' },
              ]}
            />
          )}

          {hasSpeechSupport && (
            <Button
              variant={isPlayingAudio ? 'danger-subtle' : 'secondary'}
              size="sm"
              onClick={handleToggleAudio}
            >
              {isPlayingAudio ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  <span>Listen</span>
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* TAB 1: LESSON NOTES */}
      {activeTab === 'notes' && (
        <div className="space-y-4">
          {lesson.keyTakeaways && lesson.keyTakeaways.length > 0 && (
            <div className="bg-[var(--brand-subtle)] p-4 rounded-xl border border-[var(--brand-primary)]/20 space-y-2">
              <span className="text-xs font-semibold text-[var(--brand-primary)] block">
                Key Takeaways
              </span>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[var(--text-primary)]">
                {lesson.keyTakeaways.map((point, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--status-bull)] shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-[var(--bg-elevated)]/50 p-4 sm:p-5 rounded-xl border border-[var(--border-subtle)] text-xs sm:text-[13px] text-[var(--text-primary)] leading-relaxed space-y-3">
            {activeContent.split('\n\n').map((para, i) => {
              const trimmed = para.trim();
              if (!trimmed) return null;
              if (trimmed.startsWith('###')) {
                return (
                  <h4
                    key={i}
                    className="text-sm font-semibold text-[var(--text-primary)] pt-2 border-b border-[var(--border-subtle)] pb-1"
                  >
                    {trimmed.replace(/^###\s*/, '')}
                  </h4>
                );
              }
              if (trimmed.startsWith('-')) {
                return (
                  <ul key={i} className="list-disc pl-5 space-y-1.5">
                    {trimmed.split('\n').map((item, j) => (
                      <li key={j} className="text-[var(--text-secondary)]">
                        {item.replace(/^-\s*/, '').trim()}
                      </li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={i} className="text-[var(--text-secondary)]">
                  {trimmed}
                </p>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE TOOL */}
      {activeTab === 'practice' && (
        <div className="bg-[var(--bg-elevated)]/50 p-4 rounded-xl border border-[var(--border-subtle)] space-y-4">
          {toolType === 'candles' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[var(--brand-primary)]" />
                  <span>Select Candlestick Pattern</span>
                </span>
                <SegmentedControl
                  value={activePattern}
                  onChange={setActivePattern}
                  items={[
                    { key: 'hammer', label: 'Hammer' },
                    { key: 'engulfing', label: 'Engulfing' },
                    { key: 'breakout', label: 'Breakout' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)]">
                <div className="flex flex-col items-center justify-center">
                  <svg className="w-28 h-36" viewBox="0 0 120 140">
                    {(() => {
                      const getY = (price: number) =>
                        125 - Math.max(0, Math.min(1, (price - 60) / 90)) * 105;
                      const yHigh = getY(patternDetails.high);
                      const yLow = getY(patternDetails.low);
                      const yOpen = getY(patternDetails.open);
                      const yClose = getY(patternDetails.close);
                      const yTop = Math.min(yOpen, yClose);
                      const bodyH = Math.max(8, Math.abs(yClose - yOpen));
                      return (
                        <>
                          <line
                            x1="60"
                            y1={yHigh}
                            x2="60"
                            y2={yLow}
                            stroke="#16A34A"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                          <rect x="42" y={yTop} width="36" height={bodyH} fill="#16A34A" rx="3" />
                        </>
                      );
                    })()}
                  </svg>
                  <div className="grid grid-cols-4 gap-1.5 w-full text-center text-xs font-mono tabular-nums pt-2 border-t border-[var(--border-subtle)]">
                    <div>
                      <span className="text-[var(--text-muted)] block text-xs">Open</span>
                      <span className="text-[var(--text-primary)] font-semibold">
                        ₹{patternDetails.open}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-xs">High</span>
                      <span className="text-[var(--status-bull)] font-semibold">
                        ₹{patternDetails.high}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-xs">Low</span>
                      <span className="text-[var(--status-bear)] font-semibold">
                        ₹{patternDetails.low}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-xs">Close</span>
                      <span className="text-[var(--status-bull)] font-semibold">
                        ₹{patternDetails.close}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    {patternDetails.name}
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {patternDetails.desc}
                  </p>
                  <div className="p-2.5 bg-[var(--brand-subtle)] rounded-lg border border-[var(--brand-primary)]/20 text-xs text-[var(--text-primary)] flex items-start gap-2">
                    <Lightbulb className="w-4 h-4 text-[var(--status-warn)] shrink-0 mt-0.5" />
                    <span>Always wait for the candle to close before taking a trade entry.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {toolType === 'options' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">Option Type</span>
                  <div className="flex bg-[var(--bg-elevated)] p-0.5 rounded-lg border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setOptionType('CALL')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                        optionType === 'CALL'
                          ? 'bg-[var(--status-bull)] text-white'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      CALL (CE)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOptionType('PUT')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                        optionType === 'PUT'
                          ? 'bg-[var(--status-bear)] text-white'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      PUT (PE)
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[var(--text-secondary)] mb-1">
                    <span>Strike Price</span>
                    <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatINR(strikePrice, { decimals: 0 })}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="21000"
                    max="23000"
                    step="100"
                    value={strikePrice}
                    onChange={(e) => setStrikePrice(Number(e.target.value))}
                    className="w-full accent-[var(--brand-primary)]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[var(--text-secondary)] mb-1">
                    <span>Premium Paid</span>
                    <span className="font-mono font-semibold text-[var(--status-warn)] tabular-nums">
                      {formatINR(optionPremium, { decimals: 0 })}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="500"
                    step="10"
                    value={optionPremium}
                    onChange={(e) => setOptionPremium(Number(e.target.value))}
                    className="w-full accent-[var(--status-warn)]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[var(--text-secondary)] mb-1">
                    <span>Market Expiry Price</span>
                    <span className="font-mono font-semibold text-[var(--brand-primary)] tabular-nums">
                      {formatINR(spotPrice, { decimals: 0 })}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="21000"
                    max="23000"
                    step="50"
                    value={spotPrice}
                    onChange={(e) => setSpotPrice(Number(e.target.value))}
                    className="w-full accent-[var(--brand-primary)]"
                  />
                </div>
              </div>

              <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] flex flex-col justify-between space-y-3">
                <span className="font-semibold text-[var(--text-primary)] text-xs">
                  Payoff Summary
                </span>
                <div className="space-y-2 bg-[var(--bg-elevated)]/60 p-3 rounded-lg border border-[var(--border-subtle)] font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Break-Even Price:</span>
                    <span className="font-semibold text-[var(--status-warn)]">
                      {formatINR(breakEven, { decimals: 0 })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Intrinsic Value:</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatINR(optionIntrinsic, { decimals: 0 })}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Net P&amp;L per unit:
                    </span>
                    <span
                      className={`font-bold text-sm ${
                        netPnL >= 0 ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                      }`}
                    >
                      {formatSignedINR(netPnL, 0)}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {optionType === 'CALL'
                    ? 'Calls profit when market closes above Strike + Premium.'
                    : 'Puts profit when market closes below Strike - Premium.'}
                </p>
              </div>
            </div>
          )}

          {toolType === 'risk' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                <span className="font-semibold text-[var(--text-primary)] block">
                  Position Size Calculator
                </span>
                <div>
                  <label className="text-[var(--text-secondary)] block mb-1">
                    Account Capital (₹)
                  </label>
                  <input
                    type="number"
                    value={capital}
                    onChange={(e) => setCapital(Number(e.target.value) || 0)}
                    className="w-full h-9 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[var(--text-secondary)] block mb-1">Risk %</label>
                    <input
                      type="number"
                      step="0.5"
                      value={riskPct}
                      onChange={(e) => setRiskPct(Number(e.target.value) || 1)}
                      className="w-full h-9 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-2.5 text-[var(--brand-primary)] font-semibold font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
                    />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] block mb-1">Entry (₹)</label>
                    <input
                      type="number"
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(Number(e.target.value) || 0)}
                      className="w-full h-9 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-2.5 text-[var(--text-primary)] font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
                    />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)] block mb-1">Stop Loss</label>
                    <input
                      type="number"
                      value={stopLossPrice}
                      onChange={(e) => setStopLossPrice(Number(e.target.value) || 0)}
                      className="w-full h-9 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-2.5 text-[var(--status-bear)] font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] flex flex-col justify-between space-y-3">
                <span className="font-semibold text-[var(--text-primary)]">Safe Order Sizing</span>
                <div className="space-y-2 bg-[var(--bg-elevated)]/60 p-3 rounded-lg border border-[var(--border-subtle)] font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Max Risk Allowed:</span>
                    <span className="text-[var(--status-bear)] font-semibold">
                      {formatINR(maxRiskAmount, { decimals: 0 })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">1:2 Target Price:</span>
                    <span className="text-[var(--status-bull)] font-semibold">
                      {formatINR(targetPrice, { decimals: 0 })}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2">
                    <span className="text-[var(--text-primary)] font-semibold">
                      Safe Quantity:
                    </span>
                    <span className="text-[var(--brand-primary)] font-bold text-sm">
                      {formatNumberIN(recommendedQty)} Shares
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Keeping risk at 1%–2% per trade protects your capital through losing streaks.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: QUICK QUIZ */}
      {activeTab === 'quiz' && (
        <div className="bg-[var(--bg-elevated)]/50 p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[var(--status-warn)]" />
              <span>Quick Knowledge Check</span>
            </span>
            <span className="text-xs text-[var(--status-warn)] font-mono font-semibold">
              +20 XP
            </span>
          </div>

          <p className="text-xs sm:text-sm text-[var(--text-primary)] font-medium">
            What is the most important rule for long-term survival in trading?
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              'Strict position sizing and honoring stop-loss levels',
              'Using 100% capital on a single high-conviction trade',
              'Averaging down into losing option positions',
              'Trading without a predefined exit plan',
            ].map((opt, oIdx) => {
              const isSelected = selectedOption === oIdx;
              const isCorrect = oIdx === 0;

              let btnClass =
                'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--brand-primary)] text-[var(--text-primary)]';
              if (quizSubmitted) {
                if (isCorrect)
                  btnClass =
                    'bg-[var(--status-bull-bg)] border-[var(--status-bull)] text-[var(--status-bull)] font-semibold';
                else if (isSelected)
                  btnClass =
                    'bg-[var(--status-bear-bg)] border-[var(--status-bear)] text-[var(--status-bear)]';
              }

              return (
                <button
                  key={oIdx}
                  type="button"
                  onClick={() => {
                    setSelectedOption(oIdx);
                    setQuizSubmitted(true);
                  }}
                  className={`p-3 rounded-lg border text-left transition cursor-pointer ${btnClass}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {quizSubmitted && (
            <div className="bg-[var(--brand-subtle)] p-3 rounded-lg border border-[var(--brand-primary)]/20 text-xs text-[var(--text-primary)] flex flex-wrap items-center justify-between gap-2">
              <span>
                {selectedOption === 0
                  ? 'Correct! Risk management is the foundation of consistent trading.'
                  : 'Remember: Protecting capital with stop-losses and sizing always comes first.'}
              </span>
              <Button variant="primary" size="sm" onClick={onCompleteLesson}>
                <span>Next Lesson</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
