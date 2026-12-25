import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/ui/Icon.jsx';
import './problems.css';

const Facts = ({ values, fresh }) =>
  Object.entries(values).map(([key, value]) => (
    <li key={key} className={fresh ? 'fresh' : undefined}>
      {key} = {String(value)}
    </li>
  ));

/** Steps through one inference: the facts first, then each rule that fired. Closed until asked for. */
export default function Reasoning({ facts, trace, startsOpen = false }) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(startsOpen);
  const [step, setStep] = useState(0);
  const rule = trace[step - 1];
  return (
    <section className="reasoning">
      <button className="quiet reveal" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
        {t('reasoning.title')}
        <Icon name="down" />
      </button>
      {isOpen && (
        <>
          <p aria-live="polite">
            {rule
              ? t('reasoning.fired', {
                  rule: rule.rule_id,
                  conditions: Object.entries(rule.matched)
                    .map(([k, v]) => `${k} = ${v}`)
                    .join(t('reasoning.and')),
                })
              : t(trace.length > 0 ? 'reasoning.start' : 'reasoning.noRule')}
            {rule && step === trace.length && ` ${t('reasoning.end')}`}
          </p>
          <ul className="facts">
            <Facts values={facts} fresh={step === 0} />
            {trace.slice(0, step).map((item, index) => (
              <Facts key={item.rule_id} values={item.added} fresh={index === step - 1} />
            ))}
          </ul>
          <div className="steps">
            <button
              className="icon-only"
              aria-label={t('reasoning.previous')}
              disabled={step === 0}
              onClick={() => setStep(step - 1)}>
              <Icon name="left" />
            </button>
            <div className="dots" aria-hidden="true">
              {[...Array(trace.length + 1).keys()].map((index) => (
                <span key={index} className={index <= step ? 'on' : undefined} />
              ))}
            </div>
            <button
              className="icon-only next"
              aria-label={t('reasoning.next')}
              disabled={step === trace.length}
              onClick={() => setStep(step + 1)}>
              <Icon name="right" />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
