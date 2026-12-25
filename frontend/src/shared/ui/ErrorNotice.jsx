import { useTranslation } from 'react-i18next';

/** The text for an error code. `isPage` is for an error shown instead of a whole page. */
export default function ErrorNotice({ code, isPage = false }) {
  const { t } = useTranslation();
  return (
    <p className={isPage ? 'notice error page' : 'notice error'} role="alert">
      {t(`errors.${code}`)}
    </p>
  );
}
