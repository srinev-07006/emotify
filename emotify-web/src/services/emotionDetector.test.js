import { isAndroidNativeRuntime } from "./emotionDetector";

describe("emotionDetector platform detection", () => {
  test("returns false in standard web / Jest environment", () => {
    expect(isAndroidNativeRuntime()).toBe(false);
  });
});
