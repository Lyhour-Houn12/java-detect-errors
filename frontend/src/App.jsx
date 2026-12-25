import { useTranslation } from 'react-i18next';
import i18n, { LANGUAGES } from './i18n.js';
import { useEffect, useState } from 'react';
import PageError from './components/PageError.jsx';
import Analyze from './pages/Analyze.jsx';
import History from './pages/History.jsx';
import Knowledge from './pages/Knowledge.jsx';
import { useAnalysis } from './useAnalysis.js';

const PAGES = {
  '#/': 'analyze',
  '#/knowledge': 'knowledge',
  '#/history': 'history',
};
// Also accepts an address typed by hand, such as /history.
function pageFromAddress() {
  const name = (location.hash || location.pathname)
    .replace(/[#/]/g, '')
    .toLowerCase();
  return `#/${name}` in PAGES ? `#/${name}` : '#/';
}

const STARTER = `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello!");
    }
}
`;

const DRAFT = 'pedes-draft';
function readDraft() {
  try {
    return localStorage.getItem(DRAFT) || STARTER;
  } catch {
    return STARTER; // Storage can be blocked; the app works without it.
  }
}

export default function App() {
  const { t } = useTranslation();
  const [page, setPage] = useState(pageFromAddress);
  const [code, setCode] = useState(readDraft);
  const [session, setSession] = useState(0);
  const [savedCode, setSavedCode] = useState(null);
  const [analysis, setGoal] = useAnalysis(code, session);

  useEffect(() => {
    const update = () => setPage(pageFromAddress());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT, code);
    } catch {
      // Same as above.
    }
  }, [code]);

  function load(newCode) {
    setCode(newCode);
    setSession((number) => number + 1);
  }

  function reopen(oldCode) {
    load(oldCode);
    setSavedCode(oldCode);
    location.hash = '#/';
  }

  return (
    <>
      <header>
        <strong>P-E-DES</strong>
        <nav aria-label={t('menu')}>
          {Object.entries(PAGES).map(([address, name]) => (
            <a
              key={address}
              href={address}
              aria-current={address === page ? 'page' : undefined}
            >
              {t(`nav.${name}`)}
            </a>
          ))}
        </nav>
        <div className="languages" role="group" aria-label={t('language')}>
          {Object.entries(LANGUAGES).map(([id, name]) => (
            <button
              key={id}
              lang={id}
              aria-pressed={id === i18n.language}
              onClick={() => i18n.changeLanguage(id)}
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      <PageError key={page}>
        {page === '#/' && (
          <Analyze
            code={code}
            onEdit={setCode}
            onLoad={load}
            onNew={() => load(STARTER)}
            analysis={analysis}
            onGoal={setGoal}
            savedCode={savedCode}
            onSaved={setSavedCode}
          />
        )}
        {page === '#/knowledge' && <Knowledge />}
        {page === '#/history' && <History onReopen={reopen} />}
      </PageError>
    </>
  );
}
