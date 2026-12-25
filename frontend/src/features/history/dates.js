import i18n from '@/shared/i18n';

const DAY = { day: 'numeric', month: 'long', year: 'numeric' };
const dayFormats = {
  km: new Intl.DateTimeFormat('km-KH', DAY),
  en: new Intl.DateTimeFormat('en-GB', DAY),
};
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export const timeOf = (date) => timeFormat.format(date);

export function dayOf(date) {
  const day = new Date();
  if (date.toDateString() === day.toDateString()) return i18n.t('history.today');
  day.setDate(day.getDate() - 1);
  return date.toDateString() === day.toDateString()
    ? i18n.t('history.yesterday')
    : dayFormats[i18n.language].format(date);
}
