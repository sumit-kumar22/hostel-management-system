import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, QrCode } from 'lucide-react';

export function QrCameraScanner({ onScan, disabled = false }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastScannedRef = useRef({ token: '', at: 0 });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualToken, setManualToken] = useState('');

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const tick = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      rafRef.current = requestAnimationFrame(tick);
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });

    if (code?.data) {
      const now = Date.now();
      if (lastScannedRef.current.token !== code.data || now - lastScannedRef.current.at > 2500) {
        lastScannedRef.current = { token: code.data, at: now };
        onScan(code.data);
      }
    }

    rafRef.current = requestAnimationFrame(tick);
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API unavailable in this browser. Use QR Token input or Manual Student Search below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setCameraError('Camera permission denied or no camera detected. Use QR Token input or Manual Search.');
    }
  };

  const handleTokenSubmit = (e) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    onScan(manualToken.trim());
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          position: 'relative',
          background: '#0f172a',
          borderRadius: 12,
          minHeight: 240,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          border: '2px solid var(--border-medium)',
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          style={{
            width: '100%',
            maxHeight: 290,
            objectFit: 'cover',
            display: cameraActive ? 'block' : 'none',
          }}
        />
        <canvas ref={canvasRef} style={{ display: 'none' }} />

        {cameraActive && (
          <div
            style={{
              position: 'absolute',
              width: 170,
              height: 170,
              border: '3px solid #00a896',
              borderRadius: 12,
              boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.35)',
              pointerEvents: 'none',
            }}
          />
        )}

        {!cameraActive && (
          <div style={{ color: '#cbd5e1', textAlign: 'center', padding: 20 }}>
            <QrCode size={42} style={{ marginBottom: 8, color: '#00a896' }} aria-hidden="true" />
            <div style={{ fontWeight: 600 }}>Live Device Camera QR Scanner</div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
              Point student Hostel ID Card QR at the camera to verify entry/exit.
            </div>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="alert alert-warning" role="alert">
          <span>{cameraError}</span>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {!cameraActive ? (
          <button type="button" className="btn btn-primary" onClick={startCamera} disabled={disabled}>
            <Camera size={16} aria-hidden="true" /> Start Camera Scanner
          </button>
        ) : (
          <button type="button" className="btn btn-danger" onClick={stopCamera}>
            <CameraOff size={16} aria-hidden="true" /> Stop Camera
          </button>
        )}
      </div>

      <form onSubmit={handleTokenSubmit} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          type="text"
          className="form-control"
          placeholder="Or scan / paste QR verification token (e.g. VSQ....)"
          aria-label="QR verification token"
          value={manualToken}
          onChange={(e) => setManualToken(e.target.value)}
          style={{ flex: 1, minWidth: 200 }}
        />
        <button type="submit" className="btn btn-secondary" disabled={disabled || !manualToken.trim()}>
          Verify QR Token
        </button>
      </form>
    </div>
  );
}
