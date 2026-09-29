"use client";

import { Mic, Speaker } from "lucide-react";
import { useEffect, useState } from "react";
import { Select, SettingSection, SliderRow } from "@/components/ui";
import { useApp } from "@/lib/store";

export default function VoiceSettingsPage() {
  const { settings, updateSettings, pushToast } = useApp();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices().then(setDevices).catch(() => setDevices([]));
  }, []);
  const inputs = [{ value: "", label: "System default" }, ...devices.filter((d) => d.kind === "audioinput").map((d, i) => ({ value: d.deviceId, label: d.label || `Microphone ${i + 1}` }))];
  const outputs = [{ value: "", label: "System default" }, ...devices.filter((d) => d.kind === "audiooutput").map((d, i) => ({ value: d.deviceId, label: d.label || `Speaker ${i + 1}` }))];
  const cameras = [{ value: "", label: "System default" }, ...devices.filter((d) => d.kind === "videoinput").map((d, i) => ({ value: d.deviceId, label: d.label || `Camera ${i + 1}` }))];
  const testMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: settings.microphoneDeviceId ? { deviceId: { exact: settings.microphoneDeviceId } } : true });
      pushToast({ kind: "success", title: "Microphone works", description: stream.getAudioTracks()[0]?.label });
      stream.getTracks().forEach((track) => track.stop());
    } catch (error) {
      pushToast({ kind: "error", title: "Microphone unavailable", description: error instanceof Error ? error.message : "Permission denied" });
    }
  };
  return <div className="space-y-4">
    <h2 className="text-xl font-black text-white">Voice</h2>
    <SettingSection icon={<Mic className="size-4" />} title="Devices" description="Used for WebRTC voice calls">
      <Select label="Input device" value={settings.microphoneDeviceId} options={inputs} onChange={(v) => updateSettings({ microphoneDeviceId: v })} />
      <Select label="Output device" value={settings.outputDeviceId} options={outputs} onChange={(v) => updateSettings({ outputDeviceId: v })} />
      <Select label="Camera" value={settings.cameraDeviceId} options={cameras} onChange={(v) => updateSettings({ cameraDeviceId: v })} />
      <SliderRow label="Microphone Volume" value={settings.microphoneVolume} display={`${settings.microphoneVolume}%`} min={0} max={100} onChange={(v) => updateSettings({ microphoneVolume: v })} icon={<Mic className="size-4" />} />
      <SliderRow label="Speaker Volume" value={settings.speakerVolume} display={`${settings.speakerVolume}%`} min={0} max={100} onChange={(v) => updateSettings({ speakerVolume: v })} icon={<Speaker className="size-4" />} />
      <button onClick={() => void testMic()} className="rounded-lg bg-accent-500 px-4 py-2 text-sm font-black text-white hover:bg-accent-400">Test microphone</button>
    </SettingSection>
  </div>;
}