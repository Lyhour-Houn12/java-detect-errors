import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/ui/Icon.jsx';
import Problem from './Problem.jsx';
import { problemName } from './problemName.js';
import './problems.css';

/** The mistakes as a list. One can be open at a time, with its explanation below its name. */
export default function ProblemList({ items, current, blocked, onPick, onRun }) {
  const { t } = useTranslation();
  const [withFix, setWithFix] = useState([]); // Ids of the mistakes whose fix is shown.
  const fixed = items.filter((item) => item.fixed).length;
  const nextOpen = items.find((item) => !item.fixed);

  if (items.length === 0)
    return (
      <div className="scroll">
        <p className="empty">{t('problems.none')}</p>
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
        <div className="fixing">
          <p aria-live="polite">{t('problems.progress', { fixed, total: items.length })}</p>
          <div className="bar">
            <span style={{ width: `${(fixed / items.length) * 100}%` }} />
          </div>
        </div>
      )}
      {!nextOpen && (
        <div className="notice good">
          <h2>{t('problems.allFixed')}</h2>
          <p>{t('problems.tryRunning')}</p>
          <button className="primary" onClick={onRun}>
            <Icon name="play" />
            {t('editor.run')}
          </button>
        </div>
      )}
      <ul className="problems">
        {items.map((item, index) => {
          const isOpen = item === current;
          return (
            <li key={item.id} className={item.fixed ? 'fixed' : undefined}>
              <button
                className="problem"
                aria-expanded={isOpen}
                onClick={() => onPick(isOpen ? '' : item.id)}>
                <span className="number">{item.fixed ? <Icon name="check" /> : index + 1}</span>
                <span className="text">{problemName(item.result)}</span>
                <small>
                  {item.fixed ? t('problems.fixed') : t('line', { line: item.result.line })}
                </small>
                <Icon name="down" />
              </button>
              {isOpen && !item.fixed && (
                <Problem
                  result={item.result}
                  showsFix={withFix.includes(item.id)}
                  onShowFix={() => setWithFix([...withFix, item.id])}
                />
              )}
              {isOpen && item.fixed && nextOpen && (
                <div className="explanation">
                  <p>{t('problems.gone')}</p>
                  <button className="primary" onClick={() => onPick(nextOpen.id)}>
                    {t('problems.next')}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
