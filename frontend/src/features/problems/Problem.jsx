import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import CodeEditor from '@/shared/editor/CodeEditor.jsx';
import { changedLines } from '@/shared/editor/changedLines.js';
import { lessonName, localText } from '@/shared/i18n';
import LearnLink from '@/shared/ui/LearnLink.jsx';
import Reasoning from './Reasoning.jsx';

/** Why one mistake is wrong, how to fix it, and the rules that found it. */
export default function Problem({ result, showsFix, onShowFix }) {
  const { t } = useTranslation();
  const { diagnosis, message, facts, trace } = result;
  return (
    <div className="explanation">
      {diagnosis ? (
        <>
          <div>
            <h3>{t('problems.why')}</h3>
            <p>{localText(diagnosis, 'cause')}</p>
          </div>
          {showsFix ? (
            <div className="appear">
              <h3>{t('problems.how')}</h3>
              <p>{localText(diagnosis, 'fix')}</p>
              <p className="muted">{t('problems.correctExample')}</p>
              <CorrectExample example={diagnosis.example} />
            </div>
          ) : (
            <button className="primary" onClick={onShowFix}>
              {t('problems.showFix')}
            </button>
          )}
        </>
      ) : (
        <div>
          <h3>{t('problems.javacMessage')}</h3>
          <pre>{message}</pre>
        </div>
      )}
      {diagnosis && <LearnLink topic={diagnosis.topic} />}
      <Reasoning facts={facts} trace={trace} />
      {diagnosis && (
        <p className="muted">
          {lessonName(t, diagnosis.lesson)} · {localText(diagnosis.category, 'name')}
          {diagnosis.entry_status === 'draft' && ` · ${t('draft')}`}
        </p>
      )}
    </div>
  );
}

function CorrectExample({ example: { broken, corrected } }) {
  const { t } = useTranslation();
  const lines = useMemo(() => changedLines(corrected, broken), [corrected, broken]);
  return (
    <CodeEditor
      value={corrected.trimEnd()}
      label={t('problems.correctExample')}
      changedLines={lines}
    />
  );
}
