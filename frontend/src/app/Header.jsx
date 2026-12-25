import { useTranslation } from 'react-i18next';
import i18n, { LANGUAGES } from '@/shared/i18n';
import Dropdown from '@/shared/ui/Dropdown.jsx';
import Icon from '@/shared/ui/Icon.jsx';
import { PAGES } from './usePage.js';

/** The menu and the language choice. */
export default function Header({ page }) {
  const { t } = useTranslation();
  return (
    <header>
      <strong className="brand">P-E-DES</strong>
      <nav aria-label={t('menu')}>
        {Object.entries(PAGES).map(([address, { name, icon }]) => (
          <a key={address} href={address} aria-current={address === page ? 'page' : undefined}>
            <Icon name={icon} />
            {t(`nav.${name}`)}
          </a>
        ))}
      </nav>
      <Dropdown
        label={t('language')}
        icon="globe"
        align="right"
        value={i18n.language}
        options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))}
        onChange={(language) => i18n.changeLanguage(language)}
      />
    </header>
  );
}
