import { useTranslation } from 'react-i18next';
import { localText } from '../i18n.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getExamples, saveAnalysis } from '../api.js';
import CodeEditor from '../components/CodeEditor.jsx';
import Console from '../components/Console.jsx';
import Problems from '../components/Problems.jsx';
import { listItems } from '../useAnalysis.js';
import { useRun } from '../useRun.js';

const RUN_KEY = /Mac/.test(navigator.userAgent) ? '⌘ Enter' : 'Ctrl + Enter';

/** A code editor with a Run button. Beside it: the program's output, or its mistakes explained. */
export default function Analyze({
  code,
  onEdit,
  onLoad,
  onNew,
  analysis,
  onGoal,
  savedCode,
  onSaved,
}) {
  const { t } = useTranslation();
  const [examples, setExamples] = useState([]);
  const [view, setView] = useState('output'); // or 'problems'
  const [picked, setPicked] = useState(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const editor = useRef(null);
  const side = useRef(null);
  const { run, start, stop, type } = useRun();

  useEffect(() => {
    getExamples().then(setExamples, (e) => setError(e.message));
  }, []);

  const items = useMemo(() => listItems(analysis), [analysis]);
  const current =
    items.find((item) => item.id === picked) ??
    items.find((item) => !item.fixed) ??
    items[0];
  const highlighted = view === 'problems' ? current?.id : null;
  const marked = useMemo(
    () =>
      items
        .map((item, index) => ({ ...item, number: index + 1 }))
        .filter((item) => !item.fixed),
    [items]
  );
  const marks = useMemo(
    () =>
      marked.map(({ id, number, result: { start: from, end } }) => ({
        start: from,
        end,
        number,
        selected: id === highlighted,
      })),
    [marked, highlighted]
  );

  const isBusy = run.status === 'starting' || run.status === 'running';
  const isSaved = savedCode === code;
  const message = error || analysis.error;

  async function runCode() {
    if (!code.trim() || isBusy) return;
    setError('');
    setView('output');
    side.current.scrollIntoView({ block: 'nearest' }); // On a phone it is below the editor.
    const reply = await start(code);
    if (!reply) return;
    onGoal(code, reply.results);
    setPicked(null);
    if (reply.status === 'mistakes') setView('problems');
  }

  function open(load) {
    if (isBusy) stop();
    setPicked(null);
    setView('output');
    load();
  }

  async function save() {
    if (!code.trim() || saving || isSaved) return;
    setSaving(true);
    setError('');
    try {
      await saveAnalysis(code);
      onSaved(code);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="workbench">
      <section className="board" aria-label={t('javaCode')}>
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
            <select
              aria-label={t('editor.openExample')}
              value=""
              onChange={(event) =>
                open(() =>
                  onLoad(
                    examples.find(({ id }) => id === event.target.value).code
                  )
                )
              }>
              <option value="" disabled>
                {t('editor.examples')}
              </option>
              {examples.map((example) => (
                <option key={example.id} value={example.id}>
                  {localText(example, 'name')}
                </option>
              ))}
            </select>
            <button onClick={() => open(onNew)}>{t('editor.new')}</button>
            <button onClick={save} disabled={!code.trim() || saving || isSaved}>
              {isSaved ? t('editor.saved') : t('editor.save')}
            </button>
            {isBusy ? (
              <button className="primary run stop" onClick={stop}>
                <Icon d="M2 2h10v10H2z" />
                {t('editor.stop')}
              </button>
            ) : (
              <button
                className="primary run"
                onClick={runCode}
                disabled={!code.trim()}
                title={RUN_KEY}>
                <Icon d="M3 1l10 6-10 6z" />
                {t('editor.run')}
              </button>
            )}
          </div>
        </div>
        <CodeEditor
          ref={editor}
          value={code}
          onChange={onEdit}
          label={t('javaCode')}
          hint={t('editor.hint')}
          marks={marks}
          onPick={(index) => {
            setPicked(marked[index].id);
            setView('problems');
          }}
          onRun={runCode}
          onSave={save}
          onCursor={setCursor}
        />
      </section>
      <section ref={side} className="side" aria-label={t('editor.side')}>
        <div className="toolbar">
          <div className="views" role="group" aria-label={t('editor.views')}>
            <button
              aria-pressed={view === 'output'}
              onClick={() => setView('output')}>
              {t('editor.output')}
            </button>
            <button
              aria-pressed={view === 'problems'}
              onClick={() => setView('problems')}>
              {t('editor.problems')}
              {marked.length > 0 && (
                <span className="count">{marked.length}</span>
              )}
            </button>
          </div>
        </div>
        {message && (
          <p className="notice error" role="alert">
            {t(`errors.${message}`)}
          </p>
        )}
        {view === 'output' ? (
          <Console
            run={run}
            onType={type}
            onGoToLine={(line) => editor.current.goToLine(line)}
            problems={marked.length}
            onShowProblems={() => setView('problems')}
          />
        ) : (
          <Problems
            items={items}
            current={current}
            blocked={run.status === 'mistakes'}
            onPick={setPicked}
            onRun={runCode}
          />
        )}
      </section>
      <footer className="status">
        <button
          className={marked.length ? 'found-some' : undefined}
          onClick={() => setView('problems')}>
          {analysis.code !== code
            ? t('editor.checking')
            : marked.length
              ? t('editor.problemCount', { count: marked.length })
              : t('editor.noProblems')}
        </button>
        <span>{t('editor.position', cursor)} · Java 25</span>
      </footer>
    </main>
  );
}

const Icon = ({ d }) => (
  <svg
    aria-hidden="true"
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="currentColor">
    <path d={d} />
  </svg>
);
