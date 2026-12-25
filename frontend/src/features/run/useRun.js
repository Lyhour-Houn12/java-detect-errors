import { useEffect, useRef, useState } from 'react';
import { readRun, startRun, stopRun, typeIntoRun } from './api.js';

const PAUSE = 50; // ms between reads, so fast output does not redraw the page too often

const IDLE = {
  status: 'idle',
  output: '',
  ending: null,
  exitCode: null,
  crash: null, // Why it stopped by itself, when that is a known reason.
  error: '',
};

/** Runs one program at a time. Status: idle, starting, running, done, mistakes, no_main or failed. */
export function useRun() {
  const [run, setRun] = useState(IDLE);
  const active = useRef(null); // The run whose output is shown. Replies for any other are ignored.

  useEffect(() => () => leave(), []);

  function leave() {
    if (active.current?.id) stopRun(active.current.id).catch(() => {});
    active.current = null;
  }

  async function start(code) {
    leave();
    const mine = { id: null };
    active.current = mine;
    setRun({ ...IDLE, status: 'starting' });
    try {
      const reply = await startRun(code);
      if (active.current !== mine) {
        if (reply.id) stopRun(reply.id).catch(() => {});
        return null;
      }
      mine.id = reply.id;
      setRun({
        ...IDLE,
        status: reply.status,
      });
      if (reply.id) follow(mine);
      return reply;
    } catch (error) {
      if (active.current === mine) setRun({ ...IDLE, status: 'failed', error: error.message });
      return null;
    }
  }

  async function follow(mine) {
    let next = 0;
    let done = false;
    while (!done) {
      let part;
      try {
        part = await readRun(mine.id, next);
      } catch (error) {
        if (active.current === mine)
          setRun((now) => ({ ...now, status: 'failed', error: error.message }));
        return;
      }
      if (active.current !== mine) return;
      ({ next, done } = part);
      setRun((now) => ({
        ...now,
        status: done ? 'done' : 'running',
        output: now.output + part.output,
        ending: part.ending,
        exitCode: part.exit_code,
        crash: part.crash,
      }));
      await new Promise((resolve) => setTimeout(resolve, PAUSE));
    }
  }

  function stop() {
    if (active.current?.id) {
      stopRun(active.current.id).catch((error) =>
        setRun((now) => ({ ...now, status: 'failed', error: error.message }))
      );
    } else {
      active.current = null;
      setRun({ ...IDLE, status: 'done', ending: 'stopped' });
    }
  }

  function type(text) {
    // The program does not repeat what is typed, so show it here, as a terminal does.
    setRun((now) => ({ ...now, output: `${now.output}${text}\n` }));
    typeIntoRun(active.current.id, `${text}\n`).catch(() => {}); // It may just have ended.
  }

  return { run, start, stop, type };
}
