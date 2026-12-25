import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CodePage, useDraft } from '@/features/code';
import { HistoryPage } from '@/features/history';
import { LessonsPage } from '@/features/lessons';
import Toast from '@/shared/ui/Toast.jsx';
import Header from './Header.jsx';
import PageError from './PageError.jsx';
import { usePage } from './usePage.js';
import './app.css';

export default function App() {
  const { t } = useTranslation();
  const { page, item } = usePage();
  const draft = useDraft(); // Kept here, so the code stays when another page is open.
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);

  function reopen(saved) {
    draft.reopen(saved);
    location.hash = '#/';
  }

  function tryExample(program) {
    const undo = draft.replace(program);
    if (undo)
      setToast({
        text: t('lessons.replaced'),
        time: 10_000,
        action: {
          label: t('lessons.bringBack'),
          run: () => {
            undo();
            setToast(null);
          },
        },
      });
    location.hash = '#/';
  }

  return (
    <>
      <Header page={page} />
      <PageError key={page}>
        {page === '#/' && <CodePage draft={draft} onToast={setToast} />}
        {page === '#/lessons' && <LessonsPage item={item} onTry={tryExample} />}
        {page === '#/history' && <HistoryPage onReopen={reopen} onToast={setToast} />}
      </PageError>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}
