import io
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

import app as object_lens


class FakeValue:
    def __init__(self, value):
        self.value = value

    def item(self):
        return self.value

    def tolist(self):
        return self.value


class FakeBox:
    cls = FakeValue(0)
    conf = FakeValue(0.93)
    xyxy = [FakeValue([1, 2, 6, 7])]


class FakeResult:
    boxes = [FakeBox()]
    names = {0: "person"}

    def plot(self):
        return np.zeros((8, 8, 3), dtype=np.uint8)


class FakeModel:
    def __init__(self):
        self.confidence = None

    def __call__(self, image, conf, verbose):
        self.confidence = conf
        return [FakeResult()]


def png_image():
    image = Image.new("RGB", (8, 8), "white")
    output = io.BytesIO()
    image.save(output, format="PNG")
    output.seek(0)
    return output


class DetectEndpointTests(unittest.TestCase):
    def setUp(self):
        object_lens.app.config["TESTING"] = True
        self.client = object_lens.app.test_client()

    def test_homepage_renders(self):
        response = self.client.get("/")

        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Every object.", response.data)

    def test_detect_returns_annotations_and_boxes(self):
        model = FakeModel()
        with patch.object(object_lens, "get_model", return_value=model):
            response = self.client.post(
                "/api/detect",
                data={"image": (png_image(), "sample.png"), "confidence": "0.4"},
                content_type="multipart/form-data",
            )

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(model.confidence, 0.4)
        self.assertEqual(payload["detections"][0]["label"], "person")
        self.assertEqual(payload["detections"][0]["box"], [1, 2, 6, 7])
        self.assertTrue(payload["annotated_image"].startswith("data:image/jpeg;base64,"))

    def test_live_detection_omits_annotated_image(self):
        with patch.object(object_lens, "get_model", return_value=FakeModel()):
            response = self.client.post(
                "/api/detect",
                data={
                    "image": (png_image(), "camera-frame.jpg"),
                    "confidence": "0.25",
                    "annotated": "0",
                },
                content_type="multipart/form-data",
            )

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload["detections"][0]["label"], "person")
        self.assertNotIn("annotated_image", payload)

    def test_invalid_image_is_rejected(self):
        response = self.client.post(
            "/api/detect",
            data={"image": (io.BytesIO(b"not an image"), "sample.png")},
            content_type="multipart/form-data",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("supported image", response.get_json()["error"])

    def test_confidence_out_of_range_is_rejected(self):
        with patch.object(object_lens, "get_model") as get_model:
            response = self.client.post(
                "/api/detect",
                data={"image": (png_image(), "sample.png"), "confidence": "1.1"},
                content_type="multipart/form-data",
            )

        self.assertEqual(response.status_code, 400)
        get_model.assert_not_called()

    def test_oversized_dimensions_are_rejected(self):
        with patch.object(object_lens, "MAX_IMAGE_PIXELS", 4):
            response = self.client.post(
                "/api/detect",
                data={"image": (png_image(), "sample.png")},
                content_type="multipart/form-data",
            )

        self.assertEqual(response.status_code, 413)


if __name__ == "__main__":
    unittest.main()
