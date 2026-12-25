import { useTranslation } from 'react-i18next';
import { localText } from '../i18n.js';
import { useEffect, useMemo, useState } from 'react';
import { analyzeCode, getKnowledge } from '../api.js';
import { changedLines } from '../changedLines.js';
import CodeEditor from '../components/CodeEditor.jsx';
import Reasoning from '../components/Reasoning.jsx';

export default function Knowledge() {
  const { t } = useTranslation();
  const [knowledge, setKnowledge] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    getKnowledge().then(setKnowledge, (e) => setError(e.message));
  }, []);

  if (error)
    return (
      <p className="notice error page" role="alert">
        {t(`errors.${error}`)}
      </p>
    );
  if (!knowledge) return <p className="page">{t('loading')}</p>;

  const { categories, entries } = knowledge;
  const text = query.trim().toLowerCase();
  const shown = entries.filter(
    (entry) =>
      (category === 'all' || entry.category === category) &&
      [entry.name_km, entry.name, entry.id, entry.javac_output ?? '']
        .join(' ')
        .toLowerCase()
        .includes(text),
  );
  const current = entries.find((entry) => entry.id === picked) ?? entries[0];

  return (
    <>
      <section className="filters" aria-label={t('knowledge.find')}>
        <div className="row">
          <h1>{t('knowledge.title')}</h1>
          <label>
            {t('knowledge.search')}
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <div
          className="buttons tabs"
          role="group"
          aria-label={t('knowledge.categories')}
        >
          {[{ id: 'all' }, ...categories].map((item) => {
            const { id } = item;
            return (
              <button
                key={id}
                aria-pressed={id === category}
                onClick={() => setCategory(id)}
              >
                {id === 'all' ? t('knowledge.all') : localText(item, 'name')}{' '}
                {id === 'all'
                  ? entries.length
                  : entries.filter((entry) => entry.category === id).length}
              </button>
            );
          })}
        </div>
      </section>
      <main className="split list">
        <section className="board" aria-label={t('knowledge.list')}>
          {shown.map((entry) => (
            <button
              key={entry.id}
              className="item"
              aria-pressed={entry === current}
              onClick={() => setPicked(entry.id)}
            >
              {localText(entry, 'name')}
              {!entry.javac_output && <small>{t('knowledge.silent')}</small>}
            </button>
          ))}
          {shown.length === 0 && <p>{t('knowledge.nothing')}</p>}
        </section>
        <section className="panel" aria-label={t('knowledge.details')}>
          <Entry key={current.id} entry={current} />
        </section>
      </main>
    </>
  );
}

/** The explanation comes from running the entry's own broken code through the engine. */
function Entry({ entry }) {
  const { t } = useTranslation();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [corrected, setCorrected] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    analyzeCode(entry.broken_code, controller.signal).then(
      ([first]) => setResult(first),
      (e) => controller.signal.aborted || setError(e.message),
    );
    return () => controller.abort();
  }, [entry]);

  const marks = useMemo(
    () =>
      result && !corrected
        ? [{ start: result.start, end: result.end, number: 1, selected: true }]
        : [],
    [result, corrected],
  );
  const lines = useMemo(
    () =>
      corrected ? changedLines(entry.corrected_code, entry.broken_code) : [],
    [entry, corrected],
  );

  return (
    <>
      <div>
        <h2>{localText(entry, 'name')}</h2>
        <p className="muted">
          {entry.id}
          {entry.status === 'draft' && ` · ${t('knowledge.notApproved')}`}
        </p>
      </div>
      <div>
        <div
          className="buttons tabs"
          role="group"
          aria-label={t('knowledge.example')}
        >
          <button aria-pressed={!corrected} onClick={() => setCorrected(false)}>
            {t('knowledge.before')}
          </button>
          <button aria-pressed={corrected} onClick={() => setCorrected(true)}>
            {t('knowledge.after')}
          </button>
        </div>
        <CodeEditor
          value={(corrected
            ? entry.corrected_code
            : entry.broken_code
          ).trimEnd()}
          label={
            corrected ? t('knowledge.codeAfter') : t('knowledge.codeBefore')
          }
          marks={marks}
          changedLines={lines}
        />
        <p className="muted">
          {entry.javac_output
            ? t('knowledge.javacSays', { message: entry.javac_output })
            : t('knowledge.javacAccepts')}
        </p>
      </div>
      {error && (
        <p className="notice error" role="alert">
          {t(`errors.${error}`)}
        </p>
      )}
      {result?.diagnosis && (
        <>
          <div className="pair">
            <div>
              <h3>{t('knowledge.cause')}</h3>
              <p>{localText(result.diagnosis, 'cause')}</p>
            </div>
            <div>
              <h3>{t('knowledge.fix')}</h3>
              <p>{localText(result.diagnosis, 'fix')}</p>
            </div>
          </div>
          <Reasoning facts={result.facts} trace={result.trace} />
        </>
      )}
      <a href={entry.source.url} target="_blank" rel="noreferrer">
        {entry.source.title}
      </a>
    </>
  );
}
