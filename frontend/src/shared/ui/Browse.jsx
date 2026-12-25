import { useTranslation } from 'react-i18next';
import Icon from './Icon.jsx';
import SearchBox from './SearchBox.jsx';

/**
 * A page with a search box, and a filter if there is one, above a list, and the chosen item beside it.
 * A phone shows the list or the item; `showsDetail` says which.
 */
export default function Browse({
  title,
  searchLabel,
  query,
  onQuery,
  filter,
  listLabel,
  list,
  detailLabel,
  detail,
  showsDetail,
  onBack,
}) {
  const { t } = useTranslation();
  return (
    <main className={showsDetail ? 'browse detail-open' : 'browse'}>
      <div className="filters">
        <h1>{title}</h1>
        <SearchBox label={searchLabel} value={query} onChange={onQuery} />
        {filter}
      </div>
      <section className="card list" aria-label={listLabel}>
        {list}
      </section>
      <section className="card detail" aria-label={detailLabel}>
        <button className="quiet back" onClick={onBack}>
          <Icon name="back" />
          {t('back')}
        </button>
        {detail}
      </section>
    </main>
  );
}
