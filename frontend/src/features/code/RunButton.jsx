import { useTranslation } from 'react-i18next';
import Icon from '@/shared/ui/Icon.jsx';

const RUN_KEY = /Mac/.test(navigator.userAgent) ? '⌘ Enter' : 'Ctrl + Enter';

/** Starts the program, or stops it while it runs. */
export default function RunButton({ isBusy, disabled, onRun, onStop }) {
  const { t } = useTranslation();
  return isBusy ? (
    <button className="run stop" onClick={onStop}>
      <Icon name="stop" />
      {t('editor.stop')}
    </button>
  ) : (
    <button className="primary run" onClick={onRun} disabled={disabled} title={RUN_KEY}>
      <Icon name="play" />
      {t('editor.run')}
    </button>
  );
}
