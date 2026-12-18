// @vitest-environment happy-dom

import type { Application } from "@/features/applications/types";
import { act, fireEvent, render, renderHook, screen, cleanup, waitFor } from "@testing-library/react";
import { expect, it, vi, afterEach } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Dialog } from "@reactive-resume/ui/components/dialog";
import { NewDocumentDialog, useStartDocument } from "./new-document-dialog";
import { applicationsListQueryKey } from "@/features/applications/queries";
import { orpc } from "@/libs/orpc/client";
const mutations = vi.hoisted(() => ({ copy: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-query", async (original) => ({
	...(await original<typeof import("@tanstack/react-query")>()),
	useMutation: () => ({ mutateAsync: mutations.copy, isPending: false }),
}));
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => mutations.navigate,
	useRouteContext: () => ({
		session: { user: { id: "owner" } },
		flags: { personalToolsAvailability: { coverLetters: true, applications: true } },
	}),
}));

it("creates on the first Next, checkpoints the saved ID, and ignores a second submission", async () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const queryClient = new QueryClient();
	const { result } = renderHook(() => useStartDocument(), {
		wrapper: ({ children }) => (
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
			</I18nProvider>
		),
	});
	expect(mutations.copy).not.toHaveBeenCalled();
	const checkpoint = vi.fn(() => true);
	mutations.copy.mockResolvedValueOnce("new-resume");
	await act(async () => {
		const input = { jobTitle: "Synthetic accountant", documentLocale: "ar-SA" as const, checkpoint, replace: true };
		await Promise.all([result.current.startBlank(input), result.current.startBlank(input)]);
	});
	expect(mutations.copy).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({
			headline: "Synthetic accountant",
			locale: "ar-SA",
			empty: true,
		}),
	);
	expect(checkpoint).toHaveBeenNthCalledWith(1, "pending");
	expect(checkpoint).toHaveBeenNthCalledWith(2, { resumeId: "new-resume" });
	expect(mutations.navigate).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({
			params: { resumeId: "new-resume", step: "contact" },
			replace: true,
		}),
	);
});

it("preserves the pending checkpoint and blocks resubmission when creation has an uncertain result", async () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const queryClient = new QueryClient();
	vi.spyOn(queryClient, "fetchQuery").mockResolvedValue([]);
	const { result } = renderHook(() => useStartDocument(), {
		wrapper: ({ children }) => (
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
			</I18nProvider>
		),
	});
	const checkpoint = vi.fn(() => true);
	mutations.copy.mockRejectedValueOnce(new Error("synthetic lost response"));
	await act(() => result.current.startBlank({ jobTitle: "Synthetic accountant", checkpoint }));
	expect(result.current.createUncertain).toBe(true);
	await act(() => result.current.startBlank({ jobTitle: "Synthetic accountant", checkpoint }));
	expect(checkpoint).toHaveBeenCalledExactlyOnceWith("pending");
	expect(mutations.copy).toHaveBeenCalledOnce();
	expect(mutations.navigate).not.toHaveBeenCalled();
});

it("announces a missing source resume on submission and offers import or creation", async () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const queryClient = new QueryClient({
		defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } },
	});
	queryClient.setQueryData(orpc.ai.usage.get.queryKey(), {
		plan: "start",
		baseCvs: { limit: 1, used: 0 },
		operations: { limit: 5, used: 0, reserved: 0, remaining: 5 },
	});
	queryClient.setQueryData(orpc.documents.list.queryKey({ input: { trashed: false } }), []);
	queryClient.setQueryData(orpc.aiProviders.list.queryKey(), []);
	queryClient.setQueryData(applicationsListQueryKey(), [
		{
			id: "application-1",
			company: "ABOUT YOU",
			status: "saved",
			role: "Engineer",
			updatedAt: new Date(),
		} as Application,
	]);

	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<NewDocumentDialog data={{ step: "copy", applicationId: "application-1" }} />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);

	expect(screen.getByText(/You don't have a resume to copy yet/)).toBeVisible();
	expect(screen.getByRole("button", { name: "Create and open" })).toBeEnabled();
	fireEvent.click(screen.getByRole("button", { name: "Create and open" }));
	expect(screen.getByRole("alert")).toHaveTextContent("Choose a resume to copy.");
	await waitFor(() => expect(screen.getByRole("group", { name: "Start from" })).toHaveFocus());
	expect(mutations.copy).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Import or create a resume" }));
	expect(screen.getByRole("heading", { name: "How would you like to start?" })).toBeVisible();
	expect(screen.getByRole("button", { name: /^Upload an existing CV/ })).toBeEnabled();
	expect(screen.getByRole("button", { name: /^Write from scratch/ })).toBeEnabled();
});

it("keeps the selected job and copy name inline after a quota denial", async () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
	queryClient.setQueryData(orpc.documents.list.queryKey({ input: { trashed: false } }), [
		{
			id: "source",
			name: "Synthetic CV",
			type: "resume",
			tags: [],
			isLocked: false,
			isPublic: false,
			slug: null,
			trashedAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			metadata: null,
			letterStatus: null,
			application: null,
		},
	]);
	queryClient.setQueryData(orpc.aiProviders.list.queryKey(), []);
	queryClient.setQueryData(applicationsListQueryKey(), [
		{
			id: "job",
			company: "Synthetic Company",
			status: "saved",
			role: "Engineer",
			updatedAt: new Date(),
		} as Application,
	]);
	mutations.copy.mockRejectedValue({
		code: "PRECONDITION_FAILED",
		data: { reason: "JOB_COPY_LIMIT", allowance: { limit: 1, used: 1, reserved: 0, remaining: 0 } },
	});
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<NewDocumentDialog data={{ step: "copy", sourceResumeId: "source", applicationId: "job" }} />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	fireEvent.change(screen.getByLabelText("Name", { exact: true }), {
		target: { value: "Keep this unsaved copy name" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Create and open" }));
	await screen.findByText("1 of 1 job copies used for this main CV. 0 being created.");
	expect(screen.getByLabelText("Name", { exact: true })).toHaveValue("Keep this unsaved copy name");
	expect(screen.getByRole("combobox", { name: "For which job?" })).toHaveTextContent("Synthetic Company");
});

it("continues to the exact-job workflow without creating a copy or opening an assistant", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
	queryClient.setQueryData(orpc.documents.list.queryKey({ input: { trashed: false } }), [
		{
			id: "source",
			name: "Synthetic CV",
			type: "resume",
			tags: [],
			isLocked: false,
			isPublic: false,
			slug: null,
			trashedAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			metadata: null,
			letterStatus: null,
			application: null,
		},
	]);
	queryClient.setQueryData(orpc.aiProviders.list.queryKey(), []);
	queryClient.setQueryData(applicationsListQueryKey(), [
		{
			id: "job",
			company: "Synthetic Company",
			status: "saved",
			role: "Engineer",
			updatedAt: new Date(),
		} as Application,
	]);
	mutations.copy.mockRejectedValue({
		code: "PRECONDITION_FAILED",
		data: { reason: "JOB_COPY_LIMIT", allowance: { limit: 1, used: 1, reserved: 0, remaining: 0 } },
	});
	render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				<Dialog open>
					<NewDocumentDialog data={{ step: "copy", sourceResumeId: "source" }} />
				</Dialog>
			</QueryClientProvider>
		</I18nProvider>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Continue" }));
	expect(mutations.navigate).toHaveBeenCalledWith({
		to: "/dashboard/resumes/$resumeId/job",
		params: { resumeId: "source" },
	});
	expect(mutations.copy).not.toHaveBeenCalled();
});
