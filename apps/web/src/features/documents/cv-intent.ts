import type { UiLocale } from "@reactive-resume/utils/locale";
import z from "zod";
import { isUiLocale } from "@reactive-resume/utils/locale";

export const cvIntentSchema = z.enum(["create", "improve"]);
export type CvIntent = z.infer<typeof cvIntentSchema>;

export function cvIntentCallback(intent: CvIntent, locale: UiLocale, path: "/cv/start" | "/dashboard" = "/cv/start") {
	return `${path}?${new URLSearchParams({ cvIntent: intent, locale })}`;
}

type CvIntentCallback = { intent: CvIntent; locale: UiLocale; path: "/cv/start" | "/dashboard" };

export function readCvIntentCallback(url: URL): CvIntentCallback | undefined {
	const path = url.pathname.replace(/\/$/, "");
	if (path !== "/dashboard" && path !== "/cv/start") return;
	const [intent, ...otherIntents] = url.searchParams.getAll("cvIntent");
	const [locale, ...otherLocales] = url.searchParams.getAll("locale");
	const parsed = cvIntentSchema.safeParse(intent);
	if (!parsed.success || !isUiLocale(locale) || otherIntents.length || otherLocales.length) return;
	return { intent: parsed.data, locale, path };
}
