import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Link, Outlet } from "@tanstack/react-router";
import { ScrollArea } from "@reactive-resume/ui/components/scroll-area";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { resolveUiLocale } from "@reactive-resume/utils/locale";
import { useAuthCopy } from "./copy.generated";
import { BrandIcon } from "@/components/ui/brand-icon";
import { LocaleSwitch } from "@/features/locale/switch";
import { ThemeToggleButton } from "@/features/theme/toggle-button";

export function AuthLayout() {
	const copy = useAuthCopy();
	const { i18n } = useLingui();
	return (
		<div className="flex h-[var(--lab-app-dvh,100dvh)] flex-col bg-stage">
			<header data-style-part="header" className="shrink-0 border-b border-line previewable-header px-(--space-18)">
				<div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 lg:h-16">
					<Link
						to="/"
						search={{ locale: resolveUiLocale({ requested: i18n.locale }) }}
						aria-label={copy("auth.brand.home")}
						className="rounded-md"
					>
						<BrandIcon variant="logo" animateOnce />
					</Link>
					<div className="flex items-center gap-1.5">
						<LocaleSwitch />
						<ThemeToggleButton size="header-icon" />
					</div>
				</div>
			</header>
			<main className="relative isolate flex min-h-0 min-w-0 flex-1">
				<div
					data-auth-backdrop
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 landing-glow opacity-50"
				>
					<span data-auth-guide className="auth-guide landing-guide inset-y-0 start-1/6 hidden w-px md:block" />
					<span data-auth-guide className="auth-guide landing-guide inset-y-0 end-1/6 hidden w-px md:block" />
					<span
						data-auth-guide
						data-axis="x"
						className="auth-guide landing-guide inset-x-0 top-1/6 hidden h-px md:block"
					/>
					<span
						data-auth-guide
						data-axis="x"
						className="auth-guide landing-guide inset-x-0 bottom-1/6 hidden h-px md:block"
					/>
				</div>
				<ScrollArea
					role="region"
					aria-label={t({ message: "Account", context: "account.settings.accountTab" })}
					className="relative flex flex-1 flex-col items-center px-(--space-18) py-6 md:[scrollbar-gutter:stable_both-edges]"
				>
					<SectionCard data-auth-card variant="spacious" className="w-full max-w-md md:my-auto">
						<Outlet />
					</SectionCard>
				</ScrollArea>
			</main>
		</div>
	);
}
