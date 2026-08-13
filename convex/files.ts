import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireEmployee } from "./lib/guards";

/**
 * Attachment upload.
 *
 * The client asks for a short-lived upload URL, POSTs the file straight to
 * Convex storage, then hands back the resulting storageId to whichever mutation
 * owns the record. File bytes never pass through a mutation.
 */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireEmployee(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

export const getUrl = query({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    await requireEmployee(ctx);
    return ctx.storage.getUrl(args.storageId);
  },
});
