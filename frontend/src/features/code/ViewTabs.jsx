import { useTranslation } from 'react-i18next';

/** Chooses what is shown: output or problems, and on a phone also the code. */
export default function ViewTabs({ shown, onShow, hasCodeTab, problemCount }) {
  const { t } = useTranslation();
  const tabs = hasCodeTab ? ['code', 'output', 'problems'] : ['output', 'problems'];
  return (
    <div className="views" role="group" aria-label={t('editor.views')}>
      {tabs.map((name) => (
        <button key={name} aria-pressed={shown === name} onClick={() => onShow(name)}>
          {t(`editor.${name}`)}
          {name === 'problems' && problemCount > 0 && <span className="count">{problemCount}</span>}
        </button>
      ))}
    </div>
  );
}
