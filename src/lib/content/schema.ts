import { z } from "zod";

// Shape of content/curriculum.json. Array position sets display order.
// Strict objects reject unknown keys, so a typo like `minuts` fails loudly
// instead of being silently ignored.

const text = z.string().trim().min(1);

const slug = z
  .string()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "use lowercase letters, numbers, and single hyphens",
  );

const lessonFile = z
  .string()
  .regex(/\.mdx$/, "must be an .mdx file")
  .refine(
    (file) => !file.startsWith("/") && !file.split("/").includes(".."),
    "must be a path inside content/",
  );

export const lessonSchema = z.strictObject({
  slug,
  title: text,
  summary: text,
  /** Estimated time to finish the lesson. */
  minutes: z.int().positive(),
  /** Path to the lesson body, relative to content/. */
  file: lessonFile,
});

export const moduleSchema = z.strictObject({
  slug,
  title: text,
  description: text,
  lessons: z.array(lessonSchema),
});

export const trackSchema = z.strictObject({
  slug,
  title: text,
  description: text,
  audience: text,
  modules: z.array(moduleSchema),
});

export const curriculumSchema = z.strictObject({
  tracks: z.array(trackSchema),
});

export type LessonConfig = z.infer<typeof lessonSchema>;
export type ModuleConfig = z.infer<typeof moduleSchema>;
export type TrackConfig = z.infer<typeof trackSchema>;
export type Curriculum = z.infer<typeof curriculumSchema>;
