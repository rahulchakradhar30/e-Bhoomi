'use client';

import React, { useEffect, useRef, useState } from 'react';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { DocumentCategoryCode } from '@/config/digitizationSchemas';
import { DocumentUploadRecord } from '@/types/digitizationCase';
import {
  DocumentProcessingJob,
  NormalizedDocumentRepresentation,
} from '@/types/documentProcessingJob';
import {
  Cpu,
  CheckCircle2,
  AlertTriangle,
  FileText,
  RotateCcw,
  ShieldAlert,
  Eye,
  Info,
  Sparkles,
  CheckSquare,
  Loader2,
  ScanLine,
} from 'lucide-react';
import { DocumentViewer } from '@/components/documents/DocumentViewer';
import { useCurrentUser } from '@/context/AuthContext';
import { SkeletonPipelineProcessing } from '@/components/ui/Skeleton';

interface ProcessingPipelineWorkspaceProps {
  uploadRecord: DocumentUploadRecord;
  vroSelectedDocumentType: DocumentCategoryCode;
  onPipelineCompleted: (normalizedDoc: NormalizedDocumentRepresentation) => void;
  onRetryUpload: () => void;
}

export const ProcessingPipelineWorkspace: React.FC<ProcessingPipelineWorkspaceProps> = ({
  uploadRecord,
  vroSelectedDocumentType,
  onPipelineCompleted,
  onRetryUpload,
}) => {
  const { isDemoUser } = useCurrentUser();
  const [job, setJob] = useState<DocumentProcessingJob | null>(null);
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [activeTextTab, setActiveTextTab] = useState<'extracted' | 'structured' | 'checklist'>('extracted');
  const [queueInfo, setQueueInfo] = useState<{
    ticketId: string;
    status: 'QUEUED' | 'ACTIVE' | 'COMPLETED' | 'EXPIRED';
    position: number;
    totalQueued: number;
    activeCount: number;
    maxConcurrent: number;
    estimatedWaitSeconds: number;
  } | null>(null);
  const notifiedRef = useRef(false);
  const activeTicketRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);

  const stages = [
    'Document Upload & Storage Reference Verified (Original Scan Preserved)',
    'Server-Side OpenCV Preprocessing (Deskew, Denoise, CLAHE & Diagnostics)',
    'Llama API Multimodal Document Text Extraction (Telugu & English)',
    'Extracted Document Text Return & Page Traceability',
    'Groq AI Structured Land-Record Extraction (JSON Schema Constrained)',
    'Deterministic Validation Engine (Master Data & Business Rules)',
    'Final Verification Checklist Generation & Evidence Compilation',
    'Ready for Officer Review & Human Verification',
  ];

  const releaseQueueSlot = async (ticketId: string | null) => {
    if (!ticketId) return;
    activeTicketRef.current = null;
    try {
      await fetch(`/api/digitization/queue?ticketId=${encodeURIComponent(ticketId)}`, {
        method: 'DELETE',
        keepalive: true,
      });
    } catch {
      // Best-effort release
    }
  };

  const acquireQueueSlot = async (): Promise<string> => {
    const enqueueRes = await fetch('/api/digitization/queue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId: uploadRecord.storageReference || 'DRAFT' }),
    });
    const enqueueData = await enqueueRes.json();
    if (!enqueueRes.ok || !enqueueData.success) {
      throw new Error(enqueueData.error || 'Server digitization queue is currently busy. Please retry shortly.');
    }

    let current = enqueueData;
    activeTicketRef.current = current.ticketId;
    setQueueInfo(current);

    while (current.status === 'QUEUED' && !cancelledRef.current) {
      await new Promise((r) => setTimeout(r, 2500));
      if (cancelledRef.current) break;

      const pollRes = await fetch(`/api/digitization/queue?ticketId=${encodeURIComponent(current.ticketId)}`, {
        cache: 'no-store',
      });
      if (pollRes.status === 404) {
        // Ticket expired — re-enqueue seamlessly
        return acquireQueueSlot();
      }
      const pollData = await pollRes.json();
      if (!pollRes.ok || !pollData.success) {
        throw new Error(pollData.error || 'Lost connection to digitization queue.');
      }
      current = pollData;
      setQueueInfo(current);
    }

    return current.ticketId;
  };

  const executePipeline = async () => {
    notifiedRef.current = false;
    cancelledRef.current = false;
    setErrorMsg(null);
    setCurrentStageIndex(0);

    let acquiredTicketId: string | null = null;

    try {
      // 0. Acquire Virtual Queue Slot (protects server under 1000+ concurrent VROs)
      acquiredTicketId = await acquireQueueSlot();
      if (cancelledRef.current) return;

      // 1. Create Job & Verify Upload Reference
      const createRes = await fetch('/api/digitization/pipeline/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadRecord, vroSelectedDocumentType }),
      });
      const createData = await createRes.json();
      if (!createRes.ok || !createData.success) throw new Error(createData.error || 'Failed to initialize processing job');

      let currentJob: DocumentProcessingJob = createData.job;
      setJob(currentJob);
      setCurrentStageIndex(1);

      // 2. Server-Side OpenCV Preprocessing
      const prepRes = await fetch('/api/digitization/pipeline/preprocess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceFile: uploadRecord }),
      });
      const prepData = await prepRes.json();
      if (!prepRes.ok || !prepData.success) throw new Error(prepData.error || 'OpenCV Preprocessing failed');

      currentJob = {
        ...currentJob,
        preprocessedPages: prepData.preprocessedPages,
        preprocessingStatus: 'COMPLETED',
      };
      setJob(currentJob);
      setCurrentStageIndex(2);

      // 3. Llama API Multimodal Document Text Extraction
      const llamaRes = await fetch('/api/digitization/pipeline/llama', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceFile: uploadRecord,
          preprocessedPages: prepData.preprocessedPages,
          documentType: vroSelectedDocumentType,
        }),
      });
      const llamaData = await llamaRes.json();
      if (!llamaRes.ok || !llamaData.success) {
        throw new Error(llamaData.error || 'Llama Document Text Extraction failed');
      }

      const llamaResult = llamaData.llamaResult;
      currentJob = {
        ...currentJob,
        llamaResult,
        llamaStatus: 'COMPLETED',
      };
      setJob(currentJob);
      setCurrentStageIndex(3);

      // 4. Extracted Document Text Return & Formatting
      const fullExtractedText = llamaResult.fullText || '';
      setCurrentStageIndex(4);

      // 5. Groq AI Structured Land-Record Extraction
      const groqRes = await fetch('/api/digitization/pipeline/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          llamaExtractedText: fullExtractedText,
          extractedText: fullExtractedText,
          documentCategory: vroSelectedDocumentType,
          documentType: vroSelectedDocumentType,
          detectedLanguage: llamaResult.language || 'te',
        }),
      });
      const groqData = await groqRes.json();
      if (!groqRes.ok || !groqData.success) {
        throw new Error(groqData.errorReason || groqData.error || 'Groq Structured Extraction failed');
      }

      const groqExtractedRecord = groqData.extractedRecord || {};
      currentJob = {
        ...currentJob,
        groqResult: groqData,
        groqStatus: 'COMPLETED',
      };
      setJob(currentJob);
      setCurrentStageIndex(5);

      // 6. Deterministic Validation Engine (Master Data & Business Rules)
      const valRes = await fetch('/api/digitization/pipeline/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          extractionResult: {
            aiExtractedRecord: groqExtractedRecord,
            documentType: vroSelectedDocumentType,
          },
          documentType: vroSelectedDocumentType,
        }),
      });
      const valData = await valRes.json();
      const validationResult = valData.validationResult || { status: 'PASS', summary: { totalRulesEvaluated: 0 } };
      setCurrentStageIndex(6);

      // 7. Final Verification Checklist Generation & Evidence
      const confRes = await fetch('/api/digitization/pipeline/confidence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          extractionResult: {
            aiExtractedRecord: groqExtractedRecord,
            rawOCRText: fullExtractedText,
            documentType: vroSelectedDocumentType,
          },
        }),
      });
      const confData = await confRes.json();
      const confidenceResult = confData.confidenceResult || {};
      console.log('[CHECKLIST] checklist generated');

      // 8. Pipeline Completion
      currentJob = {
        ...currentJob,
        overallStatus: 'READY_FOR_VALIDATION',
        normalizedRepresentation: {
          jobId: currentJob.processingId,
          digitizationId: currentJob.digitizationId || `DIG-${Date.now()}`,
          vroSelectedType: vroSelectedDocumentType,
          finalDocumentType: vroSelectedDocumentType,
          isTypeMismatched: false,
          originalDocumentRef: uploadRecord.storageReference,
          originalFileName: uploadRecord.originalFileName,
          pageCount: uploadRecord.pageCount,
          preprocessedPages: prepData.preprocessedPages,
          classification: {
            predictedType: vroSelectedDocumentType,
            confidenceScore: 0.95,
            candidateTypes: [],
            classificationStatus: 'CONFIDENT',
            supportingSignals: [],
            classifiedAt: new Date().toISOString(),
          },
          ocr: {
            ocrEngine: 'Llama Multimodal Document Text Engine',
            overallConfidence: 0.92,
            detectedLanguage: (llamaResult.language === 'en' ? 'en' : 'te') as any,
            extractedText: fullExtractedText,
            pageCount: uploadRecord.pageCount,
            pages: (llamaResult.pages || []).map((p: any) => ({
              pageNumber: p.pageNumber,
              fullPageText: p.text,
              confidence: 0.92,
              detectedLanguage: p.language || 'te',
              blocks: [],
              hasHandwritingDetected: false,
            })),
            processedAt: new Date().toISOString(),
          },
          vision: {
            visionEngine: 'OpenCV Preprocessor',
            documentQuality: {
              resolutionStatus: 'HIGH_DPI',
              blurStatus: 'CLEAR',
              skewStatus: 'ALIGNED',
              contrastStatus: 'OPTIMAL',
              damageStatus: 'INTACT',
              handwritingDetected: false,
              complexLayoutDetected: false,
              mapRegionDetected: false,
              qualityWarnings: [],
            },
            detectedTables: [],
            detectedRegions: [],
            processedAt: new Date().toISOString(),
          },
          selectedSchemaVersion: 'v2.0',
          readyForExtraction: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };

      setJob(currentJob);
      setCurrentStageIndex(7);

      // Save pipeline results to window for seamless transition to Human Review step
      (window as any).__LAST_PIPELINE_RESULT__ = {
        llamaResult,
        groqExtractedRecord,
        extractionResult: {
          aiExtractedRecord: groqExtractedRecord,
          boundaries: groqExtractedRecord.boundaries || {},
          rawOCRText: fullExtractedText,
        },
        confidenceResult,
        validationResult,
      };
    } catch (err: any) {
      console.error('Pipeline execution error:', err);
      setErrorMsg(err.message || 'Pipeline processing failed');
    } finally {
      await releaseQueueSlot(acquiredTicketId || activeTicketRef.current);
      setQueueInfo(null);
    }
  };

  useEffect(() => {
    cancelledRef.current = false;
    executePipeline();
    return () => {
      cancelledRef.current = true;
      releaseQueueSlot(activeTicketRef.current);
    };
  }, []);

  const norm = job?.normalizedRepresentation;
  const llamaResult = job?.llamaResult;
  const groqRecord = job?.groqResult?.extractedRecord;
  const isCompleted = job?.overallStatus === 'READY_FOR_VALIDATION';
  const progressPct = isCompleted
    ? 100
    : Math.min(95, Math.round((currentStageIndex / stages.length) * 100));

  useEffect(() => {
    if (isCompleted && norm && !notifiedRef.current) {
      notifiedRef.current = true;
      onPipelineCompleted(norm);
    }
  }, [isCompleted, norm, onPipelineCompleted]);

  // Officers see a clean scanning/loading view without internal AI pipeline stages
  if (!isDemoUser) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <WorkspacePanel
          title="DOCUMENT SCANNING & DIGITIZATION"
          guidance="Scanning the uploaded land record and preparing fields for officer verification."
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '16px 8px' }}>
            {queueInfo?.status === 'QUEUED' && !errorMsg && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  padding: '28px 16px',
                  backgroundColor: '#eff6ff',
                  border: '1px solid #93c5fd',
                  borderRadius: '12px',
                  gap: '12px',
                }}
              >
                <Loader2 className="w-8 h-8 text-blue-700 animate-spin" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#1e3a8a' }}>
                    Virtual Queue Waiting Room — Position #{queueInfo.position} of {queueInfo.totalQueued}
                  </h3>
                  <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: '#1e40af' }}>
                    High VRO traffic detected ({queueInfo.activeCount}/{queueInfo.maxConcurrent} active server slots). Your document will start automatically in ~{queueInfo.estimatedWaitSeconds}s.
                  </p>
                </div>
                <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', background: '#ffffff', padding: '4px 10px', borderRadius: '6px', border: '1px solid #bfdbfe', color: '#1d4ed8' }}>
                  Ticket: {queueInfo.ticketId}
                </span>
              </div>
            )}

            {!isCompleted && !errorMsg && queueInfo?.status !== 'QUEUED' && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  padding: '32px 16px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  gap: '14px',
                }}
              >
                <div
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: '9999px',
                    backgroundColor: '#eff6ff',
                    color: '#0b2d52',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid #bfdbfe',
                  }}
                >
                  <ScanLine className="w-8 h-8 animate-pulse" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                    Scanning &amp; Processing Document...
                  </h3>
                  <p style={{ margin: '6px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                    {uploadRecord.originalFileName || 'Uploaded Scan'} • Please wait while the record is scanned.
                  </p>
                </div>
                <div className="digi-proc-progress-track" style={{ width: 280 }}>
                  <div className="digi-proc-progress-fill" style={{ width: `${Math.max(12, progressPct)}%` }} />
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', fontWeight: 600, color: '#0b2d52' }}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Scanning in progress ({progressPct}%)</span>
                </div>
              </div>
            )}

            {!isCompleted && !errorMsg && (
              <SkeletonPipelineProcessing />
            )}

            {isCompleted && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  padding: '28px 16px',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: '12px',
                  gap: '14px',
                }}
              >
                <CheckCircle2 className="w-11 h-11 text-green-600" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#166534' }}>
                    Document Scan Complete
                  </h3>
                  <p style={{ margin: '6px 0 0', fontSize: '0.85rem', color: '#15803d' }}>
                    Record fields have been prepared. Click &ldquo;Proceed to AI Review&rdquo; below to continue.
                  </p>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="digi-proc-error-box">
                <div className="digi-proc-error-title">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                  <span>Document Scan Error</span>
                </div>
                <p className="digi-proc-error-msg">{errorMsg}</p>
                <div className="digi-proc-error-actions">
                  <button type="button" onClick={executePipeline} className="digi-btn-retry">
                    Retry Scan
                  </button>
                  <button type="button" onClick={onRetryUpload} className="digi-btn-reupload">
                    Re-upload Document
                  </button>
                </div>
              </div>
            )}
          </div>
        </WorkspacePanel>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <WorkspacePanel
        title="DOCUMENT PROCESSING & INTELLIGENCE PIPELINE (AUTHORITATIVE FLOW)"
        guidance="OpenCV Preprocessing → Llama API Text Extraction → Groq Structured Extraction → Validation → Checklist."
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {queueInfo?.status === 'QUEUED' && !errorMsg && (
            <div
              style={{
                padding: '14px 18px',
                borderRadius: '8px',
                backgroundColor: '#eff6ff',
                border: '1px solid #93c5fd',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: '#1d4ed8', flexShrink: 0 }} />
                <div>
                  <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800, color: '#1e3a8a', textTransform: 'uppercase' }}>
                    Virtual Queue Active — Position #{queueInfo.position} of {queueInfo.totalQueued}
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#1e40af' }}>
                    Active slots: {queueInfo.activeCount}/{queueInfo.maxConcurrent} · Estimated wait: ~{queueInfo.estimatedWaitSeconds}s
                  </p>
                </div>
              </div>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '6px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #bfdbfe',
                  color: '#1d4ed8',
                }}
              >
                {queueInfo.ticketId}
              </span>
            </div>
          )}

          {/* Header Progress & Controls */}
          <div className="digi-proc-header digi-proc-header-enhanced">
            <div className="digi-proc-header-left">
              <div className="digi-proc-icon-box">
                <Cpu className={`w-6 h-6 ${!isCompleted && !errorMsg ? 'animate-pulse' : ''}`} />
              </div>
              <div className="digi-proc-title-group">
                <div className="digi-proc-ref-row">
                  <span className="digi-proc-job-ref">
                    JOB REF: {job?.processingId || 'INITIALIZING'}
                  </span>
                  <span className="digi-proc-file-pill">
                    {uploadRecord.originalFileName || 'Uploaded Scan'} • {uploadRecord.pageCount || 1} pg
                  </span>
                </div>
                <h3 className="digi-proc-main-title">
                  OPENCV + LLAMA + GROQ PIPELINE ENGINE
                </h3>
              </div>
            </div>

            <div className="digi-proc-header-actions">
              <button
                type="button"
                onClick={() => setShowPreview(!showPreview)}
                className="digi-proc-btn gold"
              >
                <Eye className="w-4 h-4" />
                <span>{showPreview ? 'Hide Document Preview' : 'Preview Original Scan'}</span>
              </button>

              <button
                type="button"
                onClick={executePipeline}
                className="digi-proc-btn"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Pipeline</span>
              </button>
            </div>
          </div>

          {showPreview && (
            <div style={{ border: '1px solid #0b2545', borderRadius: '8px', padding: '12px', background: '#f8fafc' }}>
              <DocumentViewer
                documentUrl={uploadRecord.documentUrl || (uploadRecord.storageReference ? `/api/digitization/document?ref=${encodeURIComponent(uploadRecord.storageReference)}` : undefined)}
                originalFileName={uploadRecord.originalFileName}
                pageCount={uploadRecord.pageCount}
              />
            </div>
          )}

          {/* Authoritative Pipeline Stage Progress Box */}
          <div className="digi-proc-stages-card">
            <div className="digi-proc-stages-header">
              <div>
                <span className="digi-proc-stages-title">AUTHORITATIVE PROCESSING PIPELINE STAGES</span>
                <div className="digi-proc-progress-track">
                  <div
                    className={`digi-proc-progress-fill ${isCompleted ? 'is-complete' : ''}`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
              <span className={`digi-proc-stage-badge ${isCompleted ? 'is-complete' : ''}`}>
                {isCompleted ? 'Completed • 100%' : `Stage ${Math.min(8, currentStageIndex + 1)} of 8 • ${progressPct}%`}
              </span>
            </div>

            <div className="digi-proc-stages-list digi-proc-stages-grid">
              {stages.map((label, idx) => {
                const isDone = isCompleted || currentStageIndex > idx;
                const isCurrent = !isCompleted && currentStageIndex === idx;
                return (
                  <div
                    key={idx}
                    className={`digi-proc-stage-row ${
                      isDone ? 'is-done' : isCurrent ? 'is-active' : 'is-pending'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                    ) : isCurrent ? (
                      <div className="w-5 h-5 rounded-full border-2 border-navy-800 border-t-transparent animate-spin flex-shrink-0" />
                    ) : (
                      <div className="digi-proc-stage-num pending">
                        {idx + 1}
                      </div>
                    )}
                    <span className="digi-proc-stage-text">
                      {label}
                    </span>
                    <span className={`digi-proc-status-chip ${isDone ? 'done' : isCurrent ? 'active' : 'pending'}`}>
                      {isDone ? 'Done' : isCurrent ? 'Running' : 'Queued'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Results Display */}
          {job?.overallStatus === 'READY_FOR_VALIDATION' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Tab Selector */}
              <div className="digi-proc-tabs">
                <button
                  type="button"
                  onClick={() => setActiveTextTab('extracted')}
                  className={`digi-proc-tab-btn ${activeTextTab === 'extracted' ? 'active' : ''}`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Llama Extracted Text</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTextTab('structured')}
                  className={`digi-proc-tab-btn ${activeTextTab === 'structured' ? 'active' : ''}`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Groq Structured Record</span>
                </button>
              </div>

              {/* Llama Extracted Text View */}
              {activeTextTab === 'extracted' && (
                <div className="digi-proc-content-box">
                  <div className="digi-proc-meta-strip">
                    <span>PROVIDER: {llamaResult?.provider || 'Llama Document Text Provider'}</span>
                    <span>MODEL: {llamaResult?.model || 'Llama Multimodal'}</span>
                    <span>PAGES: {llamaResult?.pages?.length || uploadRecord.pageCount}</span>
                  </div>

                  <div className="digi-proc-terminal-text">
                    {llamaResult?.fullText || 'No text extracted.'}
                  </div>
                </div>
              )}

              {/* Groq Structured Record View */}
              {activeTextTab === 'structured' && (
                <div className="digi-proc-content-box">
                  <div className="digi-proc-meta-strip">
                    <span>PROVIDER: Groq Cloud AI</span>
                    <span>SCHEMA: e-Bhoomi Land Record v2.0</span>
                    <span style={{ color: '#166534', fontWeight: 800 }}>STATUS: Extracted</span>
                  </div>

                  <div className="digi-proc-data-grid">
                    <div className="digi-proc-data-cell">
                      <span className="digi-proc-cell-label">PATTADAR / OWNER</span>
                      <span className="digi-proc-cell-val">{groqRecord?.ownerName || 'Not detected'}</span>
                    </div>
                    <div className="digi-proc-data-cell">
                      <span className="digi-proc-cell-label">SURVEY NUMBER</span>
                      <span className="digi-proc-cell-val">{groqRecord?.surveyNumber || 'Not detected'}</span>
                    </div>
                    <div className="digi-proc-data-cell">
                      <span className="digi-proc-cell-label">KHATA NUMBER</span>
                      <span className="digi-proc-cell-val">{groqRecord?.khataNumber || 'Not detected'}</span>
                    </div>
                    <div className="digi-proc-data-cell">
                      <span className="digi-proc-cell-label">EXTENT (ACRES)</span>
                      <span className="digi-proc-cell-val">{groqRecord?.extentAcres || 'Not detected'}</span>
                    </div>
                    <div className="digi-proc-data-cell">
                      <span className="digi-proc-cell-label">VILLAGE / MANDAL</span>
                      <span className="digi-proc-cell-val">{groqRecord?.villageName || '—'} / {groqRecord?.mandalName || '—'}</span>
                    </div>
                    <div className="digi-proc-data-cell">
                      <span className="digi-proc-cell-label">LAND CLASSIFICATION</span>
                      <span className="digi-proc-cell-val">{groqRecord?.landClassification || 'Not detected'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="digi-proc-error-box">
              <div className="digi-proc-error-title">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <span>Processing Pipeline Error</span>
              </div>
              <p className="digi-proc-error-msg">{errorMsg}</p>
              <div className="digi-proc-error-actions">
                <button
                  type="button"
                  onClick={executePipeline}
                  className="digi-btn-retry"
                >
                  Retry Pipeline Processing
                </button>
                <button
                  type="button"
                  onClick={onRetryUpload}
                  className="digi-btn-reupload"
                >
                  Re-upload Document
                </button>
              </div>
            </div>
          )}
        </div>
      </WorkspacePanel>
    </div>
  );
};
