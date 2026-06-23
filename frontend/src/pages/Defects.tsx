import { useDeferredValue, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { DefectDetailModal } from "../components/DefectDetailModal";
import { DefectTable } from "../components/DefectTable";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { getDefect, listDefects, listSurveys, updateDefectStatus } from "../services/api";
import { titleize } from "../utils/format";


export function DefectsPage() {
  const queryClient = useQueryClient();
  const [selectedSurveyId, setSelectedSurveyId] = useState("");
  const [defectType, setDefectType] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(null);

  const surveysQuery = useQuery({
    queryKey: ["surveys"],
    queryFn: listSurveys,
  });

  useEffect(() => {
    if (!selectedSurveyId && surveysQuery.data?.length) {
      setSelectedSurveyId(surveysQuery.data[0].id);
    }
  }, [selectedSurveyId, surveysQuery.data]);

  const filters = {
    survey_id: selectedSurveyId || undefined,
    defect_type: defectType || undefined,
    severity: severity || undefined,
    status: status || undefined,
    search: deferredSearch || undefined,
  };

  const defectsQuery = useQuery({
    queryKey: ["defects-page", filters],
    queryFn: () => listDefects(filters),
  });

  const detailQuery = useQuery({
    queryKey: ["defect", selectedDefectId],
    queryFn: () => getDefect(selectedDefectId!),
    enabled: Boolean(selectedDefectId),
  });

  const statusMutation = useMutation({
    mutationFn: ({ defectId, nextStatus }: { defectId: string; nextStatus: string }) =>
      updateDefectStatus(defectId, nextStatus),
    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["defects-page"] }),
        queryClient.invalidateQueries({ queryKey: ["defect", variables.defectId] }),
      ]);
    },
  });

  const defects = defectsQuery.data ?? [];

  useEffect(() => {
    if (!defects.length) {
      setSelectedDefectId(null);
      return;
    }
    if (!selectedDefectId || !defects.some((defect) => defect.id === selectedDefectId)) {
      setSelectedDefectId(defects[0].id);
    }
  }, [defects, selectedDefectId]);

  const defectTypeOptions = Array.from(new Set(defects.map((defect) => defect.defect_type)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Defects"
        subtitle="Search, filter, and update stored detections with image evidence and repair workflow state."
      />

      <div className="surface-card p-5">
        <div className="grid gap-4 lg:grid-cols-[1.2fr_repeat(4,minmax(0,1fr))]">
          <label className="block">
            <span className="field-label">Search</span>
            <input className="field-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by defect type or duplicate group" />
          </label>
          <label className="block">
            <span className="field-label">Survey</span>
            <select className="field-input" value={selectedSurveyId} onChange={(event) => setSelectedSurveyId(event.target.value)}>
              {surveysQuery.data?.map((survey) => (
                <option key={survey.id} value={survey.id}>
                  {survey.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Defect type</span>
            <select className="field-input" value={defectType} onChange={(event) => setDefectType(event.target.value)}>
              <option value="">All</option>
              {defectTypeOptions.map((value) => (
                <option key={value} value={value}>
                  {titleize(value)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Severity</span>
            <select className="field-input" value={severity} onChange={(event) => setSeverity(event.target.value)}>
              <option value="">All</option>
              {["high", "medium", "low"].map((value) => (
                <option key={value} value={value}>
                  {titleize(value)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Status</span>
            <select className="field-input" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All</option>
              {["New", "Verified", "Assigned", "In Progress", "Repaired", "Closed"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {defects.length > 0 ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <DefectTable defects={defects} selectedId={selectedDefectId} onSelect={setSelectedDefectId} />
          <DefectDetailModal
            defect={detailQuery.data}
            actionSlot={
              detailQuery.data ? (
                <select
                  className="field-input min-w-[180px]"
                  value={detailQuery.data.status}
                  onChange={(event) =>
                    void statusMutation.mutateAsync({
                      defectId: detailQuery.data.id,
                      nextStatus: event.target.value,
                    })
                  }
                >
                  {["New", "Verified", "Assigned", "In Progress", "Repaired", "Closed"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              ) : null
            }
          />
        </div>
      ) : (
        <EmptyState
          title="No defects match these filters"
          description="Adjust the filters or seed the demo dataset to populate the defect inventory."
        />
      )}
    </div>
  );
}
