import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analyzeCode, getKnowledge } from '../api.js';
import { changedLines } from '../changedLines.js';
import CodeEditor from '../components/CodeEditor.jsx';
import Dropdown from '../components/Dropdown.jsx';
import Icon from '../components/Icon.jsx';
import Reasoning from '../components/Reasoning.jsx';
import SearchBox from '../components/SearchBox.jsx';
import { localText } from '../i18n.js';

export default function Knowledge() {
  const { t } = useTranslation();
  const [knowledge, setKnowledge] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [picked, setPicked] = useState(null);
  const [showsDetail, setShowsDetail] = useState(false); // Matters only on a phone.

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
        .includes(text)
  );
  const current = entries.find((entry) => entry.id === picked) ?? entries[0];
  const count = (id) => entries.filter((entry) => entry.category === id).length;

  return (
    <main className={showsDetail ? 'browse detail-open' : 'browse'}>
      <div className="filters">
        <h1>{t('knowledge.title')}</h1>
        <SearchBox label={t('knowledge.search')} value={query} onChange={setQuery} />
        <Dropdown
          label={t('knowledge.categories')}
          align="right"
          value={category}
          options={[
            { value: 'all', label: `${t('knowledge.all')} (${entries.length})` },
            ...categories.map((item) => ({
              value: item.id,
              label: `${localText(item, 'name')} (${count(item.id)})`,
            })),
          ]}
          onChange={setCategory}
        />
      </div>
      <section className="card list" aria-label={t('knowledge.list')}>
        {shown.map((entry) => (
          <button
            key={entry.id}
            className="item"
            aria-pressed={entry === current}
            onClick={() => {
              setPicked(entry.id);
              setShowsDetail(true);
            }}>
            <span className="text">{localText(entry, 'name')}</span>
            {!entry.javac_output && <small className="tag">{t('knowledge.silent')}</small>}
          </button>
        ))}
        {shown.length === 0 && <p className="empty">{t('knowledge.nothing')}</p>}
      </section>
      <section className="card detail" aria-label={t('knowledge.details')}>
        <button className="quiet back" onClick={() => setShowsDetail(false)}>
          <Icon name="back" />
          {t('back')}
        </button>
        <Entry key={current.id} entry={current} />
      </section>
    </main>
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
      (e) => controller.signal.aborted || setError(e.message)
    );
    return () => controller.abort();
  }, [entry]);

  const marks = useMemo(
    () =>
      result && !corrected
        ? [{ start: result.start, end: result.end, number: 1, selected: true }]
        : [],
    [result, corrected]
  );
  const lines = useMemo(
    () => (corrected ? changedLines(entry.corrected_code, entry.broken_code) : []),
    [entry, corrected]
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
      {error && (
        <p className="notice error" role="alert">
          {t(`errors.${error}`)}
        </p>
      )}
      {result?.diagnosis && (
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
      )}
      <div className="sample">
        <div className="switch" role="group" aria-label={t('knowledge.example')}>
          <button aria-pressed={!corrected} onClick={() => setCorrected(false)}>
            {t('knowledge.before')}
          </button>
          <button aria-pressed={corrected} onClick={() => setCorrected(true)}>
            {t('knowledge.after')}
          </button>
        </div>
        <CodeEditor
          value={(corrected ? entry.corrected_code : entry.broken_code).trimEnd()}
          label={corrected ? t('knowledge.codeAfter') : t('knowledge.codeBefore')}
          marks={marks}
          changedLines={lines}
        />
        <p className="muted">
          {entry.javac_output
            ? t('knowledge.javacSays', { message: entry.javac_output })
            : t('knowledge.javacAccepts')}
        </p>
      </div>
      {result?.diagnosis && <Reasoning facts={result.facts} trace={result.trace} startsOpen />}
      <a href={entry.source.url} target="_blank" rel="noreferrer">
        {entry.source.title}
      </a>
    </>
  );
}
