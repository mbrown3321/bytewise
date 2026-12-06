import { codeTabsComponents } from "@/components/code-tabs";
import { exerciseComponents } from "@/components/exercise";
import { quizComponents } from "@/components/quiz";
import { compileLesson } from "@/lib/content/mdx";

// Components every lesson can use without an import.
const components = {
  ...quizComponents,
  ...codeTabsComponents,
  ...exerciseComponents,
};

/**
 * A lesson's rendered MDX body. Cached so prerendering can include it in
 * the static page. The source is part of the cache key, so edits in
 * development show up without a restart.
 */
export async function LessonBody({
  source,
  file,
}: {
  source: string;
  /** The lesson's `file` from curriculum.json, for error messages. */
  file: string;
}) {
  "use cache";
  const Content = await compileLesson(source, `content/${file}`);
  return <Content components={components} />;
}
