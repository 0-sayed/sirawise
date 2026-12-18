import { describe, expect, it } from "vite-plus/test";
import { Route as RegisterRoute } from "@/routes/auth/register";
import { Route } from "@/routes/auth/verify-email";

type VerificationInput = {
	context: { flags: { disableEmailAuth: boolean }; session: { user: { emailVerified: boolean } } | null };
	search: { done?: boolean; error?: string; email?: string; callbackURL?: string; locale?: "ar-SA" | "en-US" };
};
const beforeLoad = Route.options.beforeLoad as (input: VerificationInput) => unknown;
const redirectState = (input: VerificationInput) => {
	try {
		beforeLoad(input);
	} catch (error) {
		return (error as { options: { state: (previous: object) => unknown } }).options.state({});
	}
	throw new Error("Expected verification to redirect");
};

describe("verification callback destination", () => {
	it("sends a signed-in user after verification to the safe callback", () => {
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: { user: { emailVerified: true } } },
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
		expect(
			redirectState({
				context: { flags: { disableEmailAuth: false }, session: { user: { emailVerified: true } } },
				search: { done: true, callbackURL: "/dashboard/career" },
			}),
		).toEqual({ verifiedEmailNotice: true });
	});
	it("defaults a signed-in user to the dashboard when the callback is unsafe", () => {
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: { user: { emailVerified: true } } },
				search: { done: true, callbackURL: "https://evil.example" },
			}),
		).toThrow(expect.objectContaining({ options: expect.objectContaining({ href: "/dashboard", replace: true }) }));
	});
	it("keeps unverified sessions on sign-in and leaves absent email blank", () => {
		expect(
			redirectState({
				context: { flags: { disableEmailAuth: false }, session: { user: { emailVerified: false } } },
				search: { done: true },
			}),
		).toEqual({ verifiedEmailNotice: true, verifiedEmail: undefined });
	});
	it("keeps a signed server callback intact for document navigation after the success cue", () => {
		const callbackURL = "/api/auth/oauth?sig=example&exp=123";
		expect(
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: { user: { emailVerified: true } } },
				search: { done: true, callbackURL, locale: "ar-SA" },
			}),
		).toEqual({ verifiedServerCallback: callbackURL });
	});
	it("keeps a signed-out user on login after verification", () => {
		expect(() =>
			beforeLoad({
				context: { flags: { disableEmailAuth: false }, session: null },
				search: { done: true, callbackURL: "/dashboard/career", email: "candidate@example.test" },
			}),
		).toThrow(
			expect.objectContaining({
				options: expect.objectContaining({
					to: "/auth/login",
					search: { callbackURL: "/dashboard/career" },
				}),
			}),
		);
		expect(
			redirectState({
				context: { flags: { disableEmailAuth: false }, session: null },
				search: { done: true, callbackURL: "/dashboard/career", email: "candidate@example.test" },
			}),
		).toEqual({ verifiedEmailNotice: true, verifiedEmail: "candidate@example.test" });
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
