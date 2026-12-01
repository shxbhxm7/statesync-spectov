const steps = ["Data", "Widgets", "Configure", "Publish"];

export default function StepBar({ currentStep = 0 }) {
  return (
    <div className="step-bar" aria-label="Dashboard progress">
      {steps.map((step, index) => (
        <span
          key={step}
          className={`step ${index === currentStep ? "step-active" : ""}`}
          aria-current={index === currentStep ? "step" : undefined}
        >
          {index + 1} {step}
          {index < currentStep ? " ✓" : ""}
        </span>
      ))}
    </div>
  );
}
