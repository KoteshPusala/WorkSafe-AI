import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  UploadCloud,
  File,
  X,
  Sliders,
  ShieldCheck,
  Building,
  FileText,
  Clock,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Camera,
} from 'lucide-react';
import { settingsService } from '../services/settingsService';
import { useCreateAnalysis } from '../hooks/useAnalysis';
import toast from 'react-hot-toast';

const DEFAULT_PPE_CLASSES = [
  { id: 'hard_hat', label: 'Hard Hat / Helmet' },
  { id: 'safety_vest', label: 'High-Visibility Vest' },
  { id: 'mask', label: 'Dust Mask / Respirator' },
  { id: 'safety_glasses', label: 'Safety Eyewear / Goggles' },
  { id: 'gloves', label: 'Safety Work Gloves' },
  { id: 'safety_boots', label: 'Steel-Toe Boots' },
];

export const AnalyzePage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.25);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [frameInterval, setFrameInterval] = useState<number>(2);
  const [selectedClasses, setSelectedClasses] = useState<string[]>(
    DEFAULT_PPE_CLASSES.map((c) => c.id)
  );

  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [completedAnalysisId, setCompletedAnalysisId] = useState<string | null>(null);

  const { data: sites } = useQuery({
    queryKey: ['settings-sites'],
    queryFn: () => settingsService.getSites(),
  });

  const { mutate: createAnalysis, isPending, isSuccess, isError, error } = useCreateAnalysis();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles && acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      setSelectedFile(file);
      setCompletedAnalysisId(null);
      setUploadProgress(0);

      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } else {
        setPreviewUrl(null);
      }
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpeg', '.jpg', '.png', '.webp', '.bmp'],
      'video/*': ['.mp4', '.avi', '.mov', '.mkv', '.webm'],
    },
    maxFiles: 1,
    multiple: false,
  });

  const handleRemoveFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setUploadProgress(0);
    setCompletedAnalysisId(null);
  };

  const handleToggleClass = (classId: string) => {
    if (selectedClasses.includes(classId)) {
      if (selectedClasses.length === 1) {
        toast.error('At least one PPE class must remain enabled');
        return;
      }
      setSelectedClasses(selectedClasses.filter((c) => c !== classId));
    } else {
      setSelectedClasses([...selectedClasses, classId]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Please upload an image or video to analyze');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('confidence_threshold', confidenceThreshold.toString());
    if (selectedSiteId) {
      formData.append('site_id', selectedSiteId);
    }
    if (notes.trim()) {
      formData.append('notes', notes.trim());
    }
    if (selectedFile.type.startsWith('video/')) {
      formData.append('frame_interval', frameInterval.toString());
    }
    selectedClasses.forEach((cls) => {
      formData.append('enabled_classes', cls);
    });

    createAnalysis(
      {
        formData,
        onProgress: (p) => setUploadProgress(p),
      },
      {
        onSuccess: (result) => {
          setCompletedAnalysisId(result.id);
          toast.success('Inspection initiated — analyzing media...');
          navigate(`/analyses/${result.id}`);
        },
      }
    );
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const isVideo = selectedFile?.type.startsWith('video/');

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-text-primary">
          Workplace Safety Analysis
        </h2>
        <p className="text-xs sm:text-sm text-text-secondary">
          Upload industrial snapshot imagery or video streams for automated PPE compliance audits
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Dropzone & Upload State (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="card">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
              <Camera className="w-4 h-4 text-accent-cyan" />
              <span>Media Ingestion Zone</span>
            </h3>

            {/* Dropzone container */}
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200 ${
                isDragActive
                  ? 'border-accent-cyan bg-accent-cyan/10 scale-[0.99]'
                  : selectedFile
                  ? 'border-accent-green/40 bg-accent-green/5'
                  : 'border-border hover:border-accent-cyan/50 hover:bg-bg-elevated/40'
              }`}
            >
              <input {...getInputProps()} />

              {selectedFile ? (
                <div className="space-y-4">
                  {previewUrl ? (
                    <div className="relative mx-auto max-h-64 rounded-lg overflow-hidden border border-border shadow-md">
                      <img
                        src={previewUrl}
                        alt="Upload preview"
                        className="object-contain max-h-64 mx-auto"
                      />
                    </div>
                  ) : (
                    <div className="py-6 flex flex-col items-center">
                      <div className="w-16 h-16 rounded-2xl bg-accent-cyan/15 border border-accent-cyan/30 flex items-center justify-center text-accent-cyan mb-2">
                        <File className="w-8 h-8" />
                      </div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-accent-cyan">
                        Video File Ready
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between p-3 rounded-lg bg-bg-elevated border border-border">
                    <div className="flex items-center gap-3 text-left min-w-0">
                      <div className="p-2 bg-bg-card rounded-md text-accent-cyan shrink-0">
                        <File className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-primary truncate">
                          {selectedFile.name}
                        </p>
                        <p className="text-[10px] text-text-secondary">
                          {formatFileSize(selectedFile.size)} • {selectedFile.type || 'Media file'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      className="p-1.5 rounded-md text-text-secondary hover:text-accent-red hover:bg-accent-red/10 transition-colors ml-2"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-text-secondary">
                    Click or drag another file to replace
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8">
                  <div className="p-4 rounded-2xl bg-accent-cyan/10 text-accent-cyan mb-4 border border-accent-cyan/20">
                    <UploadCloud className="w-10 h-10" />
                  </div>
                  <h4 className="text-base font-semibold text-text-primary">
                    Drop your media files here, or <span className="text-accent-cyan">browse</span>
                  </h4>
                  <p className="mt-1 text-xs text-text-secondary max-w-sm">
                    Supports high-resolution PNG, JPG, WEBP imagery and MP4, MOV, MKV surveillance
                    video up to 250MB
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 justify-center">
                    <span className="px-2 py-0.5 rounded text-[10px] bg-bg-elevated text-text-secondary border border-border">
                      Image (JPG, PNG)
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] bg-bg-elevated text-text-secondary border border-border">
                      Video (MP4, MOV)
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] bg-bg-elevated text-text-secondary border border-border">
                      CCTV Snapshots
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Upload Progress Bar if pending */}
            {isPending && (
              <div className="mt-4 p-4 rounded-lg bg-bg-elevated border border-border space-y-2">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-text-primary flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-cyan" />
                    {uploadProgress < 100 ? 'Uploading media payload...' : 'Initiating vision neural inference...'}
                  </span>
                  <span className="text-accent-cyan font-bold">{uploadProgress}%</span>
                </div>
                <div className="w-full bg-bg-card rounded-full h-2 overflow-hidden border border-border">
                  <div
                    className="bg-accent-cyan h-full rounded-full transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  ></div>
                </div>
              </div>
            )}

            {/* Success Card with Link to Detail */}
            {completedAnalysisId && (
              <div className="mt-4 p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                <div className="flex items-center gap-2.5 text-accent-green">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-semibold">Inspection Successfully Initialized!</span>
                </div>
                <p className="text-xs text-text-secondary">
                  Media has been queued for detection and safety rule compliance auditing.
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/analyses/${completedAnalysisId}`)}
                  className="btn-primary w-full text-xs py-2 shadow-md shadow-accent-cyan/15 flex items-center justify-center gap-1.5"
                >
                  <span>Open Live Analysis Detail &amp; Evidence</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Configuration Controls (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleSubmit} className="card space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <Sliders className="w-4 h-4 text-accent-cyan" />
                <span>Detection Parameters</span>
              </h3>
              <span className="text-[10px] uppercase tracking-wider text-accent-cyan font-medium">
                Inference Config
              </span>
            </div>

            {/* Confidence Threshold Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-text-secondary uppercase tracking-wider">
                  Confidence Threshold
                </label>
                <span className="font-bold text-accent-cyan bg-bg-elevated px-2 py-0.5 rounded border border-border">
                  {Math.round(confidenceThreshold * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="0.9"
                step="0.05"
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                className="w-full accent-[#35C6E8] cursor-pointer"
              />
              <p className="text-[10px] text-text-secondary">
                Lower values catch more candidate objects; higher values minimize false detections.
              </p>
            </div>

            {/* Video Frame Interval (if video) */}
            {isVideo && (
              <div className="space-y-2 pt-2 border-t border-border/80">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-text-secondary uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-accent-cyan" />
                    <span>Video Sampling Interval</span>
                  </label>
                  <span className="font-bold text-accent-cyan">
                    Every {frameInterval} frame{frameInterval > 1 ? 's' : ''}
                  </span>
                </div>
                <select
                  value={frameInterval}
                  onChange={(e) => setFrameInterval(parseInt(e.target.value, 10))}
                  className="input text-xs"
                >
                  <option value={1}>Every 1st frame (Full fidelity / slower)</option>
                  <option value={2}>Every 2nd frame (Recommended balanced)</option>
                  <option value={5}>Every 5th frame (Rapid surveillance scan)</option>
                  <option value={10}>Every 10th frame (High-speed preview)</option>
                </select>
              </div>
            )}

            {/* Site Selector */}
            <div className="space-y-1.5 pt-2 border-t border-border/80">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-accent-cyan" />
                <span>Facility / Worksite Location</span>
              </label>
              <select
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                className="input text-xs"
              >
                <option value="">Default Plant Zone (General)</option>
                {sites?.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name} {site.location ? `(${site.location})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Enabled PPE Classes */}
            <div className="space-y-2 pt-2 border-t border-border/80">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-accent-green" />
                <span>Active Safety Rules &amp; PPE Targets</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {DEFAULT_PPE_CLASSES.map((c) => {
                  const isChecked = selectedClasses.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 p-2 rounded-md border text-xs cursor-pointer transition-colors ${
                        isChecked
                          ? 'border-accent-cyan/30 bg-accent-cyan/10 text-text-primary'
                          : 'border-border bg-bg-elevated text-text-secondary'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleClass(c.id)}
                        className="rounded border-border text-accent-cyan bg-bg-card focus:ring-accent-cyan"
                      />
                      <span className="truncate">{c.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Audit Notes */}
            <div className="space-y-1.5 pt-2 border-t border-border/80">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-text-secondary" />
                <span>Inspection Notes (Optional)</span>
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Shift supervisor observations, zone context, specific safety concerns..."
                className="input text-xs resize-none"
              />
            </div>

            {/* Submit Action Button */}
            <button
              type="submit"
              disabled={!selectedFile || isPending}
              className="btn-primary w-full py-3 text-sm font-bold shadow-lg shadow-accent-cyan/15 disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing Inspection...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Execute Safety Inspection</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
