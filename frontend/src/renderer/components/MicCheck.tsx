import { useEffect, useRef, useState } from "react";
import { Card } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { Progress } from "@/renderer/components/ui/progress";

interface MicCheckProps {
  onConfirm: () => void;
}

export function MicCheck({ onConfirm }: MicCheckProps) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>("");
  const [hasAudio, setHasAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number>(0);

  useEffect(() => {
    async function setup() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        setHasAudio(true);

        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const audioInputs = allDevices.filter((d) => d.kind === "audioinput");
        setDevices(audioInputs);

        const audioContext = new AudioContext();
        const analyser = audioContext.createAnalyser();
        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const update = () => {
          analyser.getByteFrequencyData(dataArray);
          const avg = (dataArray.reduce((a, b) => a + b, 0) / dataArray.length) / 255;
          setAudioLevel(avg * 100);
          setHasAudio(avg > 0.01);
          animRef.current = requestAnimationFrame(update);
        };
        update();
      } catch (e) {
        setError("Microphone access denied. Please grant permission and try again.");
      }
    }
    setup();
    return () => {
      cancelAnimationFrame(animRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <Card className="p-4 space-y-4">
      <h3 className="font-semibold text-sm">Mic Check</h3>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div>
        <label className="text-xs text-slate-500 block mb-1">Input Device</label>
        <select
          value={selectedDevice}
          onChange={(e) => setSelectedDevice(e.target.value)}
          className="w-full border border-slate-300 rounded-md px-2 py-1 text-sm"
        >
          {devices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || "Default"}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Progress value={audioLevel} />
        <div className="flex justify-between mt-1">
          <span className="text-xs text-slate-400">Audio Level</span>
          {hasAudio ? (
            <Badge variant="default" className="text-xs">Mic working!</Badge>
          ) : (
            <Badge variant="destructive" className="text-xs">No audio detected</Badge>
          )}
        </div>
      </div>
      <Button onClick={onConfirm} disabled={!hasAudio && !error}>
        Sounds good
      </Button>
    </Card>
  );
}