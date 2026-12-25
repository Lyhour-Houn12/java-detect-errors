import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@/shared/ui/Icon.jsx';

const INPUT_DELAY = 400; // ms. Most programs end sooner, and then no input line should flash up.

/** Types into the running program. */
export default function ProgramInput({ onType }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), INPUT_DELAY);
    return () => clearTimeout(timer);
  }, []);

  function submit(event) {
    event.preventDefault();
    onType(event.target.text.value);
    event.target.reset();
  }

  return (
    shown && (
      <form className="answer" onSubmit={submit}>
        <input
          name="text"
          aria-label={t('console.input')}
          placeholder={t('console.input')}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
        <button className="primary">
          <Icon name="send" />
          {t('console.send')}
        </button>
      </form>
    )
  );
}
