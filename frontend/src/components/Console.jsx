import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from './Icon.jsx';

const INPUT_DELAY = 400; // ms. Most programs end sooner, and then no input line should flash up.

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
      {status === 'running' && <Input onType={onType} />}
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
          <Ending ending={ending} exitCode={exitCode} crash={crash} line={crashLine} />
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

function Ending({ ending, exitCode, crash, line }) {
  const { t } = useTranslation();
  if (ending === 'stopped') return <p>{t('console.stopped')}</p>;
  if (ending === 'time_limit') return <p className="failure">{t('console.timeLimit')}</p>;
  if (ending === 'output_limit') return <p className="failure">{t('console.outputLimit')}</p>;
  if (crash)
    return (
      <p className="failure">
        {line > 0 ? t('console.crashedAt', { line }) : t('console.crashed')}
      </p>
    );
  if (exitCode) return <p className="failure">{t('console.exitCode', { code: exitCode })}</p>;
  return <p className="success">{t('console.success')}</p>;
}

function Input({ onType }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), INPUT_DELAY);
    return () => clearTimeout(timer);
  }, []);

  function submit(event) {
    event.preventDefault();
    onType(event.target.text.value);
    event.target.reset();
  }

  return (
    shown && (
      <form className="answer" onSubmit={submit}>
        <input
          name="text"
          aria-label={t('console.input')}
          placeholder={t('console.input')}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
        <button className="primary">
          <Icon name="send" />
          {t('console.send')}
        </button>
      </form>
    )
  );
}

function FirstSteps() {
  const { t } = useTranslation();
  return (
    <ol className="first-steps">
      {['write', 'run', 'fix'].map((step) => (
        <li key={step}>
          <strong>{t(`console.steps.${step}.title`)}</strong>
          <p>{t(`console.steps.${step}.text`)}</p>
        </li>
      ))}
    </ol>
  );
}
