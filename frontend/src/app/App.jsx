import { useCallback, useState } from 'react';
import { CodePage, useDraft } from '@/features/code';
import { HistoryPage } from '@/features/history';
import { KnowledgePage } from '@/features/knowledge';
import Toast from '@/shared/ui/Toast.jsx';
import Header from './Header.jsx';
import PageError from './PageError.jsx';
import { usePage } from './usePage.js';
import './app.css';

export default function App() {
  const page = usePage();
  const draft = useDraft(); // Kept here, so the code stays when another page is open.
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);

  function reopen(saved) {
    draft.reopen(saved);
    location.hash = '#/';
  }

  return (
    <>
      <Header page={page} />
      <PageError key={page}>
        {page === '#/' && <CodePage draft={draft} onToast={setToast} />}
        {page === '#/knowledge' && <KnowledgePage />}
        {page === '#/history' && <HistoryPage onReopen={reopen} onToast={setToast} />}
      </PageError>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}
