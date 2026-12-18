import type { EditorMode } from "@/features/resume/editor/store";
import { t } from "@lingui/core/macro";
import { Button } from "@reactive-resume/ui/components/button";
import { ButtonGroup } from "@reactive-resume/ui/components/button-group";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@reactive-resume/ui/components/tooltip";
import { DocumentMenu } from "./document-menu";
import { LocaleSwitch } from "@/features/locale/switch";
import { useResumeStore } from "@/features/resume/builder/draft";
import { BackLink, DrawerControls } from "@/features/resume/editor/chrome";
import { useEditorStore } from "@/features/resume/editor/store";

type EditorBarProps = {
	layout: "desktop" | "tablet" | "mobile";
	/** Tablet in landscape: the panel can be pinned beside the page. */
	pinnable: boolean;
};

/**
 * Shared editor bar: document, mode, history and PDF export.
 */
export function EditorBar({ layout, pinnable }: EditorBarProps) {
	const conflict = useResumeStore((state) => state.saveStatus === "conflict");

	return (
		<header
			data-style-part="header"
			className="grid h-(--editor-bar) grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-line previewable-header px-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
		>
			<div className="flex min-w-0 items-center gap-1.5">
				<BackLink />
				{layout === "tablet" && <DrawerControls pinnable={pinnable} />}
				<div className="flex min-w-0 flex-col items-start">
					<DocumentMenu />
				</div>
			</div>

			{layout === "mobile" ? <span /> : <ModeTabs />}

			<div className="flex items-center justify-end gap-1">
				<LocaleSwitch compact={layout !== "desktop"} />
				<HistoryButton />

				<DownloadButtons compact={layout === "mobile"} iconOnly={layout === "tablet"} disabled={conflict} />
			</div>
		</header>
	);
}

const MODE_ICONS = { write: "pencil-simple", design: "palette", check: "list-checks" } as const;

function ModeTabs() {
	const labels: Record<EditorMode, string> = { write: t`Write`, design: t`Design`, check: t`Review` };

	return (
		<TabsList variant="track" aria-label={t`Editor mode`} size="toolbar" data-mode-switch="">
			{(Object.keys(MODE_ICONS) as EditorMode[]).map((mode) => (
				<TabsTrigger
					key={mode}
					value={mode}
					onClick={() => {
						const editor = useEditorStore.getState();
						if (editor.shareTab) editor.setShareTab(null);
						if (mode === "check") editor.setReviewExpanded(true);
					}}
				>
					<Icon name={MODE_ICONS[mode]} size={18} />
					{labels[mode]}
				</TabsTrigger>
			))}
		</TabsList>
	);
}

/** History lives in the Share & export sheet; the clock opens it there. */
function HistoryButton() {
	const conflict = useResumeStore((state) => state.saveStatus === "conflict");
	const setShareTab = useEditorStore((state) => state.setShareTab);

	return (
		<IconButton
			icon="clock-counter-clockwise"
			disabled={conflict}
			label={t`History`}
			className="text-ink-2"
			onClick={() => setShareTab("history")}
		/>
	);
}

type ToolbarActionProps = {
	compact: boolean;
	disabled: boolean;
};

/** PDF and other formats open the pre-download review on every layout. */
function DownloadButtons({ compact, iconOnly, disabled }: ToolbarActionProps & { iconOnly?: boolean }) {
	const setShareTab = useEditorStore((state) => state.setShareTab);

	if (compact) {
		return (
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							size="icon"
							variant="ghost"
							aria-label={t`Download PDF`}
							disabled={disabled}
							onClick={() => setShareTab("download")}
						/>
					}
				>
					<Icon name="download-simple" />
				</TooltipTrigger>
				<TooltipContent>{t`Download PDF`}</TooltipContent>
			</Tooltip>
		);
	}

	return (
		<ButtonGroup variant="split" aria-label={t`Download`}>
			{/* Tablets drop the label so the bar fits beside the mode switch; the button keeps its name. */}
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							variant={iconOnly ? "ghost" : "primary"}
							disabled={disabled}
							size={iconOnly ? "icon" : "default"}
							aria-label={t`Download PDF`}
							className="gap-1.5"
							onClick={() => setShareTab("download")}
						/>
					}
				>
					<Icon name="download-simple" />
					{!iconOnly && t`Download PDF`}
				</TooltipTrigger>
				<TooltipContent>{t`Download PDF`}</TooltipContent>
			</Tooltip>
			<IconButton
				variant={iconOnly ? "ghost" : "primary"}
				size={iconOnly ? "icon" : "toolbar-icon"}
				disabled={disabled}
				label={t`More download formats`}
				onClick={() => setShareTab("download")}
				icon="caret-down"
			/>
		</ButtonGroup>
	);
}
