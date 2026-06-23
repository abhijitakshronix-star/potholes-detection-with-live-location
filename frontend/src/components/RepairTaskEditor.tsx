import { useEffect, useState, type ChangeEvent } from "react";
import { ImagePlus, LoaderCircle, Save } from "lucide-react";

import type { Defect, RepairTask, RepairTaskUpdatePayload } from "../types";
import { titleize } from "../utils/format";
import { SeverityBadge } from "./SeverityBadge";
import { StatusBadge } from "./StatusBadge";


interface RepairTaskEditorProps {
  task?: RepairTask | null;
  defect?: Defect | null;
  saving: boolean;
  uploadingKind?: "before" | "after" | null;
  onSave: (payload: RepairTaskUpdatePayload) => Promise<void>;
  onUploadImage: (kind: "before" | "after", file: File) => Promise<void>;
}


export function RepairTaskEditor({
  task,
  defect,
  saving,
  uploadingKind,
  onSave,
  onUploadImage,
}: RepairTaskEditorProps) {
  const [form, setForm] = useState<RepairTaskUpdatePayload>({
    assigned_to: "",
    contractor_name: "",
    priority: "medium",
    status: "New",
    due_date: "",
    remarks: "",
  });

  useEffect(() => {
    if (!task) {
      return;
    }
    setForm({
      assigned_to: task.assigned_to ?? "",
      contractor_name: task.contractor_name ?? "",
      priority: task.priority,
      status: task.status,
      due_date: task.due_date ?? "",
      remarks: task.remarks ?? "",
    });
  }, [task]);

  const updateField = (field: keyof RepairTaskUpdatePayload, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleImageChange = async (kind: "before" | "after", event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    await onUploadImage(kind, file);
    event.target.value = "";
  };

  if (!task) {
    return (
      <div className="surface-card flex min-h-[540px] items-center justify-center p-8 text-center">
        <div>
          <h3 className="font-display text-2xl font-bold text-civic-text">Select a repair task</h3>
          <p className="mt-2 text-base text-civic-muted">Choose a task from the list to update assignee, status, and evidence photos.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="surface-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="section-kicker">Task Editor</p>
          <h3 className="mt-2 text-3xl font-bold text-civic-text">{defect ? titleize(defect.defect_type) : "Repair Task"}</h3>
          <p className="mt-2 text-sm text-civic-muted">Defect ID {task.defect_id.slice(0, 8).toUpperCase()}</p>
        </div>
        <div className="flex gap-3">
          {defect ? <SeverityBadge severity={defect.severity} /> : null}
          <StatusBadge status={task.status} />
        </div>
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <label>
          <span className="field-label">Assigned to</span>
          <input className="field-input" value={form.assigned_to ?? ""} onChange={(event) => updateField("assigned_to", event.target.value)} />
        </label>
        <label>
          <span className="field-label">Contractor</span>
          <input className="field-input" value={form.contractor_name ?? ""} onChange={(event) => updateField("contractor_name", event.target.value)} />
        </label>
        <label>
          <span className="field-label">Priority</span>
          <select className="field-input" value={form.priority ?? "medium"} onChange={(event) => updateField("priority", event.target.value)}>
            {["urgent", "high", "medium", "low"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label">Status</span>
          <select className="field-input" value={form.status ?? "New"} onChange={(event) => updateField("status", event.target.value)}>
            {["New", "Verified", "Assigned", "In Progress", "Repaired", "Closed"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label">Due date</span>
          <input type="date" className="field-input" value={form.due_date ?? ""} onChange={(event) => updateField("due_date", event.target.value)} />
        </label>
      </div>

      <label className="mt-5 block">
        <span className="field-label">Remarks</span>
        <textarea className="field-input min-h-[140px]" value={form.remarks ?? ""} onChange={(event) => updateField("remarks", event.target.value)} />
      </label>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <label className="rounded-[24px] border border-civic-border bg-civic-bg/70 p-4">
          <span className="field-label">Upload before image</span>
          <input type="file" accept="image/*" className="field-input" onChange={(event) => void handleImageChange("before", event)} />
          <div className="mt-3 flex items-center gap-2 text-sm text-civic-muted">
            {uploadingKind === "before" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {task.before_image_url ? "Existing evidence uploaded" : "No before image uploaded yet"}
          </div>
        </label>
        <label className="rounded-[24px] border border-civic-border bg-civic-bg/70 p-4">
          <span className="field-label">Upload after image</span>
          <input type="file" accept="image/*" className="field-input" onChange={(event) => void handleImageChange("after", event)} />
          <div className="mt-3 flex items-center gap-2 text-sm text-civic-muted">
            {uploadingKind === "after" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {task.after_image_url ? "Repair evidence uploaded" : "No after image uploaded yet"}
          </div>
        </label>
      </div>

      <button type="button" className="primary-button mt-6 w-full" onClick={() => void onSave(form)} disabled={saving}>
        {saving ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
        Save Task Updates
      </button>
    </div>
  );
}
