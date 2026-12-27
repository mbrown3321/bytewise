import path from "node:path";
import { z } from "zod";

// Shape of content/curriculum.json. Array position sets display order.
// Strict objects reject unknown keys, so a typo like `minuts` fails loudly
// instead of being silently ignored.

export const text = z.string().trim().min(1);

// Also enforced in the database by the public.slug domain (supabase/migrations/).
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugSchema = z
  .string()
  .regex(SLUG_PATTERN, "use lowercase letters, numbers, and single hyphens");

/**
 * A relative path to an .mdx file inside `folder`, normalized to one
 * spelling. `owners` names what the files hold, for error messages.
 */
export const mdxFileSchema = (folder: string, owners: string) =>
  z
    .string()
    .regex(/\.mdx$/, "must be an .mdx file")
    .refine((file) => !file.includes("\\"), "use forward slashes")
    .refine(
      // A leading slash or drive letter (C:) makes the path absolute.
      (file) => !/^(\/|[a-z]:)/i.test(file) && !file.split("/").includes(".."),
      `must be a path inside ${folder}/`,
    )
    // One spelling per file ("./a.mdx" and "a//b.mdx" become "a.mdx" and
    // "a/b.mdx"), so shared and unused file checks compare like with like.
    .transform((file) => path.posix.normalize(file))
    .refine(
      (file) => !file.split("/").some((part) => part.startsWith(".")),
      `hidden files and folders can't hold ${owners}`,
    );

export const lessonSchema = z.strictObject({
  /** What saved data refers to the lesson by; see checkLessonIds. */
  id: slugSchema,
  /** The lesson's URL segment, unique within its module. */
  slug: slugSchema,
  title: text,
  summary: text,
  /** Estimated time to finish the lesson. */
  minutes: z.int().positive(),
  /** Path to the lesson body, relative to content/. */
  file: mdxFileSchema("content", "lessons"),
});

export const moduleSchema = z.strictObject({
  slug: slugSchema,
  title: text,
  description: text,
  lessons: z.array(lessonSchema),
});

export const trackSchema = z.strictObject({
  slug: slugSchema,
  title: text,
  description: text,
  audience: text,
  modules: z.array(moduleSchema),
});

export const curriculumSchema = z.strictObject({
  tracks: z.array(trackSchema),
});

/**
 * content/lesson-ids.json: the ids of published lessons, and of removed
 * lessons, which are never reused. An id appears once in all.
 */
export const lessonIdsSchema = z
  .strictObject({
    published: z.array(slugSchema),
    retired: z.array(slugSchema),
  })
  .superRefine(({ published, retired }, ctx) => {
    const lists = new Map<string, string[]>();
    for (const [list, ids] of Object.entries({ published, retired })) {
      for (const id of ids) lists.set(id, [...(lists.get(id) ?? []), list]);
    }
    for (const [id, found] of lists) {
      if (found.length > 1) {
        ctx.addIssue({
          code: "custom",
          message: `"${id}" is listed more than once (in ${[...new Set(found)].join(" and ")})`,
        });
      }
    }
  });

export type LessonConfig = z.infer<typeof lessonSchema>;
export type ModuleConfig = z.infer<typeof moduleSchema>;
export type TrackConfig = z.infer<typeof trackSchema>;
export type Curriculum = z.infer<typeof curriculumSchema>;
