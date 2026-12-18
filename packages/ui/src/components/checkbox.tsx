import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Icon } from "@reactive-resume/ui/components/icon";
import { cn } from "@reactive-resume/utils/style";

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
	return (
		<CheckboxPrimitive.Root
			data-slot="checkbox"
			className={cn(
				"peer touch-target relative flex size-[18px] shrink-0 items-center justify-center rounded-[var(--lab-check-corner,var(--control-checkbox-corner))] border-[length:var(--lab-check-border,var(--control-border-default))] border-line-2 bg-raised aria-invalid:border-danger data-indeterminate:border-accent data-indeterminate:bg-accent data-indeterminate:text-on-accent data-checked:border-accent data-checked:bg-accent data-checked:text-on-accent data-disabled:cursor-not-allowed data-disabled:opacity-50",
				className,
			)}
			{...props}
		>
			<CheckboxPrimitive.Indicator
				data-slot="checkbox-indicator"
				className="flex items-center justify-center text-current"
			>
				<Icon name={props.indeterminate ? "minus" : "check"} size={16} className="text-current!" />
			</CheckboxPrimitive.Indicator>
		</CheckboxPrimitive.Root>
	);
}

export { Checkbox };
