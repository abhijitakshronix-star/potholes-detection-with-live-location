import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { RepairTaskEditor } from "../components/RepairTaskEditor";
import { SeverityBadge } from "../components/SeverityBadge";
import { StatusBadge } from "../components/StatusBadge";
import {
  listDefects,
  listRepairTasks,
  updateRepairTask,
  uploadRepairTaskImage,
} from "../services/api";
import type { RepairTaskUpdatePayload } from "../types";
import { formatDate, titleize } from "../utils/format";


export function RepairTasksPage() {
  const queryClient = useQueryClient();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [uploadingKind, setUploadingKind] = useState<"before" | "after" | null>(null);

  const tasksQuery = useQuery({
    queryKey: ["repair-tasks", statusFilter, priorityFilter],
    queryFn: () =>
      listRepairTasks({
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
      }),
  });

  const defectsQuery = useQuery({
    queryKey: ["defects-repair-context"],
    queryFn: () => listDefects(),
  });

  const saveMutation = useMutation({
    mutationFn: ({ taskId, payload }: { taskId: string; payload: RepairTaskUpdatePayload }) =>
      updateRepairTask(taskId, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["repair-tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["defects-repair-context"] }),
      ]);
    },
  });

  const uploadMutation = useMutation({
    mutationFn: ({ taskId, kind, file }: { taskId: string; kind: "before" | "after"; file: File }) =>
      uploadRepairTaskImage(taskId, kind, file),
    onMutate: ({ kind }) => {
      setUploadingKind(kind);
    },
    onSettled: async () => {
      setUploadingKind(null);
      await queryClient.invalidateQueries({ queryKey: ["repair-tasks"] });
    },
  });

  const tasks = tasksQuery.data ?? [];

  useEffect(() => {
    if (!tasks.length) {
      setSelectedTaskId(null);
      return;
    }
    if (!selectedTaskId || !tasks.some((task) => task.id === selectedTaskId)) {
      setSelectedTaskId(tasks[0].id);
    }
  }, [tasks, selectedTaskId]);

  const defectMap = useMemo(
    () => new Map((defectsQuery.data ?? []).map((defect) => [defect.id, defect])),
    [defectsQuery.data],
  );

  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null;
  const selectedDefect = selectedTask ? defectMap.get(selectedTask.defect_id) ?? null : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Repair Tasks"
        subtitle="Assign contractors, update workflow state, and attach before or after repair evidence from one repair operations board."
      />

      {tasks.length > 0 ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-5">
            <div className="surface-card p-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label>
                  <span className="field-label">Status</span>
                  <select className="field-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="">All statuses</option>
                    {["New", "Verified", "Assigned", "In Progress", "Repaired", "Closed"].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="field-label">Priority</span>
                  <select className="field-input" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
                    <option value="">All priorities</option>
                    {["urgent", "high", "medium", "low"].map((value) => (
                      <option key={value} value={value}>
                        {titleize(value)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="space-y-4">
              {tasks.map((task) => {
                const defect = defectMap.get(task.defect_id);
                return (
                  <button
                    type="button"
                    key={task.id}
                    className={`surface-card w-full p-5 text-left transition ${
                      selectedTaskId === task.id ? "ring-2 ring-orange-200" : "hover:border-orange-200"
                    }`}
                    onClick={() => setSelectedTaskId(task.id)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="section-kicker">Task {task.id.slice(0, 8).toUpperCase()}</p>
                        <h3 className="mt-2 text-xl font-bold text-civic-text">
                          {defect ? titleize(defect.defect_type) : "Repair Task"}
                        </h3>
                        <p className="mt-2 text-sm text-civic-muted">
                          Contractor {task.contractor_name || "Not assigned"} - Due {formatDate(task.due_date)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <StatusBadge status={task.status} />
                        {defect ? <SeverityBadge severity={defect.severity} /> : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <RepairTaskEditor
            task={selectedTask}
            defect={selectedDefect}
            saving={saveMutation.isPending}
            uploadingKind={uploadingKind}
            onSave={async (payload) => {
              if (!selectedTask) {
                return;
              }
              await saveMutation.mutateAsync({
                taskId: selectedTask.id,
                payload,
              });
            }}
            onUploadImage={async (kind, file) => {
              if (!selectedTask) {
                return;
              }
              await uploadMutation.mutateAsync({ taskId: selectedTask.id, kind, file });
            }}
          />
        </div>
      ) : (
        <EmptyState
          title="No repair tasks available"
          description="Create tasks from the map or seed the demo dataset to activate the repair operations workflow."
        />
      )}
    </div>
  );
}
