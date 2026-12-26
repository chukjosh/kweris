"use client";

import { useState } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark, oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Copy, Check, Download } from "lucide-react";
import { useThemeStore } from "@/store/useThemeStore";

const EXTENSION_BY_LANGUAGE: Record<string, string> = {
  python: "py",
  javascript: "js",
  typescript: "ts",
  tsx: "tsx",
  jsx: "jsx",
  bash: "sh",
  shell: "sh",
  json: "json",
  yaml: "yml",
  sql: "sql",
  go: "go",
  rust: "rs",
  java: "java",
  c: "c",
  cpp: "cpp",
  csharp: "cs",
  php: "php",
  ruby: "rb",
  swift: "swift",
  kotlin: "kt",
  markdown: "md",
  text: "txt",
  plaintext: "txt",
  html: "html",
  css: "css",
  xml: "xml",
  svg: "svg",
  csv: "csv",
  toml: "toml",
  ini: "ini",
  dockerfile: "dockerfile",
  makefile: "makefile",
};

export function CodeArtifact({
  content,
  language,
  title,
}: {
  content: string;
  language?: string;
  title: string;
}) {
  const [copied, setCopied] = useState(false);
  // Reading the live class on <html> rather than the store's raw preference
  // avoids a light/dark mismatch when the preference is "system".
  const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  // Subscribing to the store (even unused directly) keeps this component
  // re-rendering when the user flips the toggle, since the class check
  // above only runs at render time.
  useThemeStore((s) => s.theme);

  const lang = (language || "text").toLowerCase();
  const ext = EXTENSION_BY_LANGUAGE[lang] || lang || "txt";

  const copy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const download = () => {
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "code"}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
        <span>{lang}</span>
        <div className="flex items-center gap-2">
          <button onClick={copy} className="flex items-center gap-1 hover:text-neutral-800 dark:hover:text-neutral-200">
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? "Copied" : "Copy"}
          </button>
          <button onClick={download} className="flex items-center gap-1 hover:text-neutral-800 dark:hover:text-neutral-200">
            <Download size={12} /> Download
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <SyntaxHighlighter
          language={lang}
          style={isDark ? oneDark : oneLight}
          customStyle={{ margin: 0, height: "100%", fontSize: "13px" }}
          showLineNumbers
        >
          {content}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}
