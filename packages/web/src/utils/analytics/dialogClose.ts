export type DialogHow = 'confirm' | 'cancel' | 'escape' | 'outside' | 'close';

const DIALOG = '[role="dialog"],[role="alertdialog"]';

// Popups opened from inside a dialog render in a portal, outside it.
const POPUP = '[role="listbox"],[role="menu"],[data-radix-popper-content-wrapper]';
const DISMISS_LABEL = /^(cancel|close|dismiss|back|no)\b/i;

/**
 * How an open dialog is being left, judged from the last interaction: Escape, a press on the page
 * behind it, or a click on one of its buttons (Cancel-like labels cancel, any other button
 * confirms). Null when the interaction says nothing about closing.
 */
export const closeHow = (type: string, target: EventTarget | null, key?: string): DialogHow | null => {
    if (type === 'keydown') return key === 'Escape' ? 'escape' : null;

    if (!(target instanceof Element) || target.closest(POPUP)) return null;

    if (!target.closest(DIALOG)) return 'outside';

    if (type !== 'click') return null;
    const button = target.closest('button');

    if (!button) return null;

    return DISMISS_LABEL.test((button.textContent ?? button.getAttribute('aria-label') ?? '').trim())
        ? 'cancel'
        : 'confirm';
};
