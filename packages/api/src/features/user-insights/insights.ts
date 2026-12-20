const day = 86_400_000;
const riyadhDate = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Riyadh",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

export type UserSnapshot = {
	createdAt: Date;
	emailVerified: boolean;
	uiLocale: string | null;
	lastActiveAt: Date | null;
	sessionUpdatedAt: Date | null;
	ipAddress: string | null;
	userAgent: string | null;
	google: boolean;
	credential: boolean;
};

export function deviceFromAgent(agent: string | null) {
	if (!agent) return "unknown";
	if (/iPad|Tablet|PlayBook|Kindle|Silk|Macintosh.*Mobile/i.test(agent)) return "tablet";
	if (/iPhone|iPod|Windows Phone|Mobile/i.test(agent)) return "phone";
	if (/Android/i.test(agent)) return "tablet";
	if (/Windows NT|Macintosh|X11|CrOS|Linux (x86|i686)/i.test(agent)) return "computer";
	return "unknown";
}

export function aggregateUsers(
	users: Iterable<UserSnapshot>,
	now: Date,
	countryForIp: (ip: string | null) => string | null,
) {
	const currentDay = Date.parse(riyadhDate.format(now));
	const monday = currentDay - ((new Date(currentDay).getUTCDay() + 6) % 7) * day;
	const weeks = Array.from({ length: 8 }, (_, index) => ({
		date: new Date(monday - (7 - index) * 7 * day).toISOString().slice(0, 10),
		count: 0,
	}));
	const tiles = { total: 0, new7: 0, previous7: 0, new30: 0, previous30: 0, active7: 0, active30: 0 };
	const attention = { unconfirmed: 0, inactive: 0 };
	const methods = { google: 0, credential: 0 };
	const languages = { arabic: 0, english: 0, unknown: 0 };
	const devices = { computer: 0, phone: 0, tablet: 0, unknown: 0 };
	const countryCounts = new Map<string | null, number>([[null, 0]]);
	let confirmed = 0;
	let returned = 0;

	for (const user of users) {
		const age = now.getTime() - user.createdAt.getTime();
		const activity = Math.max(user.lastActiveAt?.getTime() ?? -Infinity, user.sessionUpdatedAt?.getTime() ?? -Infinity);
		const idle = now.getTime() - (Number.isFinite(activity) ? activity : user.createdAt.getTime());
		tiles.total++;
		if (age >= 0 && age <= 7 * day) tiles.new7++;
		else if (age > 7 * day && age <= 14 * day) tiles.previous7++;
		if (age >= 0 && age <= 30 * day) tiles.new30++;
		else if (age > 30 * day && age <= 60 * day) tiles.previous30++;
		if (Number.isFinite(activity) && idle >= 0 && idle <= 7 * day) tiles.active7++;
		if (Number.isFinite(activity) && idle >= 0 && idle < 30 * day) tiles.active30++;
		if (user.emailVerified) confirmed++;
		else if (age > day) attention.unconfirmed++;
		if (idle >= 30 * day) attention.inactive++;
		if (Number.isFinite(activity) && riyadhDate.format(activity) > riyadhDate.format(user.createdAt)) returned++;
		if (user.google) methods.google++;
		if (user.credential) methods.credential++;
		languages[user.uiLocale === "ar-SA" ? "arabic" : user.uiLocale === "en-US" ? "english" : "unknown"]++;
		devices[deviceFromAgent(user.userAgent)]++;

		const code = countryForIp(user.ipAddress);
		countryCounts.set(code, (countryCounts.get(code) ?? 0) + 1);
		const signupDay = Date.parse(riyadhDate.format(user.createdAt));
		const week = weeks[7 + Math.floor((signupDay - monday) / (7 * day))];
		if (week && age >= 0) week.count++;
	}

	const countries = [...countryCounts].map(([code, count]) => ({ code, count }));
	countries.sort((a, b) => {
		if (a.code === null) return 1;
		if (b.code === null) return -1;
		return b.count - a.count || a.code.localeCompare(b.code);
	});
	return { tiles, weeks, countries, methods, languages, devices, confirmed, returned, attention };
}
