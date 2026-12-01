import { expect, it } from "vite-plus/test";
import { prepareImportSelection } from "./payload";

it("removes Word contact values while preserving the selected career facts", () => {
	const contacts = ["Nora Example", "0000000000", "+966 00 000 0000", "nora@example.test"];
	const source = `${contacts.join("\n")}\nDesigned fictional build tools for Example Systems.`;
	const selected = prepareImportSelection({ section: "experience", text: source, contactValues: contacts });
	for (const value of contacts) expect(selected.text).not.toContain(value);
	expect(selected.text).toContain("Designed fictional build tools for Example Systems.");
});

it("rejects a contact list above the selection limit", () => {
	expect(() =>
		prepareImportSelection({
			section: "experience",
			text: "Built tools",
			contactValues: Array.from({ length: 101 }, (_, index) => `Fictional contact ${index}`),
		}),
	).toThrow();
});
