import { useTranslation } from 'react-i18next';
import { localText, problemName } from '../i18n.js';
import { useMemo, useState } from 'react';
import { changedLines } from '../changedLines.js';
import CodeEditor from './CodeEditor.jsx';
import Reasoning from './Reasoning.jsx';

/** The mistakes as a list to work through, with the chosen one explained. */
export default function Problems({ items, current, blocked, onPick, onRun }) {
  const { t } = useTranslation();
  const [hints, setHints] = useState({}); // How many hints are open, by item id.
  const fixed = items.filter((item) => item.fixed).length;
  const nextOpen = items.find((item) => !item.fixed);

  if (!current)
    return (
      <div className="scroll">
        <p className="muted">{t('problems.none')}</p>
      </div>
    );

  return (
    <div className="scroll">
      {blocked && nextOpen && (
        <p className="notice error" role="alert">
          {t('problems.blocked')}
        </p>
      )}
      {fixed > 0 && (
        <div className="panel-progress">
          <p aria-live="polite">
            {t('problems.progress', { fixed, total: items.length })}
          </p>
          <div className="bar">
            <span style={{ width: `${(fixed / items.length) * 100}%` }} />
          </div>
        </div>
      )}
      <div
        className="buttons tabs"
        role="group"
        aria-label={t('problems.label')}
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            className={item.fixed ? 'fixed' : undefined}
            aria-pressed={item === current}
            onClick={() => onPick(item.id)}
          >
            {index + 1}. {problemName(item.result)}
            {item.fixed && ` (${t('problems.fixed')})`}
          </button>
        ))}
      </div>
      {current.fixed ? (
        <div className="notice good">
          <h2>{nextOpen ? t('problems.oneFixed') : t('problems.allFixed')}</h2>
          <p>
            {nextOpen
              ? t('problems.gone', { name: problemName(current.result) })
              : t('problems.tryRunning')}
          </p>
          <button
            className="primary"
            onClick={() => (nextOpen ? onPick(nextOpen.id) : onRun())}
          >
            {nextOpen ? t('problems.next') : t('editor.run')}
          </button>
        </div>
      ) : (
        <Problem
          key={current.id}
          result={current.result}
          open={hints[current.id] ?? 1}
          onOpen={(count) => setHints({ ...hints, [current.id]: count })}
        />
      )}
    </div>
  );
}

function Problem({ result, open, onOpen }) {
  const { t } = useTranslation();
  const { diagnosis, line, message, facts, trace } = result;
  return (
    <>
      <div>
        <h2>{problemName(result)}</h2>
        <p className="muted">
          {diagnosis
            ? localText(diagnosis.category, 'name')
            : t('problems.javacMessage')}
          {diagnosis?.entry_status === 'draft' && ` · ${t('draft')}`}
        </p>
      </div>
      <div className="hints">
        <div>
          <h3>{t('problems.where')}</h3>
          <p>{t('problems.place', { line })}</p>
        </div>
        {!diagnosis && <pre>{message}</pre>}
        {diagnosis && open >= 2 && (
          <div className="appear">
            <h3>{t('problems.why')}</h3>
            <p>{localText(diagnosis, 'cause')}</p>
          </div>
        )}
        {diagnosis && open >= 3 && (
          <div className="appear">
            <h3>{t('problems.how')}</h3>
            <p>{localText(diagnosis, 'fix')}</p>
            <p className="muted">{t('problems.correctExample')}</p>
            <CorrectExample example={diagnosis.example} />
          </div>
        )}
        {diagnosis && open < 3 && (
          <button className="primary" onClick={() => onOpen(open + 1)}>
            {open === 1 ? t('problems.tellWhy') : t('problems.showFix')}
          </button>
        )}
      </div>
      <Reasoning facts={facts} trace={trace} />
    </>
  );
}

function CorrectExample({ example: { broken, corrected } }) {
  const { t } = useTranslation();
  const lines = useMemo(
    () => changedLines(corrected, broken),
    [corrected, broken],
  );
  return (
    <CodeEditor
      value={corrected.trimEnd()}
      label={t('problems.correctExample')}
      changedLines={lines}
    />
  );
}
