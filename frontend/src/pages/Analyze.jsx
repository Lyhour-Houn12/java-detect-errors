import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getExamples, saveAnalysis } from '../api.js';
import CodeEditor from '../components/CodeEditor.jsx';
import Console from '../components/Console.jsx';
import Divider from '../components/Divider.jsx';
import Dropdown from '../components/Dropdown.jsx';
import Icon from '../components/Icon.jsx';
import NameDialog from '../components/NameDialog.jsx';
import Problems from '../components/Problems.jsx';
import { localText } from '../i18n.js';
import { readStored, store } from '../storage.js';
import { listItems } from '../useAnalysis.js';
import { usePhone } from '../usePhone.js';
import { useRun } from '../useRun.js';

const RUN_KEY = /Mac/.test(navigator.userAgent) ? '⌘ Enter' : 'Ctrl + Enter';
const SIZES = { min: 12, start: 14, max: 22 }; // px

/** A number the student chose, kept for the next visit. */
function useSetting(key, start) {
  const [value, setValue] = useState(() => Number(readStored(key, start)) || start);
  useEffect(() => store(key, value), [key, value]);
  return [value, setValue];
}

/**
 * A code editor with a Run button. Beside it: the program's output, or its mistakes explained.
 * On a phone there is room for one of the three at a time.
 */
export default function Analyze({
  code,
  onEdit,
  onLoad,
  onNew,
  analysis,
  onGoal,
  saved,
  onSaved,
  onToast,
}) {
  const { t } = useTranslation();
  const isPhone = usePhone();
  const [examples, setExamples] = useState([]);
  const [view, setView] = useState('output'); // or 'problems'
  const [showsCode, setShowsCode] = useState(true); // Matters only on a phone.
  const [picked, setPicked] = useState(null); // An item's id, '' for none, or null for the first open one.
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [size, setSize] = useSetting('text-size', SIZES.start);
  const [split, setSplit] = useSetting('split', 58);
  const [isNaming, setNaming] = useState(false);
  const [error, setError] = useState('');
  const editor = useRef(null);
  const { run, start, stop, type } = useRun();

  useEffect(() => {
    getExamples().then(setExamples, (e) => setError(e.message));
  }, []);

  const items = useMemo(() => listItems(analysis), [analysis]);
  const current =
    picked === ''
      ? undefined
      : (items.find((item) => item.id === picked) ?? items.find((item) => !item.fixed));
  const highlighted = view === 'problems' ? current?.id : null;
  const marked = useMemo(
    () =>
      items.map((item, index) => ({ ...item, number: index + 1 })).filter((item) => !item.fixed),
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
  const isSaved = saved.code === code;
  const message = error || analysis.error;
  const shown = isPhone && showsCode ? 'code' : view;

  function show(name) {
    setShowsCode(name === 'code');
    if (name !== 'code') setView(name);
  }

  async function runCode() {
    if (!code.trim() || isBusy) return;
    setError('');
    show('output');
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
    setShowsCode(true);
    load();
  }

  async function save(name) {
    try {
      await saveAnalysis(code, name);
      onSaved({ code, name });
      onToast({
        text: name ? t('editor.savedAs', { name }) : t('editor.saved'),
      });
    } catch (e) {
      onToast({ text: t(`errors.${e.message}`), isError: true });
    }
  }

  function goToLine(line) {
    setShowsCode(true);
    requestAnimationFrame(() => editor.current.goToLine(line)); // After the editor is visible.
  }

  const runButton = isBusy ? (
    <button className="run stop" onClick={stop}>
      <Icon name="stop" />
      {t('editor.stop')}
    </button>
  ) : (
    <button className="primary run" onClick={runCode} disabled={!code.trim()} title={RUN_KEY}>
      <Icon name="play" />
      {t('editor.run')}
    </button>
  );

  return (
    <main
      className={`workbench showing-${shown}`}
      style={{ '--split': `${split}%`, '--code-size': `${size}px` }}>
      <section className="card board" aria-label={t('javaCode')}>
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
            <Dropdown
              label={t('editor.examples')}
              icon="examples"
              align={isPhone ? 'left' : 'right'}
              options={examples.map((example) => ({
                value: example.id,
                label: localText(example, 'name'),
                about: localText(example, 'about'),
              }))}
              onChange={(id) =>
                open(() => onLoad(examples.find((example) => example.id === id).code))
              }
            />
            <button aria-label={t('editor.new')} onClick={() => open(onNew)}>
              <Icon name="new" />
              <span className="text">{t('editor.new')}</span>
            </button>
            <button
              aria-label={isSaved ? t('editor.saved') : t('editor.save')}
              onClick={() => setNaming(true)}
              disabled={!code.trim() || isSaved}>
              <Icon name={isSaved ? 'check' : 'save'} />
              <span className="text">{isSaved ? t('editor.saved') : t('editor.save')}</span>
            </button>
            {!isPhone && runButton}
          </div>
        </div>
        <CodeEditor
          ref={editor}
          value={code}
          onChange={onEdit}
          label={t('javaCode')}
          hint={t('editor.hint')}
          marks={marks}
          size={size}
          onPick={(index) => {
            setPicked(marked[index].id);
            show('problems');
          }}
          onRun={runCode}
          onSave={() => code.trim() && !isSaved && setNaming(true)}
          onCursor={setCursor}
        />
      </section>
      <Divider value={split} onChange={setSplit} label={t('editor.resize')} />
      <div className="views" role="group" aria-label={t('editor.views')}>
        {isPhone && (
          <button aria-pressed={shown === 'code'} onClick={() => show('code')}>
            {t('editor.code')}
          </button>
        )}
        <button aria-pressed={shown === 'output'} onClick={() => show('output')}>
          {t('editor.output')}
        </button>
        <button aria-pressed={shown === 'problems'} onClick={() => show('problems')}>
          {t('editor.problems')}
          {marked.length > 0 && <span className="count">{marked.length}</span>}
        </button>
      </div>
      <section className="card side" aria-label={t('editor.side')}>
        {message && (
          <p className="notice error" role="alert">
            {t(`errors.${message}`)}
          </p>
        )}
        {view === 'output' ? (
          <Console
            run={run}
            onType={type}
            onGoToLine={goToLine}
            problems={marked.length}
            onShowProblems={() => show('problems')}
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
          className={marked.length ? 'link found-some' : 'link'}
          onClick={() => show('problems')}>
          {analysis.code !== code
            ? t('editor.checking')
            : marked.length
              ? t('editor.problemCount', { count: marked.length })
              : t('editor.noProblems')}
        </button>
        <span className="position">{t('editor.position', cursor)} · Java 25</span>
        <div className="sizes" role="group" aria-label={t('editor.textSize')}>
          <button
            className="quiet"
            aria-label={t('editor.smaller')}
            disabled={size <= SIZES.min}
            onClick={() => setSize(size - 1)}>
            A−
          </button>
          <button
            className="quiet"
            aria-label={t('editor.larger')}
            disabled={size >= SIZES.max}
            onClick={() => setSize(size + 1)}>
            A+
          </button>
        </div>
      </footer>
      {isPhone && <div className="run-bar">{runButton}</div>}
      {isNaming && (
        <NameDialog
          title={t('naming.save')}
          name={saved.name}
          onSubmit={save}
          onClose={() => setNaming(false)}
        />
      )}
    </main>
  );
}
