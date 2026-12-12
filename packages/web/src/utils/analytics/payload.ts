/** Umami event data: flat, with string, number and boolean values only. */
export type EventPayload = Record<string, string | number | boolean>;

/** Umami rejects event-data strings over 500 characters and events over 50 properties. */
export const MAX_STRING_LENGTH = 500;
export const MAX_PROPERTIES = 50;
const MAX_DEPTH = 5;

/** Cuts a string to `max` characters, ending it with an ellipsis when something was cut. */
export const truncate = (text: string, max = MAX_STRING_LENGTH): string =>
    text.length > max ? `${text.slice(0, max - 1)}…` : text;

const flattenInto = (out: EventPayload, value: unknown, key: string, depth: number): void => {
    if (typeof value === 'string') {
        out[key] = truncate(value);
    } else if (typeof value === 'number') {
        if (Number.isFinite(value)) out[key] = value;
    } else if (typeof value === 'boolean') {
        out[key] = value;
    } else if (value instanceof Date) {
        if (!Number.isNaN(value.getTime())) out[key] = value.toISOString();
    } else if (value && typeof value === 'object' && depth < MAX_DEPTH) {
        for (const [child, childValue] of Object.entries(value)) {
            flattenInto(out, childValue, key ? `${key}.${child}` : child, depth + 1);
        }
    }
    // null, undefined, functions and symbols carry nothing worth sending.
};

/**
 * Turns arbitrary event data into what Umami accepts: nested objects and arrays become dotted keys
 * (`connection.rtt`, `items.0`), strings are truncated to 500 characters, and anything that is not a
 * string, finite number or boolean is dropped. Stops at 50 properties.
 */
export const toEventPayload = (data: Record<string, unknown> | undefined): EventPayload => {
    const flat: EventPayload = {};

    if (data) flattenInto(flat, data, '', 0);

    return Object.fromEntries(Object.entries(flat).slice(0, MAX_PROPERTIES));
};
