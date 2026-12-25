import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { problemName } from '@/features/problems';
import CodeEditor from '@/shared/editor/CodeEditor.jsx';
import { localText } from '@/shared/i18n';
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx';
import Icon from '@/shared/ui/Icon.jsx';
import NameDialog from '@/shared/ui/NameDialog.jsx';
import { getAnalysis } from './api.js';
import { dayOf, timeOf } from './dates.js';
import { placeOf } from './placeOf.js';
import { titleOf } from './titleOf.js';

/** One saved program with its mistakes, and what can be done with it. */
export default function SavedCode({ item, onReopen, onRename, onRemove }) {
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
  if (error) return <ErrorNotice code={error} />;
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
