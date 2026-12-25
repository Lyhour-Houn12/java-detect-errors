import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Browse from '@/shared/ui/Browse.jsx';
import Dropdown from '@/shared/ui/Dropdown.jsx';
import ErrorNotice from '@/shared/ui/ErrorNotice.jsx';
import { dayOf } from './dates.js';
import SavedCode from './SavedCode.jsx';
import SavedItem from './SavedItem.jsx';
import { titleOf } from './titleOf.js';
import { useSavedCode } from './useSavedCode.js';
import './history.css';

const FILTERS = {
  all: () => true,
  withMistakes: (item) => item.problem_count > 0,
  withoutMistakes: (item) => item.problem_count === 0,
};

/** The student's saved programs, by day. */
export default function HistoryPage({ onReopen, onToast }) {
  const { t } = useTranslation();
  const { saved, error, remove, rename } = useSavedCode(onToast);
  const [picked, setPicked] = useState(null);
  const [showsDetail, setShowsDetail] = useState(false); // Matters only on a phone.
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  if (error) return <ErrorNotice code={error} isPage />;
  if (!saved) return <p className="page">{t('loading')}</p>;

  const text = query.trim().toLowerCase();
  const items = saved.filter(
    (item) =>
      FILTERS[filter](item) &&
      [titleOf(item), ...item.diagnoses.flatMap((d) => [d.name, d.name_km])]
        .join(' ')
        .toLowerCase()
        .includes(text)
  );
  const current = items.find((item) => item.id === picked) ?? items[0];
  const days = Map.groupBy(items, (item) => dayOf(new Date(item.created_at)));

  function removeCurrent() {
    const { id } = current;
    remove(id, () => setPicked(id));
    setPicked(null);
    setShowsDetail(false);
  }

  return (
    <Browse
      title={t('history.title')}
      searchLabel={t('history.search')}
      query={query}
      onQuery={setQuery}
      filter={
        <Dropdown
          label={t('history.filter')}
          align="right"
          value={filter}
          options={Object.keys(FILTERS).map((value) => ({
            value,
            label: t(`history.filters.${value}`),
          }))}
          onChange={setFilter}
        />
      }
      listLabel={t('history.list')}
      list={
        <>
          {saved.length === 0 && (
            <p className="empty">
              {t('history.empty')} <a href="#/">{t('nav.analyze')}</a>.
            </p>
          )}
          {saved.length > 0 && items.length === 0 && (
            <p className="empty">{t('history.nothing')}</p>
          )}
          {[...days].map(([day, list]) => (
            <div key={day}>
              <h2 className="group">{day}</h2>
              {list.map((item) => (
                <SavedItem
                  key={item.id}
                  item={item}
                  isCurrent={item === current}
                  onPick={() => {
                    setPicked(item.id);
                    setShowsDetail(true);
                  }}
                />
              ))}
            </div>
          ))}
        </>
      }
      detailLabel={t('history.savedCode')}
      detail={
        current && (
          <SavedCode
            key={current.id}
            item={current}
            onReopen={onReopen}
            onRename={(name) => rename(current.id, name)}
            onRemove={removeCurrent}
          />
        )
      }
      showsDetail={showsDetail}
      onBack={() => setShowsDetail(false)}
    />
  );
}
