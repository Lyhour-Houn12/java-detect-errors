import { useTranslation } from 'react-i18next';
import Icon from '@/shared/ui/Icon.jsx';

/** The file name and the buttons above the code. `examples` and `runButton` are elements. */
export default function Toolbar({ isSaved, isEmpty, onNew, onSave, examples, runButton }) {
  const { t } = useTranslation();
  const saveLabel = isSaved ? t('editor.saved') : t('editor.save');
  return (
    <div className="toolbar">
      <h1 className="file">
        Main.java
        {!isSaved && (
          <span
            className="unsaved"
            role="img"
            aria-label={t('editor.unsaved')}
            title={t('editor.unsaved')}
          />
        )}
      </h1>
      <div className="buttons">
        {examples}
        <button aria-label={t('editor.new')} onClick={onNew}>
          <Icon name="new" />
          <span className="text">{t('editor.new')}</span>
        </button>
        <button aria-label={saveLabel} onClick={onSave} disabled={isEmpty || isSaved}>
          <Icon name={isSaved ? 'check' : 'save'} />
          <span className="text">{saveLabel}</span>
        </button>
        {runButton}
      </div>
    </div>
  );
}
