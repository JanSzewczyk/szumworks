import i18next from "i18next";
import { z } from "zod";

export const FolderSchema = z.object({
  /** The path as shown, from the home folder: `~/Projects`. */
  label: z.string(),
  path: z.string()
});

export type Folder = z.infer<typeof FolderSchema>;

export const FolderEntrySchema = FolderSchema.extend({
  /** Already a project. */
  added: z.boolean(),
  /** When the repository last moved: a commit, checkout or pull. `null` for a plain folder. */
  changedAt: z.iso.datetime().nullable(),
  name: z.string(),
  repository: z.boolean()
});

export type FolderEntry = z.infer<typeof FolderEntrySchema>;

export const FolderListingSchema = z.object({
  folder: FolderSchema,
  folders: z.array(FolderEntrySchema),
  /** From the home folder down to this one. */
  trail: z.array(FolderSchema.extend({ name: z.string() }))
});

export type FolderListing = z.infer<typeof FolderListingSchema>;

/** The main folder the user keeps projects in, and what can be added from it. */
export const ProjectsFolderSchema = z.object({
  /** How many repositories of the folder are projects already. */
  added: z.number().int(),
  /** `null` until one is chosen. */
  folder: FolderSchema.nullable(),
  /** The chosen folder is gone, or no longer inside the home folder. */
  missing: z.boolean(),
  /** Those that are not projects yet, the last changed first. */
  repositories: z.array(FolderEntrySchema)
});

export type ProjectsFolder = z.infer<typeof ProjectsFolderSchema>;

export const ProjectsFolderInputSchema = z.object({
  path: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:folder") })
});
