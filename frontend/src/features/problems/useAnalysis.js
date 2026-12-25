import { useEffect, useRef, useState } from 'react';
import { analyzeCode } from './api.js';

const TYPING_PAUSE = 600; // ms

const START = { code: '', results: [], goal: [], session: null, error: '' };

/**
 * Checks the code whenever the student stops typing, as a code editor does.
 * `session` changes when new code is loaded. `setGoal` takes the problems found by a run: they are
 * the list the student works through, so they stay visible as fixed.
 */
export function useAnalysis(code, session) {
  const [analysis, setAnalysis] = useState(START);
  const checkedSession = useRef(null);
  const latest = useRef(code);

  useEffect(() => {
    latest.current = code;
    if (!code.trim()) return;
    const controller = new AbortController();
    const wait = checkedSession.current === session ? TYPING_PAUSE : 0;
    const timer = setTimeout(async () => {
      checkedSession.current = session;
      try {
        const results = await analyzeCode(code, controller.signal);
        setAnalysis((previous) => ({
          code,
          results,
          goal: previous.session === session ? previous.goal : [],
          session,
          error: '',
        }));
      } catch (error) {
        if (!controller.signal.aborted)
          setAnalysis((previous) => ({ ...previous, error: error.message }));
      }
    }, wait);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [code, session]);

  function setGoal(ranCode, goal) {
    // The student may have typed since; then the next check brings the current results.
    const current = latest.current === ranCode ? { code: ranCode, results: goal } : {};
    setAnalysis((previous) => ({
      ...previous,
      ...current,
      goal,
      session,
      error: '',
    }));
  }

  return [code.trim() ? analysis : START, setGoal];
}
