import { describe, expect, it } from 'vite-plus/test';

import { formatDate, formatDateTime, formatMonthYear } from './index';

describe('formatDate', () => {
    it('formats as day, short month, year regardless of input type', () => {
        const noon = new Date(2026, 11, 16, 12, 0);
        expect(formatDate(noon)).toBe('16 Dec 2026');
        expect(formatDate(noon.toISOString())).toBe('16 Dec 2026');
        expect(formatDate(noon.getTime())).toBe('16 Dec 2026');
    });

    it('does not zero-pad the day', () => {
        expect(formatDate(new Date(2026, 0, 5, 12))).toBe('5 Jan 2026');
    });

    it('formats the time in 24-hour UK style', () => {
        expect(formatDateTime(new Date(2026, 11, 16, 14, 5))).toBe('16 Dec 2026, 14:05');
    });

    it('formats month and year', () => {
        expect(formatMonthYear(new Date(2026, 11, 16, 12))).toBe('Dec 2026');
    });
});
