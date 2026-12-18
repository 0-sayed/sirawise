const documentLanguageSuffix = /(?: · (?:English|العربية))+$/u;
const documentLanguageLabel = { "en-US": "English", "ar-SA": "العربية" } as const;

/** Use the source title without inherited language labels when generating a new name. */
export function buildDocumentName(name: string, locale?: keyof typeof documentLanguageLabel): string {
	const base = name.replace(documentLanguageSuffix, "");
	return locale ? `${base} · ${documentLanguageLabel[locale]}` : base;
}

/** Library titles omit language labels. Standalone titles keep the last label for context. */
export function displayDocumentName(name: string, context: "library" | "standalone" = "standalone"): string {
	if (context === "library") return name.replace(documentLanguageSuffix, "");
	return name.replace(documentLanguageSuffix, (suffix) => suffix.slice(suffix.lastIndexOf(" · ")));
}
