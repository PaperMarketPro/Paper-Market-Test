/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { useMainApp } from '../store';
import { getApiUrl } from '../config';
import { getAiRequestHeaders } from '../utils/aiHeaders';
import {
  ShieldCheck,
  BrainCircuit,
  MessageSquare,
  Send,
  RefreshCw,
  ChevronDown,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { Button, Panel, SegmentedControl } from './ui';

export const AICoach: React.FC = React.memo(() => {
  const { insights, journals, positions, updateInsights, user, cognitiveRules } = useMainApp();

  const [activeTab, setActiveTab] = useState<'chat' | 'scorecard'>('chat');
  const [expandedInsightId, setExpandedInsightId] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [scorecardError, setScorecardError] = useState<string | null>(null);
  const [dispScore, setDispScore] = useState(82);
  const [riskScore, setRiskScore] = useState(68);
  const [execPrecision, setExecPrecision] = useState(75);
  const [coachingFeedback, setCoachingFeedback] = useState<string>(
    'Your overall execution discipline is steady. Focus on honoring your predefined stop-loss levels and avoiding impulsive re-entries after a loss.'
  );

  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<
    Array<{ role: 'user' | 'assistant'; text: string; timestamp: string }>
  >([
    {
      role: 'assistant',
      text: "Hello! I'm your Trading Coach. Ask me to analyze any setup (like Nifty or Reliance), or let's work through trading stress, FOMO, or a recent loss. How is your trading going today?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatError, setChatError] = useState<{ message: string; lastPrompt: string } | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isChatLoading, chatError]);

  const handleTriggerAnalysis = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setScorecardError(null);
    try {
      const headers = await getAiRequestHeaders();
      const res = await fetch(getApiUrl('/api/coach/train-scorecard'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          journals,
          positions,
          focusArea: 'Strict Stop Loss Control',
          customPrompt: '',
          llmConfig: user?.llmConfig,
          cognitiveRules,
        }),
      });

      const resText = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(resText);
      } catch (_) {}

      if (res.ok && data.success) {
        setDispScore(data.disciplineScore);
        setRiskScore(data.riskControlScore);
        setExecPrecision(data.executionPrecision);
        setCoachingFeedback(data.feedback);
        if (data.insights && data.insights.length > 0) {
          updateInsights(data.insights);
        }
      } else {
        throw new Error(data.error || `Unable to refresh scorecard right now (HTTP ${res.status}).`);
      }
    } catch (err: any) {
      setScorecardError(err?.message || 'Scorecard analysis failed. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSendMessage = async (msgText?: string, isRetry: boolean = false) => {
    const textToSend = (msgText ?? chatInput).trim();
    if (!textToSend || isChatLoading) return;

    if (!msgText && !isRetry) setChatInput('');
    setChatError(null);

    const priorHistory = chatHistory;
    if (!isRetry) {
      const userMsg = {
        role: 'user' as const,
        text: textToSend,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setChatHistory((prev) => [...prev, userMsg]);
    }

    setIsChatLoading(true);
    let streamingBubbleAdded = false;

    const historyPayload = (isRetry ? priorHistory.slice(0, -1) : priorHistory).map((h) => ({
      role: h.role,
      content: h.text,
    }));

    const buildErrorFromHttp = async (response: Response): Promise<Error> => {
      const errText = await response.text().catch(() => '');
      let errJson: any = {};
      try {
        errJson = JSON.parse(errText);
      } catch (_) {}
      if (errJson?.error && typeof errJson.error === 'string') {
        return new Error(errJson.error);
      }
      if (response.status === 504) {
        return new Error('AI Coach request timed out on the server. Please retry.');
      }
      if (response.status === 503) {
        return new Error('AI Coach service is temporarily unavailable or unconfigured on the server.');
      }
      if (response.status === 404 || response.status === 405) {
        return new Error('AI Coach API endpoint could not be reached on this deployment.');
      }
      return new Error(`Failed to get a response from AI Coach (HTTP ${response.status}).`);
    };

    const requestJsonFallback = async (headers: Record<string, string>) => {
      const fallbackRes = await fetch(getApiUrl('/api/coach/chat'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
          llmConfig: user?.llmConfig,
          cognitiveRules,
          journals,
          positions,
          stream: false,
        }),
      });
      if (!fallbackRes.ok) {
        throw await buildErrorFromHttp(fallbackRes);
      }
      const data = await fallbackRes.json().catch(() => null);
      if (data?.text && typeof data.text === 'string' && data.text.trim()) {
        setChatHistory((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: data.text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        return;
      }
      throw new Error(data?.error || 'AI Coach returned an empty response. Please retry.');
    };

    try {
      const headers = await getAiRequestHeaders();
      const response = await fetch(getApiUrl('/api/coach/chat'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
          llmConfig: user?.llmConfig,
          cognitiveRules,
          journals,
          positions,
          stream: true,
        }),
      });

      const contentType = response.headers.get('content-type') || '';

      if (!response.ok) {
        throw await buildErrorFromHttp(response);
      }

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let accumulated = '';
        const replyTs = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line || line.startsWith(':') || !line.startsWith('data:')) continue;
              const payload = line.slice(5).trim();
              if (!payload) continue;
              try {
                const evt = JSON.parse(payload);
                if (evt.error) {
                  throw new Error(evt.error);
                }
                if (typeof evt.delta === 'string' && evt.delta.length > 0) {
                  accumulated += evt.delta;
                  if (!streamingBubbleAdded) {
                    streamingBubbleAdded = true;
                    setChatHistory((prev) => [
                      ...prev,
                      { role: 'assistant', text: accumulated, timestamp: replyTs },
                    ]);
                  } else {
                    setChatHistory((prev) => {
                      const next = [...prev];
                      if (next.length > 0 && next[next.length - 1].role === 'assistant') {
                        next[next.length - 1] = { ...next[next.length - 1], text: accumulated };
                      }
                      return next;
                    });
                  }
                } else if (evt.done && typeof evt.text === 'string' && evt.text.trim()) {
                  accumulated = evt.text;
                  if (!streamingBubbleAdded) {
                    streamingBubbleAdded = true;
                    setChatHistory((prev) => [
                      ...prev,
                      { role: 'assistant', text: accumulated, timestamp: replyTs },
                    ]);
                  } else {
                    setChatHistory((prev) => {
                      const next = [...prev];
                      if (next.length > 0 && next[next.length - 1].role === 'assistant') {
                        next[next.length - 1] = { ...next[next.length - 1], text: accumulated };
                      }
                      return next;
                    });
                  }
                }
              } catch (parseErr: any) {
                if (parseErr instanceof Error && parseErr.message && !parseErr.message.includes('JSON')) {
                  throw parseErr;
                }
              }
            }
          }
        } catch (streamReadErr: any) {
          if (!accumulated.trim()) {
            await requestJsonFallback(headers);
            return;
          }
          throw streamReadErr;
        }

        if (!accumulated.trim()) {
          await requestJsonFallback(headers);
          return;
        }
      } else {
        const responseText = await response.text();
        let data: any = {};
        try {
          data = JSON.parse(responseText);
        } catch (_) {}

        if (data.text) {
          setChatHistory((prev) => [
            ...prev,
            {
              role: 'assistant',
              text: data.text,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
        } else {
          throw new Error(data.error || 'Unable to parse AI Coach response.');
        }
      }
    } catch (err: any) {
      if (streamingBubbleAdded) {
        setChatHistory((prev) => prev.slice(0, -1));
      }
      setChatError({
        message: err?.message || 'Unable to reach AI Coach right now. Please retry.',
        lastPrompt: textToSend,
      });
    } finally {
      setIsChatLoading(false);
    }
  };

  const quickPrompts = [
    {
      label: 'Analyze Nifty Setup',
      text: 'Analyze Nifty 50 and Reliance price levels and risk framework.',
    },
    {
      label: 'Stop FOMO',
      text: 'A stock is rallying fast and I feel FOMO to jump in without a plan.',
    },
    {
      label: 'Recover from Loss',
      text: 'I just took a loss and feel tempted to revenge trade immediately.',
    },
    {
      label: 'Hinglish: Loss ho gaya',
      text: 'Bhai aaj options me loss ho gaya, samjha do abhi kya karu?',
    },
  ];

  const renderMessageText = (text: string) => {
    return text.split('\n\n').map((paragraph, pIdx) => {
      const trimmed = paragraph.trim();
      if (!trimmed) return null;

      const parts = trimmed.split(/(\*\*.*?\*\*)/g);
      return (
        <p key={pIdx} className="leading-relaxed mb-2 last:mb-0 text-xs sm:text-[13px] whitespace-pre-line">
          {parts.map((part, i) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={i} className="font-semibold text-[var(--text-primary)]">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            return part;
          })}
        </p>
      );
    });
  };

  return (
    <div className="space-y-5 pb-20 max-w-4xl mx-auto w-full">
      {/* Tab Switcher */}
      <SegmentedControl
        value={activeTab}
        onChange={setActiveTab}
        fullWidth
        items={[
          { key: 'chat', label: 'Chat with Coach' },
          { key: 'scorecard', label: 'Discipline Scorecard' },
        ]}
      />

      {/* TAB 1: CHAT */}
      {activeTab === 'chat' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {quickPrompts.map((prompt, i) => (
              <button
                key={i}
                type="button"
                disabled={isChatLoading}
                onClick={() => handleSendMessage(prompt.text)}
                className="bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] hover:border-[var(--brand-primary)] disabled:opacity-50 border border-[var(--border-subtle)] rounded-xl p-3 text-left text-xs transition-colors cursor-pointer shadow-[var(--shadow-surface)]"
              >
                <span className="font-semibold text-[var(--text-primary)] block truncate">
                  {prompt.label}
                </span>
                <span className="text-xs text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                  {prompt.text}
                </span>
              </button>
            ))}
          </div>

          <Panel padding="none" className="h-[480px] flex flex-col justify-between overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex justify-between items-center">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[var(--brand-primary)]" />
                <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                  Trading Mind &amp; Setup Coach
                </h4>
              </div>
              <button
                type="button"
                disabled={isChatLoading}
                onClick={() => {
                  setChatError(null);
                  setChatHistory([
                    {
                      role: 'assistant',
                      text: 'Chat cleared. How can I help with your trades today?',
                      timestamp: new Date().toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    },
                  ]);
                }}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chatHistory.map((h, i) => {
                const isUser = h.role === 'user';
                return (
                  <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-xl px-4 py-3 space-y-1 break-words overflow-hidden ${
                        isUser
                          ? 'bg-[var(--brand-primary)] text-[var(--brand-fg)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-line leading-relaxed text-xs sm:text-[13px]">
                          {h.text}
                        </p>
                      ) : (
                        <div>{renderMessageText(h.text)}</div>
                      )}
                      <span className="block text-xs text-right font-mono opacity-70 pt-0.5">
                        {h.timestamp}
                      </span>
                    </div>
                  </div>
                );
              })}

              {isChatLoading && chatHistory[chatHistory.length - 1]?.role === 'user' && (
                <div className="flex justify-start">
                  <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5 text-xs text-[var(--brand-primary)] font-mono">
                    Coach is thinking...
                  </div>
                </div>
              )}

              {chatError && (
                <div className="flex items-center justify-between gap-3 bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/30 text-[var(--status-bear)] rounded-xl px-4 py-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">{chatError.message}</span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSendMessage(chatError.lastPrompt, true)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </Button>
                </div>
              )}

              <div ref={chatBottomRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="p-3 border-t border-[var(--border-subtle)] flex gap-2 items-center bg-[var(--bg-surface)]"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about a stock setup, risk rule, or trading mindset..."
                className="flex-1 min-w-0 h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs sm:text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] rounded-lg px-3.5 focus:outline-none focus:border-[var(--brand-primary)]"
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!chatInput.trim() || isChatLoading}
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </Button>
            </form>
          </Panel>
        </div>
      )}

      {/* TAB 2: SCORECARD */}
      {activeTab === 'scorecard' && (
        <div className="space-y-5">
          <Panel padding="md" className="space-y-5">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Trading Discipline Scorecard
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Calculated from your recent closed trades and journal reflections
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={handleTriggerAnalysis}
                disabled={isAnalyzing}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                <span>{isAnalyzing ? 'Updating...' : 'Refresh Score'}</span>
              </Button>
            </div>

            {scorecardError && (
              <div className="flex items-center justify-between gap-3 bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/30 text-[var(--status-bear)] rounded-xl px-4 py-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{scorecardError}</span>
                </div>
                <Button variant="secondary" size="sm" onClick={handleTriggerAnalysis}>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </Button>
              </div>
            )}

            <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-elevated)]/40 text-center">
              <div className="p-4">
                <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--brand-primary)] block">
                  {dispScore}%
                </span>
                <span className="text-xs text-[var(--text-secondary)] mt-1 block">Discipline</span>
              </div>
              <div className="p-4">
                <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--status-warn)] block">
                  {riskScore}%
                </span>
                <span className="text-xs text-[var(--text-secondary)] mt-1 block">Risk Control</span>
              </div>
              <div className="p-4">
                <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--status-bull)] block">
                  {execPrecision}%
                </span>
                <span className="text-xs text-[var(--text-secondary)] mt-1 block">Precision</span>
              </div>
            </div>

            {coachingFeedback && (
              <div className="bg-[var(--brand-subtle)] border border-[var(--brand-primary)]/20 rounded-xl p-4 text-xs text-[var(--text-primary)] leading-relaxed flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
                <span>{coachingFeedback}</span>
              </div>
            )}
          </Panel>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <BrainCircuit className="w-4 h-4 text-[var(--brand-primary)]" />
              <span>Recent Observations</span>
            </h4>

            {insights.map((item) => {
              const isExpanded = expandedInsightId === item.id;
              return (
                <Panel key={item.id} padding="none" className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedInsightId(isExpanded ? null : item.id)}
                    className="w-full p-4 flex justify-between items-center text-left hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                  >
                    <div className="space-y-1 pr-3">
                      <span className="text-xs font-mono font-medium text-[var(--brand-primary)]">
                        {item.category}
                      </span>
                      <h4 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                        {item.headline}
                      </h4>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2.5 text-xs text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-subtle)]">
                      {item.description}
                    </div>
                  )}
                </Panel>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
