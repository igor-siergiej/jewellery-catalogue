import { matchPath } from 'react-router-dom';

import {
    ADD_DESIGN_PAGE,
    ADD_MATERIAL_PAGE,
    BOARD_PAGE,
    DESIGNS_PAGE,
    HOME_PAGE,
    LISTINGS_PAGE,
    MATERIALS_PAGE,
    REGISTER_PAGE,
    SETTINGS_PAGE,
    SHOPPING_LIST_PAGE,
    START_PAGE,
    VIEW_DESIGN_PAGE,
} from '../../constants/routes';

const ID_SEGMENT = /^(?:\d+|[0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/**
 * Replaces the id-like segments of a URL path (Mongo object ids, UUIDs, plain numbers) with `:id`, so
 * `/api/designs/68c6f0f5b97c946129015170/etsy-push` groups with every other design. The query string
 * and fragment are dropped.
 */
export const normalisePath = (path: string): string => {
    const pathname = path.split(/[?#]/, 1)[0];

    return pathname
        .split('/')
        .map((segment) => (ID_SEGMENT.test(segment) ? ':id' : segment))
        .join('/');
};

const APP_ROUTES = [
    START_PAGE,
    REGISTER_PAGE,
    HOME_PAGE,
    DESIGNS_PAGE,
    VIEW_DESIGN_PAGE,
    ADD_DESIGN_PAGE,
    MATERIALS_PAGE,
    ADD_MATERIAL_PAGE,
    SETTINGS_PAGE,
    LISTINGS_PAGE,
    SHOPPING_LIST_PAGE,
    BOARD_PAGE,
].map((page) => page.route);

/** The app route pattern a pathname belongs to (`/designs/:id`); falls back to the id-normalised path. */
export const routePattern = (pathname: string): string =>
    APP_ROUTES.find((route) => matchPath({ path: route, end: true }, pathname)) ?? normalisePath(pathname);
