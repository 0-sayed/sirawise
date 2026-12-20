import "./tooling/local/test-ai-guard.mjs";
import { defineConfig, devices } from "@playwright/test";
import { syntheticMailEnvironment } from "./tooling/local/e2e-mail.mjs";

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const baseURL = process.env.APP_URL ?? `http://localhost:${port}`;
const isCI = process.env.CI === "true" || process.env.CI === "1";
const reuseExistingServer = process.env.E2E_REUSE_SERVER === "true";
if (reuseExistingServer && (!process.env.E2E_SMTP_PORT || !process.env.E2E_MAIL_DIRECTORY))
	throw new Error("E2E_REUSE_SERVER requires E2E_SMTP_PORT and E2E_MAIL_DIRECTORY");
const smtpPort = process.env.E2E_SMTP_PORT ?? String(port + 3);

export default defineConfig({
	testDir: "./tests/e2e/specs",
	testIgnore: [
		"**/reviewable-ai*.spec.ts",
		"**/cover-letter-review.spec.ts",
		"**/personal-tools-availability.spec.ts",
		"**/public-design.spec.ts",
		"**/personal-career-tools-design.spec.ts",
	],
	fullyParallel: true,
	forbidOnly: isCI,
	retries: process.env.GITHUB_ACTIONS === "true" ? 1 : 0,
	...(isCI ? { workers: 1 } : {}),
	timeout: 30_000,
	expect: {
		timeout: 10_000,
	},
	reporter: isCI
		? [
				["list"],
				["github"],
				["junit", { outputFile: "test-results/e2e-junit.xml" }],
				// A partition can run several configs; preserve each run for the flaky-test summary.
				["json", { outputFile: `test-results/e2e-results-${process.pid}.json` }],
			]
		: [["list"], ["html", { open: "never" }]],
	use: {
		baseURL,
		actionTimeout: 15_000,
		navigationTimeout: 30_000,
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
		video: isCI ? "off" : "retain-on-failure",
	},
	projects: [
		{
			name: "chromium",
			use: {
				...devices["Desktop Chrome"],
				...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
			},
		},
	],
	webServer: [
		{
			command: "node tests/e2e/mail-capture.mjs",
			port: Number(smtpPort),
			reuseExistingServer,
			env: { E2E_SMTP_PORT: smtpPort, E2E_MAIL_DIRECTORY: process.env.E2E_MAIL_DIRECTORY ?? "test-results/mail" },
		},
		{
			// Run node directly: pnpm >=12.6 moves script children into their own process group,
			// so Playwright's group kill misses the server and the job hangs after the tests finish.
			command: "node apps/server/dist/index.mjs",
			url: `${baseURL}/api/health`,
			reuseExistingServer,
			timeout: 120_000,
			env: {
				...process.env,
				APP_URL: baseURL,
				NODE_ENV: "production",
				...(process.env.TEST_INFERENCE_ISOLATION === "true" ? { ADMIN_EMAILS: "e2e_insights_admin@example.test" } : {}),
				PERSONAL_CAREER_TOOLS_RELEASE_APPROVED: "true",
				PORT: String(port),
				...syntheticMailEnvironment({ E2E_SMTP_PORT: smtpPort }),
			},
		},
	],
});
