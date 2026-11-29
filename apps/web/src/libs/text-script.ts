export function countArabicAndLatin(text: string) {
	return {
		arabic: text.match(/\p{Script=Arabic}/gu)?.length ?? 0,
		latin: text.match(/\p{Script=Latin}/gu)?.length ?? 0,
	};
}
