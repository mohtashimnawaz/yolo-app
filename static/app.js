const fileInput = document.querySelector("#image-input");
const dropzone = document.querySelector("#dropzone");
const detectButton = document.querySelector("#detect-button");
const confidenceInput = document.querySelector("#confidence");
const confidenceValue = document.querySelector("#confidence-value");
const errorMessage = document.querySelector("#error-message");
const results = document.querySelector("#results");
const originalImage = document.querySelector("#original-image");
const annotatedImage = document.querySelector("#annotated-image");
const detectionList = document.querySelector("#detection-list");
const emptyState = document.querySelector("#empty-state");
const downloadButton = document.querySelector("#download-button");

let selectedFile = null;
let previewUrl = null;

confidenceInput.addEventListener("input", () => {
  confidenceValue.textContent = Math.round(Number(confidenceInput.value) * 100);
});

fileInput.addEventListener("change", () => {
  selectFile(fileInput.files[0]);
});

for (const eventName of ["dragenter", "dragover"]) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("is-dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("is-dragging");
  });
}

dropzone.addEventListener("drop", (event) => {
  selectFile(event.dataTransfer.files[0]);
});

detectButton.addEventListener("click", runDetection);

function selectFile(file) {
  if (!file) return;
  clearError();

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    showError("Choose a JPEG, PNG, or WebP image.");
    return;
  }
  if (file.size > 12 * 1024 * 1024) {
    showError("This image is over the 12 MB upload limit.");
    return;
  }

  selectedFile = file;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(file);
  originalImage.src = previewUrl;
  results.hidden = true;
  dropzone.classList.add("has-file");
  dropzone.querySelector(".drop-title").textContent = file.name;
  dropzone.querySelector(".drop-subtitle").textContent = `${formatBytes(file.size)} · Click to choose another`;
  detectButton.disabled = false;
}

async function runDetection() {
  if (!selectedFile) return;
  clearError();
  detectButton.disabled = true;
  detectButton.classList.add("is-loading");
  detectButton.querySelector(".button-label").textContent = "Finding objects…";

  const formData = new FormData();
  formData.append("image", selectedFile);
  formData.append("confidence", confidenceInput.value);

  try {
    const response = await fetch("/api/detect", { method: "POST", body: formData });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Detection failed. Please try again.");
    showResults(payload);
  } catch (error) {
    showError(error.message || "Could not reach the detector. Check that the app is running and try again.");
  } finally {
    detectButton.disabled = false;
    detectButton.classList.remove("is-loading");
    detectButton.querySelector(".button-label").textContent = "Detect objects";
  }
}

function showResults(payload) {
  annotatedImage.src = payload.annotated_image;
  document.querySelector("#image-dimensions").textContent = `${payload.image_width} × ${payload.image_height}`;
  document.querySelector("#detection-count").textContent = `${payload.detections.length} FOUND`;
  downloadButton.href = payload.annotated_image;
  downloadButton.hidden = false;

  detectionList.replaceChildren();
  const classes = new Set(payload.detections.map((detection) => detection.label));
  document.querySelector("#unique-classes").textContent = `${classes.size} ${classes.size === 1 ? "CLASS" : "CLASSES"}`;
  emptyState.hidden = payload.detections.length > 0;

  for (const detection of payload.detections) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    const confidence = document.createElement("span");
    label.className = "detection-label";
    confidence.className = "detection-confidence";
    label.textContent = detection.label;
    confidence.textContent = `${Math.round(detection.confidence * 100)}%`;
    item.append(label, confidence);
    detectionList.append(item);
  }

  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}

function formatBytes(bytes) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
