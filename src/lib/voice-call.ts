"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseClient, type SocialRealtimeEvent, type VoiceCall, type VoiceSignal } from "./supabase-client";

type VoiceOptions = {
  token?: string;
  userId?: string;
  inputDeviceId?: string;
  outputDeviceId?: string;
  cameraDeviceId?: string;
  microphoneVolume?: number;
  speakerVolume?: number;
  onIncoming?: (call: VoiceCall) => void;
  onEnded?: () => void;
};

const VOICE_CALLS_ENABLED = false;

export function useVoiceCall(options: VoiceOptions) {
  const [call, setCall] = useState<VoiceCall | null>(null);
  const [incoming, setIncoming] = useState<VoiceCall | null>(null);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [localVideoStream, setLocalVideoStream] = useState<MediaStream | null>(null);
  const [remoteVideoStream, setRemoteVideoStream] = useState<MediaStream | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [sharingScreen, setSharingScreen] = useState(false);
  const [remoteSharing, setRemoteSharing] = useState(false);
  const peer = useRef<RTCPeerConnection | null>(null);
  const localStream = useRef<MediaStream | null>(null);
  const remoteAudio = useRef<HTMLAudioElement | null>(null);
  const microphoneContext = useRef<AudioContext | null>(null);
  const cameraTrack = useRef<MediaStreamTrack | null>(null);
  const screenTrack = useRef<MediaStreamTrack | null>(null);
  const pendingSignals = useRef<VoiceSignal[]>([]);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const processedSignals = useRef(new Set<string>());
  const processingSignals = useRef(new Set<string>());
  const incomingCallId = useRef<string | null>(null);
  const currentCall = useRef<VoiceCall | null>(null);
  const ringTimer = useRef<number | null>(null);
  const onIncomingRef = useRef(options.onIncoming);
  const onEndedRef = useRef(options.onEnded);

  useEffect(() => {
    onIncomingRef.current = options.onIncoming;
    onEndedRef.current = options.onEnded;
  }, [options.onEnded, options.onIncoming]);

  const cleanupMedia = useCallback(() => {
    if (ringTimer.current) window.clearTimeout(ringTimer.current);
    ringTimer.current = null;
    peer.current?.close();
    peer.current = null;
    localStream.current?.getTracks().forEach((track) => track.stop());
    localStream.current = null;
    void microphoneContext.current?.close().catch(() => {});
    microphoneContext.current = null;
    if (remoteAudio.current) {
      remoteAudio.current.pause();
      remoteAudio.current.srcObject = null;
    }
    remoteAudio.current = null;
    cameraTrack.current = null;
    screenTrack.current?.stop();
    screenTrack.current = null;
    setLocalVideoStream(null);
    setRemoteVideoStream(null);
    setCameraEnabled(false);
    setSharingScreen(false);
    setRemoteSharing(false);
    pendingSignals.current = [];
    pendingIce.current = [];
    processedSignals.current.clear();
    processingSignals.current.clear();
    incomingCallId.current = null;
    currentCall.current = null;
    setCall(null);
    setIncoming(null);
    setMuted(false);
    onEndedRef.current?.();
  }, []);

  const sendSignal = useCallback(async (type: VoiceSignal["signal_type"], payload: Record<string, unknown>) => {
    const active = currentCall.current;
    if (!options.token || !active) return;
    await supabaseClient.sendCallSignal(options.token, active.id, type, payload);
  }, [options.token]);

  const createPeer = useCallback(async (activeCall: VoiceCall) => {
    if (!options.token) throw new Error("Not authenticated");
    if (peer.current) return peer.current;
    const { iceServers } = await supabaseClient.getIceServers(options.token).catch(() => ({
      iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }] as RTCIceServer[],
    }));
    const connection = new RTCPeerConnection({ iceServers });
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: options.inputDeviceId ? { exact: options.inputDeviceId } : undefined,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: activeCall.call_type === "video" ? { deviceId: options.cameraDeviceId ? { exact: options.cameraDeviceId } : undefined, width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    });
    const audioContext = new AudioContext();
    await audioContext.resume();
    const source = audioContext.createMediaStreamSource(stream);
    const gain = audioContext.createGain();
    const destination = audioContext.createMediaStreamDestination();
    gain.gain.value = Math.max(0, Math.min(1, (options.microphoneVolume ?? 100) / 100));
    source.connect(gain).connect(destination);
    destination.stream.getAudioTracks().forEach((track) => connection.addTrack(track, destination.stream));
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      cameraTrack.current = videoTrack;
      connection.addTrack(videoTrack, stream);
      setLocalVideoStream(new MediaStream([videoTrack]));
      setCameraEnabled(true);
    }
    microphoneContext.current = audioContext;
    localStream.current = stream;
    connection.onicecandidate = (event) => {
      if (event.candidate) void sendSignal("ice", event.candidate.toJSON() as Record<string, unknown>);
    };
    connection.ontrack = (event) => {
      if (event.track.kind === "video") {
        setRemoteVideoStream(event.streams[0] ?? new MediaStream([event.track]));
        return;
      }
      const audio = remoteAudio.current ?? new Audio();
      audio.autoplay = true;
      audio.volume = Math.max(0, Math.min(1, (options.speakerVolume ?? 100) / 100));
      audio.srcObject = event.streams[0] ?? new MediaStream([event.track]);
      const sinkAudio = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
      if (options.outputDeviceId && sinkAudio.setSinkId) void sinkAudio.setSinkId(options.outputDeviceId).catch(() => {});
      void audio.play().catch(() => {});
      remoteAudio.current = audio;
    };
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === "connected" && options.token) {
        void supabaseClient.setCallConnected(options.token, activeCall.id);
      }
      if (["failed", "closed"].includes(connection.connectionState)) cleanupMedia();
    };
    peer.current = connection;
    return connection;
  }, [cleanupMedia, options.cameraDeviceId, options.inputDeviceId, options.microphoneVolume, options.outputDeviceId, options.speakerVolume, options.token, sendSignal]);

  const handleSignal = useCallback(async (signal: VoiceSignal) => {
    if (signal.sender_id === options.userId) return;
    if (processedSignals.current.has(signal.id) || processingSignals.current.has(signal.id)) return;
    const connection = peer.current;
    if (!connection) {
      if (!pendingSignals.current.some((queued) => queued.id === signal.id)) pendingSignals.current.push(signal);
      return;
    }
    processingSignals.current.add(signal.id);
    try {
      if (signal.signal_type === "offer") {
        await connection.setRemoteDescription(signal.payload as unknown as RTCSessionDescriptionInit);
        for (const candidate of pendingIce.current.splice(0)) await connection.addIceCandidate(candidate).catch(() => {});
        const answer = await connection.createAnswer();
        await connection.setLocalDescription(answer);
        await sendSignal("answer", answer as unknown as Record<string, unknown>);
      } else if (signal.signal_type === "answer") {
        if (!connection.currentRemoteDescription) {
          await connection.setRemoteDescription(signal.payload as unknown as RTCSessionDescriptionInit);
          for (const candidate of pendingIce.current.splice(0)) await connection.addIceCandidate(candidate).catch(() => {});
        }
      } else if (signal.signal_type === "ice") {
        const candidate = signal.payload as RTCIceCandidateInit;
        if (connection.remoteDescription) await connection.addIceCandidate(candidate);
        else pendingIce.current.push(candidate);
      } else if (signal.signal_type === "screen_state") {
        setRemoteSharing(Boolean(signal.payload.active));
      }
      processedSignals.current.add(signal.id);
    } finally {
      processingSignals.current.delete(signal.id);
    }
  }, [options.userId, sendSignal]);

  const flushSignals = useCallback(async () => {
    const queued = pendingSignals.current.splice(0);
    for (const signal of queued) await handleSignal(signal);
  }, [handleSignal]);

  const startCall = useCallback(async (receiverId: string, callType: "audio" | "video" = "audio") => {
    if (!VOICE_CALLS_ENABLED) {
      setError("Voice and video calls are temporarily disabled.");
      return;
    }
    if (!options.token) return;
    setError("");
    let started: VoiceCall | null = null;
    try {
      const startedCall = await supabaseClient.startCall(options.token, receiverId, callType);
      started = startedCall;
      currentCall.current = startedCall;
      setCall(startedCall);
      const connection = await createPeer(startedCall);
      const offer = await connection.createOffer();
      await connection.setLocalDescription(offer);
      await sendSignal("offer", offer as unknown as Record<string, unknown>);
      ringTimer.current = window.setTimeout(() => {
        if (currentCall.current?.status === "ringing") void supabaseClient.endCall(options.token!, startedCall.id, "missed").finally(cleanupMedia);
      }, 30_000);
    } catch (cause) {
      if (started) await supabaseClient.endCall(options.token, started.id, "failed").catch(() => {});
      setError(cause instanceof Error ? cause.message : "Could not start call");
      cleanupMedia();
    }
  }, [cleanupMedia, createPeer, options.token, sendSignal]);

  const acceptCall = useCallback(async () => {
    if (!options.token || !incoming) return;
    setError("");
    try {
      const answered = await supabaseClient.answerCall(options.token, incoming.id);
      currentCall.current = answered;
      setIncoming(null);
      setCall(answered);
      await createPeer(answered);
      const signals = await supabaseClient.getCallSignals(options.token, answered.id);
      pendingSignals.current.push(...signals.filter((signal) => signal.sender_id !== options.userId));
      await flushSignals();
    } catch (cause) {
      await supabaseClient.endCall(options.token, incoming.id, "failed").catch(() => {});
      setError(cause instanceof Error ? cause.message : "Could not answer call");
      cleanupMedia();
    }
  }, [cleanupMedia, createPeer, flushSignals, incoming, options.token, options.userId]);

  const declineCall = useCallback(async () => {
    if (options.token && incoming) await supabaseClient.endCall(options.token, incoming.id, "declined").catch(() => {});
    cleanupMedia();
  }, [cleanupMedia, incoming, options.token]);

  const endCall = useCallback(async () => {
    if (options.token && currentCall.current) await supabaseClient.endCall(options.token, currentCall.current.id).catch(() => {});
    cleanupMedia();
  }, [cleanupMedia, options.token]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    localStream.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setMuted(next);
  }, [muted]);

  const renegotiate = useCallback(async () => {
    const connection = peer.current;
    if (!connection) return;
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    await sendSignal("offer", offer as unknown as Record<string, unknown>);
  }, [sendSignal]);

  const stopScreenShare = useCallback(async () => {
    const connection = peer.current;
    const sender = connection?.getSenders().find((item) => item.track?.kind === "video");
    if (sender) await sender.replaceTrack(cameraTrack.current);
    screenTrack.current?.stop();
    screenTrack.current = null;
    setSharingScreen(false);
    setLocalVideoStream(cameraTrack.current ? new MediaStream([cameraTrack.current]) : null);
    await sendSignal("screen_state", { active: false });
    await renegotiate();
  }, [renegotiate, sendSignal]);

  const startScreenShare = useCallback(async () => {
    const connection = peer.current;
    if (!connection) return;
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: true });
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    screenTrack.current = track;
    const sender = connection.getSenders().find((item) => item.track?.kind === "video");
    if (sender) await sender.replaceTrack(track); else connection.addTrack(track, stream);
    track.onended = () => { void stopScreenShare(); };
    setLocalVideoStream(stream);
    setSharingScreen(true);
    await sendSignal("screen_state", { active: true });
    await renegotiate();
  }, [renegotiate, sendSignal, stopScreenShare]);

  const toggleCamera = useCallback(() => {
    if (!cameraTrack.current) return;
    cameraTrack.current.enabled = !cameraTrack.current.enabled;
    setCameraEnabled(cameraTrack.current.enabled);
  }, []);

  const clearError = useCallback(() => setError(""), []);

  useEffect(() => {
    if (!VOICE_CALLS_ENABLED) return;
    if (!options.token || !options.userId) return;
    const channel = supabaseClient.createSocialRealtimeChannel(options.token, options.userId, (event: SocialRealtimeEvent) => {
      if (event.table === "calls") {
        const row = (event.eventType === "DELETE" ? event.old : event.new) as unknown as VoiceCall;
        if (row.receiver_id === options.userId && row.status === "ringing" && !currentCall.current) {
          incomingCallId.current = row.id;
          setIncoming(row);
          onIncomingRef.current?.(row);
        }
        if (currentCall.current?.id === row.id) {
          currentCall.current = row;
          setCall(row);
          if (["declined", "ended", "missed", "busy", "failed"].includes(row.status)) cleanupMedia();
        }
      }
      if (event.table === "call_signals") {
        const signal = event.new as unknown as VoiceSignal;
        if ((currentCall.current?.id === signal.call_id || incomingCallId.current === signal.call_id) && signal.sender_id !== options.userId) {
          void handleSignal(signal).catch((cause) => {
            setError(cause instanceof Error ? cause.message : "Call signaling failed");
          });
        }
      }
    });
    return () => { void channel?.cleanup(); };
  }, [cleanupMedia, handleSignal, options.token, options.userId]);

  // Realtime remains the primary signaling path. This low-frequency recovery
  // pass catches offers/answers that were inserted while a client was
  // subscribing or reconnecting, without aggressively polling the database.
  useEffect(() => {
    const callId = call?.id;
    if (!callId || !options.token) return;
    let stopped = false;
    let syncing = false;
    const syncSignals = async () => {
      if (stopped || syncing) return;
      syncing = true;
      try {
        const signals = await supabaseClient.getCallSignals(options.token!, callId);
        for (const signal of signals) {
          if (stopped) break;
          await handleSignal(signal);
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : "Could not synchronize call");
      } finally {
        syncing = false;
      }
    };
    void syncSignals();
    const timer = window.setInterval(() => void syncSignals(), 2_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [call?.id, handleSignal, options.token]);

  useEffect(() => () => cleanupMedia(), [cleanupMedia]);

  return { call, incoming, muted, error, localVideoStream, remoteVideoStream, cameraEnabled, sharingScreen, remoteSharing, startCall, acceptCall, declineCall, endCall, toggleMute, toggleCamera, startScreenShare, stopScreenShare, clearError };
}
