const MAX_DEPTH = 6;
const MAX_CLASSES = 2;
const PLAIN_TOKEN = /^[A-Za-z_][\w-]*$/;

const segmentFor = (el: Element): string => {
    const tag = el.tagName.toLowerCase();
    // Tailwind variants (`hover:bg-x`) and generated ids (`:r1:`) are not valid bare CSS tokens, so they are left out.
    const classes = [...el.classList].filter((name) => PLAIN_TOKEN.test(name)).slice(0, MAX_CLASSES);
    let segment = tag + classes.map((name) => `.${name}`).join('');
    const sameTag = el.parentElement ? [...el.parentElement.children].filter((c) => c.tagName === el.tagName) : [];

    if (sameTag.length > 1) segment += `:nth-of-type(${sameTag.indexOf(el) + 1})`;

    return segment;
};

/**
 * A readable CSS path from the nearest element with a plain id (or `body`) down to `el`, at most six
 * levels: `#root > main > div.grid > button.btn:nth-of-type(2)`.
 */
export const cssPath = (el: Element): string => {
    const parts: string[] = [];

    for (let node: Element | null = el; node && parts.length < MAX_DEPTH; node = node.parentElement) {
        if (node.id && PLAIN_TOKEN.test(node.id)) {
            parts.unshift(`#${node.id}`);
            break;
        }

        if (node === document.body) {
            parts.unshift('body');
            break;
        }

        parts.unshift(segmentFor(node));
    }

    return parts.join(' > ');
};
