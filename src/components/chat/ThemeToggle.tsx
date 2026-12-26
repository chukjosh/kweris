"use client";

import { useEffect } from "react";
import { useThemeStore } from "@/store/useThemeStore";
import { Sun, Moon, MonitorSmartphone } from "lucide-react";

const ORDER: Array<"light" | "dark" | "system"> = ["light", "dark", "system"];
const ICONS = { light: Sun, dark: Moon, system: MonitorSmartphone };

export function ThemeToggle() {
  const { theme, setTheme, init } = useThemeStore();

  useEffect(() => {
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Icon = ICONS[theme];

  return (
    <button
      onClick={() => setTheme(ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length])}
      className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
      aria-label={`Theme: ${theme}`}
      title={`Theme: ${theme}`}
    >
      <Icon size={16} />
    </button>
  );
}
