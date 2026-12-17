type DateInput = Date | string | number;

const LOCALE = 'en-GB';

const dateFormat = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
});
const monthYearFormat = new Intl.DateTimeFormat(LOCALE, { month: 'short', year: 'numeric' });

/** UK date, e.g. `16 Dec 2026`. */
export const formatDate = (value: DateInput) => dateFormat.format(new Date(value));

/** UK date and time, e.g. `16 Dec 2026, 14:05`. */
export const formatDateTime = (value: DateInput) => dateTimeFormat.format(new Date(value));

/** UK month and year, e.g. `Dec 2026`. */
export const formatMonthYear = (value: DateInput) => monthYearFormat.format(new Date(value));
