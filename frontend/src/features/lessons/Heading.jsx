import { useTranslation } from 'react-i18next';
import Icon from '@/shared/ui/Icon.jsx';
import LessonIcon from './LessonIcon.jsx';

/** The name of a topic or mistake, a line about it, and the way to the one before and after. */
export default function Heading({
  lesson,
  title,
  about,
  previous,
  next,
  onPick,
}) {
  const { t } = useTranslation();
  const step = (icon, label, to) => (
    <button
      className="icon-only"
      aria-label={label}
      title={label}
      disabled={!to}
      onClick={() => onPick(to)}>
      <Icon name={icon} />
    </button>
  );
  return (
    <div className="heading">
      <LessonIcon lesson={lesson} />
      <div>
        <h2>{title}</h2>
        <p className="muted">{about.filter(Boolean).join(' · ')}</p>
      </div>
      <div className="buttons">
        {step('left', t('lessons.previous'), previous)}
        {step('right', t('lessons.next'), next)}
      </div>
    </div>
  );
}
