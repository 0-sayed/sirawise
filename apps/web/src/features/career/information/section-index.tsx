import type { Section } from "./model";
import { useEffect, useRef, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { useBreakpoint } from "@reactive-resume/ui/hooks/use-breakpoint";
import { cn } from "@reactive-resume/utils/style";
import { useCareerCopy } from "../copy.generated";
import { careerSections } from "./presentation";
import { observeSectionScroll } from "@/features/resume/editor/section-scroll";

type CareerSectionIndexProps = { sections: Array<{ section: Section; total: number }> };

function sectionIndexOffset(index: HTMLElement | null, desktop: boolean) {
	if (desktop) return Number.parseFloat(index ? getComputedStyle(index).top : "0") || 0;
	const toolbarHeight = getComputedStyle(document.documentElement).getPropertyValue("--app-toolbar-height");
	return Math.max(index?.getBoundingClientRect().height ?? 0, Number.parseFloat(toolbarHeight) || 0);
}

export function CareerSectionIndex({ sections }: CareerSectionIndexProps) {
	const copy = useCareerCopy();
	const breakpoint = useBreakpoint();
	const desktop = breakpoint === "desktop" || breakpoint === "wide";
	const [current, setCurrent] = useState<Section>("experience");
	const selectedHeading = useRef<string | null>(null);
	const navRef = useRef<HTMLElement>(null);
	useEffect(() => {
		const index = navRef.current;
		const root = index?.closest<HTMLElement>("#main-content");
		const layout = index?.parentElement;
		if (!index || !root || !layout) return;
		const updateOffset = () =>
			layout.style.setProperty("--career-index-offset", `${sectionIndexOffset(index, false)}px`);
		const resizeObserver = desktop ? null : new ResizeObserver(updateOffset);
		if (resizeObserver) {
			updateOffset();
			resizeObserver.observe(index);
		}
		const disconnect = observeSectionScroll({
			scroll: root,
			content: layout,
			selector: careerSections.map((section) => `#career-heading-${section}`).join(","),
			selected: selectedHeading,
			getInset: () => sectionIndexOffset(index, desktop),
			onActive: (id) => {
				if (id) setCurrent(id.slice("career-heading-".length) as Section);
			},
		});
		return () => {
			disconnect();
			resizeObserver?.disconnect();
			layout.style.removeProperty("--career-index-offset");
		};
	}, [desktop]);
	return (
		<nav
			ref={navRef}
			aria-label={copy("editor.career.sectionNavigation")}
			data-slot="career-section-index"
			className="sticky top-0 z-10 flex flex-wrap gap-1 border-b border-line bg-bg pb-2 lg:top-4 lg:w-44 lg:shrink-0 lg:flex-col lg:flex-nowrap lg:self-start lg:overflow-visible lg:border-0"
		>
			<p className="hidden px-3 py-2 type-metadata text-ink-2 lg:block">{copy("editor.career.sectionNavigation")}</p>
			{sections.map(({ section, total }) => (
				<Button
					key={section}
					variant="ghost"
					size="row"
					nativeButton={false}
					role="link"
					aria-current={current === section ? "location" : undefined}
					className={cn(
						"shrink-0 justify-between gap-3 text-start whitespace-nowrap lg:whitespace-normal",
						current === section && "text-brand bg-surface font-semibold",
					)}
					render={
						<a
							href={`#career-section-${section}`}
							onClick={(event) => {
								event.preventDefault();
								const heading = document.getElementById(`career-heading-${section}`);
								if (!heading) return;
								selectedHeading.current = heading.id;
								setCurrent(section);
								heading.focus({ preventScroll: true });
								heading.scrollIntoView({
									block: "start",
									behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
								});
							}}
						/>
					}
				>
					<span>
						{copy(section === "certifications" ? "editor.certificates.title" : (`editor.${section}.title` as const))}
					</span>
					<span className="type-metadata text-ink-2" dir="ltr">
						{total}
					</span>
				</Button>
			))}
		</nav>
	);
}
