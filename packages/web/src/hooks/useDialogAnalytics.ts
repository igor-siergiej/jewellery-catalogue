import { useEffect, useRef } from 'react';

import { EVENTS, track } from '../utils/analytics';
import { closeHow, type DialogHow } from '../utils/analytics/dialogClose';

/**
 * Reports a dialog opening and closing, with how it was left (confirm or cancel button, Escape, a
 * press outside) and how long it was open. Closing by the app itself, such as navigating away, is `close`.
 */
export const useDialogAnalytics = (open: boolean, dialog: string): void => {
    const how = useRef<DialogHow>('close');

    useEffect(() => {
        if (!open) return;
        const openedAt = performance.now();
        how.current = 'close';
        track(EVENTS.dialogOpened, { dialog });

        const record = (event: Event) => {
            const next = closeHow(event.type, event.target, (event as KeyboardEvent).key);

            if (next) how.current = next;
        };

        const types = ['keydown', 'pointerdown', 'click'];

        for (const type of types) document.addEventListener(type, record, true);

        return () => {
            for (const type of types) document.removeEventListener(type, record, true);
            track(EVENTS.dialogClosed, { dialog, how: how.current, openMs: Math.round(performance.now() - openedAt) });
        };
    }, [open, dialog]);
};
