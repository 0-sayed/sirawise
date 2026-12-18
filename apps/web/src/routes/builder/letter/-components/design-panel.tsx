import type { DesignSource } from "@/features/resume/editor/design/style-groups";
import type { Template } from "@reactive-resume/schema/templates";
import type { ReactNode } from "react";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { produce } from "immer";
import { useInView } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import {
	copyCoverLetterStyle,
	coverLetterTextToHtml,
	createCoverLetterResumeData,
} from "@reactive-resume/resume/cover-letter";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { templateSchema } from "@reactive-resume/schema/templates";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { EditorPanelBody } from "@reactive-resume/ui/components/editor-panel";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SwitchRow } from "@reactive-resume/ui/components/switch";
import { Tabs, TabsList, TabsTrigger } from "@reactive-resume/ui/components/tabs";
import { TemplateThumbnail } from "@reactive-resume/ui/components/template-thumbnail";
import { toast } from "@reactive-resume/ui/components/toast";
import { templates } from "@/dialogs/resume/template/data";
import { letterPageData, useLetterWords } from "@/features/letters/compose";
import { useLetterEditorStore } from "@/features/letters/store";
import { ColorGroup, DesignSourceProvider, PageGroup, TypeGroup } from "@/features/resume/editor/design/style-groups";
import { useTemplateThumbnail } from "@/features/resume/editor/design/thumbnails";
import { scrollEditorSection, useEditorSectionScroll } from "@/features/resume/editor/section-scroll";
import { useEditorStore } from "@/features/resume/editor/store";
import { getOrpcErrorMessage } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

const failed = (error: unknown) =>
	toast.add({
		type: "error",
		description: getOrpcErrorMessage(error, { fallback: t`Couldn't change the design. Try again.` }),
	});

const updateDesign = (changes: { designLinked?: boolean; template?: Template }) =>
	useLetterEditorStore.getState().change((letter) =>
		client.coverLetters.update({
			id: letter.id,
			expectedRevision: letter.revision,
			sessionId: useLetterEditorStore.getState().sessionId,
			...changes,
		}),
	);

/** The letter's own type, colors and page, edited like the resume's and saved with what's typed. */
function useLetterDesignSource() {
	const letter = useLetterEditorStore((state) => state.letter);
	const words = useLetterWords(letter?.style.metadata.page.locale ?? "en-US");
	return useMemo<DesignSource>(
		() => ({
			metadata: letter?.style.metadata,
			fontPolicyData: letter ? letterPageData(letter, words) : undefined,
			write: (_key, mutate) => {
				const { letter, edit } = useLetterEditorStore.getState();
				if (!letter || letter.isLocked) return;
				const { typography, design, page } = produce(letter.style.metadata, mutate);
				edit({ metadata: { typography, design, page } });
			},
		}),
		[letter, words],
	);
}

/**
 * Design for letters: by default a letter matches its resume's design, changed on the resume. Turned off, the
 * letter keeps a design of its own: its template (hovering one previews it on the page, a click applies it), then
 * its type, color and page.
 */
const designGroups = [
	{ id: "match", label: () => t`Matching the resume` },
	{ id: "template", label: () => t`Template` },
	{ id: "type", label: () => t({ message: "Type", context: "design.fonts" }) },
	{ id: "color", label: () => t`Color` },
	{ id: "page", label: () => t`Page` },
] as const;

function letterSample(locale: "ar-SA" | "en-US") {
	const arabic = locale === "ar-SA";
	const style = copyCoverLetterStyle(defaultResumeData, "sample-letter", "sample-letter-body");
	style.metadata.page.locale = locale;
	style.basics.name = arabic ? "نورة أحمد" : "Noura Ahmed";
	style.basics.email = "noura@example.test";
	return createCoverLetterResumeData({
		style,
		name: arabic ? "خطاب تقديم" : "Cover letter",
		recipient: arabic ? "فريق التوظيف" : "Hiring team",
		content: coverLetterTextToHtml(
			arabic
				? "يسرني التقدم لهذه الوظيفة. لدي خبرة في تنسيق المشاريع والعمل مع فرق متعددة التخصصات.\n\nأتطلع إلى مناقشة كيف يمكن لخبرتي دعم فريقكم. شكرًا لوقتكم واهتمامكم."
				: "I am writing to apply for this position. My experience includes coordinating projects and working with cross-functional teams.\n\nI look forward to discussing how my experience can support your team. Thank you for your time and consideration.",
		),
	});
}

const letterSamples = { "ar-SA": letterSample("ar-SA"), "en-US": letterSample("en-US") };

function LetterTemplateThumbnail({
	template,
	selected,
	children,
}: {
	template: Template;
	selected: boolean;
	children: ReactNode;
}) {
	const locale = i18n.locale.startsWith("ar") ? "ar-SA" : "en-US";
	const alternate = locale === "ar-SA" ? "en-US" : "ar-SA";
	const tile = useRef<HTMLSpanElement>(null);
	const visible = useInView(tile, { once: true });
	const { data: src } = useTemplateThumbnail(template, letterSamples[locale], visible);
	const { data: alternateSrc } = useTemplateThumbnail(template, letterSamples[alternate], visible && Boolean(src));
	return (
		<span className="block" ref={tile}>
			<TemplateThumbnail src={src} alternateSrc={alternateSrc} selected={selected}>
				{children}
			</TemplateThumbnail>
		</span>
	);
}

export function LetterDesignPanel() {
	const { scrollRef, contentRef, active, setActive } = useEditorSectionScroll("letter-design-match-section");
	const letter = useLetterEditorStore((state) => state.letter);
	const setPreview = useEditorStore((state) => state.setPreviewTemplate);
	const designSource = useLetterDesignSource();
	const { data: resumes } = useQuery(orpc.resume.list.queryOptions({ input: {} }));
	// Leaving Design never leaves a preview on the page.
	useEffect(() => () => setPreview(null), [setPreview]);
	if (!letter) return null;

	const resume = resumes?.find((item) => item.id === letter.sourceResumeId);
	const current = letter.style.metadata.template;
	const disabled = letter.isLocked;

	const setLinked = (designLinked: boolean) =>
		void updateDesign({ designLinked })
			.then(() =>
				toast.add({
					description: designLinked
						? t`The letter matches the resume's design again`
						: t`The letter keeps this design as its own`,
				}),
			)
			.catch(failed);

	return (
		<div className="flex h-full min-h-0 min-w-0 flex-col">
			{!letter.designLinked && (
				<Tabs
					className="min-w-0 shrink-0 gap-0"
					value={active}
					onValueChange={(value) => {
						const target = contentRef.current?.querySelector<HTMLElement>(`#${value}`);
						if (!target) return;
						setActive(target.id);
						scrollEditorSection(target, "instant");
					}}
				>
					<TabsList variant="editor-section" aria-label={t`Design groups`}>
						{designGroups.map(({ id, label }) => {
							const sectionId = `letter-design-${id}-section`;
							return (
								<TabsTrigger key={id} value={sectionId} aria-controls={sectionId}>
									{label()}
								</TabsTrigger>
							);
						})}
					</TabsList>
				</Tabs>
			)}
			<EditorPanelBody
				ref={scrollRef}
				data-editor-section-scroll
				padding="none"
				tabIndex={0}
				role="region"
				aria-label={t`Design`}
				className="scroll-py-2"
			>
				<div ref={contentRef} className="divide-y divide-line">
					<section
						id="letter-design-match-section"
						data-editor-section
						aria-labelledby="letter-design-match"
						className="grid gap-3 px-4 py-5"
					>
						<h2 id="letter-design-match" className="text-[15px] font-semibold">
							<Trans>Matching the resume</Trans>
						</h2>
						{letter.sourceResumeId ? (
							<>
								<SwitchRow
									label={t`Match “${resume?.name ?? t`the resume`}”`}
									description={
										letter.designLinked
											? t`Template, type and colors follow the resume, so the pair always matches.`
											: t`The letter keeps a design of its own.`
									}
									checked={letter.designLinked}
									disabled={disabled}
									onCheckedChange={setLinked}
								/>
								{letter.designLinked && (
									<Link
										to="/builder/$resumeId"
										params={{ resumeId: letter.sourceResumeId }}
										search={{ mode: "design" }}
										className={buttonVariants({ variant: "secondary", size: "sm", className: "w-fit" })}
									>
										<Icon name="palette" size={16} />
										<Trans>Change the resume's design</Trans>
									</Link>
								)}
							</>
						) : (
							<p className="text-sm text-ink-2">
								<Trans>Choose a resume in Write to match its design. Until then, the letter has its own.</Trans>
							</p>
						)}
					</section>

					{!letter.designLinked && (
						<section
							id="letter-design-template-section"
							data-editor-section
							aria-labelledby="letter-design-template"
							className="grid gap-3 px-4 py-5"
						>
							<h2 id="letter-design-template" className="text-[15px] font-semibold">
								<Trans>Template</Trans>
							</h2>
							<fieldset
								disabled={disabled}
								className="editor-panel-templates m-0 grid min-w-0 grid-cols-2 gap-3 border-0 p-0"
								onMouseLeave={() => setPreview(null)}
								onBlur={(event) => {
									if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPreview(null);
								}}
							>
								<legend className="sr-only">
									<Trans>Template</Trans>
								</legend>
								{templateSchema.options.map((id) => {
									const selected = id === current;
									return (
										<button
											key={id}
											type="button"
											aria-pressed={selected}
											onMouseEnter={() => setPreview(id === current ? null : id)}
											onFocus={() => setPreview(id === current ? null : id)}
											onClick={() => {
												setPreview(null);
												if (!selected) void updateDesign({ template: id }).catch(failed);
											}}
											className="group/template grid gap-1.5 text-start disabled:cursor-not-allowed disabled:opacity-60"
										>
											<LetterTemplateThumbnail template={id} selected={selected}>
												{selected && (
													<span className="absolute end-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-accent text-on-accent">
														<Icon name="check" size={14} />
													</span>
												)}
											</LetterTemplateThumbnail>
											<span className="text-sm leading-4 font-medium">{templates[id].name}</span>
										</button>
									);
								})}
							</fieldset>
						</section>
					)}

					{!letter.designLinked && (
						<DesignSourceProvider value={designSource}>
							<section
								id="letter-design-type-section"
								data-editor-section
								aria-labelledby="letter-design-type"
								className="grid gap-3 px-4 py-5"
							>
								<h2 id="letter-design-type" className="text-[15px] font-semibold">
									<Trans context="design.fonts">Type</Trans>
								</h2>
								<TypeGroup />
							</section>
							<section
								id="letter-design-color-section"
								data-editor-section
								aria-labelledby="letter-design-color"
								className="grid gap-3 px-4 py-5"
							>
								<h2 id="letter-design-color" className="text-[15px] font-semibold">
									<Trans>Color</Trans>
								</h2>
								<ColorGroup />
							</section>
							<section
								id="letter-design-page-section"
								data-editor-section
								aria-labelledby="letter-design-page"
								className="grid gap-3 px-4 py-5"
							>
								<h2 id="letter-design-page" className="text-[15px] font-semibold">
									<Trans>Page</Trans>
								</h2>
								<PageGroup />
							</section>
						</DesignSourceProvider>
					)}
				</div>
			</EditorPanelBody>
		</div>
	);
}
