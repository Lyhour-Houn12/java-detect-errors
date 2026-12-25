import { useTranslation } from 'react-i18next';

/** What to do, shown until the first run. */
export default function FirstSteps() {
  const { t } = useTranslation();
  return (
    <ol className="first-steps">
      {['write', 'run', 'fix'].map((step) => (
        <li key={step}>
          <strong>{t(`console.steps.${step}.title`)}</strong>
          <p>{t(`console.steps.${step}.text`)}</p>
        </li>
      ))}
    </ol>
  );
}
