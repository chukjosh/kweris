"use client";

import { useEffect, useState } from "react";
import { X, Plus, Trash2, Pencil, ArrowUp, ArrowDown } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface SkillRow {
  id: string;
  name: string;
  description: string;
  config: string;
  enabled: boolean;
  createdAt: number;
}

export function SkillsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [skills, setSkills] = useState<SkillRow[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [config, setConfig] = useState("");

  const refresh = async () => {
    const res = await fetch("/api/skills");
    if (res.ok) setSkills(await res.json());
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/skills");
      if (!cancelled && res.ok) setSkills(await res.json());
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setConfig("");
    setShowForm(false);
  };

  const startEdit = (s: SkillRow) => {
    setEditingId(s.id);
    setName(s.name);
    setDescription(s.description);
    setConfig(s.config);
    setShowForm(true);
  };

  const save = async () => {
    if (!name.trim() || !description.trim()) return;
    if (editingId) {
      await fetch(`/api/skills/${editingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, config }),
      });
    } else {
      await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, config }),
      });
    }
    resetForm();
    refresh();
  };

  const move = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= skills.length) return;
    const a = skills[index];
    const b = skills[target];
    const next = [...skills];
    next[index] = { ...b, createdAt: a.createdAt };
    next[target] = { ...a, createdAt: b.createdAt };
    setSkills(next);
    await Promise.all([
      fetch(`/api/skills/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ createdAt: b.createdAt }),
      }),
      fetch(`/api/skills/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ createdAt: a.createdAt }),
      }),
    ]);
  };

  const toggle = async (id: string, enabled: boolean) => {
    await fetch(`/api/skills/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    setSkills((s) => s.map((sk) => (sk.id === id ? { ...sk, enabled } : sk)));
  };

  const remove = async (id: string) => {
    await fetch(`/api/skills/${id}`, { method: "DELETE" });
    setSkills((s) => s.filter((sk) => sk.id !== id));
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-xl w-[92vw] max-w-[480px] mx-4 max-h-[85vh] shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <h2 className="font-semibold text-sm">Skills</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Enabled skills get appended as extra instructions on every request.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <X size={15} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-3">
          {skills.length === 0 && !showForm && (
            <p className="text-xs text-neutral-400 italic">No skills yet.</p>
          )}
          {skills.map((s, idx) => (
            <div
              key={s.id}
              className="border border-neutral-200 dark:border-neutral-700 rounded-lg p-3 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium">{s.name}</div>
                <div className="text-xs text-neutral-500 mt-0.5 line-clamp-2 prose prose-xs dark:prose-invert max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{s.description}</ReactMarkdown>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${s.name} up`}
                  className="p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 disabled:opacity-30"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  onClick={() => move(idx, 1)}
                  disabled={idx === skills.length - 1}
                  aria-label={`Move ${s.name} down`}
                  className="p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 disabled:opacity-30"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  onClick={() => startEdit(s)}
                  aria-label={`Edit ${s.name}`}
                  className="p-0.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  <Pencil size={13} />
                </button>
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={(e) => toggle(s.id, e.target.checked)}
                  aria-label={`Enable ${s.name}`}
                />
                <button onClick={() => remove(s.id)} aria-label={`Delete ${s.name}`}>
                  <Trash2 size={14} className="text-neutral-400 hover:text-red-500" />
                </button>
              </div>
            </div>
          ))}

          {showForm ? (
            <div className="border border-neutral-200 dark:border-neutral-700 rounded-lg p-3 space-y-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name"
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm"
              />
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description"
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm"
              />
              <textarea
                value={config}
                onChange={(e) => setConfig(e.target.value)}
                placeholder="Instructions the model should follow when this skill is enabled…"
                rows={4}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={resetForm}
                  className="text-sm px-3 py-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
                <button
                  onClick={save}
                  className="text-sm px-3 py-1.5 rounded-md bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
                >
                  {editingId ? "Update" : "Save"}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowForm(true)}
              className="w-full flex items-center justify-center gap-1.5 text-sm border border-dashed border-neutral-300 dark:border-neutral-700 rounded-lg py-2 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            >
              <Plus size={14} /> New skill
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
