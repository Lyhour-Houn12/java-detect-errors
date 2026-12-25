import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listItems, ProblemList } from '@/features/problems';
import { Console, useRun } from '@/features/run';
import CodeEditor from '@/shared/editor/CodeEditor.jsx';
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx';
import NameDialog from '@/shared/ui/NameDialog.jsx';
import Divider from './Divider.jsx';
import ExamplesMenu from './ExamplesMenu.jsx';
import RunButton from './RunButton.jsx';
import { SIZES } from './sizes.js';
import StatusBar from './StatusBar.jsx';
import Toolbar from './Toolbar.jsx';
import { usePhone } from './usePhone.js';
import { useSetting } from './useSetting.js';
import ViewTabs from './ViewTabs.jsx';
import './code.css';

/**
 * A code editor with a Run button. Beside it: the program's output, or its mistakes explained.
 * On a phone there is room for one of the three at a time. `draft` comes from useDraft.
 */
export default function CodePage({ draft, onToast }) {
  const { t } = useTranslation();
  const isPhone = usePhone();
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
  const { code, analysis, isEmpty, isSaved } = draft;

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
  const message = error || analysis.error;
  const shown = isPhone && showsCode ? 'code' : view;

  function show(name) {
    setShowsCode(name === 'code');
    if (name !== 'code') setView(name);
  }

  async function runCode() {
    if (isEmpty || isBusy) return;
    setError('');
    show('output');
    const reply = await start(code);
    if (!reply) return;
    draft.setGoal(code, reply.results);
    setPicked(null);
    if (reply.status === 'mistakes') setView('problems');
  }

  /** Clears what belongs to the old code before `load` opens other code. */
  function replaceCode(load) {
    if (isBusy) stop();
    setPicked(null);
    setView('output');
    setShowsCode(true);
    load();
  }

  async function save(name) {
    try {
      await draft.save(name);
      onToast({ text: name ? t('editor.savedAs', { name }) : t('editor.saved') });
    } catch (e) {
      onToast({ text: t(`errors.${e.message}`), isError: true });
    }
  }

  function goToLine(line) {
    setShowsCode(true);
    requestAnimationFrame(() => editor.current.goToLine(line)); // After the editor is visible.
  }

  const runButton = <RunButton isBusy={isBusy} disabled={isEmpty} onRun={runCode} onStop={stop} />;

  return (
    <main
      className={`workbench showing-${shown}`}
      style={{ '--split': `${split}%`, '--code-size': `${size}px` }}>
      <section className="card board" aria-label={t('javaCode')}>
        <Toolbar
          isSaved={isSaved}
          isEmpty={isEmpty}
          onNew={() => replaceCode(draft.startNew)}
          onSave={() => setNaming(true)}
          examples={
            <ExamplesMenu
              align={isPhone ? 'left' : 'right'}
              onOpen={(example) => replaceCode(() => draft.open(example))}
              onError={setError}
            />
          }
          runButton={!isPhone && runButton}
        />
        <CodeEditor
          ref={editor}
          value={code}
          onChange={draft.edit}
          label={t('javaCode')}
          hint={t('editor.hint')}
          marks={marks}
          size={size}
          onPick={(index) => {
            setPicked(marked[index].id);
            show('problems');
          }}
          onRun={runCode}
          onSave={() => !isEmpty && !isSaved && setNaming(true)}
          onCursor={setCursor}
        />
      </section>
      <Divider value={split} onChange={setSplit} label={t('editor.resize')} />
      <ViewTabs shown={shown} onShow={show} hasCodeTab={isPhone} problemCount={marked.length} />
      <section className="card side" aria-label={t('editor.side')}>
        {message && <ErrorNotice code={message} />}
        {view === 'output' ? (
          <Console
            run={run}
            onType={type}
            onGoToLine={goToLine}
            problems={marked.length}
            onShowProblems={() => show('problems')}
          />
        ) : (
          <ProblemList
            items={items}
            current={current}
            blocked={run.status === 'mistakes'}
            onPick={setPicked}
            onRun={runCode}
          />
        )}
      </section>
      <StatusBar
        isChecking={analysis.code !== code}
        problemCount={marked.length}
        onShowProblems={() => show('problems')}
        cursor={cursor}
        onSuggest={shown === 'code' || !isPhone ? () => editor.current.suggest() : null}
        size={size}
        onSize={setSize}
      />
      {isPhone && <div className="run-bar">{runButton}</div>}
      {isNaming && (
        <NameDialog
          title={t('naming.save')}
          name={draft.savedName}
          onSubmit={save}
          onClose={() => setNaming(false)}
        />
      )}
    </main>
  );
}
