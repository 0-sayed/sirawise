import { t } from "@lingui/core/macro";
import { useToggle } from "usehooks-ts";
import { Icon } from "@reactive-resume/ui/components/icon";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
	InputGroupButton,
} from "@reactive-resume/ui/components/input-group";

type PasswordInputProps = Omit<React.ComponentProps<"input">, "type">;

export function PasswordInput(props: PasswordInputProps) {
	const [visible, toggleVisible] = useToggle(false);

	const toggleProps = {
		type: "button" as const,
		onClick: toggleVisible,
		"aria-pressed": visible,
		"aria-label": visible
			? t({ comment: "Accessible label for button that hides a visible password", message: "Hide password" })
			: t({ comment: "Accessible label for button that reveals a masked password", message: "Show password" }),
	};
	return (
		<InputGroup>
			<InputGroupInput dir="ltr" {...props} type={visible ? "text" : "password"} />
			<InputGroupAddon align="inline-end">
				<InputGroupButton {...toggleProps} size="icon-lg" disabled={props.disabled}>
					<Icon name={visible ? "eye-slash" : "eye"} />
				</InputGroupButton>
			</InputGroupAddon>
		</InputGroup>
	);
}
