import { protectedProcedure } from "../../context";
import { isVerifiedAdmin } from "./admin";
import { readUserInsights } from "./service";

export const userInsightsRouter = {
	access: protectedProcedure
		.route({ method: "GET", tags: ["Internal"] })
		.handler(({ context }) => isVerifiedAdmin(context.user.id)),
	read: protectedProcedure
		.route({ method: "GET", tags: ["Internal"] })
		.handler(({ context }) => readUserInsights(context.user.id)),
};
