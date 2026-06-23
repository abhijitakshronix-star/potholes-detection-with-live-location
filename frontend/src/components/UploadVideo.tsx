import { useState, type FormEvent } from "react";
import { FileArchive, Image, LoaderCircle, Radar, UploadCloud, Video } from "lucide-react";

import type { SurveyStatus } from "../types";


interface UploadPayload {
  title: string;
  description: string;
  video: File | null;
  image: File | null;
  gpsFile: File | null;
}

interface UploadVideoProps {
  onUpload: (payload: UploadPayload) => Promise<void>;
  onSeedDemo: () => Promise<void>;
  onRunSampleVideo: () => Promise<void>;
  submitting: boolean;
  seeding: boolean;
  runningSampleVideo: boolean;
  surveyStatus?: SurveyStatus | null;
}

function FileChip({ icon: Icon, label, fileName }: { icon: typeof Video; label: string; fileName?: string }) {
  return (
    <div className="rounded-[22px] border border-civic-border bg-white px-4 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-civic-muted">{label}</p>
          <p className="mt-1 text-sm text-civic-text">{fileName ?? "No file selected"}</p>
        </div>
      </div>
    </div>
  );
}


export function UploadVideo({
  onUpload,
  onSeedDemo,
  onRunSampleVideo,
  submitting,
  seeding,
  runningSampleVideo,
  surveyStatus,
}: UploadVideoProps) {
  const [title, setTitle] = useState("Ward 12 Morning Sweep");
  const [description, setDescription] = useState("Collected by the field survey crew using a dash-mounted camera.");
  const [video, setVideo] = useState<File | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const [gpsFile, setGpsFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!video && !image) {
      setError("Upload a road video or a still inspection image to start processing.");
      return;
    }

    setError(null);
    await onUpload({ title, description, video, image, gpsFile });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_0.8fr]">
      <form onSubmit={handleSubmit} className="surface-card space-y-6 p-6">
        <div>
          <p className="section-kicker">Survey Intake</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold text-civic-text">
            Upload survey footage for defect detection
          </h2>
          <p className="mt-2 max-w-2xl text-lg text-civic-muted">
            Videos are sampled frame by frame, aligned to GPS telemetry when available, and turned into map-ready defect records.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <label>
            <span className="field-label">Survey title</span>
            <input className="field-input" value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label>
            <span className="field-label">Optional GPS CSV</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="field-input file:mr-3 file:rounded-xl file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold"
              onChange={(event) => setGpsFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>

        <label>
          <span className="field-label">Survey description</span>
          <textarea
            className="field-input min-h-[120px]"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <div className="grid gap-5 md:grid-cols-2">
          <label>
            <span className="field-label">Road video</span>
            <input
              type="file"
              accept="video/*"
              className="field-input file:mr-3 file:rounded-xl file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold"
              onChange={(event) => setVideo(event.target.files?.[0] ?? null)}
            />
          </label>
          <label>
            <span className="field-label">Single inspection image</span>
            <input
              type="file"
              accept="image/*"
              className="field-input file:mr-3 file:rounded-xl file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold"
              onChange={(event) => setImage(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <FileChip icon={Video} label="Video" fileName={video?.name} />
          <FileChip icon={Image} label="Image" fileName={image?.name} />
          <FileChip icon={FileArchive} label="GPS" fileName={gpsFile?.name} />
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="primary-button min-w-[190px]" disabled={submitting}>
            {submitting ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4" />}
            Start Processing
          </button>
          <button
            type="button"
            className="secondary-button min-w-[220px]"
            onClick={() => void onRunSampleVideo()}
            disabled={runningSampleVideo}
          >
            {runningSampleVideo ? (
              <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Video className="mr-2 h-4 w-4" />
            )}
            Run Sample Road Video
          </button>
          <button type="button" className="secondary-button min-w-[190px]" onClick={() => void onSeedDemo()} disabled={seeding}>
            {seeding ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Radar className="mr-2 h-4 w-4" />}
            Load Demo Dataset
          </button>
        </div>
      </form>

      <div className="space-y-6">
        <div className="surface-card p-6">
          <p className="section-kicker">Processing Status</p>
          <h3 className="mt-3 text-2xl font-bold text-civic-text">Latest survey pipeline</h3>

          {surveyStatus ? (
            <div className="mt-5 space-y-4">
              <div className="rounded-[22px] border border-civic-border bg-civic-bg px-4 py-4">
                <p className="text-sm font-semibold uppercase tracking-[0.16em] text-civic-muted">Status</p>
                <p className="mt-2 font-display text-3xl font-extrabold capitalize text-civic-text">
                  {surveyStatus.status}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-[22px] border border-civic-border bg-white px-4 py-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.16em] text-civic-muted">Frames</p>
                  <p className="mt-2 text-2xl font-extrabold text-civic-text">{surveyStatus.total_frames}</p>
                </div>
                <div className="rounded-[22px] border border-civic-border bg-white px-4 py-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.16em] text-civic-muted">Processed</p>
                  <p className="mt-2 text-2xl font-extrabold text-civic-text">{surveyStatus.processed_frames}</p>
                </div>
                <div className="rounded-[22px] border border-civic-border bg-white px-4 py-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.16em] text-civic-muted">Defects</p>
                  <p className="mt-2 text-2xl font-extrabold text-civic-text">{surveyStatus.total_defects}</p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-base text-civic-muted">
              Start a survey or load the demo dataset to populate live status updates here.
            </p>
          )}
        </div>

        <div className="surface-card p-6">
          <p className="section-kicker">What Happens Next</p>
          <div className="mt-4 space-y-4">
            {[
              "Frames are extracted at the configured one-second interval.",
              "Mock or YOLO detections are attached to the closest GPS points.",
              "Duplicates are merged and severity is computed before persistence.",
              "Use Run Sample Road Video to launch the downloaded dashcam clip without choosing files manually.",
            ].map((item) => (
              <div key={item} className="flex gap-3">
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-orange-400" />
                <p className="text-base text-civic-text">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
