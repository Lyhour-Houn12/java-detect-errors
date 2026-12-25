import { useTranslation } from 'react-i18next';
import { localText } from '@/shared/i18n';
import LearnLink from '@/shared/ui/LearnLink.jsx';

/** Says how the program ended. `line` is where it crashed, or 0. `reason` explains a known kind of crash. */
export default function Ending({ ending, exitCode, crash, line, reason }) {
  const { t } = useTranslation();
  if (ending === 'stopped') return <p>{t('console.stopped')}</p>;
  if (ending === 'time_limit') return <p className="failure">{t('console.timeLimit')}</p>;
  if (ending === 'output_limit') return <p className="failure">{t('console.outputLimit')}</p>;
  if (crash)
    return (
      <>
        <p className="failure">
          {line > 0 ? t('console.crashedAt', { line }) : t('console.crashed')}
        </p>
        {reason && (
          <>
            <p>{localText(reason, 'cause')}</p>
            <p>{localText(reason, 'fix')}</p>
            <LearnLink topic={reason.topic} />
          </>
        )}
      </>
    );
  if (exitCode) return <p className="failure">{t('console.exitCode', { code: exitCode })}</p>;
  return <p className="success">{t('console.success')}</p>;
}
