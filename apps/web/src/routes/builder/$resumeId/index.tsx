import { createFileRoute } from "@tanstack/react-router";
import { EditorShell } from "./-components/editor-shell";

export const Route = createFileRoute("/builder/$resumeId/")({
	// The router build already splits this component, so the route can preload the shell.
	component: EditorShell,
});
