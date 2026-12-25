import { useTranslation } from 'react-i18next';
import { useState } from 'react';

const Arrow = ({ d }) => (
  <svg
    aria-hidden="true"
    width="18"
    height="18"
    viewBox="0 0 18 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d={d} />
  </svg>
);

const Facts = ({ values, fresh }) =>
  Object.entries(values).map(([key, value]) => (
    <li key={key} className={fresh ? 'fresh' : undefined}>
      {key} = {String(value)}
    </li>
  ));

/** Steps through one inference: the facts first, then each rule that fired. */
export default function Reasoning({ facts, trace }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const rule = trace[step - 1];
  return (
    <section className="reasoning">
      <div className="row">
        <h3>{t('reasoning.title')}</h3>
        <div className="steps">
          <button
            className="square"
            aria-label={t('reasoning.previous')}
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
          >
            <Arrow d="M11 3 5 9l6 6" />
          </button>
          <button
            className="square next"
            aria-label={t('reasoning.next')}
            disabled={step === trace.length}
            onClick={() => setStep(step + 1)}
          >
            <Arrow d="m7 3 6 6-6 6" />
          </button>
        </div>
      </div>
      <p aria-live="polite">
        {rule ? (
          <>
            {t('reasoning.fired', {
              rule: rule.rule_id,
              conditions: Object.entries(rule.matched)
                .map(([k, v]) => `${k} = ${v}`)
                .join(t('reasoning.and')),
            })}
            {step === trace.length && ` ${t('reasoning.end')}`}
          </>
        ) : trace.length > 0 ? (
          t('reasoning.start')
        ) : (
          t('reasoning.noRule')
        )}
      </p>
      <ul className="facts">
        <Facts values={facts} fresh={step === 0} />
        {trace.slice(0, step).map((item, index) => (
          <Facts
            key={item.rule_id}
            values={item.added}
            fresh={index === step - 1}
          />
        ))}
      </ul>
      <div className="dots" aria-hidden="true">
        {[...Array(trace.length + 1).keys()].map((index) => (
          <span key={index} className={index <= step ? 'on' : undefined} />
        ))}
      </div>
    </section>
  );
}
