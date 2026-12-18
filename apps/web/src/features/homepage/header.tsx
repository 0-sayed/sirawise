import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@reactive-resume/ui/components/avatar";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@reactive-resume/ui/components/sheet";
import { getInitials } from "@reactive-resume/utils/string";
import { cn } from "@reactive-resume/utils/style";
import { useUiLocale } from "@/features/locale/provider";
import { LocaleSwitch } from "@/features/locale/switch";
import { usePublicCopy } from "@/features/public-copy";
import { usePublicSession } from "@/features/public-session";
import { ThemeToggleButton } from "@/features/theme/toggle-button";
import { UserDropdownMenu } from "@/features/user/dropdown-menu";

export function LandingHeader({
	workspaceOnly = false,
	presentation = "default",
	callbackURL = "/dashboard",
}: {
	workspaceOnly?: boolean;
	presentation?: "default" | "compact" | "menu";
	callbackURL?: string;
}) {
	const { locale } = useUiLocale();
	const copy = usePublicCopy();
	const { session, pending } = usePublicSession();
	const menu = presentation === "menu";
	const compact = presentation === "compact";
	if (pending)
		return (
			<span
				aria-hidden="true"
				className={cn(
					"inline-block h-(--control-height) rounded-md bg-sunken",
					workspaceOnly || menu ? "w-24" : "w-40 sm:w-52",
					compact && "narrow:w-20",
				)}
			/>
		);
	if (session)
		return (
			<div className="flex items-center gap-2">
				<Link
					to="/dashboard"
					search={{ locale }}
					className={buttonVariants({
						variant: workspaceOnly ? "control" : "primary",
						size: workspaceOnly || menu ? "compact" : "default",
					})}
				>
					{copy("landing.navigation.workspace")}
				</Link>
				{!menu && (
					<UserDropdownMenu>
						{({ session: current }) => (
							<Button
								variant="ghost"
								size="icon"
								className="hidden sm:inline-flex"
								aria-label={t({ message: "Account", context: "account.settings.accountTab" })}
							>
								<Avatar size="sm">
									<AvatarImage src={current.user.image ?? undefined} />
									<AvatarFallback>{getInitials(current.user.name)}</AvatarFallback>
								</Avatar>
							</Button>
						)}
					</UserDropdownMenu>
				)}
			</div>
		);
	return (
		<>
			{!workspaceOnly && compact && (
				<IconButton
					icon="user-circle"
					label={t({ message: "Sign in", context: "common.navigation.signIn" })}
					variant="secondary"
					boundary="subtle"
					size="header-icon"
					className="sm:hidden"
					render={<Link to="/auth/login" search={{ locale, callbackURL }} />}
				/>
			)}
			{!menu && (
				<Link
					to="/auth/login"
					search={{ locale, callbackURL }}
					className={cn(
						buttonVariants({ variant: "secondary", boundary: "subtle", size: workspaceOnly ? "compact" : "default" }),
						!workspaceOnly && compact && "hidden sm:inline-flex",
					)}
				>
					<Trans context="common.navigation.signIn">Sign in</Trans>
				</Link>
			)}
			{!workspaceOnly && (
				<Link
					to="/cv/start"
					search={{ locale }}
					className={buttonVariants({ size: compact ? "header-narrow" : menu ? "compact" : "default" })}
					aria-label={compact ? copy("landing.hero.startFree") : undefined}
				>
					{compact && <Icon name="file-plus" className="hidden narrow:block" />}
					<span className={compact ? "narrow:hidden" : undefined}>{copy("landing.hero.startFree")}</span>
				</Link>
			)}
		</>
	);
}

export function LandingClosingAction() {
	const { locale } = useUiLocale();
	const copy = usePublicCopy();
	const { session, pending } = usePublicSession();
	if (pending)
		return <span aria-hidden="true" className="inline-block h-(--control-height-lg) w-40 rounded-md bg-sunken" />;
	return (
		<Button
			size="lg"
			nativeButton={false}
			render={<Link role="link" to={session ? "/dashboard" : "/cv/start"} search={{ locale }} />}
		>
			{session ? copy("landing.navigation.workspace") : copy("landing.hero.cta")}
			<Icon name="arrow-right" />
		</Button>
	);
}

const sections = [
	{ hash: "how-it-works", key: "landing.navigation.howItWorks" },
	{ hash: "pricing", key: "landing.navigation.pricing" },
	{ hash: "privacy", key: "landing.navigation.privacy" },
	{ hash: "faq", key: "landing.navigation.faq" },
] as const;

export function LandingSectionNav() {
	const copy = usePublicCopy();
	const { locale } = useUiLocale();
	return (
		<nav aria-label={copy("landing.navigation.label")} className="flex items-center gap-1">
			{sections.map(({ hash, key }) => (
				<Link
					key={hash}
					to="/"
					search={{ locale }}
					hash={hash}
					className={buttonVariants({ variant: "quiet", size: "compact" })}
				>
					{copy(key)}
				</Link>
			))}
		</nav>
	);
}

export function LandingCompactActions() {
	const copy = usePublicCopy();
	const { locale } = useUiLocale();
	const { session, pending } = usePublicSession();
	const destination = useRef<string>(null);
	return (
		<>
			<LandingHeader presentation="menu" />
			<Sheet
				onOpenChangeComplete={(open) => {
					if (open || !destination.current) return;
					const target = document.getElementById(destination.current);
					destination.current = null;
					requestAnimationFrame(() => {
						target?.scrollIntoView({ block: "start" });
						target?.focus({ preventScroll: true });
					});
				}}
			>
				<SheetTrigger render={<IconButton icon="list" size="header-icon" label={copy("landing.navigation.menu")} />} />
				<SheetContent side="bottom" finalFocus={() => !destination.current}>
					<SheetHeader>
						<SheetTitle>{copy("landing.navigation.menu")}</SheetTitle>
					</SheetHeader>
					<nav aria-label={copy("landing.navigation.label")} className="grid gap-1 px-4">
						{sections.map(({ hash, key }) => (
							<SheetClose
								key={hash}
								nativeButton={false}
								onClick={() => {
									destination.current = hash;
								}}
								render={
									<Link
										role="link"
										to="/"
										search={{ locale }}
										hash={hash}
										className={buttonVariants({ variant: "ghost", size: "row", className: "justify-start" })}
									/>
								}
							>
								{copy(key)}
							</SheetClose>
						))}
					</nav>
					<div className="grid gap-3 border-t border-line p-4">
						<LocaleSwitch />
						<ThemeToggleButton showLabel size="row" variant="ghost" className="justify-start" />
						{!pending && !session && (
							<Link
								to="/auth/login"
								search={{ locale, callbackURL: "/dashboard" }}
								className={buttonVariants({ variant: "secondary", boundary: "subtle", size: "lg" })}
							>
								<Trans context="common.navigation.signIn">Sign in</Trans>
							</Link>
						)}
					</div>
				</SheetContent>
			</Sheet>
		</>
	);
}
