import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { lessonName, localText } from '@/shared/i18n';
import Icon from '@/shared/ui/Icon.jsx';
import LessonIcon from './LessonIcon.jsx';

/**
 * One lesson of the list. While it is open it shows its topics as numbered steps, and its mistakes in a
 * group of their own. Without `onToggle`, during a search, everything stays open.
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
  const [showsMistakes, setShowsMistakes] = useState(
    mistakes.includes(current)
  );
  const [previous, setPrevious] = useState(current);

  // A chosen mistake must be visible, also when a link or the Next button chose it.
  if (previous !== current) {
    setPrevious(current);
    if (mistakes.includes(current)) setShowsMistakes(true);
  }

  const title = (
    <>
      <LessonIcon lesson={lesson} />
      <span className="text">
        {lessonName(t, lesson)}
        {onToggle && (
          <small>
            {t('lessons.contents', {
              topics: topics.length,
              mistakes: mistakes.length,
            })}
          </small>
        )}
      </span>
    </>
  );
  const mistakesTitle = (
    <>
      <span className="step">
        <Icon name="alert" />
      </span>
      <span className="text">
        {t('lessons.mistakes')} ({mistakes.length})
      </span>
    </>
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
      {isOpen && topics.length > 0 && (
        <ol className="topics">
          {topics.map((topic) => (
            <li key={topic.id}>
              <button
                className="item"
                aria-pressed={topic === current}
                onClick={() => onPick(topic)}>
                <span className="step">{topic.number}</span>
                <span className="text">{localText(topic, 'title')}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {isOpen && mistakes.length > 0 && (
        <div className="mistakes">
          <h3>
            {onToggle ? (
              <button
                aria-expanded={showsMistakes}
                onClick={() => setShowsMistakes(!showsMistakes)}>
                {mistakesTitle}
                <Icon name="down" />
              </button>
            ) : (
              <div>{mistakesTitle}</div>
            )}
          </h3>
          {(showsMistakes || !onToggle) &&
            mistakes.map((mistake) => (
              <button
                key={mistake.id}
                className="item"
                aria-pressed={mistake === current}
                onClick={() => onPick(mistake)}>
                <span className="text">
                  {localText(mistake, 'name')}
                  <code>{mistake.sample}</code>
                </span>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
