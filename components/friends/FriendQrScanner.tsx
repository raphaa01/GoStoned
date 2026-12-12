"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { scanFriendQr } from "@/lib/friends/qrLink";
import type { getFriendQrCopy } from "@/lib/i18n/friendQr";

type Props = { copy: ReturnType<typeof getFriendQrCopy>; onScan: (token: string) => void };

function framePixels(canvas: HTMLCanvasElement, source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, 960 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Cannot read camera frame");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

export function FriendQrScanner({ copy, onScan }: Props) {
  const preview = useRef<HTMLVideoElement>(null);
  const found = useRef(false);
  const [cameraError, setCameraError] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const readResult = useEffectEvent((value: string) => {
    const token = scanFriendQr(value);
    if (!token) {
      setInvalid(true);
      return;
    }
    if (!found.current) {
      found.current = true;
      onScan(token);
    }
  });

  useEffect(() => {
    const video = preview.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    let active = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function start(element: HTMLVideoElement) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera unavailable");
      const { default: decode } = await import("jsqr");
      if (!active) return;
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
      if (!active) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      element.srcObject = stream;
      await element.play();
      function scan() {
        if (!active || found.current) return;
        if (element.readyState >= 2 && element.videoWidth && element.videoHeight) {
          const pixels = framePixels(canvas, element, element.videoWidth, element.videoHeight);
          const result = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "dontInvert" });
          if (result) readResult(result.data);
        }
        timer = setTimeout(scan, 180);
      }
      scan();
    }
    void start(video).catch(() => {
      stream?.getTracks().forEach(track => track.stop());
      if (active) setCameraError(true);
    });
    return () => {
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
    };
  }, []);

  async function scanImage(file: File) {
    setInvalid(false);
    if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
      setInvalid(true);
      return;
    }
    const src = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = src;
      const [{ default: decode }] = await Promise.all([import("jsqr"), img.decode()]);
      const pixels = framePixels(document.createElement("canvas"), img, img.naturalWidth, img.naturalHeight);
      const result = decode(pixels.data, pixels.width, pixels.height);
      const token = result && scanFriendQr(result.data);
      if (!token) setInvalid(true);
      else if (!found.current && preview.current) {
        found.current = true;
        onScan(token);
      }
    } catch {
      setInvalid(true);
    } finally {
      URL.revokeObjectURL(src);
    }
  }

  return (
    <>
      <video aria-hidden="true" className="friend-qr-camera" hidden={cameraError} muted playsInline ref={preview} />
      {cameraError ? <p role="status">{copy.cameraError}</p> : null}
      {invalid ? <p role="alert">{copy.invalid}</p> : null}
      <label className="friend-qr-file">
        {copy.image}
        <input accept="image/*" type="file" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void scanImage(file);
        }} />
      </label>
    </>
  );
}
