import type { Material } from '@jewellery-catalogue/types';
import { useEffect, useRef } from 'react';

import { EVENTS, track } from '@/utils/analytics';
import { namesOf } from '@/utils/analytics/describe';

/** Reports the low materials the Stock page shows, once per distinct list, not per render. */
export const useReportLowMaterials = (lowMaterials: Material[] | undefined) => {
    const lastReported = useRef<string | null>(null);

    useEffect(() => {
        if (!lowMaterials) return;
        const names = namesOf(lowMaterials);

        if (lastReported.current === names) return;
        lastReported.current = names;
        track(EVENTS.lowStockMaterialsShown, { count: lowMaterials.length, names });
    }, [lowMaterials]);
};
