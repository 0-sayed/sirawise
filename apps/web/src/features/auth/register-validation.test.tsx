// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { ForgotPasswordPage } from "./pages/forgot-password";
import { RegisterPage } from "./pages/register";
import { VerifyEmailPage } from "./pages/verify-email";
const state = vi.hoisted(() => ({
	signup: vi.fn(),
	reset: vi.fn(),
	resend: vi.fn(),
	verificationEmail: undefined as string | undefined,
	navigate: vi.fn(),
	locale: "en-US",
	google: false,
}));
vi.mock("@/libs/auth/client", () => ({
	authClient: {
		requestPasswordReset: state.reset,
		sendVerificationEmail: state.resend,
		signUp: { email: state.signup },
	},
}));
vi.mock("@tanstack/react-router", () => ({
	useSearch: ({ from }: { from?: string } = {}) =>
		from === "/auth/verify-email" ? { email: state.verificationEmail } : {},
	useNavigate: () => state.navigate,
	useRouter: () => ({}),
	Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@tanstack/react-query", () => ({
	useQuery: () => ({ data: { google: state.google ? "Google" : undefined } }),
	useQueryClient: () => ({}),
}));
vi.mock("@/libs/orpc/client", () => ({ orpc: { auth: { providers: { list: { queryOptions: () => ({}) } } } } }));
vi.mock("@/libs/root-context", () => ({ sessionQueryKey: [] }));
vi.mock("@/features/locale/provider", () => ({ useUiLocale: () => ({ locale: state.locale }) }));
afterEach(() => {
	cleanup();
	state.google = false;
	state.locale = "en-US";
	state.verificationEmail = undefined;
	vi.clearAllMocks();
	vi.restoreAllMocks();
});
function element(container: HTMLElement, selector: string) {
	const found = container.querySelector(selector);
	if (!found) throw new Error("Missing form element");
	return found;
}
function setup(email = "valid@example.com", consent = true) {
	// Native constraint validation belongs to the browser; exercise the submit handler here.
	vi.spyOn(HTMLFormElement.prototype, "checkValidity").mockReturnValue(true);
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const view = render(
		<I18nProvider i18n={i18n}>
			<RegisterPage disableEmailAuth={false} />
		</I18nProvider>,
	);
	for (const [name, value] of Object.entries({ email, password: "valid-password" }))
		fireEvent.change(element(view.container, `[name="${name}"]`), { target: { value } });
	if (consent) fireEvent.click(element(view.container, 'input[name="consent"]'));
	return view;
}

it("offers Google after email signup and links to the terms", () => {
	state.google = true;
	const view = setup();
	const google = screen.getByRole("button", { name: "Continue with Google" });
	const form = element(view.container, "form");
	expect(form.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(screen.getByRole("link", { name: "Read the terms of use and privacy policy" })).toHaveAttribute(
		"href",
		"/privacy-and-terms",
	);
});

it("requires terms before making an email signup request", () => {
	const view = setup(undefined, false);
	expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
	expect(screen.getByRole("checkbox", { name: "I agree to the terms of use and privacy policy" })).not.toBeChecked();
	expect(screen.getByRole("textbox", { name: "Email address" })).toHaveAttribute("autocomplete", "email");
	expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute("autocomplete", "new-password");
	fireEvent.submit(element(view.container, "form"));
	expect(state.signup).not.toHaveBeenCalled();
	expect(screen.getByRole("checkbox")).toHaveFocus();
	expect(screen.getByRole("alert")).toHaveTextContent("Accept the terms to continue.");
});

it("submits only email credentials and a neutral account label, once while pending", () => {
	state.signup.mockReturnValue(new Promise(() => {}));
	const view = setup();
	expect(view.container.querySelector('input[name="username"], input[name="name"]')).toBeNull();
	const form = element(view.container, "form");
	fireEvent.submit(form);
	fireEvent.submit(form);
	expect(state.signup).toHaveBeenCalledTimes(1);
	expect(state.signup.mock.calls[0]?.[0]).toEqual({
		email: "valid@example.com",
		password: "valid-password",
		name: "CV user",
		uiLocale: "en-US",
		callbackURL: expect.any(String),
	});
});

it.each(["ar-SA", "en-US"])("carries %s from signup into the pending screen and email link", async (locale) => {
	state.locale = locale;
	state.signup.mockResolvedValue({ error: null });
	const view = setup();
	fireEvent.submit(element(view.container, "form"));

	await waitFor(() =>
		expect(state.navigate).toHaveBeenCalledWith({
			to: "/auth/verify-email",
			search: { email: "valid@example.com", locale },
			replace: true,
		}),
	);
	const callback = new URL(state.signup.mock.calls[0]?.[0]?.callbackURL, "https://example.test");
	expect(callback.pathname).toBe("/auth/verify-email");
	expect(callback.searchParams.get("locale")).toBe(locale);
});

it.each([undefined, "valid@example.com"])("shows the account recovery guidance with email %s", (email) => {
	state.verificationEmail = email;
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	render(
		<I18nProvider i18n={i18n}>
			<VerifyEmailPage />
		</I18nProvider>,
	);

	const reset = screen.getByRole("link", { name: "reset your password" });
	expect(reset.getAttribute("href")).toBe("/auth/forgot-password");
	expect(reset.parentElement?.textContent).toBe(
		"If you already have an account, sign in directly or reset your password.",
	);
	expect(state.resend).not.toHaveBeenCalled();
});

it("blocks an email the server rejects before sending sign-up", async () => {
	const view = setup("a@a.a");
	fireEvent.submit(element(view.container, "form"));
	await screen.findByText("Enter a valid email address.");
	expect(state.signup).not.toHaveBeenCalled();
	expect(element(view.container, '[name="email"]')).toHaveAttribute("aria-invalid", "true");
});
it.each([
	["INVALID_EMAIL", "email"],
	["USER_ALREADY_EXISTS", "email"],
	["PASSWORD_TOO_SHORT", "password"],
	["PASSWORD_TOO_LONG", "password"],
])("marks the correct field for %s", async (code, field) => {
	state.signup.mockResolvedValue({ error: { code } });
	const view = setup();
	fireEvent.submit(element(view.container, "form"));
	await waitFor(() => expect(element(view.container, `[name="${field}"]`)).toHaveAttribute("aria-invalid", "true"));
	expect(screen.getByRole("alert")).not.toHaveTextContent("We could not complete");
});

it("rejects invalid reset email before sending a request", async () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const view = render(
		<I18nProvider i18n={i18n}>
			<ForgotPasswordPage />
		</I18nProvider>,
	);
	fireEvent.change(element(view.container, '[name="email"]'), { target: { value: "a@a.a" } });
	fireEvent.submit(element(view.container, "form"));
	await screen.findByText("Enter a valid email address.");
	expect(state.reset).not.toHaveBeenCalled();
});

it("announces an invalid email response when resending a reset link", async () => {
	state.reset.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: "INVALID_EMAIL" } });
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const view = render(
		<I18nProvider i18n={i18n}>
			<ForgotPasswordPage />
		</I18nProvider>,
	);
	fireEvent.change(element(view.container, '[name="email"]'), { target: { value: "valid@example.com" } });
	fireEvent.submit(element(view.container, "form"));
	fireEvent.click(await screen.findByRole("button", { name: "Resend link" }));
	expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email address.");
});
