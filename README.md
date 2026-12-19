# Object Lens

A local object-detection app powered by Ultralytics YOLO. Upload a JPEG, PNG, or WebP image to view and download an annotated result, or enable live detection from your camera.

## Run locally

1. Create and activate a virtual environment:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

2. Install the dependencies:

   ```bash
   pip install -r requirements.txt
   ```

3. Start the app:

   ```bash
   python app.py
   ```

4. Open [http://127.0.0.1:5000](http://127.0.0.1:5000).

On the first detection, Ultralytics downloads the `yolo11m.pt` model weights. This medium model prioritizes accuracy over speed, so live detections may update more slowly, especially on a CPU-only computer. To use a different Ultralytics-compatible model, set `YOLO_MODEL` to its model name or local weights path before starting the app.

For live detection, allow camera access in your browser when prompted. Camera frames are processed locally by the app; the update rate depends on your computer's inference speed. Uploaded images are limited to 12 MB and 25 megapixels.
