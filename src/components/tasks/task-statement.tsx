import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface TaskStatementProps {
  condition: string;
  className?: string;
  preview?: boolean;
}

const statementComponents: Components = {
  table: ({ children, node: _node }) => (
    <div
      role="region"
      aria-label="Таблица из условия задания"
      tabIndex={0}
      className="task-table-scroll"
    >
      <table className="task-markdown-table">{children}</table>
    </div>
  ),
  th: ({ children, node: _node, ...props }) => (
    <th scope="col" {...props}>{children}</th>
  ),
};

const previewComponents: Components = {
  table: () => (
    <div role="note" aria-label="Таблица в условии задания" className="task-table-preview">
      <span aria-hidden="true">▦</span>
      Таблица в условии
    </div>
  ),
};

export function TaskStatement({ condition, className, preview = false }: TaskStatementProps) {
  return (
    <div className={cn("task-statement space-y-4", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={preview ? previewComponents : statementComponents}
      >
        {condition}
      </ReactMarkdown>
    </div>
  );
}
