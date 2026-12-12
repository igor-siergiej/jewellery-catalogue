/**
 * The placeholder every image shows in the heatmap preview. Kept apart from `fixtures.ts` because
 * `getImageSrc` needs it on every page, while the fixtures load only inside the preview frame.
 */
/** A neutral square with a gem outline. */
export const PREVIEW_IMAGE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">' +
    '<rect width="400" height="400" fill="#e7e5e4"/>' +
    '<path d="M140 150 L170 110 H230 L260 150 L200 290 Z M140 150 H260 M170 110 L200 150 L230 110" ' +
    'fill="none" stroke="#a8a29e" stroke-width="10" stroke-linejoin="round"/>' +
    '</svg>';

export const PREVIEW_IMAGE_DATA_URL = `data:image/svg+xml,${encodeURIComponent(PREVIEW_IMAGE_SVG)}`;
