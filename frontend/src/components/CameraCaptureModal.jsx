import React, { useState, useRef, useEffect } from 'react';
import { Camera, RefreshCw, CheckCircle2, X, AlertTriangle, Image as ImageIcon, MapPin, Clock } from 'lucide-react';

export default function CameraCaptureModal({
  isOpen,
  onClose,
  onConfirm,
  actionType = 'Clock In',
  isException = false,
  remainingExceptions = 3,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [workMode, setWorkMode] = useState('Office'); // 'Office' | 'WFH' | 'On-site'
  const [note, setNote] = useState('');
  const [punchType, setPunchType] = useState('Late Check-In');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [coordinates, setCoordinates] = useState(null);

  const isCheckOutFlow = Boolean(actionType?.includes('Out'));
  const isCheckInException = !isCheckOutFlow && Boolean(isException || actionType?.includes('Late') || actionType?.includes('Forgot'));
  const isCheckOutException = isCheckOutFlow && Boolean(isException || actionType?.includes('Forgot'));
  const isAnyException = isCheckInException || isCheckOutException;

  // Reset modal state and start webcam stream when modal opens
  useEffect(() => {
    if (isOpen) {
      setCapturedPhoto(null);
      setCameraError(null);
      setNote('');
      setSubmitError('');
      setWorkMode('Office');
      if (actionType?.includes('Out')) {
        setPunchType(isException || actionType?.includes('Forgot') ? 'Forgot Check-Out' : 'Regular');
      } else if (actionType?.includes('Forgot') && !actionType?.includes('Late')) {
        setPunchType('Forgot Check-In');
      } else {
        setPunchType('Late Check-In');
      }
      startCamera();
      // Silently capture optional GPS coordinates for Office / On-site verification
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setCoordinates({
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
              accuracy: Math.round(pos.coords.accuracy || 0),
            });
          },
          () => setCoordinates(null),
          { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
        );
      }
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, actionType, isException]);

  const startCamera = async () => {
    setCameraError(null);
    setLoading(true);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by your browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.warn('Webcam error:', err);
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Please allow camera access in your browser or upload a photo below.'
          : 'Unable to access camera. You can still upload a photo to proceed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  // Capture current webcam frame
  const handleCapture = () => {
    if (!videoRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext('2d');
    // Mirror the image horizontally if front facing camera
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setCapturedPhoto(dataUrl);
    stopCamera();
  };

  const handleRetake = () => {
    setCapturedPhoto(null);
    startCamera();
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setCapturedPhoto(event.target.result);
      stopCamera();
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmSubmit = async () => {
    if (!capturedPhoto) return;
    setIsSubmitting(true);
    setSubmitError('');
    try {
      const resolvedPunchType = isCheckOutFlow
        ? isCheckOutException
          ? 'Forgot Check-Out'
          : 'Regular'
        : isCheckInException
        ? punchType
        : 'Regular';

      await onConfirm({
        photo: capturedPhoto,
        location: workMode,
        coordinates,
        note,
        punchType: resolvedPunchType,
      });
      onClose();
    } catch (err) {
      console.error(err);
      setSubmitError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          err.message ||
          'Failed to submit request. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const showExceptionSelector = isCheckInException;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-[#FFFFFF] rounded-3xl shadow-warm-lg max-w-lg w-full max-h-[94vh] flex flex-col border border-[#E4E4E7] animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 bg-[#FFFFFF] border-b border-[#E4E4E7] shrink-0">
          <div>
            <h3 className="text-base sm:text-lg font-black text-[#09090B] flex items-center gap-2">
              <Camera className="w-4 h-4 sm:w-5 sm:h-5 text-[#18181B]" />
              {actionType} Photo Verification
            </h3>
            <p className="text-[11px] sm:text-xs text-[#52525B] font-medium">Capture selfie & verify work details</p>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-[#71717A] hover:text-[#09090B] p-1.5 rounded-lg hover:bg-[#F4F4F5] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder / Preview Area */}
        <div className="p-4 sm:p-6 flex flex-col items-center overflow-y-auto space-y-4">
          {submitError && (
            <div className="w-full p-3 bg-[#FBEBE8] border border-[#F2C0B7] text-[#18181B] rounded-xl text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Forgot Check-Out notice banner */}
          {isCheckOutException && (
            <div className="w-full p-3.5 bg-[#F6EFE2] border border-[#DFCBB5] rounded-2xl space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#8F5413] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#18181B]" />
                  Forgot Check-Out Request
                </span>
                <span className="text-[10px] font-bold bg-[#F4F4F5] text-[#8F5413] px-2.5 py-0.5 rounded-full border border-[#DFCBB5]">
                  {remainingExceptions} of 3 allowances left
                </span>
              </div>
              <p className="text-[10px] text-[#8F5413]/90">
                It is past the 07:00 PM check-out cutoff. This sends a Forgot Check-Out request to Admin for approval.
              </p>
            </div>
          )}

          {/* Exception Selector if filing late or forgot check-in */}
          {showExceptionSelector && (
            <div className="w-full p-3.5 bg-[#F6EFE2] border border-[#DFCBB5] rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#8F5413] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#18181B]" />
                  Select Exception Category
                </span>
                <span className="text-[10px] font-bold bg-[#F4F4F5] text-[#8F5413] px-2.5 py-0.5 rounded-full border border-[#DFCBB5]">
                  {remainingExceptions} of 3 allowances left
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPunchType('Late Check-In')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    punchType === 'Late Check-In'
                      ? 'bg-[#09090B] text-[#FFFFFF] border-[#18181B] shadow-warm-sm'
                      : 'bg-[#FFFFFF] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                  }`}
                >
                  <span>🕒 Late Check-In</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPunchType('Forgot Check-In')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    punchType === 'Forgot Check-In'
                      ? 'bg-[#09090B] text-[#FFFFFF] border-[#18181B] shadow-warm-sm'
                      : 'bg-[#FFFFFF] text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                  }`}
                >
                  <span>📝 Forgot Check-In</span>
                </button>
              </div>
              <p className="text-[10px] text-[#8F5413]/90">
                Uses 1 of your 3 monthly exceptions. All 3 allowances refresh automatically on the 1st of every month.
              </p>
            </div>
          )}

          <div className="relative w-full aspect-[4/3] bg-[#09090B] rounded-2xl overflow-hidden shadow-inner flex items-center justify-center border-2 border-[#E4E4E7]">
            {capturedPhoto ? (
              // Captured preview
              <img
                src={capturedPhoto}
                alt="Captured selfie"
                className="w-full h-full object-cover"
              />
            ) : cameraError ? (
              // Error state with upload option
              <div className="p-6 text-center text-[#F4F4F5] flex flex-col items-center gap-3">
                <AlertTriangle className="w-10 h-10 text-[#18181B]" />
                <p className="text-xs text-[#F4F4F5] max-w-xs">{cameraError}</p>
                <label className="cursor-pointer bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-2 transition-all shadow-warm-sm">
                  <ImageIcon className="w-4 h-4 stroke-[2]" />
                  Upload Photo From Device
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
            ) : (
              // Live camera feed
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover transform -scale-x-100"
                />
                {loading && (
                  <div className="absolute inset-0 bg-[#09090B]/80 flex items-center justify-center text-[#FFFFFF] text-xs gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#18181B]" />
                    Starting Camera...
                  </div>
                )}
                {/* Visual reticle */}
                <div className="absolute inset-8 border border-white/25 rounded-2xl pointer-events-none flex items-center justify-center">
                  <span className="text-[10px] font-bold text-white/60 tracking-widest uppercase">
                    Face Camera Directly
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Controls: Capture / Retake */}
          <div className="flex items-center gap-3">
            {!capturedPhoto ? (
              <button
                type="button"
                onClick={handleCapture}
                disabled={Boolean(cameraError) || loading}
                className="bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-[#FFFFFF] font-bold px-6 py-2.5 rounded-xl shadow-warm-sm hover:shadow-warm-md flex items-center gap-2 transition-all text-xs border border-[#27272A] active:scale-95"
              >
                <Camera className="w-4 h-4 stroke-[2]" />
                Snap Photo
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRetake}
                className="bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#09090B] font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-[#E4E4E7]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retake Photo
              </button>
            )}
          </div>

          {/* Work Mode Dropdown & Note / Reason */}
          <div className="w-full space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#52525B] mb-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#18181B]" />
                Work Mode / Location
              </label>
              <select
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
                className="w-full text-xs px-3.5 py-2.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-medium cursor-pointer"
              >
                <option value="Office">🏢 Office</option>
                <option value="WFH">🏠 WFH (Work From Home)</option>
                <option value="On-site">📍 On-site (Field / Client Location)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#52525B] mb-1">
                {isAnyException ? 'Reason / Explanation' : 'Remarks / Note (Optional)'}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  isCheckOutException
                    ? 'e.g. Forgot to clock out before 7:00 PM...'
                    : isCheckInException
                    ? 'e.g. Traffic jam on highway, forgot to punch at 9:30 AM...'
                    : 'Add a remark...'
                }
                className="w-full text-xs px-3.5 py-2.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-medium"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#FFFFFF] border-t border-[#E4E4E7] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="px-4 py-2 text-xs font-semibold text-[#52525B] hover:text-[#09090B] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmSubmit}
            disabled={!capturedPhoto || isSubmitting}
            className="bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-[#FFFFFF] font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 shadow-warm-sm transition-all border border-[#27272A] active:scale-95"
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin text-[#FFFFFF]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#FFFFFF] stroke-[2]" />
            )}
            Confirm & {isCheckOutException ? 'Forgot Check-Out' : showExceptionSelector ? `${punchType}` : actionType}
          </button>
        </div>

      </div>
    </div>
  );
}
