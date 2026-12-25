import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analyzeCode, Reasoning } from '@/features/problems';
import CodeEditor from '@/shared/editor/CodeEditor.jsx';
import { changedLines } from '@/shared/editor/changedLines.js';
import { localText } from '@/shared/i18n';
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx';
import './knowledge.css';

/** One mistake. The explanation comes from running the entry's own broken code through the engine. */
export default function Entry({ entry }) {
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
      {error && <ErrorNotice code={error} />}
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
