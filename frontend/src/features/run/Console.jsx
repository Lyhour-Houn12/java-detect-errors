import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Ending from './Ending.jsx';
import FirstSteps from './FirstSteps.jsx';
import ProgramInput from './ProgramInput.jsx';
import './run.css';

/** The program's output, a line to type into while it runs, and how it ended. */
export default function Console({ run, onType, onGoToLine, problems, onShowProblems }) {
  const { t } = useTranslation();
  const { status, output, ending, exitCode, error } = run;
  const terminal = useRef(null);

  useEffect(() => {
    terminal.current.scrollTop = terminal.current.scrollHeight;
  }, [output, status]);

  const crashAt = exitCode ? output.lastIndexOf('Exception in thread "') : -1;
  const crash = crashAt < 0 ? '' : output.slice(crashAt);
  const crashLine = Number(crash.match(/\(Main\.java:(\d+)\)/)?.[1] ?? 0);

  return (
    <div className="console">
      <div
        className="terminal"
        ref={terminal}
        role="log"
        aria-label={t('console.label')}
        tabIndex={0}>
        {status === 'idle' && <FirstSteps />}
        {status === 'starting' && <p>{t('console.starting')}</p>}
        {status === 'mistakes' && <p>{t('console.notRun')}</p>}
        {crash ? output.slice(0, crashAt) : output}
        {crash && <span className="crash">{crash}</span>}
        {status === 'done' && !output && ending === 'finished' && <p>{t('console.silent')}</p>}
      </div>
      {status === 'running' && <ProgramInput onType={onType} />}
      {status === 'mistakes' && (
        <div className="ending">
          <p className="failure">{t('console.mistakes')}</p>
          <div className="buttons">
            <button onClick={onShowProblems}>{t('console.seeMistakes')}</button>
          </div>
        </div>
      )}
      {status === 'no_main' && <p className="ending failure">{t('console.noMain')}</p>}
      {status === 'failed' && (
        <p className="ending failure" role="alert">
          {t(`errors.${error}`)}
        </p>
      )}
      {status === 'done' && (
        <div className="ending" role="status">
          <Ending ending={ending} exitCode={exitCode} crash={crash} line={crashLine} reason={run.crash} />
          <div className="buttons">
            {crashLine > 0 && (
              <button onClick={() => onGoToLine(crashLine)}>
                {t('console.goToLine', { line: crashLine })}
              </button>
            )}
            {problems > 0 && (
              <button onClick={onShowProblems}>{t('console.explain', { count: problems })}</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
