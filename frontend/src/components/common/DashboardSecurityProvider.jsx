import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { authService } from '@/services/auth';
import { getSafeRedirectPath } from '@/utils/urlSecurity';

const DASHBOARD_PREFIXES = ['/admin', '/manager', '/reception', '/guest', '/super-admin'];
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const IDLE_WARNING_MS = 28 * 60 * 1000; // warn 2 minutes before expiry
const RATE_LIMIT_TOAST_COOLDOWN_MS = 5000;

function isDashboardPath(pathname) {
  return DASHBOARD_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function DashboardSecurityProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const warningTimerRef = useRef(null);
  const logoutTimerRef = useRef(null);
  const lastRateLimitToastRef = useRef(0);
  const handlingExpiryRef = useRef(false);

  const performSessionLogout = (reason) => {
    if (handlingExpiryRef.current) return;
    handlingExpiryRef.current = true;
    authService.logout();
    toast.error(reason || 'Your session has expired. Please sign in again.', {
      id: 'hms-session-expired',
      duration: 5000,
    });
    const safeFrom = getSafeRedirectPath(location.pathname, '/');
    navigate('/login', { replace: true, state: { from: safeFrom } });
    setTimeout(() => {
      handlingExpiryRef.current = false;
    }, 1500);
  };

  // Global listeners for 401 session expiry, 429 rate limits, and cross-tab logout
  useEffect(() => {
    const handleSessionExpired = (event) => {
      if (!authService.isAuthenticated()) return;
      performSessionLogout(event?.detail?.reason);
    };

    const handleRateLimitExceeded = (event) => {
      const now = Date.now();
      if (now - lastRateLimitToastRef.current < RATE_LIMIT_TOAST_COOLDOWN_MS) return;
      lastRateLimitToastRef.current = now;

      const retryAfter = event?.detail?.retryAfter;
      const baseMsg = event?.detail?.message || 'Too many requests. Please slow down.';
      const detailMsg = retryAfter ? `${baseMsg} Try again in ~${retryAfter}s.` : baseMsg;
      toast.warning(detailMsg, {
        id: 'hms-rate-limit',
        duration: 5000,
      });
    };

    const handleStorageChange = (event) => {
      if (event.key === 'hms_token' && !event.newValue && isDashboardPath(window.location.pathname)) {
        toast.info('You were signed out in another tab.', {
          id: 'hms-cross-tab-logout',
        });
        navigate('/login', { replace: true });
      }
    };

    window.addEventListener('session-expired', handleSessionExpired);
    window.addEventListener('rate-limit-exceeded', handleRateLimitExceeded);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('session-expired', handleSessionExpired);
      window.removeEventListener('rate-limit-exceeded', handleRateLimitExceeded);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [navigate, location.pathname]);

  // Idle / inactivity session timeout for all authenticated dashboards
  useEffect(() => {
    const clearTimers = () => {
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
      if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    };

    if (!isDashboardPath(location.pathname) || !authService.isAuthenticated()) {
      clearTimers();
      return;
    }

    const resetTimers = () => {
      clearTimers();
      warningTimerRef.current = setTimeout(() => {
        if (authService.isAuthenticated()) {
          toast.warning('Your session will expire in 2 minutes due to inactivity.', {
            id: 'hms-idle-warning',
            duration: 6000,
          });
        }
      }, IDLE_WARNING_MS);

      logoutTimerRef.current = setTimeout(() => {
        if (authService.isAuthenticated()) {
          performSessionLogout('Session expired due to inactivity. Please sign in again.');
        }
      }, IDLE_TIMEOUT_MS);
    };

    const activityEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    let throttled = false;
    const onActivity = () => {
      if (throttled) return;
      throttled = true;
      resetTimers();
      setTimeout(() => {
        throttled = false;
      }, 1000);
    };

    activityEvents.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    resetTimers();

    return () => {
      clearTimers();
      activityEvents.forEach((evt) => window.removeEventListener(evt, onActivity));
    };
  }, [location.pathname, navigate]);

  return children;
}

export default DashboardSecurityProvider;
