import { expect, it, vi } from "vite-plus/test";
import { recordSessionActivity } from "./session-activity";

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("@reactive-resume/db/client", () => ({ db: { execute } }));

it("records the session timestamp without letting a failed write break authentication", async () => {
	execute.mockRejectedValueOnce(new Error("unavailable"));
	await expect(recordSessionActivity({ userId: "test-user", updatedAt: new Date() })).resolves.toBeUndefined();
	expect(execute).toHaveBeenCalledOnce();
});

it("skips a session that was not saved", async () => {
	execute.mockClear();
	await recordSessionActivity(null);
	expect(execute).not.toHaveBeenCalled();
});
