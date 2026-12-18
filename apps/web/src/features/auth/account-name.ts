// These localized labels were saved as the account name by email signup.
const signupPlaceholders = new Set(["cv user", "مستخدم السيرة الذاتية"]);

export function displayAccountName(value?: string) {
	const name = value?.trim();
	return name && !signupPlaceholders.has(name.toLowerCase()) ? name : undefined;
}
