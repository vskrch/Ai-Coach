interface RealtimeEvent {
  type: string;
  [key: string]: unknown;
}

type EventCallback = (event: RealtimeEvent) => void;
type ConnectionCallback = (state: RTCPeerConnectionState) => void;

export class WebRTCManager {
  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private audioElement: HTMLAudioElement | null = null;

  onEvent: EventCallback | null = null;
  onConnectionStateChange: ConnectionCallback | null = null;

  async connect(
    ephemeralKey: string,
    iceServers: RTCIceServer[],
    sdpEndpoint?: string | null
  ): Promise<void> {
    const config: RTCConfiguration = { iceServers };

    this.peerConnection = new RTCPeerConnection(config);

    this.peerConnection.onconnectionstatechange = () => {
      if (this.peerConnection && this.onConnectionStateChange) {
        this.onConnectionStateChange(this.peerConnection.connectionState);
      }
    };

    // ponytail: echoCancellation + noiseSuppression are critical for voice interviews
    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        sampleRate: 24000,
      },
    });

    for (const track of this.localStream.getAudioTracks()) {
      this.peerConnection.addTrack(track, this.localStream);
    }

    this.peerConnection.ontrack = (event) => {
      this.remoteStream = event.streams[0];
      this.audioElement = new Audio();
      this.audioElement.srcObject = this.remoteStream;
      this.audioElement.autoplay = true;
      void this.audioElement.play();
    };

    this.dataChannel = this.peerConnection.createDataChannel("oai-events");
    this.dataChannel.addEventListener("message", (e) => {
      try {
        const event: RealtimeEvent = JSON.parse(e.data);
        this.onEvent?.(event);
      } catch {
        // ignore non-JSON messages
      }
    });

    const offer = await this.peerConnection.createOffer();
    await this.peerConnection.setLocalDescription(offer);

    // Provider-agnostic: backend tells us where to POST the SDP offer
    // (REALTIME_BASE_URL on the backend); env var is the build-time fallback.
    const endpoint =
      (sdpEndpoint ?? "").trim() ||
      `${import.meta.env.VITE_REALTIME_BASE_URL ?? "https://api.openai.com/v1/realtime"}/calls`;
    const sdpResponse = await fetch(endpoint, {
      method: "POST",
      body: offer.sdp,
      headers: {
        Authorization: `Bearer ${ephemeralKey}`,
        "Content-Type": "application/sdp",
      },
    });

    if (!sdpResponse.ok) {
      const body = await sdpResponse.text().catch(() => "");
      throw new Error(
        `Realtime API SDP exchange failed: ${sdpResponse.status}${body ? ` — ${body.slice(0, 200)}` : ""}`
      );
    }

    const answerSdp = await sdpResponse.text();
    await this.peerConnection.setRemoteDescription({
      type: "answer",
      sdp: answerSdp,
    });
  }

  sendDataChannelMessage(message: object): void {
    if (this.dataChannel && this.dataChannel.readyState === "open") {
      this.dataChannel.send(JSON.stringify(message));
    }
  }

  muteLocalAudio(muted: boolean): void {
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  async reconnect(
    ephemeralKey: string,
    iceServers: RTCIceServer[],
    sdpEndpoint?: string | null
  ): Promise<void> {
    // ponytail: tear down old connection, re-establish with new token (same session)
    this.disconnect();
    await this.connect(ephemeralKey, iceServers, sdpEndpoint);
  }

  disconnect(): void {
    this.dataChannel?.close();
    this.peerConnection?.close();
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.audioElement?.pause();
    this.peerConnection = null;
    this.dataChannel = null;
    this.localStream = null;
    this.remoteStream = null;
  }
}