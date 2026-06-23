import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, PlayCircle } from "lucide-react";
import { Link } from "react-router-dom";

import { InspectionCapabilityCard } from "../components/InspectionCapabilityCard";
import { PageHeader } from "../components/PageHeader";
import { UploadVideo } from "../components/UploadVideo";
import { getInspectionCapability, getSurveyStatus, runSampleVideoDemo, seedDemo, uploadSurvey } from "../services/api";


export function UploadPage() {
  const queryClient = useQueryClient();
  const [surveyId, setSurveyId] = useState<string | null>(null);
  const capabilityQuery = useQuery({
    queryKey: ["inspection-capability"],
    queryFn: getInspectionCapability,
  });

  const uploadMutation = useMutation({
    mutationFn: uploadSurvey,
    onSuccess: (response) => {
      setSurveyId(response.survey_run_id);
      void queryClient.invalidateQueries({ queryKey: ["surveys"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });

  const seedMutation = useMutation({
    mutationFn: () => seedDemo(true),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["surveys"] }),
        queryClient.invalidateQueries({ queryKey: ["defects"] }),
        queryClient.invalidateQueries({ queryKey: ["repair-tasks"] }),
      ]);
    },
  });

  const sampleVideoMutation = useMutation({
    mutationFn: runSampleVideoDemo,
    onSuccess: async (response) => {
      setSurveyId(response.survey_run_id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["surveys"] }),
        queryClient.invalidateQueries({ queryKey: ["defects"] }),
      ]);
    },
  });

  const statusQuery = useQuery({
    queryKey: ["survey-status", surveyId],
    queryFn: () => getSurveyStatus(surveyId!),
    enabled: Boolean(surveyId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && ["completed", "failed"].includes(status.toLowerCase()) ? false : 3000;
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upload Survey"
        subtitle="Create a survey run from road footage, single-image evidence, and optional GPS telemetry. The processing service will handle the rest."
        actions={
          statusQuery.data?.status?.toLowerCase() === "completed" ? (
            <>
              <Link to={`/survey-review/${surveyId}`} className="primary-button">
                Review Video
                <PlayCircle className="ml-2 h-4 w-4" />
              </Link>
              <Link to={`/map?survey=${surveyId}`} className="secondary-button">
                Go To Map View
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </>
          ) : undefined
        }
      />

      {capabilityQuery.data ? <InspectionCapabilityCard capability={capabilityQuery.data} /> : null}

      <UploadVideo
        onUpload={async ({ title, description, video, image, gpsFile }) => {
          const formData = new FormData();
          formData.append("title", title);
          formData.append("description", description);
          if (video) {
            formData.append("video", video);
          }
          if (image) {
            formData.append("image", image);
          }
          if (gpsFile) {
            formData.append("gps_file", gpsFile);
          }
          await uploadMutation.mutateAsync(formData);
        }}
        onSeedDemo={async () => {
          await seedMutation.mutateAsync();
        }}
        onRunSampleVideo={async () => {
          await sampleVideoMutation.mutateAsync();
        }}
        submitting={uploadMutation.isPending}
        seeding={seedMutation.isPending}
        runningSampleVideo={sampleVideoMutation.isPending}
        surveyStatus={statusQuery.data}
      />
    </div>
  );
}
