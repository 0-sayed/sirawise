import type { Application } from "../types";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import type { ApplicationStatus } from "@reactive-resume/schema/applications/data";
import {
	DndContext,
	DragOverlay,
	defaultDropAnimationSideEffects,
	PointerSensor,
	KeyboardSensor,
	closestCenter,
	pointerWithin,
	useDraggable,
	useDndContext,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useReducedMotion } from "motion/react";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@reactive-resume/ui/components/dialog";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { ScrollArea } from "@reactive-resume/ui/components/scroll-area";
import { cn } from "@reactive-resume/utils/style";
import { CLOSED_REASONS, getClosedReasonLabel, getStageColor, getStageLabel, PIPELINE } from "../stages";
import { useApplicationActions } from "../use-application-actions";
import { ApplicationCard } from "./application-card";
import { DRAG_SETTLE } from "@/libs/motion";

type BoardProps = {
	applications: Application[];
	showClosed: boolean;
	onOpen: (application: Application) => void;
};

// While the overlay settles, the real card waits hidden in its new slot and the overlay's tilt eases off.
const dropSideEffects = defaultDropAnimationSideEffects({
	styles: { active: { opacity: "0" } },
	className: { dragOverlay: "is-dropping" },
});

/**
 * A column per stage (Closed only when shown). Dropping a card on a column moves it, with the same toast as the
 * other ways to change stage; each card's menu has Move to… for the keyboard. Desktop and tablet only.
 */
export function ApplicationBoard({ applications, showClosed, onOpen }: BoardProps) {
	const { moveTo, close } = useApplicationActions();
	const reduceMotion = useReducedMotion();
	const [activeId, setActiveId] = useState<string | null>(null);
	const [closing, setClosing] = useState<Application | null>(null);
	// The list query publishes the optimistic move a task after the drop (TanStack Query notifies on a timeout), so
	// until it does the board shows the dropped card in its new column itself. Otherwise the card blinks back to its
	// old column for a frame, and the drop animation would fly there.
	const [pendingMove, setPendingMove] = useState<{ id: string; from: ApplicationStatus; to: ApplicationStatus } | null>(
		null,
	);

	// The query caught up, rolled back, or the card went away: the override has done its job.
	if (
		pendingMove &&
		applications.find((application) => application.id === pendingMove.id)?.status !== pendingMove.from
	) {
		setPendingMove(null);
	}
	const statusOf = (application: Application) =>
		pendingMove?.id === application.id ? pendingMove.to : application.status;

	// A small activation distance so a click still opens the detail sheet instead of starting a drag.
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
		useSensor(KeyboardSensor),
	);
	const stages: ApplicationStatus[] = showClosed ? [...PIPELINE, "closed"] : [...PIPELINE];

	const byStage = new Map<ApplicationStatus, Application[]>(stages.map((stage) => [stage, []]));
	for (const application of applications) byStage.get(statusOf(application))?.push(application);

	const active = activeId ? applications.find((application) => application.id === activeId) : null;

	const onDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));

	const onDragEnd = (event: DragEndEvent) => {
		setActiveId(null);
		const target = event.over?.id as ApplicationStatus | undefined;
		const application = applications.find((item) => item.id === event.active.id);
		if (!target || !application || application.status === target) return;
		if (target === "closed") {
			setClosing(application);
			return;
		}
		// Same batched render as setActiveId(null): the card is already in its new column when the drop animation measures it.
		setPendingMove({ id: application.id, from: application.status, to: target });
		moveTo(application, target);
	};

	return (
		<DndContext
			sensors={sensors}
			collisionDetection={(args) => (args.pointerCoordinates ? pointerWithin(args) : closestCenter(args))}
			accessibility={{
				screenReaderInstructions: {
					draggable: t`Press Space to pick up a card. Use the arrow keys to move it, Space to drop, or Escape to cancel.`,
				},
				announcements: {
					onDragStart: () => t`Moving application.`,
					onDragOver: ({ over }) => (over ? t`Move to ${getStageLabel(over.id as ApplicationStatus)}` : undefined),
					onDragEnd: ({ over }) =>
						over ? t`Moved to ${getStageLabel(over.id as ApplicationStatus)}` : t`Move cancelled.`,
					onDragCancel: () => t`Move cancelled.`,
				},
			}}
			onDragStart={onDragStart}
			onDragEnd={onDragEnd}
			onDragCancel={() => setActiveId(null)}
		>
			<ScrollArea
				orientation="horizontal"
				className="application-board"
				onFocus={(event) => {
					const column = event.target.closest<HTMLElement>(".application-column");
					if (!column || !event.target.matches(":focus-visible")) return;

					const viewport = event.currentTarget.getBoundingClientRect();
					const bounds = column.getBoundingClientRect();
					if (bounds.left < viewport.left || bounds.right > viewport.right) {
						column.scrollIntoView({ block: "nearest", inline: "start", behavior: "instant" });
					}
				}}
			>
				{stages.map((stage) => (
					<Column key={stage} stage={stage} applications={byStage.get(stage) ?? []} onOpen={onOpen} />
				))}
			</ScrollArea>

			{/* The overlay settles into the card's new slot (or back where it came from); the drop itself shows at once, see pendingMove. */}
			<DragOverlay dropAnimation={reduceMotion ? null : { ...DRAG_SETTLE, sideEffects: dropSideEffects }}>
				{active ? <ApplicationCard application={active} dragging /> : null}
			</DragOverlay>
			<Dialog open={Boolean(closing)} onOpenChange={(open) => !open && setClosing(null)}>
				<DialogContent className="sm:max-w-sm">
					<DialogHeader>
						<DialogTitle>
							<Trans>Close application</Trans>
						</DialogTitle>
						<DialogDescription>
							{closing?.role} · {closing?.company}
						</DialogDescription>
					</DialogHeader>
					<div className="grid gap-2">
						{CLOSED_REASONS.map((reason) => (
							<Button
								key={reason}
								variant="secondary"
								onClick={() => {
									if (!closing) return;
									setPendingMove({ id: closing.id, from: closing.status, to: "closed" });
									close(closing, reason);
									setClosing(null);
								}}
							>
								{getClosedReasonLabel(reason)}
							</Button>
						))}
					</div>
				</DialogContent>
			</Dialog>
		</DndContext>
	);
}

// Cap the cards rendered per column so a stage with hundreds of applications doesn't mount hundreds of draggable
// nodes at once; the rest show in batches.
const COLUMN_PAGE_SIZE = 50;

type ColumnProps = {
	stage: ApplicationStatus;
	applications: Application[];
	onOpen: (application: Application) => void;
};

function Column({ stage, applications, onOpen }: ColumnProps) {
	const { setNodeRef, isOver } = useDroppable({ id: stage });
	const { active } = useDndContext();
	const dropActive = active !== null && isOver;
	const [visible, setVisible] = useState(COLUMN_PAGE_SIZE);
	const shown = applications.slice(0, visible);
	const remaining = applications.length - shown.length;

	return (
		<section
			aria-label={getStageLabel(stage)}
			style={{ "--stage-color": getStageColor(stage) } as React.CSSProperties}
			className={cn(
				"flex application-column min-w-0 flex-col rounded-xl border bg-sunken transition-colors duration-quick",
				dropActive ? "stage-drop-target" : "border-transparent",
			)}
		>
			<h2 className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold">
				<span
					aria-hidden="true"
					data-style-part="status"
					className="size-2 rounded-full"
					style={{ background: getStageColor(stage) }}
				/>
				{getStageLabel(stage)}
				<span className="font-mono text-xs font-normal text-ink-2">{applications.length}</span>
			</h2>
			<div
				ref={setNodeRef}
				data-stage={stage}
				data-drop-active={dropActive}
				className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2 lg:overflow-y-auto"
			>
				{shown.map((application) => (
					<DraggableCard key={application.id} application={application} onOpen={() => onOpen(application)} />
				))}
				{remaining > 0 && (
					<button
						type="button"
						onClick={() => setVisible((count) => count + COLUMN_PAGE_SIZE)}
						className="rounded-lg border border-dashed border-line py-2 text-xs text-ink-3 transition-colors hover:bg-hover"
					>
						{t`Show ${Math.min(remaining, COLUMN_PAGE_SIZE)} more`}
					</button>
				)}
			</div>
		</section>
	);
}

type DraggableCardProps = { application: Application; onOpen: () => void };

function DraggableCard({ application, onOpen }: DraggableCardProps) {
	const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } = useDraggable({ id: application.id });

	return (
		<div
			ref={setNodeRef}
			onPointerDown={(event) => listeners?.onPointerDown?.(event)}
			className={cn(isDragging && "opacity-40")}
		>
			<ApplicationCard
				application={application}
				onClick={onOpen}
				withMenu
				dragHandle={
					<IconButton
						size="icon-xs"

						ref={setActivatorNodeRef}
						{...attributes}
						onKeyDown={(event) => listeners?.onKeyDown?.(event)}
						label={t`Move ${application.role} at ${application.company}`}
						icon="dots-six-vertical"
					/>
				}
			/>
		</div>
	);
}
