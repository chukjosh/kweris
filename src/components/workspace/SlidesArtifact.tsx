"use client";

import { useMemo } from "react";
import { Download } from "lucide-react";

interface SlideSpec {
  title: string;
  bullets?: string[];
  notes?: string;
}
interface SlidesSpec {
  slides: SlideSpec[];
}

export function SlidesArtifact({ content, title }: { content: string; title: string }) {
  const spec = useMemo<SlidesSpec | null>(() => {
    try {
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) return null;
      return parsed;
    } catch {
      return null;
    }
  }, [content]);

  if (!spec) {
    return (
      <div className="p-4 text-sm text-red-500">
        Couldn&apos;t parse this slide deck. Expected JSON like{" "}
        <code>{`{ "slides": [{ "title": "Intro", "bullets": ["Point one"] }] }`}</code>.
      </div>
    );
  }

  const download = async () => {
    // Loaded on demand - pptxgenjs is a sizeable dependency and this
    // component is the only place that needs it.
    const PptxGenJS = (await import("pptxgenjs")).default;
    const pptx = new PptxGenJS();

    for (const slide of spec.slides) {
      const s = pptx.addSlide();
      s.addText(slide.title, {
        x: 0.5,
        y: 0.4,
        w: "90%",
        fontSize: 28,
        bold: true,
      });
      if (slide.bullets && slide.bullets.length > 0) {
        s.addText(
          slide.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          { x: 0.5, y: 1.3, w: "90%", h: "70%", fontSize: 18 }
        );
      }
      if (slide.notes) {
        s.addNotes(slide.notes);
      }
    }

    const filename = `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "slides"}.pptx`;
    await pptx.writeFile({ fileName: filename });
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800">
        <span className="text-xs text-neutral-500">{spec.slides.length} slide{spec.slides.length === 1 ? "" : "s"}</span>
        <button
          onClick={download}
          className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
        >
          <Download size={12} /> Download .pptx
        </button>
      </div>
      <div className="flex-1 overflow-auto p-4 space-y-3">
        {spec.slides.map((slide, i) => (
          <div
            key={i}
            className="border border-neutral-200 dark:border-neutral-700 rounded-lg p-4 aspect-video flex flex-col"
          >
            <div className="text-xs text-neutral-400 mb-1">Slide {i + 1}</div>
            <h3 className="font-semibold text-lg mb-2">{slide.title}</h3>
            {slide.bullets && slide.bullets.length > 0 && (
              <ul className="list-disc list-inside text-sm space-y-1 text-neutral-700 dark:text-neutral-300">
                {slide.bullets.map((b, j) => (
                  <li key={j}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
