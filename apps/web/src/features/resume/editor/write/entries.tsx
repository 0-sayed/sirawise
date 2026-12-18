import type { EntryWriter } from "./fields";
import type { Entry } from "./model";
import type { CustomSectionType, RoleItem, Website } from "@reactive-resume/schema/resume/data";
import type { DateFormat, ResumeDates } from "@reactive-resume/schema/resume/dates";
import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { EMPTY_RESUME_DATES } from "@reactive-resume/schema/resume/dates";
import { findEntryOption, fluencyOptions, skillOptions } from "@reactive-resume/schema/resume/entry-options";
import { Button } from "@reactive-resume/ui/components/button";
import { FormControl, FormItem, FormLabel } from "@reactive-resume/ui/components/form";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { PopoverTrigger } from "@reactive-resume/ui/components/popover";
import { generateId } from "@reactive-resume/utils/string";
import { DatesField } from "./dates-field";
import { MoreOptions, TextField, WebsiteField } from "./fields";
import { RichTextEditor } from "./rich-text-editor";
import { ChipInput } from "@/components/input/chip-input";
import { ColorPicker } from "@/components/input/color-picker";
import { IconPicker } from "@/components/input/icon-picker";
import { LanguageField, ProficiencyField } from "@/features/career/information/entry-fields";

export type PageSettings = { locale: string; dateFormat?: DateFormat | undefined };

type FieldSetProps = { entry: Entry; write: EntryWriter; page: PageSettings; locked?: boolean };

type Values = Record<string, unknown> & {
	website?: Website & { inlineLink?: boolean };
	dates?: ResumeDates;
	keywords?: string[];
	roles?: RoleItem[];
	level?: number;
};

const valuesOf = (entry: Entry) => entry as unknown as Values;
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** A text field bound to one entry field. */
function Text({
	entry,
	write,
	field,
	label,
	wide,
	autoFocus,
}: FieldSetProps & { field: string; label: ReactNode; wide?: boolean; autoFocus?: boolean | undefined }) {
	return (
		<TextField
			label={label}
			name={field}
			dir="auto"
			value={str(valuesOf(entry)[field])}
			wide={wide}
			autoFocus={autoFocus}
			data-entry-field={field}
			onChange={(value) =>
				write(field, (target) => {
					target[field] = value;
				})
			}
		/>
	);
}

function Dates({ entry, write, page, single }: FieldSetProps & { single?: boolean }) {
	return (
		<div className="col-span-full" data-entry-field="dates">
			<DatesField
				dates={valuesOf(entry).dates ?? EMPTY_RESUME_DATES}
				single={single}
				locale={page.locale}
				format={page.dateFormat}
				onChange={(dates) =>
					write("dates", (target) => {
						target.dates = dates;
					})
				}
			/>
		</div>
	);
}

function Link({ entry, write }: FieldSetProps) {
	const website = valuesOf(entry).website ?? { url: "", label: "", inlineLink: false };
	return (
		<WebsiteField
			value={website}
			onChange={(value) =>
				write("website", (target) => {
					target.website = value;
				})
			}
		/>
	);
}

function Description({
	entry,
	write,
	locked,
	field = "description",
	label,
	guided = false,
}: FieldSetProps & { field?: string; label?: string | undefined; guided?: boolean }) {
	return (
		<div className="col-span-full grid gap-1.5" data-entry-field={field}>
			<span className="text-[13px] leading-4 font-medium">{label ?? t`Description`}</span>
			<RichTextEditor
				label={label ?? t`Description`}
				disabled={locked ?? false}
				inlineToolbar={guided}
				allowImprove={!guided}
				value={str(valuesOf(entry)[field])}
				onChange={(html) =>
					write(field, (target) => {
						target[field] = html;
					})
				}
			/>
		</div>
	);
}

function Keywords({ entry, write, label }: FieldSetProps & { label: ReactNode }) {
	return (
		<FormItem className="col-span-full">
			<FormLabel>{label}</FormLabel>
			<FormControl
				render={
					<ChipInput
						allowCommas
						value={valuesOf(entry).keywords ?? []}
						onChange={(keywords) =>
							write("keywords", (target) => {
								target.keywords = keywords;
							})
						}
					/>
				}
			/>
		</FormItem>
	);
}

function PresetField({
	entry,
	write,
	field,
	label,
	autoFocus,
}: FieldSetProps & { field: "language" | "fluency" | "proficiency"; label: string; autoFocus?: boolean | undefined }) {
	const onChange = (value: string, level: number) =>
		write(field, (target) => {
			target[field] = value;
			if (field !== "language" && findEntryOption(value, field === "fluency" ? fluencyOptions : skillOptions))
				target.level = level;
		});
	const props = { value: str(valuesOf(entry)[field]), onChange, label, name: field, autoFocus };
	return field === "language" ? (
		<LanguageField {...props} />
	) : (
		<ProficiencyField {...props} kind={field === "fluency" ? "language" : "skill"} />
	);
}

/** The icon printed before the entry, and its colour (blank uses the template's). */
function IconAndColor({ entry, write }: FieldSetProps) {
	const values = valuesOf(entry);
	return (
		<div className="col-span-full flex items-center gap-2">
			<IconPicker
				value={str(values.icon)}
				onChange={(icon: string) =>
					write("icon", (target) => {
						target.icon = icon;
					})
				}
				popoverProps={{ modal: true }}
			/>
			<ColorPicker
				value={str(values.iconColor)}
				onChange={(color) =>
					write("iconColor", (target) => {
						target.iconColor = color;
					})
				}
				trigger={
					<PopoverTrigger
						aria-label={t`Icon colour`}
						className="flex h-9 items-center gap-2 rounded-lg border border-line-2 bg-raised px-2.5 text-sm"
					>
						<span
							className="size-4 rounded-full border border-line-2"
							style={{ backgroundColor: str(values.iconColor) || "currentColor" }}
						/>
						<Trans>Icon colour</Trans>
					</PopoverTrigger>
				}
			/>
		</div>
	);
}

function Roles({ entry, write, page }: FieldSetProps) {
	const roles = valuesOf(entry).roles ?? [];

	const writeRoles = (key: string, mutate: (roles: RoleItem[]) => void) =>
		write(`roles:${key}`, (target) => {
			mutate(target.roles as RoleItem[]);
		});

	return (
		<div className="col-span-full grid gap-3">
			{roles.map((role, index) => (
				<div key={role.id} className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-lg border border-line bg-bg p-3">
					<div className="col-span-full flex items-center justify-between">
						<span className="text-[13px] font-medium text-ink-2">
							<Trans>Role {index + 1}</Trans>
						</span>
						<div className="flex">
							<IconButton
								icon="arrow-up"
								label={t`Move role up`}
								size="icon-sm"
								disabled={index === 0}
								onClick={() =>
									writeRoles(`move-${role.id}`, (list) => list.splice(index - 1, 0, ...list.splice(index, 1)))
								}
							/>
							<IconButton
								icon="arrow-down"
								label={t`Move role down`}
								size="icon-sm"
								disabled={index === roles.length - 1}
								onClick={() =>
									writeRoles(`move-${role.id}`, (list) => list.splice(index + 1, 0, ...list.splice(index, 1)))
								}
							/>
							<IconButton
								icon="trash"
								label={t`Remove role`}
								variant="danger-soft"
								size="icon-sm"
								onClick={() => writeRoles(`remove-${role.id}`, (list) => list.splice(index, 1))}
							/>
						</div>
						<TextField
							label={<Trans>Position</Trans>}
							value={role.position}
							wide
							onChange={(value) =>
								writeRoles(`${role.id}:position`, (list) => {
									const target = list[index];
									if (target) target.position = value;
								})
							}
						/>
						<DatesField
							className="col-span-full"
							dates={role.dates ?? EMPTY_RESUME_DATES}
							locale={page.locale}
							format={page.dateFormat}
							onChange={(dates) =>
								writeRoles(`${role.id}:dates`, (list) => {
									const target = list[index];
									if (target) target.dates = dates;
								})
							}
						/>
						<div className="col-span-full grid gap-1.5">
							<span className="text-[13px] leading-4 font-medium">
								<Trans>Description</Trans>
							</span>
							<RichTextEditor
								label={t`Description of role ${index + 1}`}
								value={role.description}
								onChange={(html) =>
									writeRoles(`${role.id}:description`, (list) => {
										const target = list[index];
										if (target) target.description = html;
									})
								}
							/>
						</div>
					</div>
				</div>
			))}

			<Button
				variant="secondary-accent"
				size="sm"
				className="w-fit"
				onClick={() =>
					writeRoles("add", (list) => {
						list.push({
							id: generateId(),
							position: "",
							period: "",
							dates: { ...EMPTY_RESUME_DATES },
							description: "",
						});
					})
				}
			>
				<Trans>Add role</Trans>
			</Button>
		</div>
	);
}

/** The fields each entry type edits, in a two-column grid. The first field takes focus on a new draft. */
export function EntryFields({
	type,
	autoFocus,
	guided = false,
	...props
}: FieldSetProps & { type: CustomSectionType; autoFocus?: boolean | undefined; guided?: boolean }) {
	switch (type) {
		case "experience":
			return (
				<>
					<Text {...props} field="position" label={<Trans>Position</Trans>} autoFocus={autoFocus} />
					<Text {...props} field="company" label={<Trans>Company</Trans>} />
					{!guided && <Text {...props} field="location" label={<Trans context="workplace">Location</Trans>} wide />}
					<Dates {...props} />
					{!guided && <Link {...props} />}
					<Description {...props} guided={guided} />
					{!guided && <Roles {...props} />}
				</>
			);
		case "education":
			return (
				<>
					<Text {...props} field="school" label={<Trans>School</Trans>} wide autoFocus={autoFocus} />
					<Text {...props} field="degree" label={<Trans>Degree</Trans>} />
					<Text {...props} field="area" label={<Trans>Area of study</Trans>} />
					{!guided && (
						<>
							<Text {...props} field="grade" label={<Trans>Grade</Trans>} />
							<Text {...props} field="location" label={<Trans>Location</Trans>} />
						</>
					)}
					<Dates {...props} />
					{!guided && <Link {...props} />}
					{!guided && <Description {...props} />}
				</>
			);
		case "projects":
			return (
				<>
					<Text
						{...props}
						field="name"
						label={guided ? <Trans>Project name</Trans> : <Trans>Name</Trans>}
						wide
						autoFocus={autoFocus}
					/>
					<Dates {...props} />
					{!guided && <Link {...props} />}
					<Description {...props} guided={guided} label={guided ? t`Project description` : undefined} />
				</>
			);
		case "skills":
			return (
				<>
					<Text {...props} field="name" label={<Trans>Name</Trans>} autoFocus={autoFocus} />
					<PresetField {...props} field="proficiency" label={t`Proficiency`} />
					<Keywords {...props} label={<Trans>Keywords</Trans>} />
					<MoreOptions>
						<IconAndColor {...props} />
					</MoreOptions>
				</>
			);
		case "languages":
			return (
				<>
					<PresetField {...props} field="language" label={t`Language`} autoFocus={autoFocus} />
					<PresetField {...props} field="fluency" label={t`Fluency`} />
				</>
			);
		case "interests":
			return (
				<>
					<Text {...props} field="name" label={<Trans>Name</Trans>} wide autoFocus={autoFocus} />
					<Keywords {...props} label={<Trans>Keywords</Trans>} />
					<MoreOptions>
						<IconAndColor {...props} />
					</MoreOptions>
				</>
			);
		case "awards":
			return (
				<>
					<Text {...props} field="title" label={<Trans>Title</Trans>} autoFocus={autoFocus} />
					<Text {...props} field="awarder" label={<Trans>Awarder</Trans>} />
					<Dates {...props} single />
					<Link {...props} />
					<Description {...props} />
				</>
			);
		case "certifications":
			return (
				<>
					<Text {...props} field="title" label={<Trans>Title</Trans>} autoFocus={autoFocus} />
					<Text {...props} field="issuer" label={<Trans>Issuer</Trans>} />
					<Dates {...props} single />
					<Link {...props} />
					<Description {...props} />
				</>
			);
		case "publications":
			return (
				<>
					<Text {...props} field="title" label={<Trans>Title</Trans>} autoFocus={autoFocus} />
					<Text {...props} field="publisher" label={<Trans>Publisher</Trans>} />
					<Dates {...props} single />
					<Link {...props} />
					<Description {...props} />
				</>
			);
		case "volunteer":
			return (
				<>
					<Text {...props} field="organization" label={<Trans>Organization</Trans>} autoFocus={autoFocus} />
					<Text {...props} field="location" label={<Trans context="workplace">Location</Trans>} />
					<Dates {...props} />
					<Link {...props} />
					<Description {...props} />
				</>
			);
		case "references":
			return (
				<>
					<Text {...props} field="name" label={<Trans>Name</Trans>} autoFocus={autoFocus} />
					<Text {...props} field="position" label={<Trans>Position</Trans>} />
					<Text {...props} field="phone" label={<Trans>Phone</Trans>} wide />
					<Link {...props} />
					<Description {...props} />
				</>
			);
		case "profiles":
			return (
				<>
					<Text {...props} field="network" label={<Trans>Network</Trans>} autoFocus={autoFocus} />
					<Text {...props} field="username" label={<Trans>Username</Trans>} />
					<Link {...props} />
					<MoreOptions>
						<IconAndColor {...props} />
					</MoreOptions>
				</>
			);
		case "summary":
			return <Description {...props} field="content" label={t`Text`} />;
		// Letters are documents of their own; a resume that still carries one hands it over when it saves.
		case "cover-letter":
			return null;
	}
}
