import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { BackNavigation } from "@reactive-resume/ui/components/back-navigation";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { getProductName } from "@reactive-resume/utils/brand";
import { cn } from "@reactive-resume/utils/style";
import { BrandIcon } from "@/components/ui/brand-icon";
import { useUiLocale } from "@/features/locale/provider";
import { LocaleSwitch } from "@/features/locale/switch";
import { StyleLabHeaderSlot } from "@/features/style-lab/header-slot";

export type PublicShellProps = {
	title?: ReactNode;
	children: ReactNode;
	focused?: boolean;
	statusPage?: boolean;
	headerActions?: ReactNode;
	navigation?: ReactNode;
	compactActions?: ReactNode;
	variant?: "content" | "landing";
	footer?: ReactNode;
};

export function PublicShell({
	title,
	children,
	focused = false,
	statusPage = false,
	headerActions,
	navigation,
	compactActions,
	variant = "content",
	footer,
}: PublicShellProps) {
	const { locale } = useUiLocale();
	const landing = variant === "landing";
	const container = landing ? "landing-container" : "mx-auto w-full max-w-5xl px-6 narrow:px-2 sm:px-8";
	const HeaderActions = landing ? "div" : "nav";
	const main = useRef<HTMLElement>(null);
	const hash = useLocation({ select: (location) => location.hash });
	const [scrolled, setScrolled] = useState(false);

	useEffect(() => {
		if (!landing) return;
		const workspace = main.current?.closest("[data-style-lab-workspace]");
		const update = () => setScrolled(Math.max(window.scrollY, workspace?.scrollTop ?? 0) > 24);
		update();
		window.addEventListener("scroll", update, { passive: true });
		workspace?.addEventListener("scroll", update, { passive: true });
		return () => {
			window.removeEventListener("scroll", update);
			workspace?.removeEventListener("scroll", update);
		};
	}, [landing]);

	useEffect(() => {
		if (!hash) return;
		const target = document.getElementById(hash);
		if (target && main.current?.contains(target) && target.getClientRects().length) {
			target.scrollIntoView({ block: landing ? "start" : "nearest" });
			target.focus({ preventScroll: true });
		}
	}, [hash, landing]);

	return (
		<div
			className={cn(
				"flex min-h-[var(--lab-app-svh,100svh)] flex-col bg-bg text-ink",
				!landing && "lg:h-[var(--lab-app-svh,100svh)]",
				statusPage && "sadu-surface",
			)}
		>
			<a
				href="#main-content"
				className={cn(
					buttonVariants(),
					"sr-only absolute focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50",
				)}
			>
				<Trans>Skip to main content</Trans>
			</a>
			<header
				data-style-part="header"
				data-scrolled={landing && scrolled ? true : undefined}
				className={cn(
					"shrink-0 border-b border-line previewable-header",
					landing && "top-0 z-40 landing-header lg:sticky",
				)}
			>
				<div
					className={cn(
						container,
						"flex items-center justify-between gap-2",
						landing ? "flex-wrap py-4 max-sm:gap-1 narrow:gap-x-0 narrow:px-2" : "py-2 max-sm:gap-0.5 narrow:gap-0",
					)}
				>
					<Link
						to="/"
						search={{ locale }}
						aria-label={getProductName(locale)}
						className={buttonVariants({ variant: "ghost", size: "compact" })}
					>
						<span className="inline-flex max-sm:hidden">
							<BrandIcon variant="logo" animateOnce={statusPage || landing} />
						</span>
						<span className="hidden max-sm:inline-flex">
							<BrandIcon variant="icon" alt="" animateOnce={statusPage || landing} />
						</span>
					</Link>
					{navigation && <div className="hidden lg:flex">{navigation}</div>}
					<div
						className={cn("ms-auto flex items-center gap-2", landing ? "max-lg:gap-1" : "max-sm:gap-0.5 narrow:gap-0")}
					>
						<div className={compactActions ? "hidden lg:block" : "shrink-0"}>
							<LocaleSwitch />
						</div>
						{compactActions && (
							<div className="lg:hidden">
								<LocaleSwitch compact />
							</div>
						)}
						<StyleLabHeaderSlot withTheme={!landing} />
						{headerActions && (
							<HeaderActions
								className={cn(
									"flex items-center gap-2",
									!landing && "max-sm:gap-1 narrow:gap-0",
									compactActions && "hidden lg:flex",
								)}
							>
								{headerActions}
							</HeaderActions>
						)}
						{compactActions && <div className="flex items-center gap-1 lg:hidden">{compactActions}</div>}
					</div>
				</div>
			</header>
			<main
				id="main-content"
				data-style-part={landing ? "page page-width" : undefined}
				ref={main}
				tabIndex={-1}
				aria-labelledby={title ? "public-page-title" : undefined}
				className={cn(
					"flex min-h-0 min-w-0 flex-1 flex-col outline-none",
					!landing && "lg:[scrollbar-gutter:stable_both-edges] lg:overflow-y-auto lg:overscroll-contain",
				)}
			>
				{landing ? (
					children
				) : (
					<div className={cn(container, "grid gap-5 py-6", focused && "lg:my-auto")}>
						{title && (
							<h1 id="public-page-title" className="type-title">
								{title}
							</h1>
						)}
						{children}
					</div>
				)}
			</main>
			<footer className={cn("shrink-0 border-t border-line", landing ? "bg-sunken" : "bg-surface")}>
				<div
					className={cn(
						container,
						"flex flex-wrap items-center justify-between gap-x-4 gap-y-1",
						landing ? "pt-10 pb-6" : "py-2",
					)}
				>
					{footer ?? (
						<>
							<BackNavigation render={<Link to="/" search={{ locale }} />}>
								<Trans context="privacy.navigation.home">Back to home</Trans>
							</BackNavigation>
							<Link
								to="/privacy-and-terms"
								search={{ locale, tab: "privacy" }}
								className={buttonVariants({ variant: "link", size: "link-touch" })}
							>
								<Trans context="legal.page.title">Privacy and terms</Trans>
							</Link>
							<Link to="/help" search={{ locale }} className={buttonVariants({ variant: "link", size: "link-touch" })}>
								<Trans context="help.page.title">Help and contact</Trans>
							</Link>
						</>
					)}
				</div>
			</footer>
		</div>
	);
}
