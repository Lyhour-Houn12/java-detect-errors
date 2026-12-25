import { useTranslation } from 'react-i18next';
import { lessonName, localText } from '@/shared/i18n';
import Icon from '@/shared/ui/Icon.jsx';
import LessonIcon from './LessonIcon.jsx';

/**
 * One lesson of the list. While it is open it shows its topics, and then its mistakes.
 * Without `onToggle` it stays open.
 */
export default function Lesson({
  lesson,
  topics,
  mistakes,
  current,
  isOpen,
  onToggle,
  onPick,
}) {
  const { t } = useTranslation();
  const title = (
    <>
      <LessonIcon lesson={lesson} />
      <span className="text">{lessonName(t, lesson)}</span>
    </>
  );
  const item = (value, name, sample) => (
    <button
      key={value.id}
      className="item"
      aria-pressed={value === current}
      onClick={() => onPick(value)}>
      <span className="text">
        {name}
        {sample && <code>{sample}</code>}
      </span>
    </button>
  );
  return (
    <div className={isOpen ? 'lesson open' : 'lesson'}>
      <h2>
        {onToggle ? (
          <button aria-expanded={isOpen} onClick={onToggle}>
            {title}
            <Icon name="down" />
          </button>
        ) : (
          <div>{title}</div>
        )}
      </h2>
      {isOpen && (
        <>
          {topics.map((topic) => item(topic, localText(topic, 'title')))}
          {mistakes.length > 0 && (
            <h3 className="warns">
              <Icon name="alert" />
              {t('lessons.mistakes')} ({mistakes.length})
            </h3>
          )}
          {mistakes.map((mistake) =>
            item(mistake, localText(mistake, 'name'), mistake.sample)
          )}
        </>
      )}
    </div>
  );
}
