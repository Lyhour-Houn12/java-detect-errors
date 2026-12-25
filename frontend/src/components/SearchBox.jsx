import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from './Icon.jsx';

export default function SearchBox({ label, value, onChange }) {
  const { t } = useTranslation();
  const input = useRef(null);
  return (
    <div className="search">
      <Icon name="search" />
      <input
        ref={input}
        type="text"
        role="searchbox"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && onChange('')}
      />
      {value && (
        <button
          type="button"
          className="quiet icon-only"
          aria-label={t('clear')}
          onClick={() => {
            onChange('');
            input.current.focus();
          }}>
          <Icon name="close" />
        </button>
      )}
    </div>
  );
}
