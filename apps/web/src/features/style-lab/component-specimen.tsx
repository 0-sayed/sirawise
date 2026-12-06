import type { LabSetting } from "./choices";
import { Trans, useLingui } from "@lingui/react/macro";
import { Avatar, AvatarFallback } from "@reactive-resume/ui/components/avatar";
import { Badge, CountBadge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { ProgressRing } from "@reactive-resume/ui/components/progress-ring";
import { ScrollArea } from "@reactive-resume/ui/components/scroll-area";
import { Slider } from "@reactive-resume/ui/components/slider";
import { Spinner } from "@reactive-resume/ui/components/spinner";
import { Switch } from "@reactive-resume/ui/components/switch";

export const componentSpecimens = new Set<LabSetting>([
	"iconSize",
	"popupSurface",
	"popupSpacing",
	"toastStyle",
	"tooltipStyle",
	"dialogDim",
	"disabledLook",
	"badgeSize",
	"badgeShape",
	"progressSize",
	"progressStroke",
	"photoSize",
	"photoFrame",
	"calendarColors",
	"chartLabels",
	"scrollbars",
	"emptyStates",
	"statusColors",
]);

export function ComponentSpecimen({ name }: { name: LabSetting }) {
	const { t } = useLingui();
	const ready = t({ message: "Ready", context: "styleLab.preview" });
	const open = t({ message: "Open", context: "styleLab.specimen" });
	switch (name) {
		case "popupSurface":
		case "popupSpacing":
			return (
				<div data-lab-example="popup" data-slot="popover-content">
					<Icon name="file-text" />
					{open}
				</div>
			);
		case "toastStyle":
			return (
				<span data-lab-example="toast" data-slot="toast" data-status="success">
					<Icon name="check-circle" size={16} />
					{ready}
				</span>
			);
		case "tooltipStyle":
			return (
				<span data-lab-example="tooltip" data-slot="tooltip-content">
					{open}
				</span>
			);
		case "dialogDim":
			return (
				<span data-lab-example="dim">
					<span data-slot="dialog-overlay" />
					<span>{open}</span>
				</span>
			);
		case "disabledLook":
			return (
				<Button size="chip" disabled>
					{open}
				</Button>
			);
		case "badgeSize":
		case "badgeShape":
			return (
				<CountBadge>
					<bdi dir="ltr">99+</bdi>
				</CountBadge>
			);
		case "progressSize":
		case "progressStroke":
			return <ProgressRing value={65} label={ready} compact />;
		case "photoSize":
		case "photoFrame":
			return (
				<Avatar size="account">
					<AvatarFallback>
						<Icon name="user" />
					</AvatarFallback>
				</Avatar>
			);
		case "calendarColors":
			return (
				<span className="calendar-event" data-lab-example="event" data-calendar-kind="screening">
					<Icon name="calendar" size={16} />
					<Trans context="styleLab.audit">Interview</Trans>
				</span>
			);
		case "chartLabels":
			return (
				<span data-lab-example="chart" data-slot="insight-bar-label" className="type-body">
					<Trans context="styleLab.preview">Applications</Trans> <bdi dir="ltr">8</bdi>
				</span>
			);
		case "scrollbars":
			return (
				<ScrollArea data-lab-example="scroll">
					<i />
					<i />
					<i />
					<i />
				</ScrollArea>
			);
		case "emptyStates":
			return <EmptyState data-lab-example="empty" density="compact" icon="file-text" />;
		case "statusColors":
			return (
				<span data-lab-example="statuses">
					<Badge variant="info">
						<Icon name="info" />
						{ready}
					</Badge>
					<Badge variant="warn">
						<Icon name="warning" />
						<Trans context="styleLab.preview">Draft</Trans>
					</Badge>
				</span>
			);
		case "focusRing":
			return <Slider defaultValue={50} aria-label={open} />;
		case "corners":
		case "border":
		case "borderStrength":
			return <Checkbox aria-label={ready} />;
		case "motion":
			return <Spinner label={ready} />;
		case "appearance":
			return <Switch defaultChecked aria-label={ready} />;
		default:
			return <Icon name="file-text" />;
	}
}
