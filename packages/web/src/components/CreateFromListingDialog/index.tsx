import { proposeShortName } from '@jewellery-catalogue/types';
import { useState } from 'react';

import type { EtsyListingWithLinkStatus } from '@/api/endpoints/etsyListings';
import { ResponsiveDialog } from '@/components/ResponsiveDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface CreateFromListingDialogProps {
    listing: Pick<EtsyListingWithLinkStatus, 'listingId' | 'title'>;
    creating: boolean;
    onOpenChange: (open: boolean) => void;
    onCreate: (listingId: number, name: string) => Promise<void>;
}

/** Asks for the new design's short name, proposed from the listing's Etsy title, before creating it. */
export const CreateFromListingDialog: React.FC<CreateFromListingDialogProps> = ({
    listing,
    creating,
    onOpenChange,
    onCreate,
}) => {
    const [name, setName] = useState(() => proposeShortName(listing.title));
    const [failed, setFailed] = useState(false);
    const trimmed = name.trim();

    const submit = async () => {
        setFailed(false);

        try {
            await onCreate(listing.listingId, trimmed);
        } catch {
            setFailed(true);
        }
    };

    return (
        <ResponsiveDialog
            open
            onOpenChange={onOpenChange}
            title="Create design from listing"
            description="Give the design a short name for lists and stock. The Etsy title stays on the listing."
            footer={
                <>
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button type="button" disabled={creating || trimmed.length === 0} onClick={submit}>
                        Create design
                    </Button>
                </>
            }
        >
            <form
                className="space-y-3"
                onSubmit={(e) => {
                    e.preventDefault();

                    if (!creating && trimmed.length > 0) void submit();
                }}
            >
                <div className="space-y-1.5">
                    <Label htmlFor="listing-design-name">Design name</Label>
                    <Input
                        id="listing-design-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="h-11 md:h-9"
                    />
                </div>
                <p className="text-sm text-muted-foreground">
                    Etsy title: <span className="text-foreground">{listing.title}</span>
                </p>
                {failed && (
                    <p role="alert" className="text-sm text-destructive">
                        The design could not be created. Try again.
                    </p>
                )}
            </form>
        </ResponsiveDialog>
    );
};
