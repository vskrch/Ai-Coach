import { useEffect, useRef, useState } from "react";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { Progress } from "@/renderer/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/renderer/components/ui/select";
import { Label } from "@/renderer/components/ui/label";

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
      } catch {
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
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold text-sm">Mic Check</h3>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="space-y-2">
        <Label className="text-xs">Input Device</Label>
        <Select value={selectedDevice} onValueChange={setSelectedDevice}>
          <SelectTrigger>
            <SelectValue placeholder="Select microphone" />
          </SelectTrigger>
          <SelectContent>
            {devices.map((d) => (
              <SelectItem key={d.deviceId} value={d.deviceId}>
                {d.label || "Default"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Progress value={audioLevel} />
        <div className="flex justify-between">
          <span className="text-xs text-muted-foreground">Audio Level</span>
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
    </div>
  );
}