import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import { cn } from "@reactive-resume/utils/style";

function Collapsible(props: CollapsiblePrimitive.Root.Props) {
	return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />;
}

function CollapsibleTrigger({
	variant,
	className,
	...props
}: CollapsiblePrimitive.Trigger.Props & { variant?: "heading" }) {
	return (
		<CollapsiblePrimitive.Trigger
			data-slot="collapsible-trigger"
			className={cn(variant === "heading" && "disclosure-trigger touch-target relative", className)}
			{...props}
		/>
	);
}

/**
 * Grows from nothing to its content's height (200ms) and folds away faster (140ms), like `AccordionContent`.
 * Clip animated panels without making them scroll containers. Resting panels leave room for focus outlines.
 * Keep padding on the children; the panel itself animates from 0.
 */
function CollapsibleContent({ className, ...props }: CollapsiblePrimitive.Panel.Props) {
	return (
		<CollapsiblePrimitive.Panel
			data-slot="collapsible-content"
			className={cn("collapsible-panel", className)}
			{...props}
		/>
	);
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger };
