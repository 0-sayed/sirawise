import "@reactive-resume/ui/style-presets.css";
import { parseLookFragment } from "./look-link";
import { restoreStylePreferences, saveStylePreferences } from "./preferences";

const shared = parseLookFragment(window.location.hash);
if (shared) {
	saveStylePreferences(shared);
	window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
} else restoreStylePreferences();

export { StyleLabWindow } from "./panel-window";
