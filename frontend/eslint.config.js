import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: {
        window: "readonly",
        document: "readonly",
        localStorage: "readonly",
        navigator: "readonly",
        AudioContext: "readonly",
        EventSource: "readonly",
        MediaStream: "readonly",
        MediaDeviceInfo: "readonly",
        RTCPeerConnection: "readonly",
        RTCPeerConnectionState: "readonly",
        RTCConfiguration: "readonly",
        RTCIceServer: "readonly",
        RTCDataChannel: "readonly",
        MediaStreamTrack: "readonly",
        URL: "readonly",
        Blob: "readonly",
        HTMLAudioElement: "readonly",
        HTMLInputElement: "readonly",
        HTMLDivElement: "readonly",
        KeyboardEvent: "readonly",
        MessageEvent: "readonly",
        MouseEvent: "readonly",
        fetch: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
        console: "readonly",
        import: "readonly",
        import_meta: "readonly",
      },
    },
    ignores: ["dist", "node_modules", "electron"],
  },
  {
    ignores: ["dist/**", "node_modules/**", "electron/**"],
  }
);