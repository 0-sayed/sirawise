import type { IconName } from "./icon";
import { interfaceIconNames } from "./icon";

export const phosphorStyles = ["thin", "light", "regular", "bold", "fill", "duotone"] as const;
export type PhosphorStyle = (typeof phosphorStyles)[number];

// Shared semantic names match the Phosphor names. Keep any future aliases here.
const aliases: Partial<Record<IconName, string>> = {};
export const phosphorGlyphs = Object.fromEntries(
	interfaceIconNames.map((name) => [name, aliases[name] ?? name]),
) as Record<IconName, string>;
