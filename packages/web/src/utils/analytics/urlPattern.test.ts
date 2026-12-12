import { describe, expect, it } from 'vite-plus/test';

import { normalisePath, routePattern } from './urlPattern';

describe('normalisePath', () => {
    it.each([
        ['/api/designs/68c6f0f5b97c946129015170', '/api/designs/:id'],
        ['/api/designs/68c6f0f5b97c946129015170/etsy-push', '/api/designs/:id/etsy-push'],
        ['/api/etsy/listings/1234567890?includes=images', '/api/etsy/listings/:id'],
        ['/api/image/123e4567-e89b-12d3-a456-426614174000', '/api/image/:id'],
        ['/api/designs/recalculate-prices', '/api/designs/recalculate-prices'],
        ['/api/materials', '/api/materials'],
    ])('%s becomes %s', (path, expected) => {
        expect(normalisePath(path)).toBe(expected);
    });
});

describe('routePattern', () => {
    it.each([
        ['/designs/68c6f0f5b97c946129015170', '/designs/:id'],
        ['/designs', '/designs'],
        ['/addDesign', '/addDesign'],
        ['/', '/'],
        ['/nowhere/68c6f0f5b97c946129015170', '/nowhere/:id'],
    ])('%s is the %s route', (pathname, expected) => {
        expect(routePattern(pathname)).toBe(expected);
    });
});
