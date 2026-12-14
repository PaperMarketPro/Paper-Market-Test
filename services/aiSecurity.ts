/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response, NextFunction } from "express";
import { getApps, getApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export interface AuthenticatedAiUser {
  id: string;
  isGuest: boolean;
}

export interface AiAuthenticatedRequest extends Request {
  aiUser?: AuthenticatedAiUser;
}

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID || "phonic-transit-7wfkz";

function getFirebaseAuthInstance() {
  try {
    const app = getApps().length
      ? getApp()
      : initializeApp({ projectId: FIREBASE_PROJECT_ID });
    return getAuth(app);
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  if (Array.isArray(fwd) && fwd[0]) {
    return fwd[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * Verifies user context before calling NVIDIA NIM routes.
 * - Accepts verified Firebase ID Tokens via `Authorization: Bearer <token>`.
 * - Accepts explicitly identified Local Guest Mode sessions via `X-Paper-Market-Guest`
 *   (unless `AI_REQUIRE_FIREBASE_AUTH=true`).
 * - Rejects anonymous/unauthenticated or forged bearer token requests with 401.
 */
export async function authenticateAiRequest(
  req: AiAuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.trim()) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) {
      return res.status(401).json({
        success: false,
        code: "UNAUTHORIZED",
        error: "Invalid authorization header format.",
      });
    }

    const token = match[1].trim();
    const fbAuth = getFirebaseAuthInstance();
    if (!fbAuth) {
      return res.status(503).json({
        success: false,
        code: "AUTH_UNAVAILABLE",
        error: "Authentication service is temporarily unavailable.",
      });
    }

    try {
      const decoded = await fbAuth.verifyIdToken(token);
      req.aiUser = {
        id: `uid:${decoded.uid}`,
        isGuest: false,
      };
      return next();
    } catch {
      return res.status(401).json({
        success: false,
        code: "UNAUTHORIZED",
        error: "Session expired or invalid authentication token. Please sign in again.",
      });
    }
  }

  // Fallback for Local Guest Mode users if Firebase auth isn't strictly enforced
  const requireFirebaseOnly = process.env.AI_REQUIRE_FIREBASE_AUTH === "true";
  const guestSession = req.headers["x-paper-market-guest"];
  if (
    !requireFirebaseOnly &&
    typeof guestSession === "string" &&
    /^[a-zA-Z0-9_-]{8,80}$/.test(guestSession.trim())
  ) {
    const ip = getClientIp(req);
    req.aiUser = {
      id: `guest:${guestSession.trim()}:${ip}`,
      isGuest: true,
    };
    return next();
  }

  return res.status(401).json({
    success: false,
    code: "AUTH_REQUIRED",
    error: "Please sign in or enter guest session mode before using AI features.",
  });
}

// Sliding-window rate limit store (in-memory per runtime instance)
const rateWindowMap = new Map<string, number[]>();
const inFlightRequests = new Set<string>();

const WINDOW_MS = 60_000;
const AUTH_LIMIT_PER_MIN = 25;
const GUEST_LIMIT_PER_MIN = 12;

export function aiRateAndConcurrencyLimit(
  req: AiAuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const userKey = req.aiUser?.id || `ip:${getClientIp(req)}`;
  const isGuest = req.aiUser?.isGuest ?? true;
  const maxRequests = isGuest ? GUEST_LIMIT_PER_MIN : AUTH_LIMIT_PER_MIN;
  const now = Date.now();

  // Prune expired timestamps
  const timestamps = (rateWindowMap.get(userKey) || []).filter(
    (ts) => now - ts < WINDOW_MS
  );

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    return res.status(429).json({
      success: false,
      code: "RATE_LIMITED",
      retryable: true,
      error: `Too many AI requests. Please wait ${retryAfterSec}s before trying again.`,
    });
  }

  const flightKey = `${userKey}:${req.path}`;
  if (inFlightRequests.has(flightKey)) {
    return res.status(429).json({
      success: false,
      code: "DUPLICATE_REQUEST",
      retryable: true,
      error: "Your previous AI request is still running. Please wait a moment.",
    });
  }

  timestamps.push(now);
  rateWindowMap.set(userKey, timestamps);
  inFlightRequests.add(flightKey);

  // Periodic map hygiene
  if (rateWindowMap.size > 500) {
    for (const [k, list] of rateWindowMap.entries()) {
      if (list.every((ts) => now - ts >= WINDOW_MS)) {
        rateWindowMap.delete(k);
      }
    }
  }

  let released = false;
  const safetyTimer = setTimeout(() => {
    if (!released) {
      released = true;
      inFlightRequests.delete(flightKey);
    }
  }, 65_000);
  const release = () => {
    if (!released) {
      released = true;
      clearTimeout(safetyTimer);
      inFlightRequests.delete(flightKey);
    }
  };
  res.on("finish", release);
  res.on("close", release);

  return next();
}
