const form = document.getElementById("plan-form");
const examCheckboxes = document.querySelectorAll('input[name="targetExam"]');
const examError = document.getElementById("exam-error");
const countryCodeSelect = document.getElementById("countryCode");
const whatsappInput = document.getElementById("whatsappNumber");
const whatsappError = document.getElementById("whatsapp-error");
const fullWhatsappNumberInput = document.getElementById("fullWhatsappNumber");

// ===== Phone Validation Helpers =====

// Returns the allowed phone length for the selected country code.
function getPhoneMaxLength(countryCode) {
  return countryCode === "+91" ? 10 : 15;
}

// Removes non-digit characters before validation and submission.
function sanitizePhoneNumber(value) {
  return value.replace(/\D/g, "");
}

// Keeps the WhatsApp field length aligned with the selected country code.
function syncPhoneInputLimit() {
  const maxLength = getPhoneMaxLength(countryCodeSelect.value);
  whatsappInput.maxLength = maxLength;
  whatsappInput.value = sanitizePhoneNumber(whatsappInput.value).slice(0, maxLength);
}

// Validates the WhatsApp number, updates inline errors, and stores the full value.
function validateWhatsappNumber() {
  const countryCode = countryCodeSelect.value;
  const maxLength = getPhoneMaxLength(countryCode);
  const digits = sanitizePhoneNumber(whatsappInput.value).slice(0, maxLength);

  whatsappInput.value = digits;

  if (!digits) {
    whatsappInput.setCustomValidity("Please enter your WhatsApp number.");
    whatsappError.textContent = "Please enter your WhatsApp number.";
    fullWhatsappNumberInput.value = "";
    return false;
  }

  if (countryCode === "+91" && digits.length !== 10) {
    whatsappInput.setCustomValidity("Enter a valid 10-digit number");
    whatsappError.textContent = "Enter a valid 10-digit number";
    fullWhatsappNumberInput.value = "";
    return false;
  }

  if (countryCode !== "+91" && digits.length > 15) {
    whatsappInput.setCustomValidity("Enter a valid phone number");
    whatsappError.textContent = "Enter a valid phone number";
    fullWhatsappNumberInput.value = "";
    return false;
  }

  whatsappInput.setCustomValidity("");
  whatsappError.textContent = "";
  fullWhatsappNumberInput.value = `${countryCode}${digits}`;
  return true;
}

// ===== Exam Selection Helpers =====

// Checks whether the user has selected at least one target exam.
function hasSelectedExam() {
  return Array.from(examCheckboxes).some((checkbox) => checkbox.checked);
}

// Returns the selected exam values for building the result page query string.
function getSelectedExams() {
  return Array.from(examCheckboxes)
    .filter((checkbox) => checkbox.checked)
    .map((checkbox) => checkbox.value);
}

// Updates the exam validation message without blocking unrelated inputs.
function updateExamValidation() {
  if (hasSelectedExam()) {
    examError.textContent = "";
    return true;
  }

  examError.textContent = "Please select at least one target exam.";
  return false;
}

// Re-check exam selection whenever a checkbox changes.
examCheckboxes.forEach((checkbox) => {
  checkbox.addEventListener("change", updateExamValidation);
});

// Re-sync phone constraints when the country code changes.
countryCodeSelect.addEventListener("change", () => {
  syncPhoneInputLimit();
  validateWhatsappNumber();
});

// Sanitize live typing so only valid-length digits remain in the phone field.
whatsappInput.addEventListener("input", () => {
  const maxLength = getPhoneMaxLength(countryCodeSelect.value);
  whatsappInput.value = sanitizePhoneNumber(whatsappInput.value).slice(0, maxLength);
  validateWhatsappNumber();
});

// Re-run validation when the user leaves the phone field.
whatsappInput.addEventListener("blur", validateWhatsappNumber);

// Apply initial phone limits before the user starts interacting with the form.
syncPhoneInputLimit();

// Validates the form and forwards the selected exams to the result page.
form.addEventListener("submit", (event) => {
  event.preventDefault();

  validateWhatsappNumber();
  const inputsAreValid = form.reportValidity();
  const examsAreValid = updateExamValidation();

  if (!inputsAreValid || !examsAreValid) {
    return;
  }

  const selectedExams = getSelectedExams();
  const examParam = selectedExams.join(",");
  const phoneParam = fullWhatsappNumberInput.value.trim();

  window.location.href = `result.html?exam=${encodeURIComponent(examParam)}&phone=${encodeURIComponent(
    phoneParam
  )}`;
});
