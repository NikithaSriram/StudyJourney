const resultContainer = document.getElementById("resultContainer");
const endMonthInput = document.getElementById("endMonthInput");
const savePlanButton = document.getElementById("savePlanButton");
const screenshotButton = document.getElementById("screenshotButton");
const screenshotMessage = document.getElementById("screenshotMessage");
const resultCaptureArea = document.getElementById("resultCaptureArea");

const CONFIGURED_END_MONTH = "2027-04";
const TIMELINE_TYPES = ["Live360", "TnD", "OneShot", "Revision"];
const MONTH_WIDTH = 92;

const EXAM_CONFIG = {
  inicet_may: {
    label: "INICET May 2026",
    summary: "Revision-first plan",
    steps: [{ type: "Revision", duration: 1 }],
  },
  neet_pg: {
    label: "NEET PG August 2026",
    summary: "LiveTnD Plan - 4 Months",
    steps: [
      { type: "OneShot", duration: 0.33 },
      { type: "TnD", duration: 3 },
      { type: "Revision", duration: 1 },
    ],
  },
  inicet_nov: {
    label: "INICET November 2026",
    summary: "LiveTnD Plan - 6 Months",
    steps: [
      { type: "OneShot", duration: 0.33 },
      { type: "TnD", duration: 4 },
      { type: "Revision", duration: 2 },
    ],
  },
  next_year: {
    label: "Next year or later",
    summary: "Live360 - 9+1 Months Plan",
    steps: [
      { type: "Live360", duration: 6 },
      { type: "TnD", duration: 3 },
      { type: "OneShot", duration: 0.33 },
      { type: "Revision", duration: 2 },
    ],
  },
};

const EXAM_DATE_MAP = {
  inicet_may: {
    date: "2026-05-16",
    label: "INICET May 2026",
    status: "confirmed",
  },
  neet_pg: {
    date: "2026-08-30",
    label: "NEET PG 2026",
    status: "confirmed",
  },
  inicet_nov: {
    date: "2026-11-08",
    label: "INICET Nov 2026",
    status: "tentative",
  },
};

const TYPE_CLASS_MAP = {
  Live360: "timeline-bar--live360",
  TnD: "timeline-bar--tnd",
  OneShot: "timeline-bar--oneshot",
  Revision: "timeline-bar--revision",
};

// Shared result-page state for the visible axis window and editable plans.
const state = {
  axisStartDate: startOfMonth(new Date()),
  configuredEndDate: parseMonthValue(CONFIGURED_END_MONTH),
  selectedPlans: [],
  timelineMonths: [],
};

// Pointer interaction state used while dragging or resizing a timeline bar.
const dragState = {
  active: false,
  mode: "move",
  planIndex: null,
  stepId: null,
  pointerId: null,
  startPointerX: 0,
  initialStartIndex: 0,
  initialDuration: 0,
};

// ===== Date And Formatting Helpers =====

// Normalizes a date to the first of the month for timeline calculations.
function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

// Parses a YYYY-MM month input value into a Date instance.
function parseMonthValue(value) {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

// Parses a YYYY-MM-DD date input value into a Date instance.
function parseDateValue(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// Formats a Date for the month input control.
function formatMonthValue(date) {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

// Formats a Date for standard date input controls.
function formatDateValue(date) {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// Produces a compact month label for summaries and notes.
function formatMonthLabel(date) {
  return date.toLocaleString("en-US", {
    month: "short",
    year: "numeric",
  });
}

// Produces a readable full date for tooltips and control metadata.
function formatFullDate(date) {
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// Produces a short label for exam markers on the timeline.
function formatShortMonthDay(date) {
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// Adds whole months while keeping dates aligned to month boundaries.
function addMonths(date, amount) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

// Adds a day offset when converting between timeline units and calendar dates.
function addDays(date, amount) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + amount);
  return nextDate;
}

// Returns the month distance between two month-aligned dates.
function diffInMonths(startDate, endDate) {
  return (
    (endDate.getFullYear() - startDate.getFullYear()) * 12 +
    (endDate.getMonth() - startDate.getMonth())
  );
}

// Returns the whole-day distance between two dates for date input syncing.
function diffInDays(startDate, endDate) {
  const millisecondsPerDay = 1000 * 60 * 60 * 24;
  return Math.round((endDate - startDate) / millisecondsPerDay);
}

// Formats durations as months or days depending on the step length.
function formatDuration(duration) {
  if (duration < 1) {
    const days = Math.max(1, Math.round(duration * 30));
    return `${days} days`;
  }

  return Number.isInteger(duration) ? `${duration} mo` : `${duration.toFixed(2)} mo`;
}

// ===== Timeline Data Helpers =====

// Maps a plan to its exam marker position if the exam has a known date.
function getExamIndicator(plan) {
  const examConfig = EXAM_DATE_MAP[plan.examKey];

  if (!examConfig) {
    return null;
  }

  const examDate = new Date(`${examConfig.date}T00:00:00`);
  const examMonthStart = startOfMonth(examDate);
  const monthIndex = diffInMonths(state.axisStartDate, examMonthStart);
  const position = monthIndex + examDate.getDate() / 30;

  if (position < 0 || position > state.timelineMonths.length) {
    return null;
  }

  return {
    ...examConfig,
    dateObject: examDate,
    left: position * MONTH_WIDTH,
  };
}

// Keeps editable steps from collapsing below a visible minimum duration.
function getMinDuration() {
  return 1 / 30;
}

// Returns the exclusive end position used for overlap and layout calculations.
function getStepEnd(step) {
  return step.startIndex + step.duration;
}

// Converts a timeline index into an approximate calendar date.
function getDateFromIndex(index) {
  return addDays(state.axisStartDate, Math.round(index * 30));
}

// Returns the inclusive end date shown in the control metadata and date inputs.
function getInclusiveEndDate(step) {
  if (step.duration <= 0) {
    return getDateFromIndex(step.startIndex);
  }

  const durationDays = Math.max(1, Math.round(step.duration * 30));
  return addDays(getDateFromIndex(step.startIndex), durationDays - 1);
}

// Builds the initial plan layout by placing configured steps back-to-back once.
function createSequentialSteps(stepDefinitions, examKey) {
  let cursor = 0;

  return stepDefinitions.map((step, index) => {
    const duration = Math.max(0, Number(step.duration) || 0);
    const currentStep = {
      id: `${examKey}-${step.type.toLowerCase()}-${index}`,
      type: step.type,
      duration,
      startIndex: cursor,
    };

    cursor += duration;
    return currentStep;
  });
}

// Creates a full step template so every plan renders the same timeline rows.
function createBaseSteps() {
  return TIMELINE_TYPES.map((type) => ({
    type,
    duration: 0,
  }));
}

// Merges configured step durations into the full base timeline structure.
function mergePlanSteps(configuredSteps) {
  const mergedSteps = createBaseSteps();

  configuredSteps.forEach((configuredStep) => {
    const matchingStep = mergedSteps.find((step) => step.type === configuredStep.type);

    if (!matchingStep) {
      return;
    }

    matchingStep.duration = Math.max(0, Number(configuredStep.duration) || 0);
  });

  return mergedSteps;
}

// Builds the editable plan state for a selected exam key.
function buildPlanState(examKey) {
  const definition = EXAM_CONFIG[examKey];

  if (!definition) {
    return null;
  }

  return {
    examKey,
    label: definition.label,
    summary: definition.summary,
    steps: createSequentialSteps(mergePlanSteps(definition.steps), examKey),
  };
}

// Finds the furthest visible end across all plans so the axis can expand as needed.
function getMaxPlanEnd(plans) {
  return plans.reduce((maxValue, plan) => {
    const planEnd = plan.steps.reduce((latest, step) => {
      return Math.max(latest, getStepEnd(step));
    }, 0);

    return Math.max(maxValue, planEnd);
  }, 0);
}

// Prevents the configured end month from moving before the current axis start.
function normalizeConfiguredEndDate(date) {
  if (date < state.axisStartDate) {
    return state.axisStartDate;
  }

  return startOfMonth(date);
}

// Rebuilds the month axis based on both the configured end date and plan lengths.
function buildTimelineMonths() {
  const configuredUnits =
    Math.max(0, diffInMonths(state.axisStartDate, state.configuredEndDate)) + 1;
  const requiredUnits = Math.ceil(getMaxPlanEnd(state.selectedPlans));
  const totalUnits = Math.max(configuredUnits, requiredUnits, 1);

  return Array.from({ length: totalUnits }, (_, index) => {
    const date = addMonths(state.axisStartDate, index);
    return {
      index,
      key: formatMonthValue(date),
      label: date.toLocaleString("en-US", { month: "short" }),
      year: date.getFullYear(),
    };
  });
}

// Returns the last visible date so input ranges stay inside the rendered timeline.
function getLastTimelineDate() {
  return addDays(addMonths(state.axisStartDate, state.timelineMonths.length), -1);
}

// Keeps the end-month input aligned with the normalized state value.
function syncEndMonthInput() {
  endMonthInput.min = formatMonthValue(state.axisStartDate);
  endMonthInput.value = formatMonthValue(state.configuredEndDate);
}

// Reads the current phone and selected exams from the result page URL.
function getPlanQueryData() {
  const params = new URLSearchParams(window.location.search);

  return {
    phone: params.get("phone") || "",
    examParam: params.get("exam") || "",
  };
}

// Collects the current plan payload so it is ready to plug into a backend later.
function savePlan() {
  const { phone, examParam } = getPlanQueryData();

  if (!phone) {
    window.alert("Phone number is missing. Please go back and enter your phone number.");
    return null;
  }

  const payload = {
    phone,
    exams: examParam,
    timeline: state.selectedPlans,
    updated_at: new Date().toISOString(),
  };

  console.log(payload);
  return payload;
}

// Captures the result area as an image without affecting the editable timeline state.
async function downloadScreenshot() {
  screenshotMessage.textContent = "";

  if (typeof window.html2canvas !== "function") {
    screenshotMessage.textContent = "Screenshot is not available right now.";
    return;
  }

  screenshotButton.disabled = true;
  screenshotButton.textContent = "Preparing Screenshot...";

  try {
    const canvas = await window.html2canvas(resultCaptureArea, {
      backgroundColor: "#f4f7fb",
      scale: 2,
      useCORS: true,
      scrollX: 0,
      scrollY: -window.scrollY,
      windowWidth: document.documentElement.scrollWidth,
      windowHeight: document.documentElement.scrollHeight,
    });

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "study-plan-timeline.png";
    link.click();

    screenshotMessage.textContent = "Screenshot downloaded.";
  } catch (error) {
    screenshotMessage.textContent = "Unable to capture screenshot. Please try again.";
  } finally {
    screenshotButton.disabled = false;
    screenshotButton.textContent = "Take Screenshot";
  }
}

// Reorders steps after a change, preserving the moved step and removing overlap.
// This is where minimum duration, start >= 0, and no-overlap constraints are enforced.
function syncPlanSteps(plan, changedIndex) {
  const originalOrder = new Map(plan.steps.map((step, index) => [step.id, index]));

  plan.steps.forEach((step) => {
    const nextDuration = Math.max(0, Number(step.duration) || 0);
    step.duration = nextDuration > 0 ? Math.max(getMinDuration(step.type), nextDuration) : 0;
    step.startIndex = Math.max(0, Number(step.startIndex) || 0);
  });

  const compareSteps = (stepA, stepB) => {
    if (stepA.startIndex !== stepB.startIndex) {
      return stepA.startIndex - stepB.startIndex;
    }

    if (stepA.id === changedIndex) {
      return -1;
    }

    if (stepB.id === changedIndex) {
      return 1;
    }

    return originalOrder.get(stepA.id) - originalOrder.get(stepB.id);
  };

  const movedStep = plan.steps.find((step) => step.id === changedIndex);

  if (!movedStep) {
    let cursor = 0;
    plan.steps = [...plan.steps].sort(compareSteps);

    plan.steps.forEach((step) => {
      step.startIndex = Math.max(step.startIndex, cursor);
      cursor = getStepEnd(step);
    });

    return;
  }

  const beforeSteps = [];
  const afterSteps = [];
  const sortedSteps = [...plan.steps].sort(compareSteps);
  let beforeCursor = 0;

  sortedSteps.forEach((step) => {
    if (step.id === movedStep.id) {
      return;
    }

    if (step.startIndex < movedStep.startIndex) {
      const candidateStart = Math.max(step.startIndex, beforeCursor);
      const candidateEnd = candidateStart + step.duration;

      if (candidateEnd <= movedStep.startIndex) {
        step.startIndex = candidateStart;
        beforeSteps.push(step);
        beforeCursor = candidateEnd;
        return;
      }
    }

    afterSteps.push(step);
  });

  let afterCursor = getStepEnd(movedStep);

  afterSteps.sort(compareSteps).forEach((step) => {
    step.startIndex = Math.max(step.startIndex, afterCursor);
    afterCursor = getStepEnd(step);
  });

  plan.steps = [...beforeSteps, movedStep, ...afterSteps].sort(compareSteps);
}

// Resolves a step by stable id so drag and control updates survive reordering.
function getPlanStep(plan, stepId) {
  if (!plan) {
    return null;
  }

  return plan.steps.find((step) => step.id === stepId) || null;
}

// Applies a user edit, normalizes the affected plan, then re-renders the timeline.
function applyStepChange(planIndex, stepId, changes) {
  const plan = state.selectedPlans[planIndex];
  const step = getPlanStep(plan, stepId);

  if (!plan || !step) {
    return;
  }

  if (typeof changes.startIndex === "number") {
    step.startIndex = Math.max(0, changes.startIndex);
  }

  if (typeof changes.duration === "number") {
    const nextDuration = Math.max(0, changes.duration);
    step.duration =
      nextDuration > 0 ? Math.max(getMinDuration(step.type), nextDuration) : 0;
  }

  syncPlanSteps(plan, stepId);
  state.timelineMonths = buildTimelineMonths();
  renderResults();
}

// ===== Timeline Rendering =====

// Renders the legend that maps bar colors to plan step types.
function createLegend() {
  const legend = document.createElement("div");
  legend.className = "timeline-legend";

  TIMELINE_TYPES.forEach((type) => {
    const item = document.createElement("div");
    item.className = "timeline-legend__item";

    const swatch = document.createElement("span");
    swatch.className = `timeline-legend__swatch timeline-legend__swatch--${type.toLowerCase()}`;

    const label = document.createElement("span");
    label.textContent = type;

    item.appendChild(swatch);
    item.appendChild(label);
    legend.appendChild(item);
  });

  return legend;
}

// Renders the month axis shown above each plan timeline.
function createMonthAxis(board) {
  const axis = document.createElement("div");
  axis.className = "timeline-axis";

  const axisLabel = document.createElement("div");
  axisLabel.className = "timeline-axis-label";
  axisLabel.textContent = "Months";

  const monthRow = document.createElement("div");
  monthRow.className = "timeline-axis-months";

  state.timelineMonths.forEach((month) => {
    const monthCell = document.createElement("div");
    monthCell.className = "timeline-month";
    monthCell.innerHTML = `${month.label}<br>${month.year}`;
    monthRow.appendChild(monthCell);
  });

  axis.appendChild(axisLabel);
  axis.appendChild(monthRow);
  board.appendChild(axis);
}

// Creates the vertical exam marker line and optional label overlay.
function createExamLine(indicator, showLabel) {
  const line = document.createElement("div");
  line.className = `timeline-exam-line timeline-exam-line--${indicator.status}`;
  line.style.left = `${indicator.left}px`;
  line.title = `${indicator.label} - ${formatShortMonthDay(indicator.dateObject)} (${
    indicator.status === "confirmed" ? "Confirmed" : "Tentative"
  })`;

  if (showLabel) {
    const label = document.createElement("span");
    label.className = "timeline-exam-label";
    label.textContent =
      indicator.status === "tentative"
        ? `${indicator.label} (Tentative)`
        : indicator.label;
    line.appendChild(label);
  }

  return line;
}

// Renders one row of the timeline, including the draggable bar for that step type.
function createTimelineRow(type, plan, indicator, showExamLabel) {
  const row = document.createElement("div");
  row.className = "timeline-row";

  const label = document.createElement("div");
  label.className = "timeline-row-label";
  label.textContent = type;

  const track = document.createElement("div");
  track.className = "timeline-track";

  if (indicator) {
    track.appendChild(createExamLine(indicator, showExamLabel));
  }

  const step = plan.steps.find((item) => item.type === type);

  if (step && step.duration > 0) {
    const bar = document.createElement("div");
    bar.className = `timeline-bar ${TYPE_CLASS_MAP[type]}`;
    bar.dataset.planIndex = `${state.selectedPlans.indexOf(plan)}`;
    bar.dataset.stepId = step.id;
    bar.style.left = `${step.startIndex * MONTH_WIDTH}px`;
    bar.style.width = `${step.duration * MONTH_WIDTH}px`;
    bar.title = `${type} | start ${formatFullDate(
      getDateFromIndex(step.startIndex)
    )} | duration ${formatDuration(step.duration)}`;

    const leftHandle = document.createElement("div");
    leftHandle.className = "timeline-resize-handle timeline-resize-handle--left";
    leftHandle.dataset.resize = "left";

    const rightHandle = document.createElement("div");
    rightHandle.className = "timeline-resize-handle timeline-resize-handle--right";
    rightHandle.dataset.resize = "right";

    bar.appendChild(leftHandle);
    bar.appendChild(rightHandle);
    track.appendChild(bar);
  }

  row.appendChild(label);
  row.appendChild(track);

  return row;
}

// Builds the control card used to edit a step with slider and date inputs.
function createControl(plan, planIndex, step) {
  const control = document.createElement("div");
  control.className = "timeline-control";
  control.dataset.planIndex = `${planIndex}`;
  control.dataset.stepId = step.id;
  control.dataset.type = step.type;

  const header = document.createElement("div");
  header.className = "timeline-control__header";

  const title = document.createElement("h3");
  title.className = "timeline-control__title";
  title.textContent = step.type;

  const meta = document.createElement("div");
  meta.className = "timeline-control__meta";
  meta.textContent =
    step.duration > 0
      ? `${formatFullDate(getDateFromIndex(step.startIndex))} to ${formatFullDate(
          getInclusiveEndDate(step)
        )}`
      : "No duration set yet";

  header.appendChild(title);
  header.appendChild(meta);

  const slider = document.createElement("input");
  slider.className = "timeline-slider";
  slider.type = "range";
  slider.min = "0";
  slider.max = `${Math.max(state.timelineMonths.length - step.duration, 0)}`;
  slider.step = "0.01";
  slider.value = step.startIndex.toFixed(2);

  const fieldGrid = document.createElement("div");
  fieldGrid.className = "timeline-control__grid";

  const startField = document.createElement("label");
  startField.className = "timeline-field";
  startField.innerHTML = '<span>Start date</span>';

  const startInput = document.createElement("input");
  startInput.type = "date";
  startInput.className = "timeline-range-start";
  startInput.min = formatDateValue(state.axisStartDate);
  startInput.max = formatDateValue(getLastTimelineDate());
  startInput.value = formatDateValue(getDateFromIndex(step.startIndex));

  const endField = document.createElement("label");
  endField.className = "timeline-field";
  endField.innerHTML = '<span>End date</span>';

  const endInput = document.createElement("input");
  endInput.type = "date";
  endInput.className = "timeline-range-end";
  endInput.min = formatDateValue(state.axisStartDate);
  endInput.max = formatDateValue(getLastTimelineDate());
  endInput.value = formatDateValue(getInclusiveEndDate(step));

  startField.appendChild(startInput);
  endField.appendChild(endInput);
  fieldGrid.appendChild(startField);
  fieldGrid.appendChild(endField);

  control.appendChild(header);
  control.appendChild(slider);
  control.appendChild(fieldGrid);

  return control;
}

// Assembles the full section for one plan, including header, chart, and controls.
function createTimelineSection(plan, planIndex) {
  const section = document.createElement("section");
  section.className = "timeline-section";

  const header = document.createElement("div");
  header.className = "timeline-section__header";

  const title = document.createElement("h2");
  title.textContent = plan.label;

  const summary = document.createElement("p");
  summary.className = "timeline-section__meta";
  summary.textContent = `${plan.summary}. Drag bars, resize them from either edge, move sliders, or edit the month range to customize the sequence.`;

  const note = document.createElement("p");
  note.className = "timeline-note";
  note.textContent = `Timeline starts in ${formatMonthLabel(
    state.axisStartDate
  )} and currently extends through ${formatMonthLabel(
    addMonths(state.axisStartDate, state.timelineMonths.length - 1)
  )}.`;

  header.appendChild(title);
  header.appendChild(summary);
  header.appendChild(note);
  header.appendChild(createLegend());

  const mobileHint = document.createElement("p");
  mobileHint.className = "timeline-mobile-hint";
  mobileHint.textContent = "For best experience, view in landscape mode.";

  const scroll = document.createElement("div");
  scroll.className = "timeline-scroll";

  const board = document.createElement("div");
  board.className = "timeline-board";
  board.style.setProperty("--month-count", state.timelineMonths.length);
  board.style.setProperty("--month-width", `${MONTH_WIDTH}px`);
  const examIndicator = getExamIndicator(plan);

  createMonthAxis(board);

  TIMELINE_TYPES.forEach((type, index) => {
    board.appendChild(createTimelineRow(type, plan, examIndicator, index === 0));
  });

  scroll.appendChild(board);

  const controls = document.createElement("div");
  controls.className = "timeline-controls";

  plan.steps.forEach((step) => {
    controls.appendChild(createControl(plan, planIndex, step));
  });

  section.appendChild(header);
  section.appendChild(mobileHint);
  section.appendChild(scroll);
  section.appendChild(controls);

  return section;
}

// Displays a fallback message when no valid plans can be rendered.
function renderEmptyState() {
  resultContainer.innerHTML =
    '<p class="empty-state">No plan selected. Please go back and try again.</p>';
}

// Re-renders the entire result page from the current in-memory state.
function renderResults() {
  resultContainer.innerHTML = "";

  if (!state.selectedPlans.length) {
    renderEmptyState();
    return;
  }

  state.selectedPlans.forEach((plan, planIndex) => {
    resultContainer.appendChild(createTimelineSection(plan, planIndex));
  });
}

// ===== Control Input Handling =====

// Converts start/end date edits back into timeline units and fixes inverted ranges.
function handleRangeUpdate(control) {
  const planIndex = Number(control.dataset.planIndex);
  const stepId = control.dataset.stepId;
  const startInput = control.querySelector(".timeline-range-start");
  const endInput = control.querySelector(".timeline-range-end");

  if (!startInput.value || !endInput.value) {
    return;
  }

  let startDate = parseDateValue(startInput.value);
  let endDate = parseDateValue(endInput.value);

  if (endDate < startDate) {
    endDate = startDate;
    endInput.value = startInput.value;
  }

  const startIndex = diffInDays(state.axisStartDate, startDate) / 30;
  const duration = (diffInDays(startDate, endDate) + 1) / 30;

  applyStepChange(planIndex, stepId, { startIndex, duration });
}

// Handles slider and date input changes from the editable control cards.
function handleControlInput(event) {
  const control = event.target.closest(".timeline-control");

  if (!control) {
    return;
  }

  if (event.target.classList.contains("timeline-slider")) {
    applyStepChange(
      Number(control.dataset.planIndex),
      control.dataset.stepId,
      { startIndex: Number(event.target.value) }
    );
    return;
  }

  if (
    event.target.classList.contains("timeline-range-start") ||
    event.target.classList.contains("timeline-range-end")
  ) {
    handleRangeUpdate(control);
  }
}

// Treats vertical wheel gestures as horizontal scrolling on wide timeline boards.
function handleTimelineWheel(event) {
  const scrollContainer = event.target.closest(".timeline-scroll");

  if (!scrollContainer) {
    return;
  }

  if (scrollContainer.scrollWidth <= scrollContainer.clientWidth) {
    return;
  }

  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
    return;
  }

  event.preventDefault();
  scrollContainer.scrollLeft += event.deltaY;
}

// ===== Drag And Resize Logic =====

// Starts a drag or resize gesture and stores the initial step position.
function handleBarPointerDown(event) {
  const bar = event.target.closest(".timeline-bar");

  if (!bar) {
    return;
  }

  const resizeHandle = event.target.closest(".timeline-resize-handle");

  dragState.active = true;
  dragState.mode = resizeHandle ? resizeHandle.dataset.resize : "move";
  dragState.planIndex = Number(bar.dataset.planIndex);
  dragState.stepId = bar.dataset.stepId;
  dragState.pointerId = event.pointerId;
  dragState.startPointerX = event.clientX;
  const step = getPlanStep(state.selectedPlans[dragState.planIndex], dragState.stepId);

  if (!step) {
    clearDragState();
    return;
  }

  dragState.initialStartIndex = step.startIndex;
  dragState.initialDuration = step.duration;

  document.body.classList.add("is-dragging");
  bar.setPointerCapture(event.pointerId);
  event.preventDefault();
}

// Updates the active bar interaction while preserving shared step constraints.
function handleBarPointerMove(event) {
  if (!dragState.active || event.pointerId !== dragState.pointerId) {
    return;
  }

  const deltaX = event.clientX - dragState.startPointerX;
  const deltaUnits = deltaX / MONTH_WIDTH;
  const plan = state.selectedPlans[dragState.planIndex];
  const step = getPlanStep(plan, dragState.stepId);

  if (!step) {
    clearDragState();
    return;
  }

  const stepEnd = dragState.initialStartIndex + dragState.initialDuration;

  if (dragState.mode === "move") {
    applyStepChange(dragState.planIndex, dragState.stepId, {
      startIndex: dragState.initialStartIndex + deltaUnits,
    });
    return;
  }

  if (dragState.mode === "right") {
    applyStepChange(dragState.planIndex, dragState.stepId, {
      duration: dragState.initialDuration + deltaUnits,
    });
    return;
  }

  if (dragState.mode === "left") {
    // Left-edge resize cannot move before zero or collapse below the minimum size.
    const minStartIndex = 0;
    const maxStartIndex = stepEnd - getMinDuration(step.type);
    const nextStartIndex = Math.min(
      Math.max(dragState.initialStartIndex + deltaUnits, minStartIndex),
      maxStartIndex
    );

    applyStepChange(dragState.planIndex, dragState.stepId, {
      startIndex: nextStartIndex,
      duration: stepEnd - nextStartIndex,
    });
  }
}

// Clears the transient gesture state once dragging or resizing is finished.
function clearDragState() {
  dragState.active = false;
  dragState.mode = "move";
  dragState.planIndex = null;
  dragState.stepId = null;
  dragState.pointerId = null;
  dragState.startPointerX = 0;
  dragState.initialStartIndex = 0;
  dragState.initialDuration = 0;
  document.body.classList.remove("is-dragging");
}

// Ends the active pointer gesture when the captured pointer is released.
function handleBarPointerUp(event) {
  if (!dragState.active || event.pointerId !== dragState.pointerId) {
    return;
  }

  clearDragState();
}

// ===== Initialization And Event Wiring =====

// Reads the selected exams from the URL, builds plan state, and performs the first render.
function initializeApp() {
  const { examParam } = getPlanQueryData();

  if (!examParam) {
    renderEmptyState();
    return;
  }

  const exams = examParam
    .split(",")
    .map((exam) => exam.trim())
    .filter(Boolean);

  state.selectedPlans = exams.map(buildPlanState).filter(Boolean);

  if (!state.selectedPlans.length) {
    renderEmptyState();
    return;
  }

  state.configuredEndDate = normalizeConfiguredEndDate(state.configuredEndDate);
  syncEndMonthInput();
  state.timelineMonths = buildTimelineMonths();
  renderResults();
}

// Updates the visible month window when the user changes the timeline end month.
endMonthInput.addEventListener("change", (event) => {
  if (!event.target.value) {
    syncEndMonthInput();
    return;
  }

  state.configuredEndDate = normalizeConfiguredEndDate(
    parseMonthValue(event.target.value)
  );
  syncEndMonthInput();
  state.timelineMonths = buildTimelineMonths();
  renderResults();
});

// Delegate control events so freshly re-rendered cards keep working automatically.
resultContainer.addEventListener("input", handleControlInput);
resultContainer.addEventListener("change", handleControlInput);
resultContainer.addEventListener("pointerdown", handleBarPointerDown);
resultContainer.addEventListener("wheel", handleTimelineWheel, { passive: false });

// Window-level pointer listeners keep drag interactions active outside the bar element.
window.addEventListener("pointermove", handleBarPointerMove);
window.addEventListener("pointerup", handleBarPointerUp);
window.addEventListener("pointercancel", handleBarPointerUp);
savePlanButton.addEventListener("click", savePlan);
screenshotButton.addEventListener("click", downloadScreenshot);

initializeApp();
