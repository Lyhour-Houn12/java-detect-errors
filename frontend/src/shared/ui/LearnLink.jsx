import { useTranslation } from 'react-i18next';
import Icon from './Icon.jsx';

/** From a mistake to the topic of the lessons that teaches it. */
export default function LearnLink({ topic }) {
  const { t } = useTranslation();
  return (
    <a className="with-icon" href={`#/lessons/${topic}`}>
      <Icon name="book" />
      {t('learn')}
    </a>
  );
}
