# Object Lens

A local image object-detection app powered by Ultralytics YOLO. Upload a JPEG, PNG, or WebP image, adjust the confidence threshold, and view or download the annotated result.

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

On the first detection, Ultralytics downloads its small `yolo11n.pt` model weights. To use a different Ultralytics-compatible model, set `YOLO_MODEL` to its model name or local weights path before starting the app.

Images are processed by the local server and are not uploaded to a third-party service. Uploads are limited to 12 MB and 25 megapixels.
