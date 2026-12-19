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
const cameraToggle = document.querySelector("#camera-toggle");
const liveCamera = document.querySelector("#live-camera");
const cameraVideo = document.querySelector("#camera-video");
const cameraOverlay = document.querySelector("#camera-overlay");
const liveDetectionList = document.querySelector("#live-detection-list");

let selectedFile = null;
let previewUrl = null;
let cameraStream = null;
let liveFrameTimer = null;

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
cameraToggle.addEventListener("click", toggleCamera);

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

  renderDetectionList(payload.detections, detectionList);
  const classes = new Set(payload.detections.map((detection) => detection.label));
  document.querySelector("#unique-classes").textContent = `${classes.size} ${classes.size === 1 ? "CLASS" : "CLASSES"}`;
  emptyState.hidden = payload.detections.length > 0;

  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderDetectionList(detections, list) {
  list.replaceChildren();
  for (const detection of detections) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    const confidence = document.createElement("span");
    label.className = "detection-label";
    confidence.className = "detection-confidence";
    label.textContent = detection.label;
    confidence.textContent = `${Math.round(detection.confidence * 100)}%`;
    item.append(label, confidence);
    list.append(item);
  }
}

async function toggleCamera() {
  if (cameraStream) {
    stopCamera();
    return;
  }

  clearError();
  if (!navigator.mediaDevices?.getUserMedia) {
    showError("Camera access requires a supported browser and a secure connection such as localhost.");
    return;
  }

  cameraToggle.disabled = true;
  cameraToggle.querySelector("span").textContent = "Connecting…";
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 480 } },
    });
    cameraVideo.srcObject = cameraStream;
    await cameraVideo.play();
    liveCamera.hidden = false;
    cameraToggle.classList.add("is-active");
    cameraToggle.querySelector("span").textContent = "Stop camera";
    processCameraFrame();
  } catch (error) {
    stopCamera();
    const message = error.name === "NotAllowedError"
      ? "Camera permission was denied. Allow camera access in your browser and try again."
      : error.name === "NotFoundError"
        ? "No camera was found. Connect a camera and try again."
        : "Could not start the camera. Check your browser permissions and try again.";
    showError(message);
  } finally {
    cameraToggle.disabled = false;
  }
}

function stopCamera() {
  window.clearTimeout(liveFrameTimer);
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) track.stop();
  }
  cameraStream = null;
  cameraVideo.srcObject = null;
  cameraOverlay.getContext("2d").clearRect(0, 0, cameraOverlay.width, cameraOverlay.height);
  liveCamera.hidden = true;
  cameraToggle.classList.remove("is-active");
  cameraToggle.querySelector("span").textContent = "Start live detection";
  document.querySelector("#live-status").textContent = "CAMERA OFF";
  document.querySelector("#live-count").textContent = "0 OBJECTS";
  document.querySelector("#live-classes").textContent = "0 CLASSES";
  liveDetectionList.replaceChildren();
}

async function processCameraFrame() {
  if (!cameraStream) return;
  if (!cameraVideo.videoWidth || !cameraVideo.videoHeight) {
    liveFrameTimer = window.setTimeout(processCameraFrame, 100);
    return;
  }

  const scale = Math.min(1, 640 / cameraVideo.videoWidth);
  const frameWidth = Math.round(cameraVideo.videoWidth * scale);
  const frameHeight = Math.round(cameraVideo.videoHeight * scale);
  const frame = document.createElement("canvas");
  frame.width = frameWidth;
  frame.height = frameHeight;
  frame.getContext("2d").drawImage(cameraVideo, 0, 0, frameWidth, frameHeight);

  try {
    const blob = await new Promise((resolve) => frame.toBlob(resolve, "image/jpeg", 0.75));
    if (!blob) throw new Error("Could not capture a camera frame.");

    const formData = new FormData();
    formData.append("image", blob, "camera-frame.jpg");
    formData.append("confidence", confidenceInput.value);
    formData.append("annotated", "0");

    const response = await fetch("/api/detect", { method: "POST", body: formData });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Live detection failed.");
    if (!cameraStream) return;
    drawDetections(payload.detections, frameWidth, frameHeight);
    renderDetectionList(payload.detections, liveDetectionList);
    const classes = new Set(payload.detections.map((detection) => detection.label));
    document.querySelector("#live-count").textContent = `${payload.detections.length} ${payload.detections.length === 1 ? "OBJECT" : "OBJECTS"}`;
    document.querySelector("#live-classes").textContent = `${classes.size} ${classes.size === 1 ? "CLASS" : "CLASSES"}`;
    document.querySelector("#live-status").textContent = "LIVE · DETECTIONS UPDATE AUTOMATICALLY";
  } catch (error) {
    showError(error.message || "Could not process the camera frame.");
    stopCamera();
    return;
  }

  if (cameraStream) liveFrameTimer = window.setTimeout(processCameraFrame, 100);
}

function drawDetections(detections, frameWidth, frameHeight) {
  const context = cameraOverlay.getContext("2d");
  cameraOverlay.width = cameraVideo.videoWidth;
  cameraOverlay.height = cameraVideo.videoHeight;
  context.clearRect(0, 0, cameraOverlay.width, cameraOverlay.height);
  const scaleX = cameraOverlay.width / frameWidth;
  const scaleY = cameraOverlay.height / frameHeight;
  const lineWidth = Math.max(2, cameraOverlay.width / 400);
  const fontSize = Math.max(13, cameraOverlay.width / 48);
  context.lineWidth = lineWidth;
  context.font = `600 ${fontSize}px "DM Sans", sans-serif`;
  context.textBaseline = "top";

  for (const detection of detections) {
    const [x1, y1, x2, y2] = detection.box;
    const x = x1 * scaleX;
    const y = y1 * scaleY;
    const width = (x2 - x1) * scaleX;
    const height = (y2 - y1) * scaleY;
    const label = `${detection.label} ${Math.round(detection.confidence * 100)}%`;
    const labelWidth = context.measureText(label).width + 12;
    const labelHeight = fontSize + 8;

    context.strokeStyle = "#5ce08a";
    context.strokeRect(x, y, width, height);
    context.fillStyle = "#245c3d";
    context.fillRect(x, Math.max(0, y - labelHeight), labelWidth, labelHeight);
    context.fillStyle = "#ffffff";
    context.fillText(label, x + 6, Math.max(0, y - labelHeight) + 4);
  }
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
