import { useAuth } from '@imapps/web-utils';
import { type Design, isTimeRequiredMissing } from '@jewellery-catalogue/types';
import { Heart, MoreHorizontal, PackageOpen, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import makeDeleteDesignRequest from '../../api/endpoints/deleteDesign';
import makeUpdateDesignRequest from '../../api/endpoints/updateDesign';
import { VIEW_DESIGN_PAGE } from '../../constants/routes';
import { useMenuAction } from '../../hooks/useMenuAction';
import { describeDuration } from '../../lib/duration';
import { getEtsyStatus } from '../../lib/etsyStatus';
import { cn, pluralise } from '../../lib/utils';
import { EVENTS, track } from '../../utils/analytics';
import { designRef, errorMessageOf } from '../../utils/analytics/describe';
import { DeleteConfirmDialog } from '../DeleteConfirmDialog';
import { Image } from '../Image';
import InventoryDialog from '../InventoryDialog';
import { EtsyStatusTag, StatusTag } from '../StatusTag';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { CARD_ACTIONS_CLASS, CARD_ICON_BUTTON_CLASS, CARD_ICON_CLASS } from './cardActions';

export interface DesignCardProps {
    design: Design;
    onDesignUpdated?: () => void;
    canMake?: string | null;
}

export const DesignCard: React.FC<DesignCardProps> = ({ design, onDesignUpdated, canMake }) => {
    const { name, timeRequired, id, imageIds, totalQuantity, favourite, catalogueOnly } = design;
    const timeMissing = isTimeRequiredMissing(timeRequired);
    const etsyImageUrl = design.etsy?.imageUrls?.[0];
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const { accessToken, login, logout } = useAuth();
    const menuAction = useMenuAction();

    const handleFavoriteClick = async () => {
        const nextFavourite = !favourite;
        await makeUpdateDesignRequest(id, { favourite: nextFavourite }, () => accessToken, login, logout);
        track(nextFavourite ? EVENTS.favouriteAdded : EVENTS.favouriteRemoved, designRef(design));
        onDesignUpdated?.();
    };

    const handleDeleteConfirm = async () => {
        try {
            await makeDeleteDesignRequest(id, () => accessToken, login, logout);
        } catch (e) {
            track(EVENTS.designDeleteFailed, { ...designRef(design), errorMessage: errorMessageOf(e) });
            throw e;
        }

        track(EVENTS.designDeleted, { ...designRef(design), designType: design.designType, totalQuantity });

        if (onDesignUpdated) {
            onDesignUpdated();
        }
    };

    const handleSuccess = () => {
        setEditDialogOpen(false);

        if (onDesignUpdated) {
            onDesignUpdated();
        }
    };

    const nameId = `design-name-${id}`;
    const status = getEtsyStatus(design);
    const outOfStock = totalQuantity === 0;

    return (
        <>
            <article
                aria-labelledby={nameId}
                className="relative flex w-full cursor-pointer flex-col overflow-hidden rounded-lg border bg-card text-card-foreground transition-colors hover:border-primary"
            >
                <div className={CARD_ACTIONS_CLASS}>
                    <Button
                        variant="outline"
                        size="icon"
                        className={CARD_ICON_BUTTON_CLASS}
                        onClick={handleFavoriteClick}
                        aria-label={favourite ? 'Remove from favourites' : 'Add to favourites'}
                        aria-pressed={!!favourite}
                    >
                        <Heart className={cn(CARD_ICON_CLASS, favourite && 'fill-foreground text-foreground')} />
                    </Button>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="icon"
                                className={CARD_ICON_BUTTON_CLASS}
                                aria-label={`More actions for ${name}`}
                            >
                                <MoreHorizontal className={CARD_ICON_CLASS} />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onCloseAutoFocus={menuAction.onCloseAutoFocus}>
                            <DropdownMenuItem onSelect={() => menuAction.run(() => setEditDialogOpen(true))}>
                                <PackageOpen /> Manage inventory
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() => menuAction.run(() => setDeleteDialogOpen(true))}
                            >
                                <Trash2 /> Delete
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <div className="relative aspect-square w-full overflow-hidden" data-testid="design-card-main-image">
                    {imageIds?.[0] ? (
                        <Image imageId={imageIds[0]} size="thumb" />
                    ) : etsyImageUrl ? (
                        <img src={etsyImageUrl} alt={name} className="h-full w-full object-contain" />
                    ) : (
                        <Image imageId="" />
                    )}
                    {etsyImageUrl && (
                        <div
                            className="absolute bottom-2 left-2 h-10 w-10 overflow-hidden rounded-md border-2 border-background bg-muted"
                            title="Linked Etsy listing image"
                        >
                            <img src={etsyImageUrl} alt="Linked Etsy listing" className="h-full w-full object-cover" />
                        </div>
                    )}
                </div>
                <div className="flex min-w-0 flex-col gap-1 p-3">
                    <h2 id={nameId} className="truncate text-base font-semibold" title={name}>
                        <Link
                            to={VIEW_DESIGN_PAGE.getRoute(id)}
                            state={{ from: 'designs' }}
                            className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-[3px] focus-visible:after:ring-inset focus-visible:after:ring-primary"
                        >
                            {name}
                        </Link>
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        <span className={outOfStock ? 'font-medium text-destructive' : undefined}>
                            {design.variants && design.variants.length > 0
                                ? `${pluralise(design.variants.length, 'variant')} · ${totalQuantity} in stock`
                                : `${totalQuantity} in stock`}
                        </span>{' '}
                        {!timeMissing && <>· {describeDuration(timeRequired)}</>}
                    </p>
                    {timeMissing && (
                        <p className="text-sm text-warning" data-testid="missing-time">
                            Time to make is missing.{' '}
                            <Link
                                to={VIEW_DESIGN_PAGE.getRoute(id)}
                                state={{ from: 'designs', edit: true }}
                                className="relative z-10 underline underline-offset-2"
                            >
                                Add time to make
                            </Link>
                        </p>
                    )}
                    {canMake && (
                        <p className="text-sm text-muted-foreground" data-testid="can-make">
                            {canMake}
                        </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <EtsyStatusTag status={status} />
                        {catalogueOnly && <StatusTag>Catalogue only</StatusTag>}
                    </div>
                </div>
            </article>

            <InventoryDialog
                design={design}
                open={editDialogOpen}
                onOpenChange={setEditDialogOpen}
                onSuccess={handleSuccess}
            />

            <DeleteConfirmDialog
                name={deleteDialogOpen ? name : null}
                description="The design is permanently removed from your catalogue. This can't be undone."
                onConfirm={handleDeleteConfirm}
                onCancel={() => setDeleteDialogOpen(false)}
            />
        </>
    );
};
