import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vite-plus/test";
import { createElement } from "react";
import { render } from "react-email";
import { authMessages } from "../auth-messages.generated";
import { authMailMessage, ExistingAccountEmail, ResetPasswordEmail, VerifyEmail, VerifyEmailChange } from "./auth";

describe("transactional auth mail", () => {
	it.each(["ar-SA", "en-US"] as const)(
		"renders existing-account mail with two plain page links in %s",
		async (locale) => {
			const url = "https://example.test/auth/login";
			const resetUrl = "https://example.test/auth/forgot-password";
			const html = await render(createElement(ExistingAccountEmail, { locale, url, resetUrl }));
			expect(html).toContain(`dir="${locale === "ar-SA" ? "rtl" : "ltr"}"`);
			expect([...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1])).toEqual([url, resetUrl]);
			expect(html).toContain(authMailMessage("email.existingAccount.intro", locale));
			expect(html).toContain(authMailMessage("email.existingAccount.outro", locale));
		},
	);
	it("is derived from the copy deck with identical interpolation names", async () => {
		const deck = JSON.parse(
			await readFile(`${process.cwd()}/../../Planning/context/design/copy-deck.json`, "utf8"),
		) as { entries: Array<{ key: string; messages: unknown }> };
		expect(authMessages).toEqual(
			Object.fromEntries(
				deck.entries
					.filter(({ key }) =>
						/^email\.(common|verification|reset|emailChange|existingAccount|passwordResetNotice|privacy)\./.test(key),
					)
					.map(({ key, messages }) => [key, messages]),
			),
		);
		for (const messages of Object.values(authMessages))
			expect(messages["ar-SA"].match(/\{\w+\}/g)?.sort() ?? []).toEqual(
				messages["en-US"].match(/\{\w+\}/g)?.sort() ?? [],
			);
	});
	it.each(["ar-SA", "en-US"] as const)("renders complete verification copy in %s", async (locale) => {
		const element = createElement(VerifyEmail, { url: "https://master.example.test/verify", locale });
		for (const message of await Promise.all([render(element), render(element, { plainText: true })])) {
			expect(message).toContain(authMessages["email.verification.intro"][locale]);
			expect(message).not.toMatch(/\{\w+\}/);
		}
	});
	it.each(["ar-SA", "en-US"] as const)("renders %s without external assets and escapes addresses", async (locale) => {
		for (const template of [VerifyEmail, ResetPasswordEmail, VerifyEmailChange]) {
			const html = await render(
				createElement(template, {
					url: "https://master.example.test/verify?token=synthetic",
					locale,
					previousEmail: "<img src=x>@example.test",
					newEmail: "new@example.test",
				}),
			);
			expect(html).toContain(`lang="${locale}"`);
			expect(html).toContain(`dir="${locale === "ar-SA" ? "rtl" : "ltr"}"`);
			expect(html).toMatch(new RegExp(`<body[^>]*lang="${locale}"[^>]*dir="${locale === "ar-SA" ? "rtl" : "ltr"}"`));
			expect(html).toContain(locale === "ar-SA" ? "سيراوايز" : "Sirawise");
			expect(html).not.toContain("Master CV");
			expect(html).not.toMatch(/fonts\.google|rxresu|<img|<script/);
			expect(html).toContain("<table");
			expect(html).toContain(authMessages["email.common.linkFallback"][locale]);
			expect(html).toMatch(/overflow-wrap:\s*anywhere/);
			expect(html).toContain("https://master.example.test/verify?token=synthetic");
		}
	});
});
