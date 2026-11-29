import { expect, it } from "vite-plus/test";
import * as policy from "./docx-availability";

it.each([
	["development", true, "http://localhost:3000", undefined, true],
	["development", false, "http://127.0.0.1:3000", undefined, false],
	["development", true, "https://preview.example.com", undefined, false],
	["production", true, "http://localhost:3000", undefined, false],
	["production", true, "https://example.com", "outdated", false],
	["production", false, "https://example.com", "a05-v1", false],
	["production", true, "https://example.com", "a05-v1", true],
] as const)("evaluates %s flag %s at %s with approval %s", (mode, enabled, appUrl, approvedProfile, expected) => {
	expect(policy.isResumeDocxAvailable({ mode, enabled, appUrl, approvedProfile })).toBe(expected);
});
