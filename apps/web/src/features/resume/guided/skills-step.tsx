import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId, useRef, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { useCurrentBuilderResumeSelector, useUpdateResumeData } from "../builder/draft";
import { TextField, useEntryWriter } from "../editor/write/fields";
import { appendBuiltinEntry, createEntry } from "../editor/write/model";
import { GuidedEntryList } from "./entry-list";
import { skillKey, suggestSkills } from "./skill-suggestions";

export function GuidedSkills({ locked }: { locked: boolean }) {
	const { basics, metadata, sections } = useCurrentBuilderResumeSelector((resume) => resume.data);
	const update = useUpdateResumeData();
	const [custom, setCustom] = useState("");
	const hintId = useId();
	const input = useRef<HTMLInputElement>(null);
	const names = sections.skills.items.map(({ name }) => name);
	const suggestions = suggestSkills(basics.headline, metadata.page.locale, names);
	const duplicate = (name: string) => names.some((current) => skillKey(current) === skillKey(name));

	function add(name: string) {
		if (!name.trim() || locked) return;
		const key = skillKey(name);
		update(
			(draft) => {
				if (draft.sections.skills.items.some((item) => skillKey(item.name) === key)) return;
				appendBuiltinEntry(draft, "skills", { ...createEntry("skills"), name: name.trim() });
			},
			{ newStep: true },
		);
	}

	function addCustom() {
		if (!custom.trim() || duplicate(custom)) return;
		add(custom);
		setCustom("");
	}

	return (
		<div className="grid min-w-0 gap-4">
			{!locked && suggestions.length > 0 && (
				<section aria-labelledby="guided-suggested-skills" className="grid gap-2">
					<h2 id="guided-suggested-skills" className="type-section">
						<Trans>Suggested skills for your job title</Trans>
					</h2>
					<p className="type-body text-ink-2">
						<Trans>Select only the skills you have.</Trans>
					</p>
					<div className="flex flex-wrap gap-2">
						{suggestions.map((name) => (
							<Button
								key={name}
								variant="control"
								size="chip"
								onClick={(event) => {
									if (event.detail === 0) {
										const chip = event.currentTarget;
										const next = chip.nextElementSibling ?? chip.previousElementSibling ?? input.current;
										if (next instanceof HTMLElement) next.focus();
									}
									add(name);
								}}
							>
								<Icon name="plus" />
								<bdi lang={metadata.page.locale}>{name}</bdi>
							</Button>
						))}
					</div>
				</section>
			)}
			{!locked && (
				<div className="grid gap-1">
					<div className="flex items-start gap-2">
						<div className="min-w-0 flex-1">
							<TextField
								ref={input}
								label={<Trans>Custom skill</Trans>}
								name="custom-skill"
								dir="auto"
								value={custom}
								onChange={setCustom}
								validate={(value) => (value.trim() && duplicate(value) ? t`This skill is already listed.` : undefined)}
								showValidation
								onKeyDown={(event) => {
									if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
									event.preventDefault();
									addCustom();
								}}
							/>
						</div>
						<Button
							variant="secondary-accent"
							className="self-end"
							aria-disabled={!custom.trim() || duplicate(custom)}
							aria-describedby={!custom.trim() ? hintId : undefined}
							onClick={addCustom}
						>
							<Icon name="plus" />
							<Trans>Add skill</Trans>
						</Button>
					</div>
					{!custom.trim() && (
						<p id={hintId} className="type-metadata text-ink-2">
							<Trans context="guided.skills.nameFirst">Enter a skill name to add it.</Trans>
						</p>
					)}
				</div>
			)}
			<GuidedEntryList
				type="skills"
				locked={locked}
				onDelete={() => input.current?.focus()}
				renderFields={(entry) => {
					if (!("name" in entry)) return null;
					return <SkillName id={entry.id} name={entry.name} locked={locked} />;
				}}
			/>
		</div>
	);
}

function SkillName({ id, name, locked }: { id: string; name: string; locked: boolean }) {
	const write = useEntryWriter("skills", id);
	const skills = useCurrentBuilderResumeSelector((resume) => resume.data.sections.skills.items);
	const [edit, setEdit] = useState<{ source: string; value: string }>();
	const value = edit?.source === name ? edit.value : name;
	const duplicate = skills.some((skill) => skill.id !== id && skillKey(skill.name) === skillKey(value));

	function save() {
		if (locked || !value.trim() || duplicate) return;
		write("name", (entry) => {
			entry.name = value.trim();
		});
		setEdit(undefined);
	}

	return (
		<div className="col-span-full grid gap-2">
			<TextField
				label={<Trans>Skill name</Trans>}
				dir="auto"
				value={value}
				disabled={locked}
				onChange={(value) => setEdit({ source: name, value })}
				onBlur={save}
				validate={() => (duplicate ? t`This skill is already listed.` : undefined)}
				showValidation
				onKeyDown={(event) => {
					if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
					event.preventDefault();
					save();
				}}
			/>
		</div>
	);
}
