// @vitest-environment happy-dom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { ImportFileRow } from "./file-row";

describe.each(["ar-SA", "en-US"])("file sizes in %s", (locale) => {
	it.each([
		[0, "0 B"],
		[1, "1 B"],
		[1023, "1023 B"],
		[1024, "1 KB"],
		[1536, "2 KB"],
		[1_572_864, "1.5 MB"],
	])("displays %i bytes as %s", (bytes, label) => {
		i18n.loadAndActivate({ locale, messages: {} });
		const file = new File([new Uint8Array(bytes)], "fictional.docx");

		render(
			<I18nProvider i18n={i18n}>
				<ImportFileRow file={file} />
			</I18nProvider>,
		);

		expect(screen.getByText(label)).toHaveAttribute("dir", "ltr");
	});
});
