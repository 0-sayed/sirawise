import { countArabicAndLatin } from "@/libs/text-script";

const CONTACT_TOKEN =
	/(?<![\p{L}\p{N}._%+-])(?:mailto:)?[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+|(?:https?:\/\/|www\.)[^\s,;،؛|•·]+|(?<![\p{L}\p{N}.-])(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}(?:[/?#][^\s,;،؛|•·]*)?|\btel:\+?\p{Nd}[\p{Nd}().+ -]*/giu;
const MIN_DOMINANT_SHARE = 0.6;

export function detectCvLanguage(text: string): "ar-SA" | "en-US" | null {
	const letters = text.replace(CONTACT_TOKEN, " ").replace(/\P{L}/gu, "");
	const { arabic, latin } = countArabicAndLatin(letters);
	const total = arabic + latin;
	if (total === 0 || Math.max(arabic, latin) / total < MIN_DOMINANT_SHARE) return null;
	return arabic > latin ? "ar-SA" : "en-US";
}
