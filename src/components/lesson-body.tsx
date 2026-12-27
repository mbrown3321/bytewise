import { codeTabsComponents } from "@/components/code-tabs";
import { CommitGraph } from "@/components/commit-graph";
import { exerciseComponents } from "@/components/exercise";
import { quizComponents } from "@/components/quiz";
import { compileLesson } from "@/lib/content/mdx";

// Components every lesson can use without an import.
const components = {
  ...quizComponents,
  ...codeTabsComponents,
  ...exerciseComponents,
  CommitGraph,
};

/**
 * A lesson's (or git recipe's) rendered MDX body. Cached so prerendering can include it in
 * the static page. The source is part of the cache key, so edits in
 * development show up without a restart.
 */
export async function LessonBody({
  source,
  path,
}: {
  source: string;
  /** The file's path from the repo root, for error messages. */
  path: string;
}) {
  "use cache";
  const { Content } = await compileLesson(source, path);
  return <Content components={components} />;
}
