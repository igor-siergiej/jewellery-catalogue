import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { loadTracker, track } from './index';

vi.mock('../../heatmapPreview/isHeatmapPreview', () => ({ isHeatmapPreview: () => true }));

vi.mock('../loadConfig', () => ({
    getConfig: () => ({ analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' } }),
}));

describe('analytics in the heatmap preview frame', () => {
    beforeEach(() => {
        delete window.umami;
        document.head.innerHTML = '';
    });

    it('loads no tracker script and records nothing', () => {
        loadTracker();
        track('favourite_added', { designId: 'd1', designName: 'Sample pendant 1' });

        expect(document.head.querySelector('script')).toBeNull();
    });
});
