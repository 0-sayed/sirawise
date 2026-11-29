import { env } from "@reactive-resume/env/server";

const currentProfile = "a05-v1";
// The owner records the qualified profile here after the A05 viewer matrix passes.
const ownerApproval: { profile?: string } = {};

type DocxPolicy = {
	mode: string | undefined;
	enabled: boolean;
	appUrl: string;
	approvedProfile: string | undefined;
};

export function isResumeDocxAvailable({ mode, enabled, appUrl, approvedProfile }: DocxPolicy): boolean {
	if (!enabled) return false;
	if (mode === "production") return approvedProfile === currentProfile;
	return mode === "development" && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(appUrl).hostname);
}

export const getResumeDocxAvailability = () =>
	isResumeDocxAvailable({
		mode: process.env.NODE_ENV,
		enabled: env.FLAG_ENABLE_DOCX_EXPORT,
		appUrl: env.APP_URL,
		approvedProfile: ownerApproval.profile,
	});
