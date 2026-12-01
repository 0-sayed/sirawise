import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { betterAuth } from "better-auth";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { SignJWT } from "jose";
import { Pool } from "pg";
import { withDatabasePool } from "@reactive-resume/db/client";
import { env } from "@reactive-resume/env/server";

const fixturePassword = "Synthetic-pass-123"; // gitleaks:allow -- Disposable synthetic account only.
const replacementPassword = "Replacement-pass-123"; // gitleaks:allow -- Disposable synthetic account only.

const mail = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@reactive-resume/email/transport", () => ({ sendEmail: mail.send }));

const cookieOf = (response: Response) =>
	response.headers
		.getSetCookie()
		.map((value) => value.split(";", 1)[0])
		.join("; ");

describe.skipIf(!process.env.COVER_LETTER_TEST_DATABASE_URL)("verified email accounts", () => {
	const name = `t003_auth_${randomUUID().replaceAll("-", "")}`;
	let admin: Pool;
	let pool: Pool;
	let auth: typeof import("./config").auth;
	beforeAll(async () => {
		const databaseUrl = process.env.COVER_LETTER_TEST_DATABASE_URL;
		if (!databaseUrl) throw new Error("Disposable admin database required");
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE DATABASE "${name}"`);
		const url = new URL(databaseUrl);
		url.pathname = `/${name}`;
		pool = new Pool({ connectionString: url.toString() });
		await migrate(drizzle({ client: pool }), {
			migrationsFolder: fileURLToPath(new URL("../../../migrations", import.meta.url)),
		});
		({ auth } = await import("./config"));
	}, 30_000);
	afterAll(async () => {
		await pool?.end();
		if (admin) {
			await admin.query(`DROP DATABASE IF EXISTS "${name}"`);
			await admin.end();
		}
	});
	const request = (path: string, body?: object, cookie = "") =>
		withDatabasePool(pool, () =>
			auth.handler(
				new Request(`${env.APP_URL}/api/auth/${path}`, {
					method: body ? "POST" : "GET",
					headers: { origin: env.APP_URL, "content-type": "application/json", cookie },
					...(body ? { body: JSON.stringify(body) } : {}),
				}),
			),
		);

	it.each([
		["signup", true, true],
		["signup", false, false],
		["signup", undefined, false],
		["link", true, true],
		["link", false, false],
		["link", undefined, false],
		["unverified-local", true, false],
		["return", true, true],
		["return", false, false],
		["return", undefined, false],
	] as const)("validates the raw Google claim for %s (%s)", async (flow, claim, allowed) => {
		const suffix = `${flow}-${claim}`;
		const email = `google-${suffix}@example.test`;
		const subject = `test-google-${suffix}`;
		const google = auth.options.socialProviders.google;
		if (typeof google === "function") throw new Error("Expected a static Google provider");
		const instance = betterAuth({
			...auth.options,
			socialProviders: {
				google: { ...google, enabled: true, clientId: "synthetic-google", clientSecret: "synthetic-google-secret" },
			},
		});
		const provider = (await instance.$context).socialProviders.find(({ id }) => id === "google");
		if (!provider) throw new Error("Missing Google provider");
		const token = await new SignJWT({ sub: subject, email, name: "Synthetic Google User", email_verified: claim })
			.setProtectedHeader({ alg: "HS256" })
			.sign(new TextEncoder().encode("synthetic-signing-key"));
		// Replace Google's code exchange only. The app mapper, callback, and database are real.
		vi.spyOn(provider, "validateAuthorizationCode").mockResolvedValue({ accessToken: "synthetic", idToken: token });
		if (flow !== "signup") {
			const signup = await request("sign-up/email", {
				name: "Local",
				email,
				username: `local-${suffix}`,
				password: fixturePassword,
			});
			expect(signup.status).toBe(200);
			if (flow !== "unverified-local")
				await pool.query('UPDATE "user" SET email_verified = true WHERE email = $1', [email]);
			if (flow === "return")
				await pool.query(
					`INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at)
					 SELECT $1, $1, 'google', id, now(), now() FROM "user" WHERE email = $2`,
					[subject, email],
				);
		}
		const call = (path: string, body?: object, cookie = "") =>
			withDatabasePool(pool, () =>
				instance.handler(
					new Request(`${env.APP_URL}/api/auth/${path}`, {
						method: body ? "POST" : "GET",
						headers: { origin: env.APP_URL, "content-type": "application/json", cookie },
						...(body ? { body: JSON.stringify(body) } : {}),
					}),
				),
			);
		const start = await call("sign-in/social", {
			provider: "google",
			callbackURL: "/dashboard",
			disableRedirect: true,
		});
		expect(start.status, await start.clone().text()).toBe(200);
		const state = new URL((await start.json()).url).searchParams.get("state");
		const callback = await call(`callback/google?code=synthetic&state=${state}`, undefined, cookieOf(start));
		expect(callback.status).toBe(302);
		const destination = new URL(callback.headers.get("location") ?? "", env.APP_URL);
		expect(destination.pathname).toBe(allowed ? "/dashboard" : "/auth/error");
		if (!allowed && flow !== "unverified-local")
			expect(destination.searchParams.get("error")).toBe("google_email_not_verified");
		const session = await (await call("get-session", undefined, cookieOf(callback))).json();
		if (allowed) expect(session.user).toMatchObject({ email, emailVerified: true });
		else expect(session).toBeNull();
		const accounts = await pool.query("SELECT 1 FROM account WHERE provider_id = 'google' AND account_id = $1", [
			subject,
		]);
		expect(accounts.rowCount).toBe(allowed || flow === "return" ? 1 : 0);
		if (!allowed && flow === "signup")
			expect((await pool.query('SELECT 1 FROM "user" WHERE email = $1', [email])).rowCount).toBe(0);
	});

	it("keeps legacy admin columns private and ignores attempts to change them", async () => {
		const email = "privacy@example.test";
		await request("sign-up/email", { name: "Private", email, username: "privacy", password: fixturePassword });
		await pool.query(
			`UPDATE "user" SET email_verified=true,role='admin',banned=true,ban_reason='private reason' WHERE email=$1`,
			[email],
		);
		const login = await request("sign-in/email", { email, password: fixturePassword });
		expect(login.status).toBe(200);
		const cookie = cookieOf(login);
		await request("update-user", { role: "user", banned: false, banReason: "client input" }, cookie);
		const session = await (await request("get-session", undefined, cookie)).json();
		for (const field of ["role", "banned", "banReason", "banExpires"]) expect(session.user).not.toHaveProperty(field);
		expect(session.session).not.toHaveProperty("impersonatedBy");
		expect((await pool.query(`SELECT role,banned,ban_reason FROM "user" WHERE email=$1`, [email])).rows).toEqual([
			{ role: "admin", banned: true, ban_reason: "private reason" },
		]);
		for (const path of ["impersonate-user", "ban-user", "set-role"])
			expect([404, 405]).toContain((await request(`admin/${path}`, {}, cookie)).status);
		expect([404, 405]).toContain((await request("admin/list-users", undefined, cookie)).status);
	});

	it("issues no signup session and requires email proof before password login", async () => {
		mail.send.mockClear();
		const signup = await request("sign-up/email", {
			name: "Synthetic Account",
			email: "alice@example.test",
			password: fixturePassword,
			uiLocale: "ar-SA",
		});
		expect(signup.status, await signup.clone().text()).toBe(200);
		expect((await signup.json()).token).toBeNull();
		expect(await (await request("get-session", undefined, cookieOf(signup))).json()).toBeNull();
		const denied = await request("sign-in/email", { email: "alice@example.test", password: fixturePassword });
		expect(denied.status).toBe(403);
		expect(await denied.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
		expect(mail.send).toHaveBeenCalled();
		const verificationUrl = mail.send.mock.calls[0]?.[0]?.react.props.url;
		expect(typeof verificationUrl).toBe("string");
		const verified = await withDatabasePool(pool, () => auth.handler(new Request(verificationUrl)));
		expect(verified.status).toBeLessThan(400);
		expect(await (await request("get-session", undefined, cookieOf(verified))).json()).toBeNull();
		const login = await request("sign-in/email", { email: "alice@example.test", password: fixturePassword });
		expect(login.status, await login.clone().text()).toBe(200);
		expect(await (await request("get-session", undefined, cookieOf(login))).json()).toMatchObject({
			user: { emailVerified: true, uiLocale: "ar-SA" },
		});
	});

	it("assigns distinct normalized usernames to concurrent email-only signups", async () => {
		const prefixes = ["A", "A", "a+_.-b", "a".repeat(64)];
		const emails = prefixes.map((prefix, index) => `${prefix}@generated${index}.example.test`);
		const responses = await Promise.all(
			emails.map((email) => request("sign-up/email", { name: "CV user", email, password: fixturePassword })),
		);
		for (const response of responses) expect(response.status, await response.clone().text()).toBe(200);
		const users = await Promise.all(responses.map(async (response) => (await response.json()).user));
		expect(new Set(users.map((user) => user.username)).size).toBe(emails.length);
		expect(users.map((user) => user.username)).toEqual([
			expect.stringMatching(/^a-[a-f0-9]{24}$/),
			expect.stringMatching(/^a-[a-f0-9]{24}$/),
			expect.stringMatching(/^a_\.-b-[a-f0-9]{24}$/),
			expect.stringMatching(/^a{39}-[a-f0-9]{24}$/),
		]);
		for (const user of users) expect(user.displayUsername).toBe(user.username);
	});

	it("keeps email-only duplicate responses generic and sends no duplicate signup mail", async () => {
		mail.send.mockClear();
		const body = { name: "CV user", email: "duplicate@example.test", password: fixturePassword, uiLocale: "en-US" };
		const first = await request("sign-up/email", body);
		const again = await request("sign-up/email", body);
		expect(first.status, await first.clone().text()).toBe(200);
		expect(again.status).toBe(200);
		for (const response of [first, again]) {
			const user = expect.objectContaining({
				name: body.name,
				email: body.email,
				emailVerified: false,
				uiLocale: "en-US",
				username: expect.stringMatching(/^duplicate-[a-f0-9]{24}$/),
				displayUsername: expect.stringMatching(/^duplicate-[a-f0-9]{24}$/),
			});
			expect(await response.json()).toEqual({ token: null, user });
			expect(await (await request("get-session", undefined, cookieOf(response))).json()).toBeNull();
		}
		expect(mail.send).toHaveBeenCalledTimes(1);
	});

	it("retains and validates explicit usernames from existing clients", async () => {
		const body = { name: "Legacy", email: "legacy-signup@example.test", password: fixturePassword };
		const invalid = await request("sign-up/email", { ...body, username: "!" });
		expect(invalid.status).toBe(400);
		const explicit = await request("sign-up/email", { ...body, username: "Legacy-Client" });
		expect(explicit.status).toBe(200);
		expect((await explicit.json()).user).toMatchObject({
			username: "legacy-client",
			displayUsername: "legacy-client",
		});
	});
	it("keeps legacy administration columns private and rejects client changes to them", async () => {
		const login = await request("sign-in/email", { email: "alice@example.test", password: fixturePassword });
		expect(login.status).toBe(200);
		const cookie = cookieOf(login);
		const accountId = (await login.json()).user.id;
		await pool.query(
			"UPDATE \"user\" SET role='retained-role', banned=false, ban_reason='private legacy reason', ban_expires=now()+interval '1 day' WHERE id=$1",
			[accountId],
		);
		await pool.query("UPDATE session SET impersonated_by='private-legacy-id' WHERE user_id=$1", [accountId]);
		const freshLogin = await request("sign-in/email", { email: "alice@example.test", password: fixturePassword });
		expect(freshLogin.status).toBe(200);
		const signedInUser = (await freshLogin.json()).user;
		const session = await (await request("get-session", undefined, cookie)).json();
		for (const field of ["role", "banned", "banReason", "banExpires"]) {
			expect(session.user).not.toHaveProperty(field);
			expect(signedInUser).not.toHaveProperty(field);
		}
		expect(session.session).not.toHaveProperty("impersonatedBy");
		const update = await request(
			"update-user",
			{
				name: "Synthetic Account",
				role: "admin",
				banned: true,
				banReason: "forged",
				banExpires: null,
			},
			cookie,
		);
		expect(update.status).toBe(200);
		expect(
			(
				await pool.query(
					'SELECT role,banned,ban_reason,ban_expires IS NOT NULL AS expiry_retained FROM "user" WHERE id=$1',
					[accountId],
				)
			).rows,
		).toEqual([{ role: "retained-role", banned: false, ban_reason: "private legacy reason", expiry_retained: true }]);
	});
	it.each(["SMTP not configured", "SMTP rejected delivery"])(
		"keeps reset responses indistinguishable: %s",
		async (failure) => {
			const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
			mail.send.mockRejectedValueOnce(new Error(failure));
			try {
				const known = await request("request-password-reset", {
					email: "alice@example.test",
					redirectTo: `${env.APP_URL}/auth/reset-password`,
				});
				const unknown = await request("request-password-reset", {
					email: "unknown@example.test",
					redirectTo: `${env.APP_URL}/auth/reset-password`,
				});
				expect(known.status).toBe(200);
				expect(unknown.status).toBe(known.status);
				expect(await known.json()).toEqual(await unknown.json());
			} finally {
				errorSpy.mockRestore();
			}
		},
	);
	it("resets once, revokes sessions and retains enrolled MFA", async () => {
		const login = await request("sign-in/email", { email: "alice@example.test", password: fixturePassword });
		let cookie = cookieOf(login);
		const enroll = await request("two-factor/enable", { password: fixturePassword }, cookie);
		expect(enroll.status, await enroll.clone().text()).toBe(200);
		const { totpURI } = await enroll.json();
		expect(new URL(totpURI).searchParams.get("issuer")).toBe("Sirawise");
		const encoded = new URL(totpURI).searchParams.get("secret");
		const bits = [...(encoded ?? "")]
			.map((char) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0"))
			.join("");
		const secret = Buffer.from(bits.match(/.{8}/g)?.map((byte) => Number.parseInt(byte, 2)) ?? []).toString();
		if (!secret) throw new Error("Missing enrollment secret");
		const otp = await auth.api.generateTOTP({ body: { secret } });
		const enabled = await request("two-factor/verify-totp", { code: otp.code }, cookie);
		expect(enabled.status, await enabled.clone().text()).toBe(200);
		cookie = cookieOf(enabled) || cookie;
		mail.send.mockClear();
		const known = await request("request-password-reset", {
			email: "alice@example.test",
			redirectTo: `${env.APP_URL}/auth/reset-password`,
		});
		const unknown = await request("request-password-reset", {
			email: "unknown@example.test",
			redirectTo: `${env.APP_URL}/auth/reset-password`,
		});
		expect(known.status).toBe(200);
		expect(await known.json()).toEqual(await unknown.json());
		const resetUrl = new URL(mail.send.mock.calls[0]?.[0]?.react.props.url);
		const token = resetUrl.pathname.split("/").at(-1);
		const reset = await request("reset-password", { token, newPassword: replacementPassword });
		expect(reset.status, await reset.clone().text()).toBe(200);
		expect(await (await request("get-session", undefined, cookie)).json()).toBeNull();
		expect(await (await request("get-session", undefined, cookieOf(reset))).json()).toBeNull();
		expect((await request("reset-password", { token, newPassword: "Repeated-pass-123" })).status).toBe(400);
		expect((await request("sign-in/email", { email: "alice@example.test", password: fixturePassword })).status).toBe(
			401,
		);
		const challenge = await request("sign-in/email", { email: "alice@example.test", password: replacementPassword });
		expect(await challenge.json()).toMatchObject({ twoFactorRedirect: true });
		expect(await (await request("get-session", undefined, cookieOf(challenge))).json()).toBeNull();
		const secondOtp = await auth.api.generateTOTP({ body: { secret } });
		const completed = await request("two-factor/verify-totp", { code: secondOtp.code }, cookieOf(challenge));
		expect(completed.status, await completed.clone().text()).toBe(200);
		expect(await (await request("get-session", undefined, cookieOf(completed))).json()).toMatchObject({
			user: { emailVerified: true, twoFactorEnabled: true },
		});
	});
	it("rejects malformed proof, expired reset and disabled guest/mobile paths", async () => {
		expect((await request("verify-email?token=malformed")).status).toBeGreaterThanOrEqual(400);
		mail.send.mockClear();
		await request("request-password-reset", {
			email: "alice@example.test",
			redirectTo: `${env.APP_URL}/auth/reset-password`,
		});
		const token = new URL(mail.send.mock.calls[0]?.[0]?.react.props.url).pathname.split("/").at(-1);
		await pool.query("UPDATE verification SET expires_at = now() - interval '1 second' WHERE identifier = $1", [
			`reset-password:${token}`,
		]);
		expect((await request("reset-password", { token, newPassword: "Expired-pass-123" })).status).toBe(400);
		expect((await request("sign-in/anonymous", {})).status).toBe(403);
		expect(
			(await request("sign-in/phone-number", { phoneNumber: "+966500000000", password: fixturePassword })).status,
		).toBe(404);
	});

	it("resends proof, rejects expired verification, and never creates a session from reused proof", async () => {
		mail.send.mockClear();
		await request("sign-up/email", {
			name: "Resend",
			email: "resend@example.test",
			username: "resend",
			password: fixturePassword,
		});
		const first = mail.send.mock.calls[0]?.[0]?.react.props.url;
		const { SignJWT } = await import("jose");
		const expired = await new SignJWT({ email: "resend@example.test" })
			.setProtectedHeader({ alg: "HS256" })
			.setExpirationTime(Math.floor(Date.now() / 1000) - 10)
			.sign(new TextEncoder().encode(env.AUTH_SECRET));
		expect((await request(`verify-email?token=${expired}`)).status).toBe(401);
		expect(
			(await pool.query('SELECT email_verified FROM "user" WHERE email=$1', ["resend@example.test"])).rows[0]
				.email_verified,
		).toBe(false);
		expect(
			(await request("send-verification-email", { email: "resend@example.test", callbackURL: "/auth/login" })).status,
		).toBe(200);
		expect(mail.send.mock.calls.length).toBe(2);
		const verified = await withDatabasePool(pool, () => auth.handler(new Request(first)));
		expect(verified.status).toBeLessThan(400);
		const reused = await withDatabasePool(pool, () => auth.handler(new Request(first)));
		expect(await (await request("get-session", undefined, cookieOf(reused))).json()).toBeNull();
	});

	it("honors production rate rules and disables signup/email-password routes", async () => {
		const production = betterAuth({ ...auth.options, rateLimit: { ...auth.options.rateLimit, enabled: true } });
		const call = (instance: { handler: (request: Request) => Promise<Response> }, path: string, body: object) =>
			withDatabasePool(pool, () =>
				instance.handler(
					new Request(`${env.APP_URL}/api/auth/${path}`, {
						method: "POST",
						headers: { origin: env.APP_URL, "content-type": "application/json", "x-real-ip": "192.0.2.201" },
						body: JSON.stringify(body),
					}),
				),
			);
		for (let n = 0; n < 3; n++)
			expect(
				(
					await call(production, "request-password-reset", {
						email: "nobody@example.test",
						redirectTo: `${env.APP_URL}/auth/reset-password`,
					})
				).status,
			).toBe(200);
		expect((await call(production, "request-password-reset", { email: "nobody@example.test" })).status).toBe(429);
		const disabled = betterAuth({
			...auth.options,
			emailAndPassword: { ...auth.options.emailAndPassword, enabled: false, disableSignUp: true },
		});
		expect(
			(
				await call(disabled, "sign-up/email", {
					name: "Disabled",
					email: "disabled@example.test",
					username: "disabled",
					password: fixturePassword,
				})
			).status,
		).toBeGreaterThanOrEqual(400);
		expect(
			(await call(disabled, "sign-in/email", { email: "resend@example.test", password: fixturePassword })).status,
		).toBeGreaterThanOrEqual(400);
	});
});
