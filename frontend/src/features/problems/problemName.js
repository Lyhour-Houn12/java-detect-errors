import i18n, { localText } from '@/shared/i18n';

/** The name of the mistake, or a general one when no rule matched. */
export const problemName = ({ diagnosis }) =>
  diagnosis ? localText(diagnosis, 'name') : i18n.t('noRule');
