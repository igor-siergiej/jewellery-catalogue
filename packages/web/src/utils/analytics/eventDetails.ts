import { shouldReact } from './clickDetector';
import { cssPath } from './selector';

const MAX_FRAMES = 5;
const MAX_TEXT = 200;
export const SCROLL_MILESTONES = [25, 50, 75, 100];

/** The first `count` frames of an error stack (the message line is not a frame). */
export const topFrames = (stack: string | undefined, count = MAX_FRAMES): string =>
    (stack ?? '')
        .split('\n')
        .filter((line) => /^\s+at |@.*:\d+/.test(line))
        .slice(0, count)
        .map((line) => line.trim())
        .join('\n');

/** Message, name and top stack frames of anything thrown, rejected or passed to `console.error`. */
export const describeError = (reason: unknown): Record<string, string> => {
    if (reason instanceof Error) {
        return { message: reason.message, name: reason.name, stack: topFrames(reason.stack) };
    }

    if (typeof reason === 'string') return { message: reason, name: 'string' };

    try {
        return { message: JSON.stringify(reason) ?? String(reason), name: typeof reason };
    } catch {
        return { message: String(reason), name: typeof reason };
    }
};

/** The scroll milestones (25/50/75/100) newly passed at `percent` of the page; a fast scroll can pass several. */
export const crossedMilestones = (percent: number, reached: ReadonlySet<number>): number[] =>
    SCROLL_MILESTONES.filter((milestone) => percent >= milestone && !reached.has(milestone));

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

/**
 * `Ctrl+K`, `Meta+Shift+P`, ... for a keystroke that is a shortcut; null for plain typing, a lone
 * modifier press, Shift+letter capitals and AltGr/Ctrl+Alt characters (which are typing).
 */
export const shortcutCombo = (
    event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>
): string | null => {
    const { key, ctrlKey, metaKey, altKey, shiftKey } = event;

    if (MODIFIER_KEYS.has(key) || !(ctrlKey || metaKey || altKey) || (ctrlKey && altKey)) return null;
    const parts = [ctrlKey && 'Ctrl', metaKey && 'Meta', altKey && 'Alt', shiftKey && 'Shift'].filter(Boolean);

    return [...parts, key.length === 1 ? key.toUpperCase() : key].join('+');
};

const collapse = (text: string | null | undefined): string =>
    (text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

/** What identifies an element in a click-like event: tag, role, label, visible text, ids, href and a CSS path. */
export const describeElement = (target: Element): Record<string, string> => {
    // Clicks land on an icon or span inside the button; describe the button.
    const el = shouldReact(target) ?? target;

    const isFormControl =
        el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;

    const attr = (name: string): string => el.getAttribute(name) ?? '';

    return {
        tag: el.tagName.toLowerCase(),
        role: attr('role'),
        'aria-label': attr('aria-label'),
        // A form control's text is its value, which can be a password.
        text: isFormControl ? '' : collapse((el as HTMLElement).innerText ?? el.textContent),
        id: el.id,
        name: attr('name'),
        'data-testid': attr('data-testid'),
        href: el instanceof HTMLAnchorElement ? el.href : '',
        selector: cssPath(el),
    };
};
