import { useTranslation } from 'react-i18next';
import { SIZES } from './sizes.js';

/** The line below the panels: problems found, suggestions, cursor position and text size. */
export default function StatusBar({
  isChecking,
  problemCount,
  onShowProblems,
  cursor,
  onSuggest,
  size,
  onSize,
}) {
  const { t } = useTranslation();

  function problemText() {
    if (isChecking) return t('editor.checking');
    if (problemCount === 0) return t('editor.noProblems');
    return t('editor.problemCount', { count: problemCount });
  }

  return (
    <footer className="status">
      <button className={problemCount > 0 ? 'link found-some' : 'link'} onClick={onShowProblems}>
        {problemText()}
      </button>
      {onSuggest && (
        <button className="link suggest" title={t('editor.suggestHelp')} onClick={onSuggest}>
          {t('editor.suggest')} <kbd>Ctrl+Space</kbd>
        </button>
      )}
      <span className="position">{t('editor.position', cursor)} · Java 25</span>
      <div className="sizes" role="group" aria-label={t('editor.textSize')}>
        <button
          className="quiet"
          aria-label={t('editor.smaller')}
          disabled={size <= SIZES.min}
          onClick={() => onSize(size - 1)}>
          A−
        </button>
        <button
          className="quiet"
          aria-label={t('editor.larger')}
          disabled={size >= SIZES.max}
          onClick={() => onSize(size + 1)}>
          A+
        </button>
      </div>
    </footer>
  );
}
