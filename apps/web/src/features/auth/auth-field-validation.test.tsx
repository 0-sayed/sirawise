// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { RegisterPage } from "./pages/register";
import { getUiLocaleMessages } from "@/libs/locale";

const signUp = vi.hoisted(() => vi.fn());
vi.mock("@/libs/auth/client", () => ({ authClient: { signUp: { email: signUp } } }));
vi.mock("@/features/locale/provider", () => ({ useUiLocale: () => ({ locale: "ar-SA" }) }));
vi.mock("./components/social-auth", () => ({ SocialAuth: () => null }));
vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => vi.fn(),
	useSearch: () => ({}),
	Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

afterEach(cleanup);

it("shows Arabic field errors and focuses the first invalid registration field", async () => {
	i18n.loadAndActivate(await getUiLocaleMessages("ar-SA"));
	render(
		<I18nProvider i18n={i18n}>
			<RegisterPage disableEmailAuth={false} />
		</I18nProvider>,
	);
	const email = screen.getByRole("textbox");
	const form = email.closest("form");
	const password = form?.querySelector<HTMLInputElement>("#register-password");
	if (!form || !password) throw new Error("Missing registration fields");
	fireEvent.change(email, { target: { value: "example" } });
	fireEvent.change(password, { target: { value: "short" } });
	fireEvent.submit(form);
	expect(form.noValidate).toBe(true);
	expect(email).toHaveFocus();
	expect(email).toHaveValue("example");
	expect(email).toHaveAccessibleDescription("أدخل عنوان بريد إلكتروني صالحًا.");
	fireEvent.change(email, { target: { value: "name@example.com" } });
	fireEvent.submit(form);
	expect(password).toHaveFocus();
	expect(password).toHaveValue("short");
	expect(password).toHaveAttribute("aria-invalid", "true");
	expect(signUp).not.toHaveBeenCalled();
});
