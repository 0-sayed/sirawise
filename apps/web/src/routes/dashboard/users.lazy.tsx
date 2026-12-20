import { createLazyFileRoute } from "@tanstack/react-router";
import { UsersPage } from "@/features/user-insights/page";

export const Route = createLazyFileRoute("/dashboard/users")({ component: UsersPage });
