import type { AuthSession } from "@reactive-resume/auth/types";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { use, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@reactive-resume/ui/components/avatar";
import { Button } from "@reactive-resume/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuControl,
	DropdownMenuItem,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
	DropdownMenuSub,
	DropdownMenuSubTrigger,
	DropdownMenuSubContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
} from "@reactive-resume/ui/components/dropdown-menu";
import { Icon } from "@reactive-resume/ui/components/icon";
import { toast } from "@reactive-resume/ui/components/toast";
import { getInitials } from "@reactive-resume/utils/string";
import { useSignOut } from "@/features/auth/use-sign-out";
import { useUiLocale } from "@/features/locale/provider";
import { StyleLabAccountContext } from "@/features/style-lab/header-slot";
import { ThemeChoices } from "@/features/theme/choices";
import { useUserInsightsAccess } from "@/features/user-insights/access";
import { useCurrentSession } from "@/hooks/use-current-session";
import { getReadableErrorMessage } from "@/libs/error-message";

type Props = {
	children: ({ session }: { session: AuthSession }) => React.ComponentProps<typeof DropdownMenuTrigger>["render"];
	showStyleLab?: boolean;
	showUsers?: boolean;
};

export function HeaderAccountMenu({ current = false, showUsers = false }: { current?: boolean; showUsers?: boolean }) {
	return (
		<UserDropdownMenu showStyleLab showUsers={showUsers}>
			{({ session }) => (
				<Button
					data-slot="header-account"
					variant="ghost"
					size="header-icon"
					aria-label={t({ message: "Account", context: "account.settings.accountTab" })}
					aria-current={current ? "page" : undefined}
					className="aria-[current=page]:bg-accent-soft"
				>
					<Avatar size="account">
						<AvatarImage src={session.user.image ?? undefined} />
						<AvatarFallback>{getInitials(session.user.name)}</AvatarFallback>
					</Avatar>
				</Button>
			)}
		</UserDropdownMenu>
	);
}

export function UserDropdownMenu({ children, showStyleLab = false, showUsers = false }: Props) {
	const openStyleLab = use(StyleLabAccountContext);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const signOut = useSignOut();
	const session = useCurrentSession();
	const canSeeUsers = useUserInsightsAccess(showUsers && Boolean(session?.user));
	const { locale, pending, changeLocale } = useUiLocale();
	const changeLanguage = (value: string) => {
		if (value !== "ar-SA" && value !== "en-US") return;
		void changeLocale(value).catch(() =>
			toast.add({ type: "error", description: t`Something went wrong. Please try again.` }),
		);
	};

	const handleLogout = async () => {
		const toastId = toast.add({ type: "loading", description: t`Signing out...` });

		try {
			await signOut();
			toast.close(toastId);
		} catch (error) {
			toast.add({
				type: "error",
				description: getReadableErrorMessage(
					error,
					t({
						comment: "Fallback toast when signing out fails",
						message: "Failed to sign out. Please try again.",
					}),
				),
				id: toastId,
			});
		}
	};

	if (!session?.user) return null;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger ref={triggerRef} render={children({ session: session as AuthSession })} />

			<DropdownMenuContent align="end" side="bottom" className="w-86 max-w-(--available-width)">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="grid justify-items-start gap-0.5">
						<bdi dir="auto" className="max-w-full truncate type-label">
							{session.user.name}
						</bdi>
						<bdi dir="auto" className="max-w-full truncate type-metadata font-normal text-ink-2">
							{session.user.email}
						</bdi>
					</DropdownMenuLabel>
					<DropdownMenuSeparator />
					<DropdownMenuItem render={<Link to="/dashboard/settings" />}>
						<Icon name="gear-six" />
						<Trans context="account.navigation.settings">Settings</Trans>
					</DropdownMenuItem>
					{canSeeUsers && showUsers && (
						<DropdownMenuItem render={<Link to="/dashboard/users" />}>
							<Icon name="user-circle" />
							<Trans context="admin.users.title">Users</Trans>
						</DropdownMenuItem>
					)}
				</DropdownMenuGroup>
				{showStyleLab && openStyleLab && (
					<DropdownMenuItem onClick={() => openStyleLab(triggerRef.current)}>
						<Icon name="sliders-horizontal" />
						<Trans context="styleLab">Style lab</Trans>
					</DropdownMenuItem>
				)}
				<DropdownMenuItem render={<Link to="/help" />}>
					<Icon name="question" />
					<Trans context="account.menu.help">Help</Trans>
				</DropdownMenuItem>
				<DropdownMenuItem render={<Link to="/dashboard/review-guide" search={{ locale }} />}>
					<Icon name="book-open" />
					<Trans context="atsGuide.title">Review guide</Trans>
				</DropdownMenuItem>
				<DropdownMenuSub>
					<DropdownMenuSubTrigger disabled={pending}>
						<Icon name="globe" />
						<Trans context="account.menu.language">Language</Trans>
					</DropdownMenuSubTrigger>
					<DropdownMenuSubContent>
						<DropdownMenuRadioGroup value={locale} onValueChange={changeLanguage}>
							<DropdownMenuRadioItem value="ar-SA" lang={locale}>
								<Trans>Arabic</Trans>
							</DropdownMenuRadioItem>
							<DropdownMenuRadioItem value="en-US" lang={locale}>
								<Trans>English</Trans>
							</DropdownMenuRadioItem>
						</DropdownMenuRadioGroup>
					</DropdownMenuSubContent>
				</DropdownMenuSub>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuLabel>
						<Trans context="account.menu.theme">Theme</Trans>
					</DropdownMenuLabel>
					<DropdownMenuControl>
						<ThemeChoices />
					</DropdownMenuControl>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={handleLogout}>
					<Icon name="sign-out" />
					<Trans context="account.session.signOut" comment="User menu action to sign out of current account">
						Sign out
					</Trans>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
