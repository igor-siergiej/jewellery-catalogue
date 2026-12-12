import { isHeatmapPreview } from '../../heatmapPreview/isHeatmapPreview';
import { PREVIEW_IMAGE_DATA_URL } from '../../heatmapPreview/previewImage';

const IMAGE_PATH = /(\/api\/image\/[A-Za-z0-9]+)(?![A-Za-z0-9?])/g;

export type ImageSize = 'thumb' | 'display';

// thumb is ~400px and display ~1600px WebP; omit size for the original upload.
export const getImageSrc = (imageId: string, accessToken?: string | null, size?: ImageSize): string => {
    // An <img> bypasses the preview's fetch shim, so the heatmap frame gets the placeholder inline.
    if (isHeatmapPreview()) return PREVIEW_IMAGE_DATA_URL;

    const params = new URLSearchParams();
    if (size) params.set('size', size);
    if (accessToken) params.set('token', accessToken);
    const query = params.toString();

    return query ? `/api/image/${imageId}?${query}` : `/api/image/${imageId}`;
};

export const addTokenToImageUrls = (html: string, accessToken?: string | null): string =>
    accessToken ? html.replace(IMAGE_PATH, `$1?token=${encodeURIComponent(accessToken)}`) : html;
