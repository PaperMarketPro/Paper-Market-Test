/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { useMainApp } from '../store';
import { BrandLogo } from './BrandLogo';
import {
  ShieldCheck,
  Award,
  TrendingUp,
  ArrowRight,
  Check,
  Mail,
  Lock,
  Phone,
  User,
  AlertCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from 'firebase/auth';
import { formatINR } from '../utils/currency';

interface AuthAndOnboardingProps {
  onComplete: () => void;
}

export const AuthAndOnboarding: React.FC<AuthAndOnboardingProps> = ({ onComplete }) => {
  const { initializeNewUser, initializeGuestUser } = useMainApp();

  const handleGuestProceed = () => {
    initializeGuestUser({
      name: name.trim() || 'Guest Paper Trader',
      experience: exp,
      goals: selectedGoals,
      virtualBalance: startingCap,
      initialBalance: startingCap,
    });
    onComplete();
  };

  const [step, setStep] = useState<'welcome' | 'experience' | 'goals' | 'balance' | 'login'>('welcome');
  const [slide, setSlide] = useState(0);
  const [exp, setExp] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [startingCap, setStartingCap] = useState<number>(500000);

  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('paper_market_saved_email') || '';
    }
    return '';
  });
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [confirmationResult, setConfirmationResult] = useState<any>(null);
  const recaptchaVerifierRef = useRef<any>(null);

  useEffect(() => {
    setErrorMsg('');
  }, [authMode, authMethod]);

  useEffect(() => {
    return () => {
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
      }
    };
  }, []);

  const toggleGoal = (goal: string) => {
    setSelectedGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg('');

    const cleanEmail = email.trim();
    if (cleanEmail) {
      localStorage.setItem('paper_market_saved_email', cleanEmail);
    }

    try {
      if (authMode === 'signup') {
        if (!name.trim()) {
          throw new Error('Please enter your display name.');
        }
        try {
          await createUserWithEmailAndPassword(auth, cleanEmail, password);
          await initializeNewUser({
            name: name.trim(),
            email: cleanEmail,
            experience: exp,
            goals: selectedGoals,
            virtualBalance: startingCap,
            initialBalance: startingCap,
          });
        } catch (fbErr: any) {
          if (
            fbErr.code === 'auth/operation-not-allowed' ||
            fbErr.code === 'auth/network-request-failed'
          ) {
            initializeGuestUser({
              name: name.trim(),
              email: cleanEmail,
              experience: exp,
              goals: selectedGoals,
              virtualBalance: startingCap,
              initialBalance: startingCap,
            });
          } else {
            throw fbErr;
          }
        }
      } else {
        try {
          await signInWithEmailAndPassword(auth, cleanEmail, password);
        } catch (fbErr: any) {
          if (
            fbErr.code === 'auth/operation-not-allowed' ||
            fbErr.code === 'auth/network-request-failed'
          ) {
            initializeGuestUser({
              name: cleanEmail.split('@')[0] || 'Guest Trader',
              email: cleanEmail,
              experience: exp,
              goals: selectedGoals,
              virtualBalance: startingCap,
              initialBalance: startingCap,
            });
          } else {
            throw fbErr;
          }
        }
      }
      onComplete();
    } catch (err: any) {
      console.error('Email auth error:', err);
      let friendlyMsg = err.message;
      if (err.code === 'auth/invalid-email') friendlyMsg = 'Invalid email format.';
      else if (err.code === 'auth/user-not-found')
        friendlyMsg = 'Account not found. Please sign up instead.';
      else if (err.code === 'auth/wrong-password') friendlyMsg = 'Incorrect password.';
      else if (err.code === 'auth/email-already-in-use')
        friendlyMsg = 'This email is already registered. Please log in.';
      else if (err.code === 'auth/weak-password')
        friendlyMsg = 'Password should be at least 6 characters.';
      else if (err.code === 'auth/operation-not-allowed')
        friendlyMsg =
          "Email/Password sign-in is not enabled in Firebase Auth Console. Click 'Continue in Local Guest Mode' below to start practicing instantly.";
      else if (err.code === 'auth/network-request-failed')
        friendlyMsg =
          "Firebase Network Request Failed. An ad blocker, browser shield, or firewall may be blocking Firebase domains. Disable blockers or click 'Continue in Local Guest Mode' below.";
      setErrorMsg(friendlyMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg('');

    try {
      if (authMode === 'signup' && !name.trim()) {
        throw new Error('Please enter your display name.');
      }

      const phoneClean = phoneNumber.trim();
      if (!phoneClean) {
        throw new Error('Please enter your phone number.');
      }

      const finalPhone = phoneClean.startsWith('+') ? phoneClean : `+91${phoneClean}`;

      if (!recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(auth, 'recaptcha-container', {
          size: 'invisible',
          callback: () => {},
        });
      }

      const confirmation = await signInWithPhoneNumber(
        auth,
        finalPhone,
        recaptchaVerifierRef.current
      );
      setConfirmationResult(confirmation);
      setOtpSent(true);
    } catch (err: any) {
      console.error('Send OTP error:', err);
      setErrorMsg(err.message || 'Failed to send OTP. Please check the phone number format.');
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        recaptchaVerifierRef.current = null;
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg('');

    try {
      if (!otpCode.trim()) {
        throw new Error('Please enter the verification code.');
      }

      const result = await confirmationResult.confirm(otpCode.trim());
      const fUser = result.user;

      if (authMode === 'signup') {
        await initializeNewUser({
          name: name.trim(),
          phoneNumber: fUser.phoneNumber || '',
          experience: exp,
          goals: selectedGoals,
          virtualBalance: startingCap,
          initialBalance: startingCap,
        });
      }
      onComplete();
    } catch (err: any) {
      console.error('OTP Verification error:', err);
      let friendlyMsg = err.message;
      if (err.code === 'auth/invalid-verification-code')
        friendlyMsg = 'Incorrect 6-digit verification code.';
      setErrorMsg(friendlyMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col justify-center py-8 px-4">
      <div className="max-w-md mx-auto w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-surface)] p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <BrandLogo size="md" />
          {step !== 'login' && (
            <button
              type="button"
              onClick={() => setStep('login')}
              className="text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Skip to Login
            </button>
          )}
        </div>

        {/* Main Content */}
        <div>
          {step === 'welcome' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-6"
            >
              {slide === 0 && (
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-lg bg-[var(--brand-subtle)] text-[var(--brand-primary)] flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
                    Risk-Free Indian Market Practice
                  </h2>
                  <p className="text-[var(--text-secondary)] text-sm leading-relaxed">
                    Practice trading NIFTY 50, BANKNIFTY, F&O contracts, and major NSE stocks with live market pricing and ₹5,00,000 virtual capital.
                  </p>
                </div>
              )}
              {slide === 1 && (
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-lg bg-[var(--brand-subtle)] text-[var(--brand-primary)] flex items-center justify-center">
                    <Award className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
                    Behavioral Discipline & Coaching
                  </h2>
                  <p className="text-[var(--text-secondary)] text-sm leading-relaxed">
                    Journal every trade automatically, uncover emotional triggers, and review win-rate and expectancy analytics without risking capital.
                  </p>
                </div>
              )}
              {slide === 2 && (
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-lg bg-[var(--brand-subtle)] text-[var(--brand-primary)] flex items-center justify-center">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
                    Structured Strategy & Academy
                  </h2>
                  <p className="text-[var(--text-secondary)] text-sm leading-relaxed">
                    Backtest rule-based setups on historical NSE data, compute 1% position sizes, and build skill through structured lessons.
                  </p>
                </div>
              )}

              <div className="flex gap-1.5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      slide === i
                        ? 'w-6 bg-[var(--brand-primary)]'
                        : 'w-2 bg-[var(--border-strong)]'
                    }`}
                  />
                ))}
              </div>

              <div>
                {slide < 2 ? (
                  <button
                    type="button"
                    onClick={() => setSlide((s) => s + 1)}
                    className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    Continue <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStep('experience')}
                    className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    Get Started <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {step === 'experience' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <div>
                <span className="text-xs font-medium text-[var(--brand-primary)]">Step 2 of 5</span>
                <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight mt-0.5">
                  Your Trading Experience
                </h2>
                <p className="text-[var(--text-secondary)] text-xs mt-1">
                  Tailors Academy lessons and risk feedback to your background.
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    key: 'beginner',
                    title: 'Beginner',
                    desc: 'Learning order types, candlestick basics, and risk rules.',
                  },
                  {
                    key: 'intermediate',
                    title: 'Intermediate',
                    desc: 'Active in equities, familiar with technical indicators.',
                  },
                  {
                    key: 'advanced',
                    title: 'Advanced',
                    desc: 'Experienced with F&O, options Greeks, and backtesting.',
                  },
                ].map((item) => {
                  const selected = exp === item.key;
                  return (
                    <button
                      type="button"
                      key={item.key}
                      onClick={() => setExp(item.key as any)}
                      className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--brand-subtle)] border-[var(--brand-primary)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.title}
                        </span>
                        {selected && <Check className="w-4 h-4 text-[var(--brand-primary)]" />}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">{item.desc}</p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setStep('goals')}
                className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {step === 'goals' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <div>
                <span className="text-xs font-medium text-[var(--brand-primary)]">Step 3 of 5</span>
                <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight mt-0.5">
                  Select Your Goals
                </h2>
                <p className="text-[var(--text-secondary)] text-xs mt-1">
                  Pick one or more areas to focus on.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  'Build discipline',
                  'Learn options trading',
                  'Master risk sizing',
                  'Prevent revenge trading',
                  'Analyze chart patterns',
                  'Backtest strategies',
                  'Prepare for market exams',
                ].map((goal) => {
                  const isSelected = selectedGoals.includes(goal);
                  return (
                    <button
                      type="button"
                      key={goal}
                      onClick={() => toggleGoal(goal)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-[var(--brand-fg)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {goal}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setStep('balance')}
                className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {step === 'balance' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <div>
                <span className="text-xs font-medium text-[var(--brand-primary)]">Step 4 of 5</span>
                <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight mt-0.5">
                  Starting Virtual Capital
                </h2>
                <p className="text-[var(--text-secondary)] text-xs mt-1">
                  Choose a realistic starting balance in INR.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Starter', value: 100000, desc: '₹1 Lakh' },
                  { label: 'Standard', value: 500000, desc: '₹5 Lakhs' },
                  { label: 'Active Trader', value: 1000000, desc: '₹10 Lakhs' },
                  { label: 'Desk Tier', value: 2500000, desc: '₹25 Lakhs' },
                ].map((cap) => {
                  const selected = startingCap === cap.value;
                  return (
                    <button
                      type="button"
                      key={cap.value}
                      onClick={() => setStartingCap(cap.value)}
                      className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--brand-subtle)] border-[var(--brand-primary)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span className="block text-xs font-medium text-[var(--text-secondary)]">
                        {cap.label}
                      </span>
                      <span className="block text-base font-bold text-[var(--text-primary)] font-mono mt-1">
                        {cap.desc}
                      </span>
                      <span className="block text-xs text-[var(--text-muted)] font-mono mt-0.5">
                        {formatINR(cap.value, { decimals: 0 })}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setStep('login')}
                className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Continue to Account <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {step === 'login' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <div>
                <span className="text-xs font-medium text-[var(--brand-primary)]">Step 5 of 5</span>
                <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight mt-0.5">
                  {authMode === 'signup' ? 'Create Account' : 'Welcome Back'}
                </h2>
                <p className="text-[var(--text-secondary)] text-xs mt-1">
                  {authMode === 'signup'
                    ? 'Sign up to sync your paper ledger across devices.'
                    : 'Sign in to resume your portfolio and journal.'}
                </p>
              </div>

              {/* Auth Mode Tabs */}
              <div className="flex border-b border-[var(--border-subtle)] text-sm">
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`flex-1 py-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer ${
                    authMode === 'signup'
                      ? 'text-[var(--brand-primary)] border-[var(--brand-primary)]'
                      : 'text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  Sign Up
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-2.5 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer ${
                    authMode === 'login'
                      ? 'text-[var(--brand-primary)] border-[var(--brand-primary)]'
                      : 'text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  Log In
                </button>
              </div>

              {/* Auth Method Switch */}
              <div className="flex bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-1 rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('email');
                    setOtpSent(false);
                  }}
                  className={`flex-1 h-8 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    authMethod === 'email'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-surface)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Email & Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('phone');
                    setOtpSent(false);
                  }}
                  className={`flex-1 h-8 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    authMethod === 'phone'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-surface)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Phone OTP
                </button>
              </div>

              {errorMsg && (
                <div className="bg-[var(--status-bear-bg)] border border-[var(--status-bear)]/30 text-[var(--status-bear)] p-3.5 rounded-lg flex flex-col gap-2.5 text-xs">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-medium leading-relaxed">{errorMsg}</span>
                  </div>

                  {(errorMsg.includes('not enabled in Firebase Auth Console') ||
                    errorMsg.includes('Firebase Network Request Failed')) && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
                      <button
                        type="button"
                        onClick={handleGuestProceed}
                        className="bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold px-3.5 py-2 rounded-lg text-xs cursor-pointer"
                      >
                        Continue in Local Guest Mode
                      </button>
                    </div>
                  )}
                </div>
              )}

              {authMethod === 'email' ? (
                <form onSubmit={handleEmailAuth} className="space-y-3.5">
                  {authMode === 'signup' && (
                    <div className="space-y-1">
                      <label className="text-xs text-[var(--text-secondary)] font-medium flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={name ?? ''}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Sharma"
                        className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-sm focus:outline-none focus:border-[var(--brand-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs text-[var(--text-secondary)] font-medium flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email ?? ''}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.in"
                      className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-sm focus:outline-none focus:border-[var(--brand-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-[var(--text-secondary)] font-medium flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Password
                    </label>
                    <input
                      type="password"
                      required
                      value={password ?? ''}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-sm focus:outline-none focus:border-[var(--brand-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer mt-2"
                  >
                    {isLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-current/25 border-t-current rounded-full animate-spin" />
                        {authMode === 'signup' ? 'Creating Account...' : 'Signing In...'}
                      </>
                    ) : (
                      <span>{authMode === 'signup' ? 'Create Account' : 'Sign In'}</span>
                    )}
                  </button>
                </form>
              ) : (
                <div className="space-y-3.5">
                  <div id="recaptcha-container" className="my-1 flex justify-center" />

                  {!otpSent ? (
                    <form onSubmit={handleSendOTP} className="space-y-3.5">
                      {authMode === 'signup' && (
                        <div className="space-y-1">
                          <label className="text-xs text-[var(--text-secondary)] font-medium flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Full Name
                          </label>
                          <input
                            type="text"
                            required
                            value={name ?? ''}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Aarav Sharma"
                            className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-sm focus:outline-none focus:border-[var(--brand-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-xs text-[var(--text-secondary)] font-medium flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Mobile Number
                        </label>
                        <input
                          type="tel"
                          required
                          value={phoneNumber ?? ''}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="e.g. 98765 43210"
                          className="w-full h-10 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3.5 text-sm font-mono focus:outline-none focus:border-[var(--brand-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                        <span className="text-xs text-[var(--text-muted)] block">
                          Defaults to +91 for Indian numbers.
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isLoading ? 'Sending OTP...' : 'Send Verification OTP'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOTP} className="space-y-3.5">
                      <div className="space-y-1">
                        <label className="text-xs text-[var(--text-secondary)] font-medium">
                          Enter 6-Digit OTP Code
                        </label>
                        <p className="text-xs text-[var(--text-muted)] font-mono">
                          Sent to {phoneNumber}
                        </p>
                        <input
                          type="text"
                          maxLength={6}
                          required
                          value={otpCode ?? ''}
                          onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="123456"
                          className="w-full h-11 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-4 text-center text-lg font-mono font-bold tracking-[0.4em] focus:outline-none focus:border-[var(--brand-primary)] text-[var(--text-primary)]"
                        />
                      </div>

                      <div className="flex justify-between items-center text-xs">
                        <button
                          type="button"
                          onClick={() => setOtpSent(false)}
                          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Change Number
                        </button>
                        <button
                          type="button"
                          onClick={handleSendOTP}
                          className="text-[var(--brand-primary)] font-semibold hover:underline cursor-pointer"
                        >
                          Resend OTP
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full h-11 bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isLoading ? 'Verifying...' : 'Verify & Continue'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              <div className="pt-4 border-t border-[var(--border-subtle)] text-center space-y-2">
                <p className="text-xs text-[var(--text-muted)]">
                  Want to start practicing immediately without an account?
                </p>
                <button
                  type="button"
                  onClick={handleGuestProceed}
                  className="w-full h-10 bg-[var(--bg-elevated)] hover:border-[var(--brand-primary)] text-[var(--brand-primary)] font-semibold rounded-lg text-xs transition-colors border border-[var(--border-subtle)] cursor-pointer"
                >
                  Continue in Local Practice Mode
                </button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Compliance Footer */}
        <div className="pt-4 border-t border-[var(--border-subtle)] text-center space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Simulated Paper Trading · Zero Real Capital Risked
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Educational simulator environment; not investment advice.
          </p>
        </div>
      </div>
    </div>
  );
};
