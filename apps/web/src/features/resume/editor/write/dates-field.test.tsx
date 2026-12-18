// @vitest-environment happy-dom
import type { ResumeDates } from "@reactive-resume/schema/resume/dates";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { messages as arabicMessages } from "../../../../../locales/ar-SA.po";
import { DatesField } from "./dates-field";

beforeEach(() => {
	i18n.load("ar-SA", arabicMessages);
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

describe("DatesField", () => {
	const renderField = (dates: ResumeDates, onChange = vi.fn()) => {
		render(
			<I18nProvider i18n={i18n}>
				<DatesField dates={dates} locale="en-US" format="short" onChange={onChange} />
			</I18nProvider>,
		);
		return onChange;
	};

	it("places a visible label above each date in a range", () => {
		renderField({ start: null, end: null, present: false });
		expect(screen.getByText("Start date", { selector: "label" })).toBeVisible();
		expect(screen.getByText("End date", { selector: "label" })).toBeVisible();
		expect(screen.queryByText("Dates", { selector: "legend" })).not.toBeInTheDocument();
	});

	it("saves and clears readable dates without committing invalid input or the review note", () => {
		const onChange = renderField({ start: "2016-06", end: "2018", present: false, raw: "Summer 2016 - 2018" });
		expect(screen.getByText(/We read "Summer 2016 - 2018"/)).toBeInTheDocument();

		fireEvent.change(screen.getByRole("textbox", { name: "Start date" }), { target: { value: "Jul 2016" } });

		expect(onChange).toHaveBeenLastCalledWith({ start: "2016-07", end: "2018", present: false });

		onChange.mockClear();
		fireEvent.change(screen.getByRole("textbox", { name: "Start date" }), { target: { value: "" } });
		expect(onChange).toHaveBeenCalledWith({ start: null, end: "2018", present: false });

		onChange.mockClear();
		fireEvent.change(screen.getByRole("textbox", { name: "Start date" }), { target: { value: "soon" } });
		expect(onChange).not.toHaveBeenCalled();
	});

	it("opens the month picker from the field and commits a selected month", async () => {
		const onChange = renderField({ start: "2016-06", end: null, present: false });
		fireEvent.click(screen.getByRole("textbox", { name: "Start date" }));
		const month = await screen.findByRole("button", { name: "July" });
		fireEvent.click(month);
		expect(onChange).toHaveBeenCalledWith({ start: "2016-07", end: null, present: false });
	});

	it("formats month samples in UTC", () => {
		const formatter = vi.spyOn(Intl, "DateTimeFormat");
		renderField({ start: "2016-06", end: null, present: false });
		fireEvent.focus(screen.getByRole("textbox", { name: "Start date" }));
		expect(formatter).toHaveBeenCalledWith("en-US", { month: "long", timeZone: "UTC" });
		formatter.mockRestore();
	});

	it("opens the month picker from its calendar button", async () => {
		const onChange = renderField({ start: "2016-06", end: null, present: false });
		const [calendarButton] = screen.getAllByRole("button", { name: "Choose a date." });
		if (!calendarButton) throw new Error("Expected the start date calendar button");
		fireEvent.click(calendarButton);
		fireEvent.click(await screen.findByRole("button", { name: "July" }));
		expect(onChange).toHaveBeenCalledWith({ start: "2016-07", end: null, present: false });
	});

	it("uses the interface's Present label for an ongoing entry in an English CV", () => {
		i18n.activate("ar-SA");
		const onChange = renderField({ start: "2026-04", end: "2026-07", present: true });
		expect(screen.getByRole("switch", { name: "حتى الآن", checked: true })).toBeVisible();
		const [start, end] = screen.getAllByRole("textbox");
		expect(start).toHaveValue("Apr 2026");
		expect(end).toHaveValue("حتى الآن");
		expect(end).toBeDisabled();
		expect(onChange).not.toHaveBeenCalled();
	});

	it("stores no end date when the user marks the entry as ongoing", async () => {
		const onChange = renderField({ start: "2026-04", end: "2026-07", present: false });
		await userEvent.click(screen.getByRole("switch", { name: "Present", checked: false }));
		expect(onChange).toHaveBeenCalledExactlyOnceWith({ start: "2026-04", end: null, present: true });
	});
});
