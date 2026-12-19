import base64
import io
import os
from functools import lru_cache

from flask import Flask, jsonify, render_template, request
from PIL import Image, UnidentifiedImageError

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000


@lru_cache(maxsize=1)
def get_model():
    from ultralytics import YOLO

    return YOLO(os.environ.get("YOLO_MODEL", "yolo11m.pt"))


@app.get("/")
def index():
    return render_template("index.html")


@app.post("/api/detect")
def detect():
    uploaded_file = request.files.get("image")
    if uploaded_file is None or not uploaded_file.filename:
        return jsonify(error="Choose an image to detect objects in."), 400

    try:
        with Image.open(uploaded_file.stream) as source:
            if source.width * source.height > MAX_IMAGE_PIXELS:
                return jsonify(error="Image is too large. Maximum dimensions are 25 megapixels."), 413
            image = source.convert("RGB")
    except (UnidentifiedImageError, OSError):
        return jsonify(error="That file is not a supported image. Try JPEG, PNG, or WebP."), 400

    try:
        confidence = float(request.form.get("confidence", "0.25"))
    except ValueError:
        return jsonify(error="Confidence must be a number between 0 and 1."), 400
    if not 0 <= confidence <= 1:
        return jsonify(error="Confidence must be between 0 and 1."), 400

    result = get_model()(image, conf=confidence, verbose=False)[0]
    detections = []
    for box in result.boxes:
        class_id = int(box.cls.item())
        detections.append(
            {
                "class_id": class_id,
                "label": result.names[class_id],
                "confidence": float(box.conf.item()),
                "box": [round(float(value), 1) for value in box.xyxy[0].tolist()],
            }
        )

    response = {
        "detections": detections,
        "image_width": image.width,
        "image_height": image.height,
    }

    if request.form.get("annotated", "1") != "0":
        # Ultralytics returns plotted images in BGR order.
        annotated = Image.fromarray(result.plot()[:, :, ::-1])
        output = io.BytesIO()
        annotated.save(output, format="JPEG", quality=90)
        response["annotated_image"] = (
            "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode("ascii")
        )

    return jsonify(response)


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify(error="Image is too large. Maximum upload size is 12 MB."), 413


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5000")))
