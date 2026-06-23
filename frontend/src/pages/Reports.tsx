import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { ReportPanel } from "../components/ReportPanel";
import { generateReport, listReports, listSurveys } from "../services/api";


export function ReportsPage() {
  const queryClient = useQueryClient();
  const [selectedSurveyId, setSelectedSurveyId] = useState("");

  const surveysQuery = useQuery({
    queryKey: ["surveys"],
    queryFn: listSurveys,
  });

  useEffect(() => {
    if (!selectedSurveyId && surveysQuery.data?.length) {
      setSelectedSurveyId(surveysQuery.data[0].id);
    }
  }, [selectedSurveyId, surveysQuery.data]);

  const reportsQuery = useQuery({
    queryKey: ["reports", selectedSurveyId],
    queryFn: () => listReports(selectedSurveyId),
    enabled: Boolean(selectedSurveyId),
  });

  const generateMutation = useMutation({
    mutationFn: () => generateReport(selectedSurveyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reports", selectedSurveyId] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle="Generate downloadable PDF, CSV, and Excel inspection packages from completed survey runs."
      />

      {surveysQuery.data?.length ? (
        <ReportPanel
          surveys={surveysQuery.data}
          selectedSurveyId={selectedSurveyId}
          onSurveyChange={setSelectedSurveyId}
          onGenerate={() => void generateMutation.mutateAsync()}
          reports={reportsQuery.data ?? []}
          generating={generateMutation.isPending}
        />
      ) : (
        <EmptyState
          title="No surveys available for reporting"
          description="Upload a survey or seed the demo dataset before generating road inspection reports."
        />
      )}
    </div>
  );
}
