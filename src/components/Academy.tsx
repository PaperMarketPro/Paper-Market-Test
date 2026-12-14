/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useMainApp } from '../store';
import { Course, Lesson } from '../types';
import { AILessonStudio } from './AILessonStudio';
import {
  GraduationCap,
  Clock,
  Lock,
  CheckCircle2,
  X,
  ArrowRight,
  Award,
  Info,
  Search,
  Check,
  ArrowLeft,
} from 'lucide-react';
import { Button, Panel, SegmentedControl, Modal, EmptyState } from './ui';

export const Academy: React.FC = React.memo(() => {
  const { courses, completeLesson, submitQuiz, user } = useMainApp();

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [lessonLang, setLessonLang] = useState<'Hindi' | 'English'>('English');
  const [proBannerMessage, setProBannerMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'All' | 'Hindi' | 'English'>('All');
  const [categoryFilter, setCategoryFilter] = useState<
    'All' | 'Basics' | 'Options' | 'Price Action' | 'Psychology'
  >('All');

  const [showQuiz, setShowQuiz] = useState(false);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [isQuizFinished, setIsQuizFinished] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const matchesLang = languageFilter === 'All' || course.language === languageFilter;
      const matchesCat = categoryFilter === 'All' || course.category === categoryFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        course.title.toLowerCase().includes(q) ||
        (course.titleHindi && course.titleHindi.toLowerCase().includes(q)) ||
        course.description.toLowerCase().includes(q) ||
        course.lessons.some(
          (l) =>
            l.title.toLowerCase().includes(q) ||
            (l.titleHindi && l.titleHindi.toLowerCase().includes(q))
        );

      return matchesLang && matchesCat && matchesSearch;
    });
  }, [courses, languageFilter, categoryFilter, searchQuery]);

  const handleLessonTap = (lesson: Lesson) => {
    if (lesson.isPremium && !user.isPro) {
      setProBannerMessage(
        'This is a Pro lesson. Upgrade in your Profile settings to unlock all advanced lessons.'
      );
      setTimeout(() => setProBannerMessage(null), 4500);
      return;
    }
    setActiveLesson(lesson);
    setLessonLang(lesson.contentHindi ? 'Hindi' : 'English');
  };

  const handleMarkComplete = () => {
    if (selectedCourse && activeLesson) {
      completeLesson(selectedCourse.id, activeLesson.id);

      const currentIdx = selectedCourse.lessons.findIndex((l) => l.id === activeLesson.id);
      if (currentIdx !== -1 && currentIdx < selectedCourse.lessons.length - 1) {
        const next = selectedCourse.lessons[currentIdx + 1];
        if (!next.isPremium || user.isPro) {
          setActiveLesson(next);
          setLessonLang(next.contentHindi ? 'Hindi' : 'English');
          return;
        }
      }
      setActiveLesson(null);
    }
  };

  const startQuiz = () => {
    if (!selectedCourse?.quiz) return;
    setShowQuiz(true);
    setCurrentQuestionIdx(0);
    setSelectedOption(null);
    setQuizScore(0);
    setIsQuizFinished(false);
  };

  const handleOptionSelect = (idx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
    const correct = selectedCourse?.quiz?.questions[currentQuestionIdx].correctIndex === idx;
    if (correct) {
      setQuizScore((prev) => prev + 1);
    }
  };

  const handleNextQuestion = () => {
    if (!selectedCourse?.quiz) return;
    setSelectedOption(null);
    if (currentQuestionIdx < selectedCourse.quiz.questions.length - 1) {
      setCurrentQuestionIdx((p) => p + 1);
    } else {
      setIsQuizFinished(true);
      const percentageScore = Math.round(
        (quizScore / selectedCourse.quiz.questions.length) * 100
      );
      submitQuiz(selectedCourse.id, percentageScore);
      if (percentageScore === 100) {
        setShowCertificate(true);
      }
    }
  };

  return (
    <div className="space-y-6 pb-20 max-w-5xl mx-auto w-full">
      {/* Pro Notice Banner */}
      {proBannerMessage && (
        <div className="bg-[var(--status-warn-bg)] border border-[var(--status-warn)]/30 text-[var(--status-warn)] px-4 py-3 rounded-xl text-xs flex items-center justify-between gap-2">
          <span>{proBannerMessage}</span>
          <button
            type="button"
            onClick={() => setProBannerMessage(null)}
            aria-label="Dismiss banner"
            className="hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Certificate Modal */}
      <Modal
        isOpen={Boolean(showCertificate && selectedCourse)}
        onClose={() => setShowCertificate(false)}
        title="Course Completed"
        subtitle={selectedCourse?.title}
        maxWidth="max-w-md"
      >
        {selectedCourse && (
          <div className="text-center space-y-4">
            <div className="w-12 h-12 bg-[var(--status-warn-bg)] border border-[var(--status-warn)]/30 rounded-full flex items-center justify-center mx-auto text-[var(--status-warn)]">
              <Award className="w-6 h-6" />
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              You passed the assessment for{' '}
              <span className="text-[var(--brand-primary)] font-semibold">
                {selectedCourse.title}
              </span>
              .
            </p>
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 rounded-xl text-left space-y-1">
              <span className="text-xs font-mono text-[var(--brand-primary)] block">
                Certificate of Completion
              </span>
              <span className="block text-sm font-bold text-[var(--text-primary)]">{user.name}</span>
              <span className="block text-xs text-[var(--text-secondary)]">
                {selectedCourse.title}
              </span>
            </div>
            <Button variant="primary" size="md" fullWidth onClick={() => setShowCertificate(false)}>
              Claim +100 XP
            </Button>
          </div>
        )}
      </Modal>

      {selectedCourse ? (
        /* Single Course View */
        <div className="space-y-5">
          <Button variant="secondary" size="sm" onClick={() => setSelectedCourse(null)}>
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Courses</span>
          </Button>

          {/* Course Summary Header */}
          <Panel padding="md" className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                {selectedCourse.level} · {selectedCourse.category || 'Trading'}
                {selectedCourse.language ? ` · ${selectedCourse.language}` : ''}
              </span>
              <span className="font-mono flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                {selectedCourse.duration}
              </span>
            </div>

            <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
              {selectedCourse.title}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {selectedCourse.description}
            </p>

            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs text-[var(--text-secondary)] font-mono">
                <span>Progress</span>
                <span className="font-semibold text-[var(--brand-primary)]">
                  {selectedCourse.progress}%
                </span>
              </div>
              <div className="h-2 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
                <div
                  className="bg-[var(--brand-primary)] h-full transition-all duration-300"
                  style={{ width: `${selectedCourse.progress}%` }}
                />
              </div>
            </div>
          </Panel>

          {/* Lessons List */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
              Lessons ({selectedCourse.lessons.length})
            </h3>

            <div className="space-y-2">
              {selectedCourse.lessons.map((lesson, idx) => {
                const isLocked = lesson.isPremium && !user.isPro;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => handleLessonTap(lesson)}
                    className={`w-full text-left p-4 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                      isLocked
                        ? 'bg-[var(--bg-elevated)]/40 border-[var(--border-subtle)] opacity-60 cursor-not-allowed'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--brand-primary)] hover:bg-[var(--bg-elevated)]/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {lesson.isCompleted ? (
                        <div className="w-6 h-6 rounded-full bg-[var(--status-bull-bg)] border border-[var(--status-bull)]/30 flex items-center justify-center text-[var(--status-bull)] shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      ) : (
                        <div className="w-6 h-6 rounded-full border border-[var(--border-strong)] flex items-center justify-center text-xs font-mono text-[var(--text-secondary)] shrink-0">
                          {idx + 1}
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] block truncate">
                          {lesson.title}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] font-mono">
                          {lesson.duration}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isLocked ? (
                        <span className="text-xs text-[var(--status-warn)] flex items-center gap-1 font-semibold">
                          <Lock className="w-3.5 h-3.5" /> Pro
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--brand-primary)] font-semibold flex items-center gap-1">
                          Open <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedCourse.quiz && (
            <Button variant="primary" size="lg" fullWidth onClick={startQuiz}>
              <GraduationCap className="w-4 h-4" />
              <span>Take Course Quiz</span>
            </Button>
          )}
        </div>
      ) : (
        /* Course Catalog View */
        <div className="space-y-5">
          <Panel padding="md" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
                  Trading Academy
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Learn market structure, price action, options, and risk sizing with interactive labs.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[var(--brand-primary)] shrink-0">
                {courses.length} Courses
              </span>
            </div>

            <div className="flex flex-col lg:flex-row gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
              <div className="relative w-full lg:flex-1 min-w-0">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search courses or lessons..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  className="overflow-x-auto max-w-full"
                  items={[
                    { key: 'All', label: 'All' },
                    { key: 'Basics', label: 'Basics' },
                    { key: 'Options', label: 'Options' },
                    { key: 'Price Action', label: 'Price Action' },
                    { key: 'Psychology', label: 'Psychology' },
                  ]}
                />

                <SegmentedControl
                  value={languageFilter}
                  onChange={setLanguageFilter}
                  items={[
                    { key: 'All', label: 'All' },
                    { key: 'English', label: 'English' },
                    { key: 'Hindi', label: 'हिंदी' },
                  ]}
                />
              </div>
            </div>
          </Panel>

          {/* Courses Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCourses.map((course) => (
              <button
                key={course.id}
                type="button"
                onClick={() => setSelectedCourse(course)}
                className="text-left bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] rounded-xl p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4 shadow-[var(--shadow-surface)] group"
              >
                <div className="space-y-2 w-full">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>
                      {course.level} · {course.category}
                      {course.language === 'Hindi' ? ' · हिंदी' : ''}
                    </span>
                    {course.isPremium && !user.isPro && (
                      <span className="text-[var(--status-warn)] font-semibold flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Pro
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors">
                    {course.title}
                  </h3>

                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                    {course.description}
                  </p>
                </div>

                <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)] w-full">
                  <div className="flex justify-between items-center text-xs text-[var(--text-secondary)] font-mono">
                    <span>{course.lessons.length} Lessons</span>
                    <span>{course.progress}% Complete</span>
                  </div>
                  <div className="h-1.5 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
                    <div
                      className="bg-[var(--brand-primary)] h-full transition-all duration-300"
                      style={{ width: `${course.progress}%` }}
                    />
                  </div>
                </div>
              </button>
            ))}
          </div>

          {filteredCourses.length === 0 && (
            <EmptyState
              title="No courses match your filters"
              description="Try clearing your search term or switching category and language filters."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setLanguageFilter('All');
                    setCategoryFilter('All');
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          )}
        </div>
      )}

      {/* Unified Lesson Modal */}
      <Modal
        isOpen={Boolean(activeLesson && selectedCourse)}
        onClose={() => setActiveLesson(null)}
        title={activeLesson?.title || ''}
        subtitle={selectedCourse?.title}
        maxWidth="max-w-2xl"
      >
        {activeLesson && selectedCourse && (
          <div className="space-y-4">
            <AILessonStudio
              lesson={activeLesson}
              course={selectedCourse}
              lang={lessonLang}
              onLanguageChange={setLessonLang}
              onCompleteLesson={handleMarkComplete}
            />

            <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-end">
              <Button variant="primary" size="md" onClick={handleMarkComplete}>
                <CheckCircle2 className="w-4 h-4" />
                <span>Mark Complete (+20 XP)</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Course Quiz Modal */}
      <Modal
        isOpen={Boolean(showQuiz && selectedCourse?.quiz)}
        onClose={() => setShowQuiz(false)}
        title="Course Quiz"
        subtitle={selectedCourse?.title}
        maxWidth="max-w-lg"
      >
        {selectedCourse?.quiz &&
          (!isQuizFinished ? (
            <div className="space-y-4">
              <div className="flex justify-between text-xs text-[var(--text-secondary)] font-mono">
                <span>
                  Question {currentQuestionIdx + 1} of {selectedCourse.quiz.questions.length}
                </span>
                <span>Score: {quizScore}</span>
              </div>

              <h4 className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                {selectedCourse.quiz.questions[currentQuestionIdx].question}
              </h4>

              <div className="space-y-2">
                {selectedCourse.quiz.questions[currentQuestionIdx].options.map((opt, oIdx) => {
                  const isSelected = selectedOption === oIdx;
                  const isCorrect =
                    selectedCourse.quiz!.questions[currentQuestionIdx].correctIndex === oIdx;
                  let colorClass =
                    'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--brand-primary)] text-[var(--text-primary)]';

                  if (selectedOption !== null) {
                    if (isSelected) {
                      colorClass = isCorrect
                        ? 'bg-[var(--status-bull-bg)] border-[var(--status-bull)] text-[var(--status-bull)]'
                        : 'bg-[var(--status-bear-bg)] border-[var(--status-bear)] text-[var(--status-bear)]';
                    } else if (isCorrect) {
                      colorClass =
                        'bg-[var(--status-bull-bg)] border-[var(--status-bull)]/60 text-[var(--status-bull)]';
                    }
                  }

                  return (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() => handleOptionSelect(oIdx)}
                      className={`w-full text-left p-3 rounded-lg border text-xs transition font-medium cursor-pointer ${colorClass}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {selectedOption !== null && (
                <div className="bg-[var(--brand-subtle)] p-3 rounded-lg border border-[var(--brand-primary)]/20 text-xs text-[var(--text-primary)] flex gap-2">
                  <Info className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" />
                  <span>{selectedCourse.quiz.questions[currentQuestionIdx].explanation}</span>
                </div>
              )}

              {selectedOption !== null && (
                <Button variant="primary" size="md" fullWidth onClick={handleNextQuestion}>
                  <span>
                    {currentQuestionIdx < selectedCourse.quiz.questions.length - 1
                      ? 'Next Question'
                      : 'Finish Quiz'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          ) : (
            <div className="text-center space-y-4 py-4">
              <GraduationCap className="w-10 h-10 text-[var(--brand-primary)] mx-auto" />
              <h4 className="text-base font-bold text-[var(--text-primary)]">Quiz Complete</h4>
              <p className="text-xs text-[var(--text-secondary)]">
                You scored {quizScore} / {selectedCourse.quiz.questions.length} (
                {Math.round((quizScore / selectedCourse.quiz.questions.length) * 100)}%).
              </p>
              <Button variant="primary" size="md" fullWidth onClick={() => setShowQuiz(false)}>
                Done
              </Button>
            </div>
          ))}
      </Modal>
    </div>
  );
});
