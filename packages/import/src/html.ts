import { escapeHtml } from "@reactive-resume/utils/string";
/**
 * Converts a plain-text summary and optional highlights array into an escaped HTML description.
 * Summary becomes a <p> tag, highlights become a <ul> list.
 */
export function toHtmlDescription(summary?: string, highlights?: string[]): string {
	return (summary ? `<p>${escapeHtml(summary)}</p>` : "") + arrayToHtmlList(highlights ?? []);
}

/**
 * Converts an array of plain-text strings into an escaped HTML unordered list.
 */
export function arrayToHtmlList(items: string[]): string {
	if (items.length === 0) return "";
	return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

export const BULLET_PATTERN = /^\s*[-–—•*◦‣·]\s+/;
export const TYPED_HYPHEN_PATTERN = /^\s*-(?=\p{L})/u;

/**
 * Converts plain-text lines into escaped HTML: a <ul> when most lines are bullets, otherwise one <p> per line.
 */
export function toHtml(lines: string[]): string {
	const cleaned = lines.map((line) => line.trim()).filter(Boolean);
	if (cleaned.length === 0) return "";

	const bulleted = cleaned.filter((line) => BULLET_PATTERN.test(line));
	if (bulleted.length >= 2 && bulleted.length * 2 >= cleaned.length) {
		return arrayToHtmlList(cleaned.map((line) => line.replace(BULLET_PATTERN, "")));
	}

	return cleaned.map((line) => `<p>${escapeHtml(line.replace(BULLET_PATTERN, ""))}</p>`).join(""); // nosemgrep
}

export function toHtmlBlocks(lines: readonly string[], recognizeTyped = false): string {
	const blocks: string[] = [];
	let bullets: string[] = [];
	for (let index = 0; index <= lines.length; index++) {
		const line = lines[index] ?? "";
		if (BULLET_PATTERN.test(line)) {
			bullets.push(line.replace(BULLET_PATTERN, ""));
			continue;
		}
		if (recognizeTyped && bullets.length && TYPED_HYPHEN_PATTERN.test(line)) {
			let end = index + 1;
			while (TYPED_HYPHEN_PATTERN.test(lines[end] ?? "")) end++;
			if (BULLET_PATTERN.test(lines[end] ?? "")) {
				for (const item of lines.slice(index, end)) bullets.push(item.replace(TYPED_HYPHEN_PATTERN, ""));
				index = end - 1;
				continue;
			}
		}
		if (bullets.length) {
			blocks.push(arrayToHtmlList(bullets));
			bullets = [];
		}
		blocks.push(toHtml([line]));
	}
	return blocks.join("");
}

/** Word list levels are carried as tabs before the synthetic bullet marker. */
export function toDocxHtml(lines: readonly string[]): string {
	const depth = (line: string) => /^(\t*)•\s+/u.exec(line)?.[1]?.length;
	let index = 0;
	const list = (level: number): string => {
		let html = "<ul>";
		while (index < lines.length) {
			const line = lines[index] ?? "";
			const next = depth(line);
			if (next === undefined || next < level) break;
			index++;
			html += "<li>" + escapeHtml(line.replace(BULLET_PATTERN, ""));
			const nested = depth(lines[index] ?? "");
			if (nested !== undefined && nested > next) html += list(nested);
			html += "</li>";
		}
		return html + "</ul>";
	};
	let html = "";
	while (index < lines.length) {
		const line = lines[index] ?? "";
		const level = depth(line);
		html += level === undefined ? toHtml([lines[index++] ?? ""]) : list(level);
	}
	return html;
}
