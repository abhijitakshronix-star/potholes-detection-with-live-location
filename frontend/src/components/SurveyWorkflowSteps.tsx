import { Check } from "lucide-react";


const steps = ["Task", "Route", "Capture", "AI Analysis", "Review", "Report"] as const;

interface SurveyWorkflowStepsProps {
  activeStep: number;
  highestStep: number;
  onSelect: (step: number) => void;
}

export function SurveyWorkflowSteps({ activeStep, highestStep, onSelect }: SurveyWorkflowStepsProps) {
  return (
    <div className="overflow-x-auto border-b border-civic-border bg-white px-5 sm:px-7">
      <ol className="flex min-w-[720px] items-center py-5">
        {steps.map((step, index) => {
          const completed = index < highestStep;
          const active = index === activeStep;
          const available = index <= highestStep;
          return (
            <li key={step} className="flex flex-1 items-center last:flex-none">
              <button
                type="button"
                disabled={!available}
                onClick={() => onSelect(index)}
                className="group flex items-center gap-3 text-left disabled:cursor-not-allowed"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border text-sm font-extrabold transition ${
                    completed
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : active
                        ? "border-orange-500 bg-orange-500 text-white shadow-lg shadow-orange-500/20"
                        : "border-civic-border bg-civic-bg text-civic-muted"
                  }`}
                >
                  {completed ? <Check className="h-4 w-4" /> : index + 1}
                </span>
                <span>
                  <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-civic-muted">
                    Step {index + 1}
                  </span>
                  <span className={`block text-sm font-bold ${active ? "text-civic-text" : "text-civic-muted"}`}>
                    {step}
                  </span>
                </span>
              </button>
              {index < steps.length - 1 ? (
                <div className={`mx-4 h-px flex-1 ${index < highestStep ? "bg-emerald-300" : "bg-civic-border"}`} />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
