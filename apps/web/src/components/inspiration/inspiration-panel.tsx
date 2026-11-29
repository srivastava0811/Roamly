'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  InspirationFinding,
  InspirationQuota,
  InspirationSource,
} from '@roamly/shared-types';
import { apiClient } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select, Textarea } from '@/components/ui/input';
import { LocationImage } from '@/components/ui/location-image';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

export interface InspirationPanelProps {
  tripId?: string;
  cityHint?: string;
  tripDaysCount?: number;
  compact?: boolean;
  sessionSourceIds?: string[];
  onSessionSourceIdsChange?: (ids: string[]) => void;
  onTripUpdated?: () => void | Promise<void>;
  onJumpToItinerary?: () => void;
  onApprovedFindingIdsChange?: (ids: string[], names: string[]) => void;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 12 * 1024 * 1024;
const ACCEPTED_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
]);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to read file payload.'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('Unable to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function getLocationFindings(source: InspirationSource): InspirationFinding[] {
  return (source.findings || []).filter((f) => f.category !== 'interest_tag');
}

export function InspirationPanel({
  tripId,
  cityHint,
  tripDaysCount,
  compact = false,
  sessionSourceIds,
  onSessionSourceIdsChange,
  onTripUpdated,
  onJumpToItinerary,
  onApprovedFindingIdsChange,
}: InspirationPanelProps) {
  const [inputMode, setInputMode] = useState<'url' | 'upload'>('url');
  const [showCaptionBox, setShowCaptionBox] = useState(false);

  const [localSessionIds, setLocalSessionIds] = useState<string[]>([]);
  const activeSessionIds = sessionSourceIds ?? localSessionIds;
  const activeSessionKey = activeSessionIds.join(',');

  const [sources, setSources] = useState<InspirationSource[]>([]);
  const [quota, setQuota] = useState<InspirationQuota | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [applyingBatch, setApplyingBatch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showJumpBanner, setShowJumpBanner] = useState(false);

  const [urlInput, setUrlInput] = useState('');
  const [captionInput, setCaptionInput] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadNotes, setUploadNotes] = useState('');

  const [manualNotesBySource, setManualNotesBySource] = useState<Record<string, string>>({});
  const [expandedSourceIds, setExpandedSourceIds] = useState<Record<string, boolean>>({});
  const [checkedForAdd, setCheckedForAdd] = useState<Record<string, boolean>>({});
  const [dayAssignByFinding, setDayAssignByFinding] = useState<Record<string, number>>({});
  const [busyFindingId, setBusyFindingId] = useState<string | null>(null);
  const [deletingSourceId, setDeletingSourceId] = useState<string | null>(null);

  const maxDayChoices = Math.max(1, Math.min(tripDaysCount || 7, 14));

  const onApprovedRef = useRef(onApprovedFindingIdsChange);
  onApprovedRef.current = onApprovedFindingIdsChange;
  const onSessionIdsRef = useRef(onSessionSourceIdsChange);
  onSessionIdsRef.current = onSessionSourceIdsChange;
  const lastApprovedKeyRef = useRef<string>('');

  useEffect(() => {
    const callback = onApprovedRef.current;
    if (!callback) return;
    const ids: string[] = [];
    const names: string[] = [];
    for (const source of sources) {
      for (const finding of getLocationFindings(source)) {
        if (finding.approvalStatus === 'approved') {
          ids.push(finding.id);
          names.push(finding.name);
        }
      }
    }
    const nextKey = ids.join(',');
    if (nextKey !== lastApprovedKeyRef.current) {
      lastApprovedKeyRef.current = nextKey;
      callback(ids, names);
    }
  }, [sources]);

  const updateSessionIds = useCallback((nextIds: string[]) => {
    if (onSessionIdsRef.current) {
      onSessionIdsRef.current(nextIds);
    } else {
      setLocalSessionIds(nextIds);
    }
  }, []);

  const loadData = useCallback(
    async (expandSourceId?: string) => {
      setLoading(true);
      try {
        if (!tripId) {
          const sessionIds = activeSessionKey ? activeSessionKey.split(',') : [];
          if (sessionIds.length === 0) {
            const quotaRes = await apiClient.getInspirationQuota();
            setSources([]);
            setQuota(quotaRes.data);
            return;
          }
          const [sourcesRes, quotaRes] = await Promise.all([
            apiClient.getInspirations(),
            apiClient.getInspirationQuota(),
          ]);
          const sessionSet = new Set(sessionIds);
          const filteredSources = sourcesRes.data.filter((src) => sessionSet.has(src.id));
          setSources(filteredSources);
          setQuota(quotaRes.data);

          setExpandedSourceIds((prev) => {
            const next = { ...prev };
            if (expandSourceId) {
              next[expandSourceId] = true;
            } else if (filteredSources.length > 0 && Object.keys(next).length === 0) {
              next[filteredSources[0].id] = true;
            }
            return next;
          });
          return;
        }

        const [sourcesRes, quotaRes] = await Promise.all([
          apiClient.getInspirations({ trip_id: tripId }),
          apiClient.getInspirationQuota(),
        ]);
        setSources(sourcesRes.data);
        setQuota(quotaRes.data);

        setExpandedSourceIds((prev) => {
          const next = { ...prev };
          if (expandSourceId) {
            next[expandSourceId] = true;
          } else if (sourcesRes.data.length > 0 && Object.keys(next).length === 0) {
            next[sourcesRes.data[0].id] = true;
          }
          return next;
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load travel inspirations.');
      } finally {
        setLoading(false);
      }
    },
    [activeSessionKey, tripId],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const recordSessionSource = useCallback(
    async (newSource: InspirationSource) => {
      if (!tripId) {
        const nextIds = [newSource.id, ...activeSessionIds.filter((id) => id !== newSource.id)];
        updateSessionIds(nextIds);
        setSources((prev) => [newSource, ...prev.filter((s) => s.id !== newSource.id)]);
        setExpandedSourceIds((prev) => ({ ...prev, [newSource.id]: true }));
        try {
          const quotaRes = await apiClient.getInspirationQuota();
          setQuota(quotaRes.data);
        } catch {
          // Non-fatal quota refresh error
        }
        return;
      }
      await loadData(newSource.id);
    },
    [activeSessionIds, loadData, tripId, updateSessionIds],
  );

  async function handleAnalyzeUrl(e: FormEvent) {
    e.preventDefault();
    const cleanUrl = urlInput.trim();
    const cleanCaption = captionInput.trim();
    if (!cleanUrl && !cleanCaption) {
      setError('Paste a YouTube link, guide URL, or notes to extract locations.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setStatusMessage(null);
    setShowJumpBanner(false);

    try {
      const res = await apiClient.analyzeInspirationUrl({
        url: cleanUrl || undefined,
        user_caption: cleanCaption || undefined,
        trip_id: tripId,
        city_hint: cityHint,
      });
      setUrlInput('');
      setCaptionInput('');
      const locsCount = getLocationFindings(res.data).length;
      if (
        res.data.extractionStatus === 'manual_input_required' ||
        res.data.extractionStatus === 'blocked_by_source'
      ) {
        setStatusMessage(
          'Source metadata was restricted. Paste the description or caption below to extract locations.',
        );
      } else {
        setStatusMessage(
          res.data.cacheHit
            ? `Loaded ${locsCount} cached location(s) for review.`
            : `Found ${locsCount} location(s) — select the ones you want to include.`,
        );
      }
      await recordSessionSource(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze link.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualFallbackAnalyze(source: InspirationSource) {
    const notes = (manualNotesBySource[source.id] || '').trim();
    if (!notes) {
      setError('Paste the video description, chapters, or spot names before analyzing.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await apiClient.analyzeInspirationUrl({
        url: source.sourceUrl || undefined,
        user_caption: notes,
        trip_id: tripId,
        city_hint: cityHint,
      });
      setManualNotesBySource((prev) => ({ ...prev, [source.id]: '' }));
      const locsCount = getLocationFindings(res.data).length;
      setStatusMessage(`Found ${locsCount} location(s) from your pasted notes.`);
      await recordSessionSource(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze pasted notes.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const normalizedMime = file.type === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase();
    if (!ACCEPTED_UPLOAD_MIMES.has(normalizedMime)) {
      setError('Allowed formats: JPEG, PNG, WebP screenshots/photos or short MP4 clips.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    const limit = normalizedMime === 'video/mp4' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > limit) {
      const mb = Math.round(limit / (1024 * 1024));
      setError(`File exceeds the ${mb} MB size limit for ${normalizedMime}.`);
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
  }

  async function handleUploadMedia(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError('Choose a JPEG, PNG, WebP image or MP4 clip first.');
      return;
    }
    const normalizedMime =
      selectedFile.type === 'image/jpg' ? 'image/jpeg' : selectedFile.type.toLowerCase();

    setSubmitting(true);
    setError(null);
    setStatusMessage(null);
    setShowJumpBanner(false);
    try {
      const base64Data = await readFileAsBase64(selectedFile);
      const res = await apiClient.uploadInspirationMedia({
        filename: selectedFile.name,
        mime_type: normalizedMime,
        base64_data: base64Data,
        user_notes: uploadNotes.trim() || undefined,
        trip_id: tripId,
        city_hint: cityHint,
      });
      setSelectedFile(null);
      setUploadNotes('');
      const locsCount = getLocationFindings(res.data).length;
      setStatusMessage(`Extracted ${locsCount} location(s) from "${res.data.title || 'upload'}".`);
      await recordSessionSource(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload analysis failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const selectedIdsForTrip = sources.flatMap((src) =>
    getLocationFindings(src)
      .filter((f) => !f.pinnedActivityId && checkedForAdd[f.id])
      .map((f) => f.id),
  );

  async function handleBatchAddToTrip(overrideIds?: string[]) {
    if (!tripId) return;
    const idsToAdd = overrideIds ?? selectedIdsForTrip;
    if (idsToAdd.length === 0) return;

    setApplyingBatch(true);
    setError(null);
    setStatusMessage(null);

    const dayAssignments: Record<string, number> = {};
    for (const fid of idsToAdd) {
      const assigned = dayAssignByFinding[fid];
      if (assigned && assigned > 0) {
        dayAssignments[fid] = assigned;
      }
    }

    try {
      const res = await apiClient.applyFindingsBatch({
        trip_id: tripId,
        finding_ids: idsToAdd,
        day_assignments: dayAssignments,
      });
      setCheckedForAdd((prev) => {
        const next = { ...prev };
        for (const fid of idsToAdd) {
          delete next[fid];
        }
        return next;
      });
      setStatusMessage(`Added ${res.data.totalApplied} approved location(s) to your itinerary.`);
      setShowJumpBanner(Boolean(onJumpToItinerary));
      await loadData();
      if (onTripUpdated) {
        await onTripUpdated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add selected locations.');
    } finally {
      setApplyingBatch(false);
    }
  }

  async function handleRemovePinnedFinding(finding: InspirationFinding) {
    if (!tripId) return;
    setBusyFindingId(finding.id);
    setError(null);
    setStatusMessage(null);
    setShowJumpBanner(false);
    try {
      await apiClient.updateInspirationFindingStatus(finding.id, 'pending', tripId);
      setStatusMessage(`Removed "${finding.name}" from your itinerary.`);
      await loadData();
      if (onTripUpdated) {
        await onTripUpdated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove location from itinerary.');
    } finally {
      setBusyFindingId(null);
    }
  }

  async function handleSaveFindingForLater(finding: InspirationFinding) {
    const nextStatus = finding.approvalStatus === 'saved_for_later' ? 'pending' : 'saved_for_later';
    setBusyFindingId(finding.id);
    setError(null);
    setSources((prev) =>
      prev.map((src) => ({
        ...src,
        findings: src.findings.map((item) =>
          item.id === finding.id ? { ...item, approvalStatus: nextStatus } : item,
        ),
      })),
    );
    try {
      await apiClient.updateInspirationFindingStatus(finding.id, nextStatus, tripId);
      setStatusMessage(
        nextStatus === 'saved_for_later'
          ? `Saved "${finding.name}" to your Saved Places library.`
          : `Removed "${finding.name}" from Saved Places.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save location.');
      await loadData();
    } finally {
      setBusyFindingId(null);
    }
  }

  async function handleToggleQuizApproval(finding: InspirationFinding, approve: boolean) {
    const nextStatus = approve ? 'approved' : 'pending';
    setBusyFindingId(finding.id);
    setError(null);

    setSources((prev) =>
      prev.map((src) => ({
        ...src,
        findings: src.findings.map((item) =>
          item.id === finding.id ? { ...item, approvalStatus: nextStatus } : item,
        ),
      })),
    );

    try {
      await apiClient.updateInspirationFindingStatus(finding.id, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update location selection.');
      await loadData();
    } finally {
      setBusyFindingId(null);
    }
  }

  async function handleSelectAllInSource(source: InspirationSource, selectAll: boolean) {
    const locs = getLocationFindings(source);
    if (tripId) {
      setCheckedForAdd((prev) => {
        const next = { ...prev };
        for (const f of locs) {
          if (!f.pinnedActivityId) {
            if (selectAll) {
              next[f.id] = true;
            } else {
              delete next[f.id];
            }
          }
        }
        return next;
      });
      return;
    }

    const targets = locs.filter((f) =>
      selectAll ? f.approvalStatus !== 'approved' : f.approvalStatus === 'approved',
    );
    if (targets.length === 0) return;

    const nextStatus = selectAll ? 'approved' : 'pending';
    setSources((prev) =>
      prev.map((src) =>
        src.id === source.id
          ? {
              ...src,
              findings: src.findings.map((item) => ({ ...item, approvalStatus: nextStatus })),
            }
          : src,
      ),
    );

    try {
      await Promise.all(
        targets.map((f) => apiClient.updateInspirationFindingStatus(f.id, nextStatus)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update selections.');
      await loadData();
    }
  }

  async function handleDeleteSource(sourceId: string) {
    setDeletingSourceId(sourceId);
    setError(null);
    setStatusMessage(null);
    try {
      await apiClient.deleteInspirationSource(sourceId);
      setStatusMessage('Removed inspiration source.');
      if (!tripId) {
        updateSessionIds(activeSessionIds.filter((id) => id !== sourceId));
        setSources((prev) => prev.filter((s) => s.id !== sourceId));
      } else {
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove source.');
    } finally {
      setDeletingSourceId(null);
    }
  }

  const totalQuizApprovedCount = sources.reduce(
    (acc, src) =>
      acc + getLocationFindings(src).filter((f) => f.approvalStatus === 'approved').length,
    0,
  );

  return (
    <Card className={compact ? 'border-[#E8E4DD] shadow-xs' : undefined}>
      <CardHeader className={compact ? 'pb-3' : undefined}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Sparkles className="w-4 h-4 text-[#0F5C43]" />
              YouTube &amp; Travel Link Extractor
            </CardTitle>
            <CardDescription className="text-xs">
              Paste a YouTube travel video, guide link, or screenshot. Check only the spots you want in your itinerary.
            </CardDescription>
          </div>
          {quota && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C616B]">
              <Badge variant="outline">
                Links: {quota.urlAnalysesUsedToday}/{quota.urlAnalysesLimitPerDay}
              </Badge>
              <Badge variant="outline">
                Uploads: {quota.uploadAnalysesUsedToday}/{quota.uploadAnalysesLimitPerDay}
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Mode Switcher */}
        <div className="inline-flex rounded-full bg-[#F3EFE9] p-1">
          <button
            type="button"
            onClick={() => {
              setInputMode('url');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
              inputMode === 'url'
                ? 'bg-white text-[#16181D] shadow-xs'
                : 'text-[#5C616B] hover:text-[#16181D]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            YouTube / Guide Link
          </button>
          <button
            type="button"
            onClick={() => {
              setInputMode('upload');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
              inputMode === 'upload'
                ? 'bg-white text-[#16181D] shadow-xs'
                : 'text-[#5C616B] hover:text-[#16181D]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Photo / Short Clip
          </button>
        </div>

        {/* Form Input */}
        {inputMode === 'url' ? (
          <form onSubmit={handleAnalyzeUrl} className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="flex-1"
              />
              <Button type="submit" disabled={submitting} className="shrink-0">
                {submitting ? 'Extracting...' : 'Find Locations'}
              </Button>
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowCaptionBox((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5C616B] hover:text-[#16181D]"
              >
                <FileText className="w-3.5 h-3.5" />
                {showCaptionBox ? 'Hide video description / notes' : '+ Add caption or timestamp notes'}
              </button>
            </div>
            {showCaptionBox && (
              <Textarea
                value={captionInput}
                onChange={(e) => setCaptionInput(e.target.value)}
                rows={2}
                placeholder="Optional: paste timestamps, café names, or neighborhood highlights mentioned in the video..."
              />
            )}
          </form>
        ) : (
          <form onSubmit={handleUploadMedia} className="space-y-3">
            <div className="rounded-xl border border-dashed border-[#D6CFC5] bg-[#FAF8F5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="cursor-pointer flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-[#EAF5F0] text-[#0F5C43] flex items-center justify-center shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#16181D] truncate">
                    {selectedFile ? selectedFile.name : 'Choose a travel screenshot, photo, or MP4 clip'}
                  </div>
                  <div className="text-[11px] text-[#5C616B]">
                    JPEG, PNG, WebP (up to 5 MB) or MP4 (up to 12 MB)
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              <Button type="submit" size="sm" disabled={submitting || !selectedFile}>
                {submitting ? 'Scanning...' : 'Extract Places'}
              </Button>
            </div>
            <Input
              value={uploadNotes}
              onChange={(e) => setUploadNotes(e.target.value)}
              placeholder="Optional hint (e.g. 'District in Kyoto shown in this reel')"
            />
          </form>
        )}

        {/* Messages */}
        {error && (
          <div className="rounded-xl border border-[#F2CACA] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#7A1E1E] flex items-start justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss message">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="rounded-xl border border-[#C6E5D7] bg-[#EAF5F0] px-3.5 py-2.5 text-xs text-[#0B4633] flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{statusMessage}</span>
            {showJumpBanner && onJumpToItinerary && (
              <Button type="button" size="sm" variant="default" onClick={onJumpToItinerary} className="gap-1 h-7">
                View in Itinerary
                <ArrowRight className="w-3 h-3" />
              </Button>
            )}
          </div>
        )}

        {/* Quiz Summary Pill */}
        {!tripId && totalQuizApprovedCount > 0 && (
          <div className="glass-float rounded-xl border border-[#C6E5D7] px-3.5 py-2.5 flex items-center justify-between text-xs text-[#0B4633]">
            <span className="font-medium">
              {totalQuizApprovedCount} spot{totalQuizApprovedCount === 1 ? '' : 's'} queued — we&apos;ll weave them into your full itinerary alongside dining and rest stops.
            </span>
          </div>
        )}

        {/* Sources & Extracted Locations */}
        {loading ? (
          <div className="text-xs text-[#5C616B] py-4 text-center">Loading inspiration sources...</div>
        ) : sources.length === 0 ? (
          <div className="rounded-xl border border-[#E8E4DD] bg-[#FAF8F5] px-4 py-5 text-center text-xs text-[#5C616B]">
            No videos or screenshots analyzed for this trip yet. Paste a link above to discover places.
          </div>
        ) : (
          <div className="space-y-3">
            {sources.map((source) => {
              const findings = getLocationFindings(source);
              const isExpanded = Boolean(expandedSourceIds[source.id]);
              const isManualNeeded =
                findings.length === 0 &&
                (source.extractionStatus === 'manual_input_required' ||
                  source.extractionStatus === 'blocked_by_source');
              const unpinnedFindings = findings.filter((f) => !f.pinnedActivityId);
              const allCheckedInTrip =
                tripId &&
                unpinnedFindings.length > 0 &&
                unpinnedFindings.every((f) => checkedForAdd[f.id]);
              const allApprovedInQuiz =
                !tripId &&
                findings.length > 0 &&
                findings.every((f) => f.approvalStatus === 'approved');

              return (
                <div
                  key={source.id}
                  className="rounded-2xl border border-[#E8E4DD] bg-white overflow-hidden"
                >
                  {/* Accordion Header */}
                  <div className="px-4 py-3 bg-[#FAF8F5] flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSourceIds((prev) => ({ ...prev, [source.id]: !isExpanded }))
                      }
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-[#5C616B] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#5C616B] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#16181D] truncate">
                          {source.title || source.sourceUrl || 'Uploaded Travel Media'}
                        </div>
                        <div className="text-[11px] text-[#5C616B] flex items-center gap-2">
                          <span className="capitalize">{source.sourceType.replace(/_/g, ' ')}</span>
                          <span>·</span>
                          <span>
                            {findings.length} {findings.length === 1 ? 'place' : 'places'} found
                          </span>
                          {source.authorOrPublisher && (
                            <>
                              <span>·</span>
                              <span className="truncate">{source.authorOrPublisher}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {source.sourceUrl && (
                        <a
                          href={source.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Open original source"
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-[#5C616B] hover:bg-[#EFECE6] hover:text-[#16181D]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteSource(source.id)}
                        disabled={deletingSourceId === source.id}
                        aria-label="Remove source"
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-[#5C616B] hover:bg-[#FDF4F4] hover:text-[#C93B3B] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Accordion Body */}
                  {isExpanded && (
                    <div className="p-4 space-y-3 border-t border-[#F0ECE5]">
                      {source.extractedSummary && (
                        <p className="text-xs text-[#5C616B] leading-relaxed">
                          {source.extractedSummary}
                        </p>
                      )}

                      {isManualNeeded && (
                        <div className="rounded-xl border border-[#F3D8B8] bg-[#FFF9F2] p-3.5 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8F421F]">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            Captions couldn&apos;t be read automatically — paste description or place names
                          </div>
                          <Textarea
                            rows={2}
                            value={manualNotesBySource[source.id] || ''}
                            onChange={(e) =>
                              setManualNotesBySource((prev) => ({
                                ...prev,
                                [source.id]: e.target.value,
                              }))
                            }
                            placeholder="Paste video description, chapters, or place list here..."
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={submitting}
                            onClick={() => handleManualFallbackAnalyze(source)}
                            className="gap-1.5"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Analyze Pasted Notes
                          </Button>
                        </div>
                      )}

                      {findings.length > 0 && (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#5C616B]">
                              Check spots to add to {tripId ? 'this trip' : 'your planned itinerary'}:
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectAllInSource(
                                  source,
                                  !(tripId ? allCheckedInTrip : allApprovedInQuiz),
                                )
                              }
                              className="text-xs font-semibold text-[#0F5C43] hover:underline"
                            >
                              {(tripId ? allCheckedInTrip : allApprovedInQuiz)
                                ? 'Clear selection'
                                : 'Select all'}
                            </button>
                          </div>

                          <div className="divide-y divide-[#F0ECE5] rounded-xl border border-[#E8E4DD] overflow-hidden">
                            {findings.map((finding) => {
                              const isPinned = Boolean(finding.pinnedActivityId);
                              const isChecked = tripId
                                ? Boolean(checkedForAdd[finding.id])
                                : finding.approvalStatus === 'approved';
                              const isSaved = finding.approvalStatus === 'saved_for_later';
                              const isBusy = busyFindingId === finding.id;

                              return (
                                <div
                                  key={finding.id}
                                  className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                    isPinned ? 'bg-[#EAF5F0]/55' : 'bg-white'
                                  }`}
                                >
                                  <div className="flex items-start gap-3 min-w-0 flex-1">
                                    {!isPinned ? (
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        disabled={isBusy}
                                        onChange={(e) => {
                                          if (tripId) {
                                            const checked = e.target.checked;
                                            setCheckedForAdd((prev) => ({
                                              ...prev,
                                              [finding.id]: checked,
                                            }));
                                          } else {
                                            void handleToggleQuizApproval(finding, e.target.checked);
                                          }
                                        }}
                                        aria-label={`Select ${finding.name}`}
                                        className="mt-1 h-4 w-4 rounded border-[#CFC7BA] text-[#0F5C43] focus:ring-[#0F5C43]"
                                      />
                                    ) : (
                                      <CheckCircle2 className="w-4 h-4 text-[#0F5C43] mt-1 shrink-0" />
                                    )}

                                    <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 hidden sm:block">
                                      <LocationImage
                                        query={{
                                          name: finding.name,
                                          city: finding.cityHint || cityHint,
                                          country: finding.countryHint || undefined,
                                          latitude: finding.latitude ?? undefined,
                                          longitude: finding.longitude ?? undefined,
                                          category: finding.category,
                                          allowDestinationContext: false,
                                        }}
                                        aspectClassName="w-12 h-12"
                                        fallbackMode="compact_icon"
                                        showContextualBadge={false}
                                        showAttribution={false}
                                      />
                                    </div>

                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-sm font-semibold text-[#16181D]">
                                          {finding.name}
                                        </span>
                                        <Badge variant="outline" className="text-[10px] capitalize">
                                          {finding.category.replace(/_/g, ' ')}
                                        </Badge>
                                        {finding.geoVerified && (
                                          <Badge variant="success" className="text-[10px]">
                                            Geo-verified
                                          </Badge>
                                        )}
                                      </div>

                                      {(finding.verifiedAddress || finding.sourceEvidence) && (
                                        <p className="text-xs text-[#5C616B] line-clamp-2 flex items-start gap-1">
                                          <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-[#0F5C43]" />
                                          <span>
                                            {finding.verifiedAddress || finding.sourceEvidence}
                                          </span>
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 sm:pl-0">
                                    {tripId && !isPinned && isChecked && (
                                      <Select
                                        value={String(dayAssignByFinding[finding.id] || 0)}
                                        onChange={(e) =>
                                          setDayAssignByFinding((prev) => ({
                                            ...prev,
                                            [finding.id]: Number(e.target.value),
                                          }))
                                        }
                                        aria-label={`Target day for ${finding.name}`}
                                        className="h-8 w-28 text-xs"
                                      >
                                        <option value="0">Auto-fit day</option>
                                        {Array.from({ length: maxDayChoices }, (_, idx) => idx + 1).map(
                                          (d) => (
                                            <option key={d} value={String(d)}>
                                              Day {d}
                                            </option>
                                          ),
                                        )}
                                      </Select>
                                    )}

                                    {!isPinned && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={isSaved ? 'secondary' : 'ghost'}
                                        disabled={isBusy}
                                        onClick={() => handleSaveFindingForLater(finding)}
                                        className="h-8 gap-1 text-xs"
                                      >
                                        <Bookmark
                                          className={`w-3.5 h-3.5 ${
                                            isSaved ? 'fill-[#0F5C43] text-[#0F5C43]' : ''
                                          }`}
                                        />
                                        {isSaved ? 'Saved' : 'Save'}
                                      </Button>
                                    )}

                                    {tripId && isPinned && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={isBusy}
                                        onClick={() => handleRemovePinnedFinding(finding)}
                                        className="h-8 gap-1 text-xs"
                                      >
                                        <Check className="w-3 h-3 text-[#0F5C43]" />
                                        In Trip · Remove
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Batch Add Action Bar */}
        {tripId && selectedIdsForTrip.length > 0 && (
          <div className="glass-float rounded-2xl border border-[#0F5C43]/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs font-medium text-[#16181D]">
              <span className="font-semibold text-[#0F5C43]">{selectedIdsForTrip.length}</span>{' '}
              selected {selectedIdsForTrip.length === 1 ? 'location' : 'locations'} ready to add to your itinerary.
            </div>
            <Button
              type="button"
              size="sm"
              disabled={applyingBatch}
              onClick={() => handleBatchAddToTrip()}
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {applyingBatch ? 'Adding...' : 'Add Selected to Itinerary'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
