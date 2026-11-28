import { cn } from "@/lib/utils";

type Alignment = "left" | "center" | "right";

export interface ParsedTaskTable {
  headers: string[];
  rows: string[][];
  alignments: Alignment[];
}

export type TaskStatementBlock =
  | { type: "paragraph"; text: string }
  | { type: "table"; table: ParsedTaskTable };

function splitTableRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|") && !row.endsWith("\\|")) row = row.slice(0, -1);

  const cells: string[] = [];
  let cell = "";
  for (let index = 0; index < row.length; index += 1) {
    const character = row[index];
    if (character === "\\" && row[index + 1] === "|") {
      cell += "|";
      index += 1;
    } else if (character === "|") {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function isAlignmentCell(value: string): boolean {
  return /^:?-{3,}:?$/.test(value.trim());
}

function alignmentFor(separator: string, header: string, rows: string[][], column: number): Alignment {
  const marker = separator.trim();
  if (marker.startsWith(":") && marker.endsWith(":")) return "center";
  if (marker.endsWith(":")) return "right";
  if (marker.startsWith(":")) return "left";

  const values = rows.map((row) => row[column] ?? "").filter(Boolean);
  const numeric = (value: string) => /^(?:[-+−–—]|[-+−]?\d[\d\s.,]*)$/.test(value.trim());
  if (!header.trim() || (values.length > 0 && values.every(numeric))) return "center";
  return "left";
}

function parseTableAt(lines: string[], start: number): { block: TaskStatementBlock; nextLine: number } | null {
  if (start + 1 >= lines.length) return null;
  const headers = splitTableRow(lines[start]);
  const separators = splitTableRow(lines[start + 1]);
  if (
    headers.length < 2 ||
    separators.length !== headers.length ||
    !separators.every(isAlignmentCell)
  ) {
    return null;
  }

  const rows: string[][] = [];
  let nextLine = start + 2;
  while (nextLine < lines.length && lines[nextLine].trim()) {
    const cells = splitTableRow(lines[nextLine]);
    if (cells.length !== headers.length) break;
    rows.push(cells);
    nextLine += 1;
  }
  if (rows.length === 0) return null;

  const table = {
    headers,
    rows,
    alignments: headers.map((header, column) => alignmentFor(separators[column], header, rows, column)),
  } satisfies ParsedTaskTable;
  return { block: { type: "table", table }, nextLine };
}

export function parseTaskStatement(condition: string): TaskStatementBlock[] {
  const lines = condition.replace(/\r\n?/g, "\n").split("\n");
  const blocks: TaskStatementBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    if (!lines[index].trim()) {
      index += 1;
      continue;
    }

    const table = parseTableAt(lines, index);
    if (table) {
      blocks.push(table.block);
      index = table.nextLine;
      continue;
    }

    const paragraphStart = index;
    index += 1;
    while (index < lines.length && lines[index].trim() && !parseTableAt(lines, index)) {
      index += 1;
    }
    const text = lines.slice(paragraphStart, index).join("\n").trim();
    if (text) blocks.push({ type: "paragraph", text });
  }

  return blocks;
}

const alignmentClasses: Record<Alignment, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

interface TaskStatementProps {
  condition: string;
  className?: string;
  preview?: boolean;
}

export function TaskStatement({ condition, className, preview = false }: TaskStatementProps) {
  const blocks = parseTaskStatement(condition);

  return (
    <div className={cn("space-y-4", className)}>
      {blocks.map((block, index) => {
        if (block.type === "paragraph") {
          return <p key={`paragraph-${index}`} className="whitespace-pre-line">{block.text}</p>;
        }

        const { headers, rows, alignments } = block.table;
        if (preview) {
          return (
            <p
              key={`table-preview-${index}`}
              className="inline-flex max-w-full items-center gap-2 rounded-lg border border-white/[.08] bg-white/[.025] px-3 py-2 text-xs text-slate-400"
              aria-label={`Таблица: ${rows.length} строк, ${headers.length} столбцов`}
            >
              <span aria-hidden="true">▦</span>
              Таблица · {rows.length} строк × {headers.length} столбцов
            </p>
          );
        }

        return (
          <div
            key={`table-${index}`}
            role="region"
            aria-label={`Таблица из условия задания: ${rows.length} строк, ${headers.length} столбцов`}
            tabIndex={0}
            className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-white/[.09] bg-ink/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <table className="w-full min-w-[36rem] table-fixed border-collapse text-sm sm:text-base">
              <thead>
                <tr>
                  {headers.map((header, column) => (
                    <th
                      key={`header-${column}`}
                      scope="col"
                      className={cn("border-b border-r border-white/[.1] bg-white/[.04] px-3 py-3 font-semibold text-white last:border-r-0", alignmentClasses[alignments[column]])}
                    >
                      {header || " "}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr key={`row-${rowIndex}`} className="odd:bg-white/[.015]">
                    {headers.map((_, column) => (
                      <td
                        key={`cell-${rowIndex}-${column}`}
                        className={cn("break-words border-b border-r border-white/[.07] px-3 py-2.5 text-slate-200 last:border-r-0", alignmentClasses[alignments[column]])}
                      >
                        {row[column] || " "}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
