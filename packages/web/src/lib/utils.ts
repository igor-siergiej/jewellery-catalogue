export { cn } from '@imapps/web-utils';

export const pluralise = (count: number, singular: string, plural = `${singular}s`) =>
    `${count} ${count === 1 ? singular : plural}`;
