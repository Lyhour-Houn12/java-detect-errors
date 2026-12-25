import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteAnalysis, getAnalysis, getHistory, renameAnalysis } from '../api.js';
import CodeEditor from '../components/CodeEditor.jsx';
import Dropdown from '../components/Dropdown.jsx';
import Icon from '../components/Icon.jsx';
import NameDialog from '../components/NameDialog.jsx';
import SearchBox from '../components/SearchBox.jsx';
import { dayOf, timeOf } from '../dates.js';
import { localText, problemName } from '../i18n.js';

const UNDO_TIME = 6000; // ms
const FILTERS = {
  all: () => true,
  withMistakes: (item) => item.problem_count > 0,
  withoutMistakes: (item) => item.problem_count === 0,
};

/** Saved code without a name goes by the time it was saved. */
const titleOf = ({ name, created_at }) => name || timeOf(new Date(created_at));

export default function History({ onReopen, onToast }) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(null);
  const [picked, setPicked] = useState(null);
  const [showsDetail, setShowsDetail] = useState(false); // Matters only on a phone.
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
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

  const fail = (e) => onToast({ text: t(`errors.${e.message}`), isError: true });
  const change = (id, values) =>
    setSaved((list) => list?.map((item) => (item.id === id ? { ...item, ...values } : item)));

  function finishDelete() {
    if (!pending.current) return;
    const { id, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    deleteAnalysis(id).catch((e) => {
      change(id, { hidden: false });
      fail(e);
    });
  }

  function remove(id) {
    finishDelete();
    pending.current = { id, timer: setTimeout(finishDelete, UNDO_TIME) };
    change(id, { hidden: true });
    setPicked(null);
    setShowsDetail(false);
    onToast({
      text: t('history.deleted'),
      time: UNDO_TIME,
      action: { label: t('history.undo'), run: undo },
    });
  }

  function undo() {
    if (!pending.current) return;
    const { id, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    change(id, { hidden: false });
    setPicked(id);
    onToast(null);
  }

  async function rename(id, name) {
    try {
      await renameAnalysis(id, name);
      change(id, { name });
    } catch (e) {
      fail(e);
    }
  }

  if (error)
    return (
      <p className="notice error page" role="alert">
        {t(`errors.${error}`)}
      </p>
    );
  if (!saved) return <p className="page">{t('loading')}</p>;

  const kept = saved.filter((item) => !item.hidden);
  const text = query.trim().toLowerCase();
  const items = kept.filter(
    (item) =>
      FILTERS[filter](item) &&
      [titleOf(item), ...item.diagnoses.flatMap((d) => [d.name, d.name_km])]
        .join(' ')
        .toLowerCase()
        .includes(text)
  );
  const current = items.find((item) => item.id === picked) ?? items[0];
  const days = Map.groupBy(items, (item) => dayOf(new Date(item.created_at)));

  return (
    <main className={showsDetail ? 'browse detail-open' : 'browse'}>
      <div className="filters">
        <h1>{t('history.title')}</h1>
        <SearchBox label={t('history.search')} value={query} onChange={setQuery} />
        <Dropdown
          label={t('history.filter')}
          align="right"
          value={filter}
          options={Object.keys(FILTERS).map((value) => ({
            value,
            label: t(`history.filters.${value}`),
          }))}
          onChange={setFilter}
        />
      </div>
      <section className="card list" aria-label={t('history.list')}>
        {kept.length === 0 && (
          <p className="empty">
            {t('history.empty')} <a href="#/">{t('nav.analyze')}</a>.
          </p>
        )}
        {kept.length > 0 && items.length === 0 && <p className="empty">{t('history.nothing')}</p>}
        {[...days].map(([day, list]) => (
          <div key={day}>
            <h2 className="day">{day}</h2>
            {list.map((item) => (
              <button
                key={item.id}
                className="item"
                aria-pressed={item === current}
                onClick={() => {
                  setPicked(item.id);
                  setShowsDetail(true);
                }}>
                <span className="text">
                  <strong>{titleOf(item)}</strong>
                  <small>
                    {[
                      item.name && timeOf(new Date(item.created_at)),
                      ...item.diagnoses.map((d) => localText(d, 'name')),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
                {item.problem_count > 0 ? (
                  <span
                    className="count"
                    role="img"
                    aria-label={t('history.problemCount', { count: item.problem_count })}>
                    {item.problem_count}
                  </span>
                ) : (
                  <span className="clean" role="img" aria-label={t('history.noProblems')}>
                    <Icon name="check" />
                  </span>
                )}
              </button>
            ))}
          </div>
        ))}
      </section>
      <section className="card detail" aria-label={t('history.savedCode')}>
        <button className="quiet back" onClick={() => setShowsDetail(false)}>
          <Icon name="back" />
          {t('back')}
        </button>
        {current && (
          <Saved
            key={current.id}
            item={current}
            onReopen={onReopen}
            onRename={(name) => rename(current.id, name)}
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
  return { start: from + text.length - text.trimStart().length, end: from + text.trimEnd().length };
}

function Saved({ item, onReopen, onRename, onRemove }) {
  const { t } = useTranslation();
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');
  const [isNaming, setNaming] = useState(false);

  useEffect(() => {
    let active = true;
    getAnalysis(item.id).then(
      (a) => active && setAnalysis(a),
      (e) => active && setError(e.message)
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
    [analysis]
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
        <div>
          <h2>{titleOf(item)}</h2>
          <p className="muted">{t('history.at', { day: dayOf(date), time: timeOf(date) })}</p>
        </div>
        <div className="buttons">
          <button onClick={() => setNaming(true)}>
            <Icon name="rename" />
            {item.name ? t('history.rename') : t('history.addName')}
          </button>
          <button onClick={onRemove}>
            <Icon name="trash" />
            {t('history.delete')}
          </button>
          <button
            className="primary"
            onClick={() => onReopen({ code: analysis.code, name: item.name })}>
            {t('history.reopen')}
          </button>
        </div>
      </div>
      <CodeEditor value={analysis.code} label={t('history.savedCode')} marks={marks} />
      {analysis.results.length > 0 ? (
        <ol className="found">
          {analysis.results.map((result, index) => (
            <li key={index}>
              <span className="number">{index + 1}</span>
              <div>
                <strong>{problemName(result)}</strong>{' '}
                <small>{t('line', { line: result.line })}</small>
                <p>{result.diagnosis ? localText(result.diagnosis, 'fix') : result.message}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{t('history.clean')}</p>
      )}
      {isNaming && (
        <NameDialog
          title={item.name ? t('history.rename') : t('history.addName')}
          name={item.name}
          onSubmit={onRename}
          onClose={() => setNaming(false)}
        />
      )}
    </>
  );
}
