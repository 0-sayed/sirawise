import type { UiLocale } from "@reactive-resume/utils/locale";
import z from "zod";
import { isUiLocale } from "@reactive-resume/utils/locale";

export const cvIntentSchema = z.enum(["create", "improve"]);
export type CvIntent = z.infer<typeof cvIntentSchema>;

export function cvIntentCallback(intent: CvIntent, locale: UiLocale) {
	return `/dashboard?${new URLSearchParams({ cvIntent: intent, locale })}`;
}

export function readCvIntentCallback(url: URL) {
	if (url.pathname !== "/dashboard" && url.pathname !== "/dashboard/") return;
	const [intent, ...otherIntents] = url.searchParams.getAll("cvIntent");
	const [locale, ...otherLocales] = url.searchParams.getAll("locale");
	const parsed = cvIntentSchema.safeParse(intent);
	if (!parsed.success || !isUiLocale(locale) || otherIntents.length || otherLocales.length) return;
	return { intent: parsed.data, locale };
}
