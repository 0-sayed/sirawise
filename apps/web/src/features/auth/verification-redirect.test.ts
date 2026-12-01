import { describe, expect, it } from "vite-plus/test";
import { Route as RegisterRoute } from "@/routes/auth/register";
import { Route } from "@/routes/auth/verify-email";

type VerificationInput = {
	context: { flags: { disableEmailAuth: boolean }; session: { user: { id: string } } | null };
	search: { done?: boolean; error?: string; callbackURL?: string; locale?: "ar-SA" | "en-US" };
};
const beforeLoad = Route.options.beforeLoad as (input: VerificationInput) => unknown;

describe("verification callback destination", () => {
	it("sends a signed-in user after verification to the safe callback", () => {
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: { user: { id: "verified-user" } } },
				search: { done: true, callbackURL: "/dashboard/career" },
			}),
		).toThrow(
			expect.objectContaining({
				options: expect.objectContaining({
					href: "/dashboard/career",
					replace: true,
				}),
			}),
		);
	});
	it("defaults a signed-in user to the dashboard when the callback is unsafe", () => {
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: { user: { id: "verified-user" } } },
				search: { done: true, callbackURL: "https://evil.example" },
			}),
		).toThrow(expect.objectContaining({ options: expect.objectContaining({ href: "/dashboard", replace: true }) }));
	});
	it("keeps a signed-out user on login after verification", () => {
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: null },
				search: { done: true, callbackURL: "/dashboard/career" },
			}),
		).toThrow(
			expect.objectContaining({
				options: expect.objectContaining({ to: "/auth/login", search: { callbackURL: "/dashboard/career" } }),
			}),
		);
	});
	it.each(["create", "improve"])("keeps the %s choice and locale after cross-device verification", (intent) => {
		const callbackURL = `/dashboard?cvIntent=${intent}&locale=ar-SA`;
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: null },
				search: { done: true, callbackURL },
			}),
		).toThrow(
			expect.objectContaining({
				options: expect.objectContaining({ to: "/auth/login", search: { callbackURL, locale: "ar-SA" } }),
			}),
		);
	});
	it("uses the explicit verification locale before the locale in the CV choice", () => {
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: null },
				search: { done: true, locale: "en-US", callbackURL: "/dashboard?cvIntent=improve&locale=ar-SA" },
			}),
		).toThrow(
			expect.objectContaining({
				options: expect.objectContaining({
					to: "/auth/login",
					search: { locale: "en-US", callbackURL: "/dashboard?cvIntent=improve&locale=en-US" },
				}),
			}),
		);
	});
	it.each([{}, { done: true, error: "TOKEN_EXPIRED" }])(
		"keeps pending and failed proof on the recovery screen: %j",
		(search) => {
			expect(beforeLoad({ context: { flags: { disableEmailAuth: false }, session: null }, search })).toBeUndefined();
		},
	);
});

it("disabled registration returns to login with its callback and locale retained", () => {
	const beforeRegister = RegisterRoute.options.beforeLoad as (input: {
		context: { session: null; flags: { disableSignups: boolean } };
		search: { callbackURL: string; locale: string };
	}) => unknown;
	const search = { callbackURL: "/dashboard/career", locale: "ar-SA" };
	expect(() => beforeRegister({ context: { session: null, flags: { disableSignups: true } }, search })).toThrow(
		expect.objectContaining({ options: expect.objectContaining({ to: "/auth/login", search, replace: true }) }),
	);
});
