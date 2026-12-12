import './index.css';
import './lib/zodConfig';
import { AuthConfigProvider, AuthProvider, ProtectedRoute, UserProvider } from '@imapps/web-utils';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import { GlobalAlert } from './components/Alert';
import AnalyticsIdentity from './components/AnalyticsIdentity';
import AppInitializer from './components/AppInitializer';
import ErrorBoundary from './components/ErrorBoundary';
import MainLayout from './components/MainLayout';
import UpdatePrompt from './components/UpdatePrompt';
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
} from './constants/routes';
import { AlertProvider } from './context/Alert';
import { DraftStatusProvider } from './context/DraftStatus';
import { PWAProvider } from './contexts/PWAContext';
import { isHeatmapPreview } from './heatmapPreview/isHeatmapPreview';
import AddDesign from './pages/AddDesign';
import AddMaterial from './pages/AddMaterial';
import Board from './pages/Board';
import Designs from './pages/Designs';
import Home from './pages/Home';
import Listings from './pages/Listings';
import Materials from './pages/Materials';
import Register from './pages/Register';
import Settings from './pages/Settings';
import ShoppingList from './pages/ShoppingList';
import Start from './pages/Start';
import ViewDesign from './pages/ViewDesign';
import { loadTracker } from './utils/analytics';
import { installAutoCapture } from './utils/analytics/autoCapture';
import { getAuthConfig } from './utils/authConfig';
import { loadConfig } from './utils/loadConfig';
import { installGlobalErrorLogging } from './utils/logger';

installGlobalErrorLogging();

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            refetchOnWindowFocus: false,
            retry: false,
        },
    },
});

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);

function App() {
    return (
        <Routes>
            <Route path={START_PAGE.route} element={<Start />} />
            <Route path={REGISTER_PAGE.route} element={<Register />} />

            <Route
                path={HOME_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <Home />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={DESIGNS_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <Designs />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={LISTINGS_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <Listings />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={SHOPPING_LIST_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <ShoppingList />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={VIEW_DESIGN_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <ViewDesign />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={ADD_DESIGN_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <AddDesign />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={MATERIALS_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <Materials />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={ADD_MATERIAL_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <AddMaterial />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={SETTINGS_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <Settings />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />

            <Route
                path={BOARD_PAGE.route}
                element={
                    <ProtectedRoute fallbackPath={START_PAGE.route}>
                        <MainLayout>
                            <Board />
                        </MainLayout>
                    </ProtectedRoute>
                }
            />
        </Routes>
    );
}

const initializeApp = async () => {
    try {
        // Umami's heatmap frame has no session: serve fixtures instead of the API before anything fetches.
        // Loaded on demand so the fixtures stay out of the bundle every other visitor downloads.
        if (isHeatmapPreview()) {
            const { installPreviewApi } = await import('./heatmapPreview/installPreviewApi');

            installPreviewApi();
        }

        await loadConfig();
        loadTracker();
        installAutoCapture();

        root.render(
            <QueryClientProvider client={queryClient}>
                <BrowserRouter>
                    <AuthConfigProvider config={getAuthConfig()}>
                        <UserProvider>
                            <AuthProvider>
                                <AppInitializer>
                                    <PWAProvider>
                                        <AlertProvider>
                                            <DraftStatusProvider>
                                                <AnalyticsIdentity />
                                                <GlobalAlert />
                                                <UpdatePrompt />
                                                <ErrorBoundary>
                                                    <App />
                                                </ErrorBoundary>
                                            </DraftStatusProvider>
                                        </AlertProvider>
                                    </PWAProvider>
                                </AppInitializer>
                            </AuthProvider>
                        </UserProvider>
                    </AuthConfigProvider>
                </BrowserRouter>
            </QueryClientProvider>
        );
    } catch (error) {
        root.render(
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    height: '100vh',
                    fontFamily: 'Arial, sans-serif',
                    backgroundColor: '#f5f5f5',
                }}
            >
                <div
                    style={{
                        textAlign: 'center',
                        padding: '2rem',
                        backgroundColor: 'white',
                        borderRadius: '8px',
                        boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
                        maxWidth: '500px',
                    }}
                >
                    <h1 style={{ color: '#e53e3e', marginBottom: '1rem' }}>Configuration error</h1>
                    <p style={{ color: '#4a5568', marginBottom: '1rem' }}>
                        The application failed to load its configuration.
                    </p>
                    <p style={{ color: '#718096', fontSize: '0.9rem' }}>
                        {error instanceof Error ? error.message : 'Unknown error occurred'}
                    </p>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        style={{
                            marginTop: '1rem',
                            padding: '0.5rem 1rem',
                            backgroundColor: '#3182ce',
                            color: 'white',
                            border: 'none',
                            borderRadius: '4px',
                            cursor: 'pointer',
                        }}
                    >
                        Retry
                    </button>
                </div>
            </div>
        );
    }
};

initializeApp();
