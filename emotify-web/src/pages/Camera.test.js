import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import * as faceapi from "@vladmandic/face-api/dist/face-api.js";
import * as emotionDetector from "../services/emotionDetector";
import Camera from "./Camera";

jest.mock("@vladmandic/face-api/dist/face-api.js", () => ({
  nets: {
    tinyFaceDetector: {
      loadFromUri: jest.fn(),
    },
  },
  detectSingleFace: jest.fn(),
  TinyFaceDetectorOptions: jest.fn(),
}));

jest.mock("../services/emotionDetector", () => ({
  analyzeFrames: jest.fn(),
  preloadEmotionModel: jest.fn(),
}));

describe("Camera screen branding and theme toggle", () => {
  beforeEach(() => {
    faceapi.nets.tinyFaceDetector.loadFromUri.mockResolvedValue();
    faceapi.detectSingleFace.mockResolvedValue(null);
    emotionDetector.preloadEmotionModel.mockResolvedValue({});
    window.alert = jest.fn();
    Object.defineProperty(global.navigator, "mediaDevices", {
      value: {
        getUserMedia: jest.fn().mockRejectedValue(new Error("no cam in test")),
      },
      configurable: true,
    });
  });

  test("renders the wordmark image and calls onToggleTheme", async () => {
    const toggle = jest.fn();
    render(
      <Camera
        navigate={jest.fn()}
        logout={jest.fn()}
        theme="dark"
        onToggleTheme={toggle}
      />
    );

    const wordmark = screen.getByAltText("Emotify");
    expect(wordmark).toHaveAttribute("src", expect.stringContaining("wordmark.png"));

    const themeBtn = screen.getByLabelText("Switch to light mode");
    fireEvent.click(themeBtn);
    expect(toggle).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(emotionDetector.preloadEmotionModel).toHaveBeenCalled();
    });
  });
});
