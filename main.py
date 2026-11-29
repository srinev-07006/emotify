import io
import os
import base64
import cv2
import numpy as np
from PIL import Image, ImageOps
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from hsemotion_onnx.facial_emotions import HSEmotionRecognizer

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

LABEL_MAP = {
    "Anger": "angry",
    "Disgust": "disgust",
    "Fear": "fear",
    "Happiness": "happy",
    "Neutral": "neutral",
    "Sadness": "sad",
    "Surprise": "surprise",
}

CASCADE_LOCAL = os.path.join(os.path.dirname(__file__), "haarcascade_frontalface_default.xml")
CASCADE_PATH = CASCADE_LOCAL if os.path.exists(CASCADE_LOCAL) else os.path.join(
    cv2.data.haarcascades, "haarcascade_frontalface_default.xml"
)
face_cascade = cv2.CascadeClassifier(CASCADE_PATH)

print("Loading HSEmotion ONNX model (enet_b2_7)...")
fer = HSEmotionRecognizer(model_name="enet_b2_7")
# Warm up ONNX Runtime session in memory
fer.predict_emotions(np.zeros((260, 260, 3), dtype=np.uint8), logits=False)
print("HSEmotion ONNX model loaded.")


def extract_face_rgb(img_rgb: np.ndarray) -> np.ndarray:
    """Detect and tightly crop the primary face if present, otherwise return original crop."""
    h, w = img_rgb.shape[:2]
    if face_cascade.empty():
        return img_rgb

    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    gray = cv2.equalizeHist(gray)
    faces = face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=5,
        minSize=(max(36, min(h, w) // 8), max(36, min(h, w) // 8)),
    )
    if len(faces) == 0:
        return img_rgb

    x, y, fw, fh = max(faces, key=lambda b: b[2] * b[3])
    pad_x = int(fw * 0.10)
    pad_y = int(fh * 0.10)
    x1 = max(0, x - pad_x)
    y1 = max(0, y - pad_y)
    x2 = min(w, x + fw + pad_x)
    y2 = min(h, y + fh + pad_y)
    return img_rgb[y1:y2, x1:x2]


def normalize_low_light(img_rgb: np.ndarray) -> np.ndarray:
    """Apply gentle luminance normalization only when frame is very dark."""
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    if float(np.mean(l_chan)) < 75.0:
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        l_chan = clahe.apply(l_chan)
        return cv2.cvtColor(cv2.merge((l_chan, a_chan, b_chan)), cv2.COLOR_LAB2RGB)
    return img_rgb


class ImageInput(BaseModel):
    image: str


@app.post("/predict")
def predict(data: ImageInput):
    try:
        b64_data = data.image.split(",", 1)[1] if "," in data.image else data.image
        img_bytes = base64.b64decode(b64_data)
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(img_bytes))).convert("RGB")
        img_rgb = np.array(img)

        face_rgb = extract_face_rgb(img_rgb)
        face_rgb = normalize_low_light(face_rgb)

        # Horizontal-flip Test-Time Augmentation for more stable probabilities
        _, scores_orig = fer.predict_emotions(face_rgb, logits=False)
        _, scores_flip = fer.predict_emotions(cv2.flip(face_rgb, 1), logits=False)
        avg_scores = (scores_orig + scores_flip) / 2.0

        all_scores = {
            LABEL_MAP[fer.idx_to_class[i]]: round(float(avg_scores[i]), 4)
            for i in range(len(avg_scores))
        }
        dominant = max(all_scores, key=all_scores.get)
        confidence = all_scores[dominant]

        return {
            "emotion": dominant,
            "confidence": round(confidence, 4),
            "all_scores": all_scores,
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/health")
def health():
    return {"status": "ok"}
