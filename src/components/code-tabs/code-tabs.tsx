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
 * The remark plugin in lib/content/remark-code-tabs.ts checks the fences and
 * groups them into one <CodePanel> per language before Shiki highlights
 * them. <CodeTabs> reads those panels on the server and hands plain props to
 * the interactive CodeTabsClient.
 */
import { Children, isValidElement, type ReactNode } from "react";
import type { CodeLanguage } from "@/lib/content/code-languages";
import { CodeTabsClient, type CodePanelData } from "./code-tabs-client";

type CodePanelProps = { language: CodeLanguage; children: ReactNode };

// A marker that <CodeTabs> reads; it never renders itself.
export const CodePanel: (props: CodePanelProps) => never = () => {
  throw new Error("<CodePanel> must be inside a <CodeTabs>.");
};

export function CodeTabs({ children }: { children: ReactNode }) {
  const panels: CodePanelData[] = Children.toArray(children).map((child) => {
    if (!isValidElement<CodePanelProps>(child) || child.type !== CodePanel) {
      throw new Error(
        "<CodeTabs> must be compiled with the remark-code-tabs plugin.",
      );
    }
    return { language: child.props.language, content: child.props.children };
  });
  return <CodeTabsClient panels={panels} />;
}
