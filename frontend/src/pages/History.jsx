import { useTranslation } from 'react-i18next';
import i18n, { localText, problemName } from '../i18n.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteAnalysis, getAnalysis, getHistory } from '../api.js';
import CodeEditor from '../components/CodeEditor.jsx';

const UNDO_TIME = 6000; // ms

const DAY = { day: 'numeric', month: 'long', year: 'numeric' };
const dayFormats = {
  km: new Intl.DateTimeFormat('km-KH', DAY),
  en: new Intl.DateTimeFormat('en-GB', DAY),
};
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
});

function dayOf(date) {
  const day = new Date();
  if (date.toDateString() === day.toDateString())
    return i18n.t('history.today');
  day.setDate(day.getDate() - 1);
  return date.toDateString() === day.toDateString()
    ? i18n.t('history.yesterday')
    : dayFormats[i18n.language].format(date);
}

export default function History({ onReopen }) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(null);
  const [picked, setPicked] = useState(null);
  const [removed, setRemoved] = useState(null); // Hidden, and deleted once undo is no longer offered.
  const [error, setError] = useState('');
  const pending = useRef(null);

  useEffect(() => {
    getHistory().then(setSaved, (e) => setError(e.message));
    return () => finishDelete();
  }, []);

  function finishDelete() {
    if (!pending.current) return;
    const { id, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    setRemoved(null);
    deleteAnalysis(id).then(
      () => setSaved((list) => list?.filter((item) => item.id !== id)),
      (e) => setError(e.message),
    );
  }

  function remove(id) {
    finishDelete();
    pending.current = { id, timer: setTimeout(finishDelete, UNDO_TIME) };
    setRemoved(id);
    setSaved((list) =>
      list.map((item) => (item.id === id ? { ...item, hidden: true } : item)),
    );
    setPicked(null);
  }

  function undo() {
    const { id, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    setRemoved(null);
    setSaved((list) =>
      list.map((item) => (item.id === id ? { ...item, hidden: false } : item)),
    );
    setPicked(id);
  }

  const items = (saved ?? []).filter((item) => !item.hidden);
  const current = items.find((item) => item.id === picked) ?? items[0];
  const days = Map.groupBy(items, (item) => dayOf(new Date(item.created_at)));

  return (
    <main className="split">
      <section className="panel" aria-label={t('history.list')}>
        <h1>{t('history.title')}</h1>
        {error && (
          <p className="notice error" role="alert">
            {t(`errors.${error}`)}
          </p>
        )}
        <div aria-live="polite">
          {removed && (
            <div className="notice row undo">
              {t('history.deleted')}
              <button onClick={undo}>{t('history.undo')}</button>
            </div>
          )}
        </div>
        {!saved && !error && <p>{t('loading')}</p>}
        {saved && items.length === 0 && (
          <p>
            {t('history.empty')} <a href="#/">{t('nav.analyze')}</a>.
          </p>
        )}
        {[...days].map(([day, list]) => (
          <div key={day} className="day">
            <h2>{day}</h2>
            {list.map((item) => (
              <button
                key={item.id}
                className="item saved"
                aria-pressed={item === current}
                onClick={() => setPicked(item.id)}
              >
                <strong>{timeFormat.format(new Date(item.created_at))}</strong>
                <span>
                  <strong>
                    {item.problem_count
                      ? t('history.problemCount', { count: item.problem_count })
                      : t('history.noProblems')}
                  </strong>
                  <small>
                    {item.diagnoses
                      .map((d) => localText(d, 'name'))
                      .join(' · ')}
                  </small>
                </span>
              </button>
            ))}
          </div>
        ))}
      </section>
      <section className="board" aria-label={t('history.savedCode')}>
        {current && (
          <Saved
            key={current.id}
            item={current}
            onReopen={onReopen}
            onRemove={() => remove(current.id)}
          />
        )}
      </section>
    </main>
  );
}

/** Where to mark a problem. Entries saved by the first version have only a line number. */
function placeOf({ start, end, line }, code) {
  if (start !== undefined) return { start, end };
  const lines = code.split('\n');
  const from = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
  const text = lines[line - 1] ?? '';
  return {
    start: from + text.length - text.trimStart().length,
    end: from + text.trimEnd().length,
  };
}

function Saved({ item, onReopen, onRemove }) {
  const { t } = useTranslation();
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getAnalysis(item.id).then(
      (a) => active && setAnalysis(a),
      (e) => active && setError(e.message),
    );
    return () => {
      active = false;
    };
  }, [item.id]);

  const marks = useMemo(
    () =>
      (analysis?.results ?? []).map((result, index) => ({
        ...placeOf(result, analysis.code),
        number: index + 1,
        selected: false,
      })),
    [analysis],
  );
  if (error)
    return (
      <p className="notice error" role="alert">
        {t(`errors.${error}`)}
      </p>
    );
  if (!analysis) return <p>{t('loading')}</p>;

  const date = new Date(item.created_at);
  return (
    <>
      <div className="row">
        <h2>
          {t('history.at', { day: dayOf(date), time: timeFormat.format(date) })}
        </h2>
        <div className="buttons">
          <button className="primary" onClick={() => onReopen(analysis.code)}>
            {t('history.reopen')}
          </button>
          <button onClick={onRemove}>{t('history.delete')}</button>
        </div>
      </div>
      <CodeEditor
        value={analysis.code}
        label={t('history.savedCode')}
        marks={marks}
      />
      <ol className="found">
        {analysis.results.map((result, index) => (
          <li key={index}>
            <strong>
              {index + 1}. {problemName(result)} ·{' '}
              {t('line', { line: result.line })}
            </strong>
            <p>
              {result.diagnosis
                ? localText(result.diagnosis, 'fix')
                : result.message}
            </p>
          </li>
        ))}
      </ol>
      {analysis.results.length === 0 && <p>{t('history.clean')}</p>}
    </>
  );
}
