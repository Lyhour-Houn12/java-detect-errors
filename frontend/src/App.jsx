import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Dropdown from './components/Dropdown.jsx';
import Icon from './components/Icon.jsx';
import PageError from './components/PageError.jsx';
import Toast from './components/Toast.jsx';
import i18n, { LANGUAGES } from './i18n.js';
import Analyze from './pages/Analyze.jsx';
import History from './pages/History.jsx';
import Knowledge from './pages/Knowledge.jsx';
import { readStored, store } from './storage.js';
import { useAnalysis } from './useAnalysis.js';

const PAGES = {
  '#/': { name: 'analyze', icon: 'code' },
  '#/knowledge': { name: 'knowledge', icon: 'book' },
  '#/history': { name: 'history', icon: 'clock' },
};
// Also accepts an address typed by hand, such as /history.
function pageFromAddress() {
  const name = (location.hash || location.pathname).replace(/[#/]/g, '').toLowerCase();
  return `#/${name}` in PAGES ? `#/${name}` : '#/';
}

const STARTER = `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello!");
    }
}
`;

export default function App() {
  const { t } = useTranslation();
  const [page, setPage] = useState(pageFromAddress);
  const [code, setCode] = useState(() => readStored('draft', STARTER));
  const [session, setSession] = useState(0);
  const [saved, setSaved] = useState({ code: null, name: '' }); // What the open code was saved as.
  const [toast, setToast] = useState(null);
  const [analysis, setGoal] = useAnalysis(code, session);
  const closeToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    const update = () => setPage(pageFromAddress());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);

  useEffect(() => store('draft', code), [code]);

  function load(newCode, savedAs = { code: null, name: '' }) {
    setCode(newCode);
    setSaved(savedAs);
    setSession((number) => number + 1);
  }

  function reopen({ code: oldCode, name }) {
    load(oldCode, { code: oldCode, name });
    location.hash = '#/';
  }

  return (
    <>
      <header>
        <strong className="brand">P-E-DES</strong>
        <nav aria-label={t('menu')}>
          {Object.entries(PAGES).map(([address, { name, icon }]) => (
            <a key={address} href={address} aria-current={address === page ? 'page' : undefined}>
              <Icon name={icon} />
              {t(`nav.${name}`)}
            </a>
          ))}
        </nav>
        <Dropdown
          label={t('language')}
          icon="globe"
          align="right"
          value={i18n.language}
          options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))}
          onChange={(language) => i18n.changeLanguage(language)}
        />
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
            saved={saved}
            onSaved={setSaved}
            onToast={setToast}
          />
        )}
        {page === '#/knowledge' && <Knowledge />}
        {page === '#/history' && <History onReopen={reopen} onToast={setToast} />}
      </PageError>
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}
