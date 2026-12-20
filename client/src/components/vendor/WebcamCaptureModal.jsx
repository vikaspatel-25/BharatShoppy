import { useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, Loader2 } from "lucide-react";
import { Modal, Notice } from "@/components/panel/ui";

/**
 * Desktop webcam capture modal for the "Take photo" button.
 * Captures a JPEG File from getUserMedia and passes it to onCapture(file).
 */
export default function WebcamCaptureModal({ onClose, onCapture, onFallbackFilePicker }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState("starting"); // starting | ready | error
  const [errorMessage, setErrorMessage] = useState("");
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (!navigator?.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setErrorMessage("Camera access is not supported in this browser.");
          setStatus("error");
        }
        return;
      }
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus("ready");
      } catch (err) {
        if (!cancelled) {
          const msg =
            err?.name === "NotAllowedError"
              ? "Camera permission was denied. Allow camera access in your browser or choose a photo from your files."
              : "No camera was found or it is already in use by another app.";
          setErrorMessage(msg);
          setStatus("error");
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    setCapturing(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) throw new Error("Failed to capture image.");
      const file = new File([blob], `camera-photo-${Date.now()}.jpg`, { type: "image/jpeg" });
      await onCapture(file);
      onClose();
    } catch {
      setErrorMessage("Could not capture a photo from the camera. Try again or choose from files.");
      setStatus("error");
    } finally {
      setCapturing(false);
    }
  };

  return (
    <Modal
      title="Take a photo"
      subtitle="Use your webcam to capture a photo for this listing."
      icon={Camera}
      onClose={onClose}
      busy={capturing}
      size="lg"
      footer={
        <>
          {onFallbackFilePicker && (
            <button
              type="button"
              className="btn btn-secondary mr-auto"
              onClick={() => {
                onClose();
                onFallbackFilePicker();
              }}
              disabled={capturing}
            >
              <ImageIcon size={16} aria-hidden="true" /> Choose from files
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={capturing}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCapture}
            disabled={status !== "ready" || capturing}
          >
            {capturing ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}
            {capturing ? "Capturing…" : "Capture photo"}
          </button>
        </>
      }
    >
      {status === "error" ? (
        <Notice tone="warn">{errorMessage}</Notice>
      ) : (
        <div className="relative overflow-hidden rounded-lg border border-stone-200 bg-stone-950">
          {status === "starting" && (
            <div className="flex aspect-video items-center justify-center gap-2 text-sm text-stone-300">
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              Starting camera…
            </div>
          )}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`aspect-video w-full object-cover ${status === "starting" ? "hidden" : "block"}`}
          />
        </div>
      )}
    </Modal>
  );
}
