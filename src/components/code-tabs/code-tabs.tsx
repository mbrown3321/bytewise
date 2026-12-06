/*
 * Python and JavaScript versions of one code example, shown as tabs:
 *
 *   <CodeTabs>
 *   ```python
 *   print(len("hello"))
 *   ```
 *   ```text python
 *   5
 *   ```
 *   ```js
 *   console.log("hello".length);
 *   ```
 *   ```text js
 *   5
 *   ```
 *   </CodeTabs>
 *
 * Every example can be run in the browser. `<CodeTabs type>` makes it a
 * type-along exercise: the reader types the code out before running it.
 *
 * The remark plugin in lib/content/remark-code-tabs.ts checks the fences and
 * groups them into one <CodePanel> per language before Shiki highlights
 * them, passing each program's source as `code`. <CodeTabs> reads those
 * panels on the server and hands plain props to the interactive
 * CodeTabsClient: the highlighted program, which renders until the reader
 * opens the editor, and its expected output blocks.
 */
import { Children, isValidElement, type ReactNode } from "react";
import type { CodeLanguage } from "@/lib/content/code-languages";
import { CodeTabsClient, type CodePanelData } from "./code-tabs-client";

type CodePanelProps = {
  language: CodeLanguage;
  /** The program's source, for the editor. */
  code: string;
  /** The highlighted program, then any output blocks. */
  children: ReactNode;
};

// A marker that <CodeTabs> reads; it never renders itself.
export const CodePanel: (props: CodePanelProps) => never = () => {
  throw new Error("<CodePanel> must be inside a <CodeTabs>.");
};

export function CodeTabs({
  type = false,
  children,
}: {
  /** Type-along mode. */
  type?: boolean;
  children: ReactNode;
}) {
  const panels: CodePanelData[] = Children.toArray(children).map((child) => {
    if (!isValidElement<CodePanelProps>(child) || child.type !== CodePanel) {
      throw new Error(
        "<CodeTabs> must be compiled with the remark-code-tabs plugin.",
      );
    }
    const { language, code } = child.props;
    const [program, ...outputs] = Children.toArray(child.props.children).filter(
      (node) => isValidElement(node),
    );
    return { language, code, program, outputs };
  });
  return <CodeTabsClient panels={panels} typeAlong={type} />;
}
