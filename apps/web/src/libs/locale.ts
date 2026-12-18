import type { MessageDescriptor, Messages } from "@lingui/core";
import type { Locale } from "@reactive-resume/utils/locale";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import Cookies from "js-cookie";
import { defaultLocale, isLocale, resolveUiLocale } from "@reactive-resume/utils/locale";
import { formatUiTimestamp } from "@reactive-resume/utils/ui-format";

export function getInterfaceDateLocale(locale: string) {
	return new Intl.Locale(locale, { numberingSystem: "latn", calendar: "gregory" });
}

export function formatInterfaceDate(value: Date | string, locale: string, options: Intl.DateTimeFormatOptions = {}) {
	return formatUiTimestamp(new Date(value), resolveUiLocale({ saved: locale }), options);
}

const storageKey = "locale";
const messageLoaders = import.meta.glob<{ messages: Messages }>("../../locales/*.po");
const relativeTimeDivisions: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
	{ amount: 31_536_000_000, unit: "year" },
	{ amount: 2_592_000_000, unit: "month" },
	{ amount: 604_800_000, unit: "week" },
	{ amount: 86_400_000, unit: "day" },
	{ amount: 3_600_000, unit: "hour" },
	{ amount: 60_000, unit: "minute" },
];

export const localeMap = {
	"af-ZA": msg`Afrikaans`,
	"am-ET": msg`Amharic`,
	"ar-SA": msg`Arabic`,
	"az-AZ": msg`Azerbaijani`,
	"bg-BG": msg`Bulgarian`,
	"bn-BD": msg`Bengali`,
	"ca-ES": msg`Catalan`,
	"cs-CZ": msg`Czech`,
	"da-DK": msg`Danish`,
	"de-DE": msg`German`,
	"el-GR": msg`Greek`,
	"en-US": msg`English`,
	"en-GB": msg`English (United Kingdom)`,
	"es-ES": msg`Spanish`,
	"fa-IR": msg`Persian`,
	"fi-FI": msg`Finnish`,
	"fr-FR": msg`French`,
	"he-IL": msg`Hebrew`,
	"hi-IN": msg`Hindi`,
	"hu-HU": msg`Hungarian`,
	"id-ID": msg`Indonesian`,
	"it-IT": msg`Italian`,
	"ja-JP": msg`Japanese`,
	"km-KH": msg`Khmer`,
	"kn-IN": msg`Kannada`,
	"ko-KR": msg`Korean`,
	"lt-LT": msg`Lithuanian`,
	"lv-LV": msg`Latvian`,
	"ml-IN": msg`Malayalam`,
	"mr-IN": msg`Marathi`,
	"ms-MY": msg`Malay`,
	"ne-NP": msg`Nepali`,
	"nl-NL": msg`Dutch`,
	"no-NO": msg`Norwegian`,
	"or-IN": msg`Odia`,
	"pl-PL": msg`Polish`,
	"pt-BR": msg`Portuguese (Brazil)`,
	"pt-PT": msg`Portuguese (Portugal)`,
	"ro-RO": msg`Romanian`,
	"ru-RU": msg`Russian`,
	"sk-SK": msg`Slovak`,
	"sl-SI": msg`Slovenian`,
	"sq-AL": msg`Albanian`,
	"sr-SP": msg`Serbian`,
	"sv-SE": msg`Swedish`,
	"ta-IN": msg`Tamil`,
	"te-IN": msg`Telugu`,
	"th-TH": msg`Thai`,
	"tr-TR": msg`Turkish`,
	"uk-UA": msg`Ukrainian`,
	"uz-UZ": msg`Uzbek`,
	"vi-VN": msg`Vietnamese`,
	"zh-CN": msg`Chinese (Simplified)`,
	"zh-TW": msg`Chinese (Traditional)`,
	"zu-ZA": msg`Zulu`,
} satisfies Record<Locale, MessageDescriptor>;

export const resolveLocale = (locale: string): Locale => {
	return isLocale(locale) ? locale : defaultLocale;
};

// Formatter instances are cached by locale and display style.
const relativeTimeFormatters = new Map<string, Intl.RelativeTimeFormat>();

function getRelativeTimeFormatter(locale: string, style: "long" | "short") {
	const key = `${locale}:${style}`;
	let formatter = relativeTimeFormatters.get(key);
	if (!formatter) {
		formatter = new Intl.RelativeTimeFormat(new Intl.Locale(locale, { numberingSystem: "latn" }), {
			style,
			numeric: "auto",
		});
		relativeTimeFormatters.set(key, formatter);
	}
	return formatter;
}

export function formatRelativeTime(value: Date | string, locale: string) {
	const date = value instanceof Date ? value : new Date(value);
	const diffMs = date.getTime() - Date.now();
	if (Number.isNaN(diffMs)) return formatRelativeTimeUnit(0, "second", locale);

	const division = relativeTimeDivisions.find((candidate) => Math.abs(diffMs) >= candidate.amount);

	return division
		? formatRelativeTimeUnit(Math.round(diffMs / division.amount), division.unit, locale)
		: formatRelativeTimeUnit(0, "second", locale);
}

/** Preserve Arabic number/unit inflections and Latin digits while allowing normal text wrapping. */
export function formatRelativeTimeUnit(
	value: number,
	unit: Intl.RelativeTimeFormatUnit,
	locale: string,
	style: "long" | "short" = "long",
) {
	return getRelativeTimeFormatter(locale, style).format(value, unit);
}

export const getLocale = (saved?: unknown) =>
	resolveUiLocale({
		requested: new URLSearchParams(window.location.search).get(storageKey),
		saved,
		cookie: Cookies.get(storageKey),
	});

const loadMessages = async (locale: Locale) => {
	const load = messageLoaders[`../../locales/${locale}.po`];

	if (!load) throw new Error(`Unknown locale: ${locale}`);

	const { messages } = await load();
	return messages;
};

/** UI loads fail visibly; English fallback remains available for inherited document translations only. */
export async function getUiLocaleMessages(locale: import("@reactive-resume/utils/locale").UiLocale) {
	return { locale, locales: locale === "ar-SA" ? "ar-SA-u-nu-latn" : "en-US", messages: await loadMessages(locale) };
}

export async function loadUiLocale(locale: import("@reactive-resume/utils/locale").UiLocale) {
	if (i18n.locale === locale) return;
	i18n.loadAndActivate(await getUiLocaleMessages(locale));
}

export const getLocaleMessages = async (locale: string) => {
	const resolvedLocale = resolveLocale(locale);
	let messages: Messages;

	try {
		messages = await loadMessages(resolvedLocale);
		return { locale: resolvedLocale, messages };
	} catch {
		messages = await loadMessages(defaultLocale);
		return { locale: defaultLocale, messages };
	}
};
