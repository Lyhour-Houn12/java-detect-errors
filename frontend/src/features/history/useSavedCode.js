import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteAnalysis, getHistory, renameAnalysis } from './api.js';

const UNDO_TIME = 6000; // ms

/** The saved programs (null while loading), and changes to them. Deleting can be undone for a moment. */
export function useSavedCode(onToast) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const pending = useRef(null); // Hidden, and deleted once undo is no longer offered.

  useEffect(() => {
    getHistory().then(setSaved, (e) => setError(e.message));
    return () => {
      if (!pending.current) return;
      finishDelete();
      onToast(null);
    };
    // Only when the page closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fail = (e) =>
    onToast({ text: t(`errors.${e.message}`), isError: true });
  const change = (id, values) =>
    setSaved((list) =>
      list?.map((item) => (item.id === id ? { ...item, ...values } : item))
    );

  function takePending() {
    const { id, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    return id;
  }

  function finishDelete() {
    if (!pending.current) return;
    const id = takePending();
    deleteAnalysis(id).catch((e) => {
      change(id, { hidden: false });
      fail(e);
    });
  }

  function remove(id, onUndo) {
    finishDelete();
    pending.current = { id, timer: setTimeout(finishDelete, UNDO_TIME) };
    change(id, { hidden: true });

    function undo() {
      if (!pending.current) return;
      change(takePending(), { hidden: false });
      onUndo();
      onToast(null);
    }
    onToast({
      text: t('history.deleted'),
      time: UNDO_TIME,
      action: { label: t('history.undo'), run: undo },
    });
  }

  async function rename(id, name) {
    try {
      await renameAnalysis(id, name);
      change(id, { name });
    } catch (e) {
      fail(e);
    }
  }

  return {
    saved: saved?.filter((item) => !item.hidden) ?? null,
    error,
    remove,
    rename,
  };
}
