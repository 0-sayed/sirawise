// @vitest-environment happy-dom

import type { UiLocale } from "@reactive-resume/utils/locale";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";

const mocks = vi.hoisted(() => ({
	historyState: {} as Record<string, unknown>,
	callbackURL: "/api/auth/oauth?client_id=client&resource=https%3A%2F%2Fresume.example%2Fmcp&exp=123&sig=456",
	locale: "en-US" as UiLocale,
	navigate: vi.fn(),
	invalidate: vi.fn(),
	email: vi.fn(),
	updateUser: vi.fn(),
	username: vi.fn(),
	social: vi.fn(),
	passkey: vi.fn(),
	verifyTotp: vi.fn(),
	verifyBackupCode: vi.fn(),
	signup: vi.fn(),
	requestPasswordReset: vi.fn(),
	publicClient: { client_name: "Named client" },
	continueOAuth: vi.fn(),
	queryClient: { clear: vi.fn(), invalidateQueries: vi.fn(async () => {}) },
}));

vi.mock("@/features/locale/provider", () => ({ useUiLocale: () => ({ locale: mocks.locale }) }));

vi.mock("@tanstack/react-query", () => ({
	useQuery: ({ queryKey }: { queryKey?: string[] }) => ({
		data:
			queryKey?.[0] === "oauth-client"
				? mocks.publicClient
				: { google: "Google", github: "GitHub", linkedin: "LinkedIn", custom: "SSO", passkey: true },
	}),
	useQueryClient: () => mocks.queryClient,
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@tanstack/react-router", () => ({
	useLocation: () => mocks.historyState,
	useSearch: () => ({ callbackURL: mocks.callbackURL }),
	useRouter: () => ({ navigate: mocks.navigate, invalidate: mocks.invalidate }),
	useNavigate: () => mocks.navigate,
	Link: ({ to, search: _search, ...props }: ComponentProps<"a"> & { to: string; search?: unknown }) => (
		// oxlint-disable-next-line jsx-a11y/anchor-has-content -- The Link mock forwards children through props.
		<a href={to} {...props} />
	),
}));
vi.mock("@/libs/orpc/client", () => ({ orpc: { auth: { providers: { list: { queryOptions: () => ({}) } } } } }));
vi.mock("@/libs/auth/client", () => ({
	authClient: {
		signUp: { email: mocks.signup },
		updateUser: mocks.updateUser,
		requestPasswordReset: mocks.requestPasswordReset,
		oauth2: { continue: mocks.continueOAuth },
		twoFactor: { verifyTotp: mocks.verifyTotp, verifyBackupCode: mocks.verifyBackupCode },
		signIn: { email: mocks.email, username: mocks.username, social: mocks.social, passkey: mocks.passkey },
	},
}));
vi.mock("@reactive-resume/ui/components/toast", () => ({ toast: { add: vi.fn(), close: vi.fn() } }));

import { OAuthConsentPage } from "./pages/consent";
import { ForgotPasswordPage } from "./pages/forgot-password";
import { LoginPage } from "./pages/login";
import { RegisterPage } from "./pages/register";
import { VerifyTwoFactorBackupPage, VerifyTwoFactorPage } from "./pages/verify-2fa";
import { getUiLocaleMessages } from "@/libs/locale";

beforeEach(() => {
	vi.clearAllMocks();
	mocks.historyState = {};
	mocks.callbackURL = "/api/auth/oauth?client_id=client&resource=https%3A%2F%2Fresume.example%2Fmcp&exp=123&sig=456";
	mocks.locale = "en-US";
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	mocks.invalidate.mockResolvedValue(undefined);
	mocks.updateUser.mockResolvedValue({ error: null });
	for (const signIn of [
		mocks.email,
		mocks.username,
		mocks.social,
		mocks.passkey,
		mocks.verifyTotp,
		mocks.verifyBackupCode,
		mocks.signup,
		mocks.continueOAuth,
	])
		signIn.mockResolvedValue({ data: {}, error: null });
});
afterEach(cleanup);

function renderLogin() {
	return render(
		<I18nProvider i18n={i18n}>
			<LoginPage disableEmailAuth={false} disableSignups={false} allowGuestLogin={false} />
		</I18nProvider>,
	);
}

function submitLogin(container: HTMLElement, identifier: string, passwordValue = "password123") {
	const input = container.querySelector('input[name="identifier"]');
	const password = container.querySelector('input[name="password"]');
	const form = container.querySelector("form");
	if (!input || !password || !form) throw new Error("Login form is missing");
	fireEvent.change(input, { target: { value: identifier } });
	fireEvent.change(password, { target: { value: passwordValue } });
	fireEvent.submit(form);
}

it("shows the public client ID when the OAuth application is unnamed", () => {
	mocks.publicClient.client_name = "   ";
	render(
		<I18nProvider i18n={i18n}>
			<OAuthConsentPage oauthQuery="client_id=public-client-123&sig=fixture" email="user@example.test" />
		</I18nProvider>,
	);
	expect(screen.getByText("Unknown application")).toBeVisible();
	expect(screen.getByText("public-client-123")).toHaveAttribute("dir", "ltr");
});

it.each(["TOO_MANY_REQUESTS", "PASSWORD_COMPROMISED", "INVALID_EMAIL_OR_PASSWORD"])(
	"marks the password invalid only for a password error (%s)",
	async (code) => {
		mocks.email.mockResolvedValueOnce({ error: { code } });
		const { container } = renderLogin();
		submitLogin(container, "user@example.test");
		const summary = await screen.findByRole("alert");
		expect(summary).toHaveFocus();
		const password = container.querySelector('input[name="password"]');
		if (code === "PASSWORD_COMPROMISED") expect(password).toHaveAttribute("aria-invalid", "true");
		else expect(password).not.toHaveAttribute("aria-invalid");
		if (code === "INVALID_EMAIL_OR_PASSWORD")
			expect(within(summary).getByRole("link")).toHaveAttribute("href", "#login-password");
	},
);

it("keeps the interface locale when sign-in requires email verification", async () => {
	mocks.email.mockResolvedValueOnce({ error: { code: "EMAIL_NOT_VERIFIED" } });
	const { container } = renderLogin();
	submitLogin(container, "user@example.test");
	await waitFor(() =>
		expect(mocks.navigate).toHaveBeenCalledWith({
			to: "/auth/verify-email",
			search: { email: "user@example.test", callbackURL: mocks.callbackURL, locale: "en-US" },
			replace: true,
		}),
	);
	expect(mocks.updateUser).not.toHaveBeenCalled();
});

it.each([undefined, "candidate@example.test"])(
	"acknowledges email verification without signing in when callback email is %s",
	(verifiedEmail) => {
		mocks.historyState = { verifiedEmailNotice: true, verifiedEmail };
		const { container } = renderLogin();
		expect(screen.getByRole("heading", { name: "Email address verified" })).toBeVisible();
		expect(container.querySelector('input[name="identifier"]')).toHaveValue(verifiedEmail ?? "");
		expect(mocks.email).not.toHaveBeenCalled();
	},
);

it.each([
	["ar-SA", "en-US"],
	["en-US", "ar-SA"],
] as const)("saves the active %s interface over %s before opening the dashboard", async (locale, savedLocale) => {
	mocks.locale = locale;
	mocks.callbackURL = "/dashboard";
	mocks.email.mockResolvedValueOnce({ data: { user: { uiLocale: savedLocale } }, error: null });
	let finish: (() => void) | undefined;
	mocks.updateUser.mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = () => resolve({ error: null });
			}),
	);
	const { container } = renderLogin();
	submitLogin(container, "user@example.test");
	await waitFor(() => expect(mocks.updateUser).toHaveBeenCalledExactlyOnceWith({ uiLocale: locale }));
	expect(mocks.navigate).not.toHaveBeenCalled();
	finish?.();
	await waitFor(() =>
		expect(mocks.navigate).toHaveBeenCalledWith({ href: "/dashboard", reloadDocument: false, replace: true }),
	);
});

it("opens the dashboard when sign-in succeeds and the locale update fails", async () => {
	mocks.locale = "ar-SA";
	mocks.callbackURL = "/dashboard";
	mocks.email.mockResolvedValueOnce({ data: { user: { uiLocale: "en-US" } }, error: null });
	mocks.updateUser.mockResolvedValueOnce({ error: { code: "FAILED_TO_UPDATE_USER" } });
	const { container } = renderLogin();
	submitLogin(container, "user@example.test");

	await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
	expect(mocks.queryClient.invalidateQueries).toHaveBeenCalled();
});

it.each(["TOO_MANY_REQUESTS", "INVALID_EMAIL"])(
	"marks the reset email invalid only for an invalid-email response (%s)",
	async (code) => {
		mocks.requestPasswordReset.mockResolvedValueOnce({ error: { code } });
		const { container } = render(
			<I18nProvider i18n={i18n}>
				<ForgotPasswordPage />
			</I18nProvider>,
		);
		const email = screen.getByRole("textbox");
		fireEvent.change(email, { target: { value: "user@example.test" } });
		const form = container.querySelector("form");
		if (!form) throw new Error("Reset form is missing");
		fireEvent.submit(form);
		await screen.findByRole("alert");
		if (code === "INVALID_EMAIL") expect(email).toHaveAttribute("aria-invalid", "true");
		else expect(email).not.toHaveAttribute("aria-invalid");
	},
);

it.each(["en-US", "ar-SA"] as const)(
	"keeps the sign-in email label accessible in %s with validation",
	async (locale) => {
		i18n.loadAndActivate(await getUiLocaleMessages(locale));
		const { container } = renderLogin();
		const name = locale === "en-US" ? "Email address" : "البريد الإلكتروني";
		const email = screen.getByRole("textbox", { name });
		expect(screen.getByLabelText(name, { exact: true })).toBe(email);
		expect(email).toHaveAttribute("autocomplete", "section-login username webauthn");
		expect(container.querySelector('input[name="password"]')).toHaveAttribute(
			"autocomplete",
			"section-login current-password",
		);
		submitLogin(container, "a@a.a");
		await waitFor(() => expect(email).toHaveAttribute("aria-invalid", "true"));
		expect(screen.getByRole("textbox", { name })).toBe(email);
		expect(mocks.email).not.toHaveBeenCalled();
	},
);

describe("OAuth callback after sign-in", () => {
	it("continues account creation only after verified password sign-in", async () => {
		mocks.callbackURL += "&prompt=create";
		mocks.continueOAuth.mockResolvedValue({ data: { redirect: true, url: "/auth/consent" }, error: null });
		const { container } = renderLogin();
		submitLogin(container, "john@example.com");
		await waitFor(() =>
			expect(mocks.continueOAuth).toHaveBeenCalledWith({ created: true, oauth_query: mocks.callbackURL.split("?")[1] }),
		);
		expect(mocks.email.mock.calls[0]?.[0]).not.toHaveProperty("oauth_query");
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("accepts a legacy password and prevents duplicate sign-in until a failed request finishes", async () => {
		let finish: (() => void) | undefined;
		mocks.email.mockReturnValue(
			new Promise((resolve) => {
				finish = () => resolve({ error: { message: "Invalid credentials" } });
			}),
		);
		const { container } = renderLogin();
		const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Sign in" });
		submitLogin(container, "john@example.com", "old123");
		await waitFor(() => expect(mocks.email).toHaveBeenCalledOnce());
		expect(mocks.email).toHaveBeenCalledWith(expect.objectContaining({ password: "old123" }));
		expect(submit.disabled).toBe(true);
		fireEvent.click(submit);
		expect(mocks.email).toHaveBeenCalledOnce();
		finish?.();
		await waitFor(() => expect(submit.disabled).toBe(false));
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it.each(["john@example.com", "john"])(
		"resumes the signed server callback after email/username sign-in (%s)",
		async (identifier) => {
			const { container } = renderLogin();
			submitLogin(container, identifier);
			await waitFor(() =>
				expect(mocks.navigate).toHaveBeenCalledWith({ href: mocks.callbackURL, reloadDocument: true, replace: true }),
			);
		},
	);

	it("shows Google sign-in when the server lists it", () => {
		renderLogin();
		expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
	});

	it.each(["GitHub", "LinkedIn", "SSO"])("keeps unapproved %s sign-in hidden", (label) => {
		renderLogin();
		expect(screen.queryByRole("button", { name: label })).toBeNull();
		expect(mocks.social).not.toHaveBeenCalled();
	});

	it("resumes the callback after passkey sign-in", async () => {
		renderLogin();
		fireEvent.click(screen.getByRole("button", { name: "Passkey" }));
		await waitFor(() =>
			expect(mocks.navigate).toHaveBeenCalledWith({ href: mocks.callbackURL, reloadDocument: true, replace: true }),
		);
	});

	it.each(["john@example.com", "john"])(
		"leaves MFA navigation to the auth client without a competing route change (%s)",
		async (identifier) => {
			const signIn = identifier.includes("@") ? mocks.email : mocks.username;
			signIn.mockResolvedValueOnce({ data: { twoFactorRedirect: true }, error: null });
			const { container } = renderLogin();
			submitLogin(container, identifier);
			await waitFor(() => expect(signIn).toHaveBeenCalledOnce());
			await waitFor(() =>
				expect(screen.getByRole<HTMLButtonElement>("button", { name: "Sign in" }).disabled).toBe(false),
			);
			expect(mocks.navigate).not.toHaveBeenCalled();
			expect(mocks.continueOAuth).not.toHaveBeenCalled();
			expect(mocks.updateUser).not.toHaveBeenCalled();
			expect(mocks.queryClient.clear).not.toHaveBeenCalled();
		},
	);

	it("lets the provider finish its validated redirect after fresh authentication", async () => {
		mocks.email.mockResolvedValueOnce({
			data: { redirect: true, url: "http://127.0.0.1:1234/callback?code=code" },
			error: null,
		});
		const { container } = renderLogin();
		submitLogin(container, "john@example.com");
		await waitFor(() =>
			expect(mocks.email).toHaveBeenCalledWith(
				expect.objectContaining({ oauth_query: mocks.callbackURL.split("?")[1] }),
			),
		);
		expect(mocks.navigate).not.toHaveBeenCalled();
	});
});

describe("OAuth callback after two-factor verification", () => {
	it.each(["82cNKqaOiN", "82cNK-qaOiN"])("submits a complete backup code entered as %s", async (code) => {
		const { container } = render(
			<I18nProvider i18n={i18n}>
				<VerifyTwoFactorBackupPage />
			</I18nProvider>,
		);
		const input = container.querySelector<HTMLInputElement>('input[name="code"]');
		const form = container.querySelector("form");
		if (!input || !form) throw new Error("Verification form is missing");
		expect(input.maxLength).toBeGreaterThanOrEqual(code.length);
		fireEvent.change(input, { target: { value: code } });
		fireEvent.submit(form);
		await waitFor(() =>
			expect(mocks.verifyBackupCode).toHaveBeenCalledWith(
				expect.objectContaining({ code: "82cNK-qaOiN", trustDevice: false }),
			),
		);
	});

	it.each([false, true])("trusts the device only when selected (backup: %s)", async (backup) => {
		const { container } = render(
			<I18nProvider i18n={i18n}>{backup ? <VerifyTwoFactorBackupPage /> : <VerifyTwoFactorPage />}</I18nProvider>,
		);
		const input = container.querySelector('input[name="code"]');
		const checkbox = screen.getByRole("checkbox", { name: "Trust this device for 30 days" });
		const form = container.querySelector("form");
		if (!input || !form) throw new Error("Verification form is missing");

		fireEvent.change(input, { target: { value: backup ? "82cNK-qaOiN" : "123456" } });
		fireEvent.click(checkbox);
		fireEvent.submit(form);
		await waitFor(() =>
			expect(backup ? mocks.verifyBackupCode : mocks.verifyTotp).toHaveBeenCalledWith(
				expect.objectContaining({ code: backup ? "82cNK-qaOiN" : "123456", trustDevice: true }),
			),
		);
	});

	it.each([false, true])("resumes the callback after verifying a code (backup: %s)", async (backup) => {
		const { container } = render(
			<I18nProvider i18n={i18n}>{backup ? <VerifyTwoFactorBackupPage /> : <VerifyTwoFactorPage />}</I18nProvider>,
		);
		const input = container.querySelector('input[name="code"]');
		const form = container.querySelector("form");
		if (!input || !form) throw new Error("Verification form is missing");
		fireEvent.change(input, { target: { value: backup ? "abcde12345" : "123456" } });
		fireEvent.submit(form);
		await waitFor(() =>
			expect(mocks.navigate).toHaveBeenCalledWith({ href: mocks.callbackURL, reloadDocument: true, replace: true }),
		);
	});
});

describe("OAuth account creation", () => {
	it("rejects a seven-character new password before contacting auth", async () => {
		const { container } = render(
			<I18nProvider i18n={i18n}>
				<RegisterPage disableEmailAuth={false} />
			</I18nProvider>,
		);
		for (const [name, value] of Object.entries({
			email: "new@example.com",
			password: "1234567",
		})) {
			const input = container.querySelector(`input[name="${name}"]`);
			if (!input) throw new Error(`Missing ${name} field`);
			fireEvent.change(input, { target: { value } });
		}
		// happy-dom does not activate the native input for Base UI's forwarded PointerEvent.
		const consent = container.querySelector<HTMLInputElement>('input[name="consent"]');
		if (!consent) throw new Error("Missing native consent control");
		fireEvent.click(consent);
		expect(consent.checked).toBe(true);
		const form = container.querySelector("form");
		if (!form) throw new Error("Missing registration form");
		fireEvent.submit(form);
		expect(container.querySelector<HTMLInputElement>('input[name="password"]')?.minLength).toBe(8);
		await waitFor(() => expect(screen.getByRole("alert")).toBeDefined());
		expect(mocks.signup).not.toHaveBeenCalled();
	});
	it("preserves a create callback through verification and waits for normal login", async () => {
		mocks.callbackURL += "&prompt=create";
		mocks.signup.mockResolvedValueOnce({ data: { token: "session" }, error: null });
		mocks.continueOAuth.mockResolvedValueOnce({
			data: { redirect: true, url: "/api/auth/oauth?sig=next" },
			error: null,
		});
		const { container } = render(
			<I18nProvider i18n={i18n}>
				<RegisterPage disableEmailAuth={false} />
			</I18nProvider>,
		);
		for (const [name, value] of Object.entries({
			email: "new@example.com",
			password: "password123",
		})) {
			const input = container.querySelector(`input[name="${name}"]`);
			if (!input) throw new Error(`Missing ${name} field`);
			fireEvent.change(input, { target: { value } });
		}
		// happy-dom does not activate the native input for Base UI's forwarded PointerEvent.
		const consent = container.querySelector<HTMLInputElement>('input[name="consent"]');
		if (!consent) throw new Error("Missing native consent control");
		fireEvent.click(consent);
		expect(consent.checked).toBe(true);
		const form = container.querySelector("form");
		if (!form) throw new Error("Missing registration form");
		fireEvent.submit(form);
		await waitFor(() =>
			expect(mocks.navigate).toHaveBeenCalledWith({
				to: "/auth/verify-email",
				search: { email: "new@example.com", callbackURL: mocks.callbackURL, locale: "en-US" },
				replace: true,
			}),
		);
		expect(mocks.continueOAuth).not.toHaveBeenCalled();
		expect(mocks.signup.mock.calls[0]?.[0]).not.toHaveProperty("oauth_query");
		expect(mocks.signup).toHaveBeenCalledWith(expect.objectContaining({ name: "CV user" }));
	});
});

describe("unavailable account methods remain unavailable", () => {
	it("hides disabled email forms and sign-up entry", () => {
		const login = render(
			<I18nProvider i18n={i18n}>
				<LoginPage disableEmailAuth={true} disableSignups={true} allowGuestLogin={false} />
			</I18nProvider>,
		);
		expect(login.container.querySelector('input[name="identifier"]')).toBeNull();
		expect(screen.queryByRole("link", { name: "Create an account" })).toBeNull();
		login.unmount();
		const registration = render(
			<I18nProvider i18n={i18n}>
				<RegisterPage disableEmailAuth={true} />
			</I18nProvider>,
		);
		expect(registration.container.querySelector("form")).toBeNull();
		expect(mocks.signup).not.toHaveBeenCalled();
	});
});
