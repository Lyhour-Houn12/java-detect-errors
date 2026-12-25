import { useTranslation } from 'react-i18next';
import { localText } from '@/shared/i18n';
import Icon from '@/shared/ui/Icon.jsx';
import { timeOf } from './dates.js';
import { titleOf } from './titleOf.js';

/** One row of the list: name, time, mistakes and how many there are. */
export default function SavedItem({ item, isCurrent, onPick }) {
  const { t } = useTranslation();
  const time = item.name && timeOf(new Date(item.created_at)); // Without a name, the title is the time.
  const mistakes = item.diagnoses.map((diagnosis) => localText(diagnosis, 'name'));
  return (
    <button className="item" aria-pressed={isCurrent} onClick={onPick}>
      <span className="text">
        <strong>{titleOf(item)}</strong>
        <small>{[time, ...mistakes].filter(Boolean).join(' · ')}</small>
      </span>
      {item.problem_count > 0 ? (
        <span
          className="count"
          role="img"
          aria-label={t('history.problemCount', { count: item.problem_count })}>
          {item.problem_count}
        </span>
      ) : (
        <span className="clean" role="img" aria-label={t('history.noProblems')}>
          <Icon name="check" />
        </span>
      )}
    </button>
  );
}
