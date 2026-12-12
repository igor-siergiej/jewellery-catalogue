import { useEffect, useRef } from 'react';

import { useSearch } from '@/context/SearchContext';
import { EVENTS, track } from '@/utils/analytics';

export type SearchScope = 'designs' | 'materials' | 'listings';

const DEBOUNCE_MS = 500;

/**
 * Fires `search_performed` once the user stops typing, with the search term, its scope and how
 * many results the query matched.
 */
export const useSearchAnalytics = (scope: SearchScope, results: number): void => {
    const { searchQuery } = useSearch();
    const firedQuery = useRef<string | null>(null);

    useEffect(() => {
        const query = searchQuery.trim();

        if (!query) {
            firedQuery.current = null;

            return;
        }

        if (firedQuery.current === query) return;

        const timer = setTimeout(() => {
            firedQuery.current = query;
            track(EVENTS.searchPerformed, { scope, results, searchQuery: query });
        }, DEBOUNCE_MS);

        return () => clearTimeout(timer);
    }, [searchQuery, scope, results]);
};
