import { useAuth } from '@imapps/web-utils';
import { Download, Loader2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { EVENTS, track } from '@/utils/analytics';
import { errorMessageOf } from '@/utils/analytics/describe';

const EXPORTS = [
    { path: '/api/export/materials.csv', label: 'Materials (CSV)' },
    { path: '/api/export/designs.csv', label: 'Designs (CSV)' },
    { path: '/api/export/backup.json', label: 'Full backup (JSON)' },
] as const;

// The server names the file via Content-Disposition; fall back to the path's last segment.
const filenameFrom = (response: Response, path: string) =>
    response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? path.split('/').pop() ?? 'export';

export const DataExport = () => {
    const { accessToken } = useAuth();
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState(false);

    const download = async (path: string) => {
        setBusy(path);
        setError(false);
        const startedAt = Date.now();
        const exportName = EXPORTS.find((e) => e.path === path)?.label ?? path;

        try {
            const response = await fetch(path, { headers: { Authorization: `Bearer ${accessToken}` } });

            if (!response.ok) throw new Error(`Export failed ${response.status}`);
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const fileName = filenameFrom(response, path);
            link.href = url;
            link.download = fileName;
            link.click();
            URL.revokeObjectURL(url);
            track(EVENTS.dataExported, {
                export: exportName,
                fileName,
                sizeBytes: blob.size,
                durationMs: Date.now() - startedAt,
            });
        } catch (e) {
            track(EVENTS.dataExportFailed, {
                export: exportName,
                durationMs: Date.now() - startedAt,
                errorMessage: errorMessageOf(e),
            });
            setError(true);
        } finally {
            setBusy(null);
        }
    };

    return (
        <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
                Download your materials and designs as spreadsheets, or everything as a JSON backup. Etsy login details
                are never included.
            </p>
            <div className="flex flex-wrap gap-2">
                {EXPORTS.map(({ path, label }) => (
                    <Button
                        key={path}
                        type="button"
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() => download(path)}
                    >
                        {busy === path ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Download className="h-4 w-4" />
                        )}
                        {label}
                    </Button>
                ))}
            </div>
            {error && <p className="text-sm text-destructive">Couldn't download the export. Try again.</p>}
        </div>
    );
};
