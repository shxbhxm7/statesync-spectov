import {
  WORKFLOW_STEPS,
} from "@statesync/shared/snapshotSchema.js";

export default function StepBar({ currentStep = 0 }) {
  return (
    <div
      className="step-bar"
      aria-label="Dashboard progress"
    >
      {WORKFLOW_STEPS.map((step, index) => (
        <span
          key={step}
          className={`step ${
            index === currentStep ? "step-active" : index < currentStep ? "step-complete" : ""
          }`}
          aria-current={
            index === currentStep ? "step" : undefined
          }
        >
          <span className="step-number">{index + 1}</span> {step}
          {index < currentStep && " ✓"}
        </span>
      ))}
    </div>
  );
}
