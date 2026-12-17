import { AlertCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useEtsyConnection } from '@/hooks/useEtsyConnection';

/** Shown wherever Etsy data can't load because Etsy refused to refresh the connection. Same flow as Settings. */
export const EtsyReconnectPrompt = () => {
    const { connect, isConnecting } = useEtsyConnection();

    const handleReconnect = async () => {
        const { url } = await connect();
        window.location.href = url;
    };

    return (
        <div role="alert" className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center">
            <p className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
                Etsy connection has expired: reconnect required
            </p>
            <Button variant="outline" size="sm" disabled={isConnecting} onClick={handleReconnect}>
                {isConnecting ? 'Redirecting…' : 'Reconnect Etsy'}
            </Button>
        </div>
    );
};
