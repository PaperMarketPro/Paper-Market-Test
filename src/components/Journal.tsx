/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useMainApp } from '../store';
import { getApiUrl } from '../config';
import { getAiRequestHeaders } from '../utils/aiHeaders';
import { Position, EmotionTag, MistakeTag } from '../types';
import { Plus, Search, Check, Sparkles, BrainCircuit, Bot, AlertCircle, RotateCcw } from 'lucide-react';
import { formatINR, formatSignedINR } from '../utils/currency';
import { Button, Panel, SegmentedControl, Modal, EmptyState } from './ui';

interface JournalProps {
  preselectedPosition?: Position | null;
  onClearPreselected: () => void;
}

export const Journal: React.FC<JournalProps> = React.memo(({ preselectedPosition, onClearPreselected }) => {
  const { journals, positions, addJournalEntry, user, cognitiveRules } = useMainApp();
  const [showModal, setShowModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pnlFilter, setPnlFilter] = useState<'All' | 'Profits' | 'Losses'>('All');

  const [selectedPosition, setSelectedPosition] = useState<Position | null>(null);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [entryReason, setEntryReason] = useState('');
  const [exitReason, setExitReason] = useState('');
  const [emotions, setEmotions] = useState<EmotionTag[]>([]);
  const [mistakes, setMistakes] = useState<MistakeTag[]>([]);
  const [lessons, setLessons] = useState('');

  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [journalSummary, setJournalSummary] = useState<{
    summary: string;
    recurringPatterns: string[];
    emotionalTriggers: string[];
    actionableFocus: string;
  } | null>(null);

  const unjournaledPositions = positions.filter(
    (p) => p.status === 'Closed' && !journals.some((j) => j.positionId === p.id)
  );

  useEffect(() => {
    if (preselectedPosition) {
      setSelectedPosition(preselectedPosition);
      setShowModal(true);
      onClearPreselected();
    }
  }, [preselectedPosition, onClearPreselected]);

  const EMOTIONS: { tag: EmotionTag; color: string }[] = [
    { tag: 'Disciplined', color: 'bg-[var(--status-bull-bg)] text-[var(--status-bull)] border-[var(--status-bull)]/20' },
    { tag: 'Patient', color: 'bg-[var(--status-bull-bg)] text-[var(--status-bull)] border-[var(--status-bull)]/20' },
    { tag: 'FOMO', color: 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn)]/20' },
    { tag: 'Greedy', color: 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn)]/20' },
    { tag: 'Fearful', color: 'bg-[var(--status-bear-bg)] text-[var(--status-bear)] border-[var(--status-bear)]/20' },
    { tag: 'Revenge', color: 'bg-[var(--status-bear-bg)] text-[var(--status-bear)] border-[var(--status-bear)]/20' },
    { tag: 'Anxious', color: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]' },
    { tag: 'Overconfident', color: 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn)]/20' },
  ];

  const MISTAKES: MistakeTag[] = [
    'Early Exit',
    'Late Exit',
    'Moved Stop Loss',
    'Oversized Position',
    'No Plan',
    'FOMO Entry',
    'Revenge Trade',
    'Broke Rules',
  ];

  const toggleEmotion = (tag: EmotionTag) => {
    setEmotions((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const toggleMistake = (tag: MistakeTag) => {
    setMistakes((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setSelectedPosition(null);
    setAiError(null);
    setEntryReason('');
    setExitReason('');
    setEmotions([]);
    setMistakes([]);
    setLessons('');
  };

  const handleAutoFillWithAI = async (pos: Position) => {
    if (isAiGenerating) return;
    setSelectedPosition(pos);
    setShowModal(true);
    setIsAiGenerating(true);
    setAiError(null);

    try {
      const headers = await getAiRequestHeaders();
      const res = await fetch(getApiUrl('/api/journal/auto-generate'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          symbol: pos.symbol,
          direction: pos.direction,
          entryPrice: pos.entryPrice,
          exitPrice: pos.currentPrice,
          realizedPnl: pos.realizedPnl || 0,
          quantity: pos.quantity,
          closedTimestamp: pos.closedTimestamp,
          additionalNotes: 'Auto analyzed by AI Journal.',
          llmConfig: user?.llmConfig,
          cognitiveRules,
        }),
      });

      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch (_) {}

      if (res.ok && data.success && data.entry) {
        const { entry } = data;
        setEntryReason(entry.entryReason || '');
        setExitReason(entry.exitReason || '');
        setEmotions(entry.emotionTags || []);
        setMistakes(entry.mistakeTags || []);
        setLessons(entry.lessonLearned || '');
      } else {
        throw new Error(data.error || 'Failed to generate AI trade journal reflection.');
      }
    } catch (err: any) {
      setAiError(err?.message || 'Unable to generate AI trade reflection. You can retry or fill manually.');
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleSummarizeJournals = async () => {
    if (isSummarizing || journals.length === 0) return;
    setIsSummarizing(true);
    setSummaryError(null);

    try {
      const headers = await getAiRequestHeaders();
      const res = await fetch(getApiUrl('/api/journal/summarize'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          journals,
          llmConfig: user?.llmConfig,
          cognitiveRules,
        }),
      });
      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch (_) {}

      if (res.ok && data.success && data.summary) {
        setJournalSummary({
          summary: data.summary,
          recurringPatterns: data.recurringPatterns || [],
          emotionalTriggers: data.emotionalTriggers || [],
          actionableFocus: data.actionableFocus || '',
        });
      } else {
        throw new Error(data.error || 'Could not summarize journal entries.');
      }
    } catch (err: any) {
      setSummaryError(err?.message || 'Failed to analyze journal patterns. Please retry.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleSave = () => {
    if (!selectedPosition) return;
    addJournalEntry({
      positionId: selectedPosition.id,
      symbol: selectedPosition.symbol,
      direction: selectedPosition.direction,
      pnl: selectedPosition.realizedPnl || 0,
      entryReason: entryReason || `Entered ${selectedPosition.direction} at ${formatINR(selectedPosition.entryPrice)}`,
      exitReason: exitReason || `Exited at ${formatINR(selectedPosition.currentPrice)}`,
      emotionTags: emotions,
      mistakeTags: mistakes,
      lessonLearned: lessons || 'Follow risk management rules consistently.',
      notes: '',
    });
    handleCloseModal();
  };

  const filteredJournals = journals.filter((jr) => {
    const matchesSearch =
      jr.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
      jr.entryReason.toLowerCase().includes(searchQuery.toLowerCase()) ||
      jr.lessonLearned.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPnl =
      pnlFilter === 'All' || (pnlFilter === 'Profits' ? jr.pnl >= 0 : jr.pnl < 0);
    return matchesSearch && matchesPnl;
  });

  return (
    <div className="space-y-5 pb-20 max-w-4xl mx-auto w-full">
      {/* Unjournaled Closed Trades Banner */}
      {unjournaledPositions.length > 0 && (
        <Panel padding="sm" className="border-[var(--brand-primary)]/25 bg-[var(--brand-subtle)]/60">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[var(--brand-subtle)] text-[var(--brand-primary)] rounded-lg shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  {unjournaledPositions.length} Closed {unjournaledPositions.length === 1 ? 'Trade' : 'Trades'} Ready to Journal
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Select any trade below to auto-draft its reflection with AI.
                </p>
              </div>
            </div>

            <div className="flex gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              {unjournaledPositions.slice(0, 3).map((pos) => {
                const isProfit = (pos.realizedPnl || 0) >= 0;
                return (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => handleAutoFillWithAI(pos)}
                    className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] rounded-lg py-1.5 px-3 flex items-center gap-2 text-left transition shrink-0 cursor-pointer"
                  >
                    <div>
                      <span className="font-mono font-semibold text-xs text-[var(--text-primary)] block">
                        {pos.symbol}
                      </span>
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          isProfit ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                        }`}
                      >
                        {formatSignedINR(pos.realizedPnl || 0)}
                      </span>
                    </div>
                    <Sparkles className="w-3.5 h-3.5 text-[var(--brand-primary)] shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </Panel>
      )}

      {/* Search & Filter Controls */}
      <Panel padding="sm" className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="flex flex-col sm:flex-row w-full sm:flex-1 sm:min-w-0 items-stretch sm:items-center gap-2">
          <div className="relative w-full sm:flex-1 sm:min-w-[180px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search symbol, entry reason, or lesson..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <SegmentedControl
            value={pnlFilter}
            onChange={setPnlFilter}
            items={[
              { key: 'All', label: 'All' },
              { key: 'Profits', label: 'Profits' },
              { key: 'Losses', label: 'Losses' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="md"
            disabled={isSummarizing || journals.length === 0}
            onClick={handleSummarizeJournals}
          >
            <BrainCircuit className={`w-4 h-4 text-[var(--brand-primary)] ${isSummarizing ? 'animate-pulse' : ''}`} />
            <span>{isSummarizing ? 'Analyzing...' : 'Analyze Patterns'}</span>
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setSelectedPosition(unjournaledPositions[0] || null);
              setShowModal(true);
            }}
          >
            <Plus className="w-4 h-4" />
            <span>Log Trade</span>
          </Button>
        </div>
      </Panel>

      {/* AI Pattern Review Panel */}
      {(summaryError || journalSummary) && (
        <Panel padding="md" className="space-y-3 border-[var(--brand-primary)]/25 bg-[var(--brand-subtle)]/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-[var(--brand-primary)]" />
              <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                AI Journal Pattern Review
              </h3>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={isSummarizing || journals.length === 0}
              onClick={handleSummarizeJournals}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </Button>
          </div>

          {summaryError && (
            <div className="flex items-center justify-between gap-3 bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/30 text-[var(--status-bear)] rounded-lg px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{summaryError}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={handleSummarizeJournals}>
                Retry
              </Button>
            </div>
          )}

          {journalSummary && (
            <div className="space-y-3 text-xs">
              <p className="text-[var(--text-primary)] leading-relaxed">{journalSummary.summary}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-3 space-y-1.5">
                  <span className="font-semibold text-[var(--text-secondary)] block">
                    Recurring Patterns
                  </span>
                  <ul className="space-y-1 text-[var(--text-primary)] list-disc pl-4">
                    {journalSummary.recurringPatterns.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-3 space-y-1.5">
                  <span className="font-semibold text-[var(--text-secondary)] block">
                    Next Session Focus
                  </span>
                  <p className="text-[var(--text-primary)] leading-relaxed">
                    {journalSummary.actionableFocus}
                  </p>
                  {journalSummary.emotionalTriggers.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {journalSummary.emotionalTriggers.map((t, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded bg-[var(--status-warn-bg)] text-[var(--status-warn)] font-medium"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </Panel>
      )}

      {/* Journal Entries List */}
      <div className="space-y-3">
        {filteredJournals.map((entry) => {
          const isWin = entry.pnl >= 0;
          return (
            <Panel key={entry.id} padding="md" className="space-y-3.5">
              <div className="flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-sm text-[var(--text-primary)]">
                      {entry.symbol}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                        entry.direction === 'Long'
                          ? 'bg-[var(--status-bull-bg)] text-[var(--status-bull)]'
                          : 'bg-[var(--status-bear-bg)] text-[var(--status-bear)]'
                      }`}
                    >
                      {entry.direction}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)] block mt-0.5">
                    {new Date(entry.timestamp).toLocaleDateString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                <span
                  className={`text-sm font-semibold font-mono tabular-nums ${
                    isWin ? 'text-[var(--status-bull)]' : 'text-[var(--status-bear)]'
                  }`}
                >
                  {formatSignedINR(entry.pnl)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[var(--border-subtle)]">
                <div>
                  <span className="text-xs font-medium text-[var(--text-muted)] block mb-1">
                    Entry Reason
                  </span>
                  <p className="text-[var(--text-secondary)] leading-relaxed">{entry.entryReason}</p>
                </div>
                <div>
                  <span className="text-xs font-medium text-[var(--text-muted)] block mb-1">
                    Exit Reason
                  </span>
                  <p className="text-[var(--text-secondary)] leading-relaxed">{entry.exitReason}</p>
                </div>
              </div>

              {entry.lessonLearned && (
                <div className="bg-[var(--brand-subtle)] border border-[var(--brand-primary)]/20 p-3 rounded-lg text-xs flex items-start gap-2.5">
                  <BrainCircuit className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-xs font-semibold text-[var(--brand-primary)] block">
                      Key Takeaway
                    </span>
                    <p className="text-[var(--text-primary)] mt-0.5 leading-relaxed">{entry.lessonLearned}</p>
                  </div>
                </div>
              )}

              {(entry.emotionTags.length > 0 || entry.mistakeTags.length > 0) && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {entry.emotionTags.map((tag) => {
                    const matched = EMOTIONS.find((e) => e.tag === tag);
                    return (
                      <span
                        key={tag}
                        className={`text-xs font-medium px-2.5 py-0.5 rounded-md border ${
                          matched?.color || 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        {tag}
                      </span>
                    );
                  })}
                  {entry.mistakeTags.map((tag) => (
                    <span
                      key={tag}
                      className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-[var(--status-bear-bg)] text-[var(--status-bear)] border border-[var(--status-bear)]/20"
                    >
                      Mistake: {tag}
                    </span>
                  ))}
                </div>
              )}
            </Panel>
          );
        })}

        {filteredJournals.length === 0 && (
          <EmptyState
            title="No journal entries found"
            description="Close a simulated position and log your reasoning, emotions, and takeaways to build your playbook."
            icon={<Bot className="w-5 h-5" />}
          />
        )}
      </div>

      {/* Log Trade Reflection Modal */}
      <Modal
        isOpen={showModal}
        onClose={handleCloseModal}
        title="Log Trade Reflection"
        subtitle="Capture setup logic, execution discipline, and emotional triggers"
        maxWidth="max-w-lg"
      >
        {unjournaledPositions.length === 0 && !selectedPosition ? (
          <EmptyState
            title="No closed trades waiting to be journaled"
            description="Close an open position first to record your trade reflection."
            icon={<BrainCircuit className="w-5 h-5" />}
          />
        ) : (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
              <div className="w-full sm:flex-1 sm:min-w-0 space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Closed Trade
                </label>
                <select
                  value={selectedPosition?.id || ''}
                  onChange={(e) => {
                    const found = positions.find((p) => p.id === e.target.value) || null;
                    setSelectedPosition(found);
                  }}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                >
                  {selectedPosition &&
                    !unjournaledPositions.some((p) => p.id === selectedPosition.id) && (
                      <option value={selectedPosition.id}>
                        {selectedPosition.symbol} ({selectedPosition.direction}) • P&amp;L:{' '}
                        {formatSignedINR(selectedPosition.realizedPnl || 0)}
                      </option>
                    )}
                  {unjournaledPositions.map((pos) => (
                    <option key={pos.id} value={pos.id}>
                      {pos.symbol} ({pos.direction}) • P&amp;L: {formatSignedINR(pos.realizedPnl || 0)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPosition && (
                <Button
                  variant="secondary"
                  size="md"
                  disabled={isAiGenerating}
                  onClick={() => handleAutoFillWithAI(selectedPosition)}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  <span>{isAiGenerating ? 'Analyzing...' : 'Auto-Fill with AI'}</span>
                </Button>
              )}
            </div>

            {aiError && selectedPosition && (
              <div className="flex items-center justify-between gap-2 bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/30 text-[var(--status-bear)] rounded-lg px-3 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="break-words">{aiError}</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleAutoFillWithAI(selectedPosition)}
                >
                  Retry
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Entry Reason
                </label>
                <textarea
                  rows={2}
                  value={entryReason}
                  onChange={(e) => setEntryReason(e.target.value)}
                  placeholder="Why did you enter this trade?"
                  className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg p-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  Exit Reason
                </label>
                <textarea
                  rows={2}
                  value={exitReason}
                  onChange={(e) => setExitReason(e.target.value)}
                  placeholder="Why did you exit?"
                  className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg p-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Key Takeaway / Lesson
              </label>
              <textarea
                rows={2}
                value={lessons}
                onChange={(e) => setLessons(e.target.value)}
                placeholder="What rule will you follow next time?"
                className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg p-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Emotions Felt
              </label>
              <div className="flex flex-wrap gap-1.5">
                {EMOTIONS.map((e) => {
                  const isSel = emotions.includes(e.tag);
                  return (
                    <button
                      type="button"
                      key={e.tag}
                      onClick={() => toggleEmotion(e.tag)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                        isSel
                          ? 'bg-[var(--brand-primary)] text-[var(--brand-fg)] border-transparent'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {e.tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)] block">
                Execution Mistakes (If any)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MISTAKES.map((tag) => {
                  const isSel = mistakes.includes(tag);
                  return (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => toggleMistake(tag)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                        isSel
                          ? 'bg-[var(--status-bear)] text-white border-transparent'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <Button variant="ghost" size="md" onClick={handleCloseModal}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={!selectedPosition || isAiGenerating}
                onClick={handleSave}
              >
                <Check className="w-4 h-4" />
                <span>Save Entry</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
});
