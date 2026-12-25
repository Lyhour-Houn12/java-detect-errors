import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localText } from '@/shared/i18n';
import Browse from '@/shared/ui/Browse.jsx';
import Dropdown from '@/shared/ui/Dropdown.jsx';
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx';
import { getKnowledge } from './api.js';
import Entry from './Entry.jsx';

/** Every mistake the system knows, by name or by kind. */
export default function KnowledgePage() {
  const { t } = useTranslation();
  const [knowledge, setKnowledge] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [picked, setPicked] = useState(null);
  const [showsDetail, setShowsDetail] = useState(false); // Matters only on a phone.

  useEffect(() => {
    getKnowledge().then(setKnowledge, (e) => setError(e.message));
  }, []);

  if (error) return <ErrorNotice code={error} isPage />;
  if (!knowledge) return <p className="page">{t('loading')}</p>;

  const { categories, entries } = knowledge;
  const text = query.trim().toLowerCase();
  const shown = entries.filter(
    (entry) =>
      (category === 'all' || entry.category === category) &&
      [entry.name_km, entry.name, entry.id, entry.javac_output ?? '']
        .join(' ')
        .toLowerCase()
        .includes(text)
  );
  const current = entries.find((entry) => entry.id === picked) ?? entries[0];
  const count = (id) => entries.filter((entry) => entry.category === id).length;

  return (
    <Browse
      title={t('knowledge.title')}
      searchLabel={t('knowledge.search')}
      query={query}
      onQuery={setQuery}
      filter={
        <Dropdown
          label={t('knowledge.categories')}
          align="right"
          value={category}
          options={[
            { value: 'all', label: `${t('knowledge.all')} (${entries.length})` },
            ...categories.map((item) => ({
              value: item.id,
              label: `${localText(item, 'name')} (${count(item.id)})`,
            })),
          ]}
          onChange={setCategory}
        />
      }
      listLabel={t('knowledge.list')}
      list={
        <>
          {shown.map((entry) => (
            <button
              key={entry.id}
              className="item"
              aria-pressed={entry === current}
              onClick={() => {
                setPicked(entry.id);
                setShowsDetail(true);
              }}>
              <span className="text">{localText(entry, 'name')}</span>
              {!entry.javac_output && <small className="tag">{t('knowledge.silent')}</small>}
            </button>
          ))}
          {shown.length === 0 && <p className="empty">{t('knowledge.nothing')}</p>}
        </>
      }
      detailLabel={t('knowledge.details')}
      detail={<Entry key={current.id} entry={current} />}
      showsDetail={showsDetail}
      onBack={() => setShowsDetail(false)}
    />
  );
}
