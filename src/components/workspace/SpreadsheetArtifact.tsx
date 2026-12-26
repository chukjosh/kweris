"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";

interface SheetSpec {
  name: string;
  /** First row is treated as the header. */
  rows: (string | number)[][];
}
interface SpreadsheetSpec {
  sheets: SheetSpec[];
}

export function SpreadsheetArtifact({ content, title }: { content: string; title: string }) {
  const [activeSheet, setActiveSheet] = useState(0);

  const spec = useMemo<SpreadsheetSpec | null>(() => {
    try {
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed.sheets) || parsed.sheets.length === 0) return null;
      return parsed;
    } catch {
      return null;
    }
  }, [content]);

  if (!spec) {
    return (
      <div className="p-4 text-sm text-red-500">
        Couldn&apos;t parse this spreadsheet. Expected JSON like{" "}
        <code>{`{ "sheets": [{ "name": "Sheet1", "rows": [["Header"], ["value"]] }] }`}</code>.
      </div>
    );
  }

  const download = async () => {
    // Loaded on demand - xlsx (SheetJS) is a sizeable dependency and this
    // component is the only place that needs it.
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    for (const sheet of spec.sheets) {
      const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
      XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || "Sheet1");
    }
    const filename = `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "spreadsheet"}.xlsx`;
    XLSX.writeFile(wb, filename);
  };

  const sheet = spec.sheets[activeSheet];
  const [header, ...body] = sheet.rows;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center gap-1 overflow-x-auto">
          {spec.sheets.map((s, i) => (
            <button
              key={i}
              onClick={() => setActiveSheet(i)}
              className={`text-xs px-2 py-1 rounded whitespace-nowrap ${
                i === activeSheet
                  ? "bg-neutral-200 dark:bg-neutral-700 font-medium"
                  : "text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
        <button
          onClick={download}
          className="flex items-center gap-1 text-xs shrink-0 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
        >
          <Download size={12} /> Download .xlsx
        </button>
      </div>
      <div className="flex-1 overflow-auto">
        <table className="text-xs w-full border-collapse">
          {header && (
            <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-900">
              <tr>
                {header.map((cell, i) => (
                  <th
                    key={i}
                    className="text-left px-2 py-1.5 border border-neutral-200 dark:border-neutral-700 font-medium"
                  >
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {body.map((row, i) => (
              <tr key={i} className="even:bg-neutral-50 dark:even:bg-neutral-900/40">
                {row.map((cell, j) => (
                  <td key={j} className="px-2 py-1.5 border border-neutral-200 dark:border-neutral-800">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
