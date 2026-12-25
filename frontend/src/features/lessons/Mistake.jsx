import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Reasoning } from '@/features/problems';
import CodeEditor from '@/shared/editor/CodeEditor.jsx';
import { changedLines } from '@/shared/editor/changedLines.js';
import { lessonName, localText } from '@/shared/i18n';
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx';
import Icon from '@/shared/ui/Icon.jsx';
import LearnLink from '@/shared/ui/LearnLink.jsx';
import { analyzeExample } from './api.js';
import Heading from './Heading.jsx';

/** One mistake. The explanation comes from running the entry's own broken code through the engine. */
export default function Mistake({ entry, lesson, type, ...steps }) {
  const { t } = useTranslation();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [corrected, setCorrected] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    analyzeExample(entry, controller.signal).then(
      setResult,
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
    () =>
      corrected ? changedLines(entry.corrected_code, entry.broken_code) : [],
    [entry, corrected]
  );
  const code = corrected ? entry.corrected_code : entry.broken_code;
  const diagnosis = result?.diagnosis;
  const explain = (field) =>
    diagnosis ? localText(diagnosis, field) : t('loading');

  return (
    <>
      <Heading
        {...steps}
        lesson={lesson}
        title={localText(entry, 'name')}
        about={[
          lessonName(t, lesson),
          localText(type, 'name'),
          entry.id,
          entry.status === 'draft' && t('lessons.notApproved'),
        ]}
      />
      {error ? (
        <ErrorNotice code={error} />
      ) : (
        <div className="pair" aria-busy={!diagnosis}>
          <div className="cause">
            <h3>
              <Icon name="alert" />
              {t('lessons.cause')}
            </h3>
            <p>{explain('cause')}</p>
          </div>
          <div className="fix">
            <h3>
              <Icon name="check" />
              {t('lessons.fix')}
            </h3>
            <p>{explain('fix')}</p>
          </div>
        </div>
      )}
      <div className="sample">
        <div
          className="switch"
          role="group"
          aria-label={t('lessons.example')}>
          <button aria-pressed={!corrected} onClick={() => setCorrected(false)}>
            <Icon name="close" />
            {t('lessons.before')}
          </button>
          <button aria-pressed={corrected} onClick={() => setCorrected(true)}>
            <Icon name="check" />
            {t('lessons.after')}
          </button>
        </div>
        <CodeEditor
          value={code.trimEnd()}
          label={corrected ? t('lessons.after') : t('lessons.before')}
          marks={marks}
          changedLines={lines}
        />
        <p className="muted with-icon">
          <Icon name={entry.javac_output ? 'terminal' : 'silent'} />
          {entry.javac_output
            ? t('lessons.javacSays', { message: entry.javac_output })
            : t('lessons.javacAccepts')}
        </p>
      </div>
      <LearnLink topic={entry.topic} />
      {diagnosis && <Reasoning facts={result.facts} trace={result.trace} />}
      <a
        className="with-icon"
        href={entry.source.url}
        target="_blank"
        rel="noreferrer">
        <Icon name="external" />
        {entry.source.title}
      </a>
    </>
  );
}
