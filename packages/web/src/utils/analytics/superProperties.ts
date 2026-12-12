import { getActor } from './actor';
import { routePattern } from './urlPattern';

interface NetworkInformation {
    effectiveType?: string;
    downlink?: number;
    rtt?: number;
    saveData?: boolean;
}

const connection = (): Record<string, unknown> => {
    const info = (navigator as Navigator & { connection?: NetworkInformation }).connection;

    return info
        ? {
              effectiveType: info.effectiveType,
              downlink: info.downlink,
              rtt: info.rtt,
              saveData: info.saveData,
          }
        : {};
};

const isStandalone = (): boolean =>
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** What is true of the page and device at this moment; merged into every event. */
export const buildSuperProperties = (): Record<string, unknown> => ({
    actor: getActor(),
    route: routePattern(window.location.pathname),
    pathname: window.location.pathname,
    search: window.location.search,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    screen: `${window.screen.width}x${window.screen.height}`,
    dpr: window.devicePixelRatio,
    colorScheme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    online: navigator.onLine,
    connection: connection(),
    appVersion: typeof __APP_VERSION__ === 'undefined' ? undefined : __APP_VERSION__,
    standalone: isStandalone(),
    visibility: document.visibilityState,
});
