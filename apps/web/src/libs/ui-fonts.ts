/** Await the actual UI faces before the first render or a script switch. CV fonts are independent. */
export async function loadUiFonts() {
	// Both scripts occur in either UI: brand names, account names and user-owned titles stay untranslated.
	const faces = [
		...[400, 500, 600, 700].map((weight) =>
			document.fonts.load(`${weight} 16px "IBM Plex Sans Arabic"`, "المعلومات المهنية"),
		),
		...[400, 500, 600, 700].map((weight) =>
			document.fonts.load(`${weight} 16px "IBM Plex Sans"`, "Career information"),
		),
	];
	try {
		await Promise.all(faces);
	} catch {
		// A failed font download must not prevent account access; the browser retains its normal fallback.
		console.warn("UI fonts could not load; using the browser fallback.");
	}
}
