import { Button } from '@/components/ui/button';

interface SuggestedPriceProps {
    suggested: number;
    onUse: (price: number) => void;
}

const SuggestedPrice: React.FC<SuggestedPriceProps> = ({ suggested, onUse }) => (
    <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">
            Suggested <span className="tabular-nums text-foreground">£{suggested.toFixed(2)}</span>
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => onUse(suggested)}>
            Use £{suggested.toFixed(2)}
        </Button>
    </div>
);

export default SuggestedPrice;
