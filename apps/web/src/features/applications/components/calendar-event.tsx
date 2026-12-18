import type { ScheduledInterview } from "../interviews";
import type { IconName } from "@reactive-resume/ui/components/icon";
import { useLingui } from "@lingui/react";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@reactive-resume/ui/components/tooltip";
import { cn } from "@reactive-resume/utils/style";
import { formatDuration, interviewTypeLabel } from "../interviews";
import { ApplicationText } from "./application-text";
import { getInterfaceDateLocale } from "@/libs/locale";
export const calendarKindIcon = {
	screening: "phone",
	technical: "code",
	behavioral: "chat-text",
	onsite: "buildings",
	other: "dots-three",
} satisfies Record<ScheduledInterview["interview"]["kind"], IconName>;
export type CalendarEventProps = {
	item: Pick<ScheduledInterview, "start" | "end"> & {
		application: Pick<ScheduledInterview["application"], "company" | "role">;
		interview: Pick<ScheduledInterview["interview"], "id" | "kind" | "durationMinutes" | "location">;
	};
	timeZone: string;
	presentation: "chip" | "agenda" | "detail";
	tabIndex?: number;
	onOpen: () => void;
};
export function CalendarEvent({ item, timeZone, presentation, tabIndex, onOpen }: CalendarEventProps) {
	const { i18n } = useLingui();
	const locale = getInterfaceDateLocale(i18n.locale);
	const time = new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
	const dateFormat = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "full" });
	const date = dateFormat.format(item.start);
	const endDate = dateFormat.format(item.end);
	const range = `${time.format(item.start)} – ${date !== endDate ? `${endDate} · ` : ""}${time.format(item.end)}`;
	const kind = interviewTypeLabel(item.interview.kind);
	const label = `${item.application.company} · ${item.application.role} · ${date} · ${range} · ${kind}`;
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						size={presentation === "chip" ? "calendar-chip" : "row"}
						variant="ghost"
						tabIndex={tabIndex}
						aria-label={label}
						data-calendar-kind={item.interview.kind}
						data-calendar-event={presentation}
						data-upcoming-interview={presentation === "agenda" ? item.interview.id : undefined}
						className="calendar-event w-full min-w-0 justify-start"
						onClick={(event) => {
							event.stopPropagation();
							onOpen();
						}}
					/>
				}
			>
				{presentation !== "chip" && (
					<span className="flex shrink-0 items-center gap-1">
						<bdi dir="ltr" className="calendar-event-time type-metadata tabular-nums">
							{time.format(item.start)}
						</bdi>
						<Icon name={calendarKindIcon[item.interview.kind]} />
					</span>
				)}
				<span className="calendar-event-identity">
					<ApplicationText
						as="bdi"
						className={cn(
							presentation === "agenda" ? "type-body max-sm:wrap-anywhere max-sm:whitespace-normal" : "font-semibold",
							presentation === "chip" && "line-clamp-2 wrap-anywhere whitespace-normal",
						)}
					>
						{item.application.role}
					</ApplicationText>
					{presentation !== "chip" && (
						<ApplicationText
							as="bdi"
							className={
								presentation === "agenda" ? "type-metadata max-sm:wrap-anywhere max-sm:whitespace-normal" : undefined
							}
						>
							{item.application.company}
						</ApplicationText>
					)}
				</span>
			</TooltipTrigger>
			<TooltipContent className="grid gap-1 wrap-anywhere">
				<ApplicationText as="bdi">{item.application.company}</ApplicationText>
				<ApplicationText as="bdi">{item.application.role}</ApplicationText>
				<span>{date}</span>
				<bdi dir="ltr">
					{range} · {timeZone}
				</bdi>
				<span>
					{kind} · {formatDuration(item.interview.durationMinutes, i18n.locale)}
				</span>
				{item.interview.location && <ApplicationText as="bdi">{item.interview.location}</ApplicationText>}
			</TooltipContent>
		</Tooltip>
	);
}
