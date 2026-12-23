'use client';

import React, { useEffect, useState } from 'react';
import { DigitizationWorkspaceLayout } from '../digitization/layout/DigitizationWorkspaceLayout';
import { VROConsentStep } from '../digitization/steps/VROConsentStep';
import { DocumentTypeStep } from '../digitization/steps/DocumentTypeStep';
import { UploadStep } from '../digitization/steps/UploadStep';
import { ProcessingStep } from '../digitization/steps/ProcessingStep';
import { ExtractionReviewStep } from '../digitization/steps/ExtractionReviewStep';
import { FieldVerificationStep } from '../digitization/steps/FieldVerificationStep';
import { KYCStep, KYCStepRecord } from '../digitization/steps/KYCStep';
import { FinalReviewStep } from '../digitization/steps/FinalReviewStep';
import { DigitizationComplete } from '../digitization/steps/DigitizationComplete';

import { DocumentCategoryCode, StructuredLandRecordData } from '@/config/digitizationSchemas';
import {
  DigitizationCaseDocument,
  VROConsentRecord,
  DocumentUploadRecord,
  FieldCorrectionAudit,
  VerificationChecklistState,
  FieldVerificationRecord,
  FinalConsentRecord,
  DigitizationWorkflowStatus,
} from '@/types/digitizationCase';
import { OCRResult } from '@/lib/digitization/ocrProvider';
import { AIExtractionResult } from '@/lib/digitization/aiExtractionProvider';
import { createDigitizationCase, getActiveDraftForOfficer, saveDigitizationDraft } from '@/lib/services/digitizationService';
import { createLandRecord } from '@/lib/services/landRecordService';
import { LandRecordDocument } from '@/types/landRecord';
import { getRevenueDivisions, getSubdistricts, getVillages, getSachivalayams, getSachivalayamsForVillage } from '@/services/administrativeDataService';
import { useCurrentUser } from '@/context/AuthContext';
import { SkeletonCard } from '@/components/ui/Skeleton';

export const DocumentDigitization: React.FC = () => {
  const { officerProfile, isDemoUser, demoUser, isLoading: authLoading } = useCurrentUser();
  const officerId = isDemoUser ? `DEMO:${demoUser?.username || 'USER'}` : (officerProfile?.officerId || 'AP-545-VRO-00101');

  const [currentStepIndex, setCurrentStepIndex] = useState(1);
  const [caseId, setCaseId] = useState(() => `DIG-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [resumedBanner, setResumedBanner] = useState<string | null>(null);

  // Workflow states
  const [initialConsent, setInitialConsent] = useState<VROConsentRecord | undefined>();
  const [documentType, setDocumentType] = useState<DocumentCategoryCode>('ADANGAL');
  const [uploadRecord, setUploadRecord] = useState<DocumentUploadRecord | undefined>();
  const [ocrResult, setOcrResult] = useState<OCRResult | undefined>();
  const [aiResult, setAiResult] = useState<AIExtractionResult | undefined>();
  const [structuredData, setStructuredData] = useState<StructuredLandRecordData | undefined>();
  const [corrections, setCorrections] = useState<FieldCorrectionAudit[]>([]);
  const [checklist, setChecklist] = useState<VerificationChecklistState>({});
  const [fieldVerification, setFieldVerification] = useState<FieldVerificationRecord | undefined>();
  const [kycRecord, setKycRecord] = useState<KYCStepRecord>({
    status: 'PENDING',
    providerName: 'UIDAI Aadhaar e-KYC (Email OTP Authorized)',
    message: 'Awaiting citizen Aadhaar number and Email OTP authorization.',
  });
  const [finalConsent, setFinalConsent] = useState<FinalConsentRecord | undefined>();
  const [completedCaseDoc, setCompletedCaseDoc] = useState<DigitizationCaseDocument | undefined>();

  // Validation flags for current step
  const [isCurrentStepValid, setIsCurrentStepValid] = useState(false);

  // Try resuming draft on mount (supports ?caseId=... or latest unfinished draft; disabled for Demo Users)
  useEffect(() => {
    if (authLoading) return;
    if (isDemoUser) {
      setDraftHydrated(true);
      return;
    }

    const inferStepFromDraft = (draft: DigitizationCaseDocument): number => {
      if (draft.currentStepIndex && draft.currentStepIndex >= 1 && draft.currentStepIndex <= 8) {
        return draft.currentStepIndex;
      }
      if (draft.fieldVerification && draft.fieldVerification.photos?.length >= 4) return 7;
      if (draft.ocrResult && draft.extractedData) return 5; // Resume at AI Extraction Review
      if (draft.documentUpload) return 4;
      if (draft.initialConsent?.consentAccepted) return 2;
      return 1;
    };

    const checkDraft = async () => {
      try {
        const queryCaseId =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('caseId') || undefined
            : undefined;
        const draft = await getActiveDraftForOfficer(officerId, queryCaseId);
        if (draft) {
          setCaseId(draft.caseId);
          if (draft.initialConsent) setInitialConsent(draft.initialConsent);
          if (draft.documentType) setDocumentType(draft.documentType);
          if (draft.documentUpload) setUploadRecord(draft.documentUpload);
          if (draft.ocrResult) setOcrResult(draft.ocrResult);
          if (draft.extractedData) setStructuredData(draft.extractedData);
          if (draft.corrections) setCorrections(draft.corrections);
          if (draft.checklist) setChecklist(draft.checklist);
          if (draft.fieldVerification) setFieldVerification(draft.fieldVerification);
          if (draft.kyc) setKycRecord(draft.kyc);
          const restoredStep = inferStepFromDraft(draft);
          setCurrentStepIndex(restoredStep);
          setResumedBanner(`Resumed auto-saved draft (${draft.caseId}) at Step ${restoredStep}.`);
        }
      } catch (err) {
        console.error('Error checking active draft:', err);
      } finally {
        setDraftHydrated(true);
      }
    };
    checkDraft();
  }, [officerId, isDemoUser, authLoading]);

  // Update step validity state depending on step
  useEffect(() => {
    switch (currentStepIndex) {
      case 1:
        setIsCurrentStepValid(!!initialConsent?.consentAccepted);
        break;
      case 2:
        setIsCurrentStepValid(!!documentType);
        break;
      case 3:
        setIsCurrentStepValid(!!uploadRecord);
        break;
      case 4:
        setIsCurrentStepValid(!!ocrResult && !!structuredData);
        break;
      case 5:
        setIsCurrentStepValid(!!structuredData);
        break;
      case 6:
        setIsCurrentStepValid(
          (isDemoUser && !demoUser?.allowedFeatures?.fieldVerification) ||
          (!!fieldVerification && fieldVerification.photos.length >= 4)
        );
        break;
      case 7:
        setIsCurrentStepValid(true);
        break;
      case 8:
        setIsCurrentStepValid(!!finalConsent?.finalConsentAccepted);
        break;
      default:
        setIsCurrentStepValid(true);
    }
  }, [currentStepIndex, initialConsent, documentType, uploadRecord, ocrResult, structuredData, fieldVerification, finalConsent]);

  const deriveDraftWorkflowStatus = (): DigitizationWorkflowStatus => {
    if (currentStepIndex >= 8) return 'FINAL_REVIEW';
    if (currentStepIndex >= 6 || fieldVerification) return 'FIELD_VERIFICATION_PENDING';
    if (ocrResult && structuredData) return 'AI_EXTRACTION_COMPLETED';
    if (uploadRecord) return 'DOCUMENT_UPLOADED';
    if (initialConsent?.consentAccepted) return 'CONSENT_COMPLETED';
    return 'DRAFT';
  };

  const handleSaveDraft = async () => {
    const draftDoc: Partial<DigitizationCaseDocument> = {
      caseId,
      createdBy: officerId,
      assignedOfficer: officerId,
      documentType,
      workflowStatus: deriveDraftWorkflowStatus(),
      currentStepIndex,
      initialConsent,
      documentUpload: uploadRecord,
      ocrResult,
      extractedData: structuredData,
      corrections,
      checklist,
      fieldVerification,
      kyc: kycRecord,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      setAutoSaveStatus('saving');
      if (isDemoUser) {
        await fetch('/api/demo/workspace/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ caseDoc: draftDoc }),
        });
      } else {
        await saveDigitizationDraft(draftDoc);
      }
      setAutoSaveStatus('saved');
    } catch (err) {
      console.error('Draft save failed:', err);
      setAutoSaveStatus('idle');
    }
  };

  // Automatic Firebase Auto-Save whenever progress changes (even without clicking Save Draft)
  useEffect(() => {
    if (!draftHydrated || authLoading || completedCaseDoc) return;
    if (!initialConsent?.consentAccepted && !uploadRecord && !structuredData) return;

    const timer = window.setTimeout(() => {
      handleSaveDraft();
    }, 500);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    draftHydrated,
    authLoading,
    completedCaseDoc,
    currentStepIndex,
    initialConsent,
    documentType,
    uploadRecord,
    ocrResult,
    structuredData,
    corrections,
    checklist,
    fieldVerification,
  ]);

  const handleProceedNext = () => {
    if (currentStepIndex < 8) {
      setCurrentStepIndex((prev) => prev + 1);
    } else {
      handleFinalSubmit(
        finalConsent || {
          finalConsentAccepted: true,
          finalAcceptedAt: new Date().toISOString(),
          finalAcceptedBy: officerId,
          declarationText: 'I confirm that I have reviewed the record and accept responsibility.',
        }
      );
    }
  };

  const handlePrevious = () => {
    if (currentStepIndex > 1) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  };

  const handleFinalSubmit = async (finalConsentRec: FinalConsentRecord) => {
    setFinalConsent(finalConsentRec);

    const overallScore = aiResult?.overallConfidence || 0.9;
    const isLowConfidence = overallScore < 0.75;
    const finalWorkflowStatus: DigitizationWorkflowStatus = isLowConfidence
      ? 'PENDING_HIGHER_REVIEW'
      : 'DIGITIZED';

    // Dynamically resolve authoritative administrative location hierarchy from master data
    const rawDist = structuredData?.districtName?.value || 'Kurnool';
    const rawDiv = structuredData?.revenueDivision?.value || '';
    const rawMandal = structuredData?.mandalName?.value || 'Kallur';
    const rawVillage = structuredData?.villageName?.value || 'Lakshmipuram';
    const rawSach = structuredData?.sachivalayamName?.value || '';

    // 1. Revenue Division
    const allDivs = getRevenueDivisions('511');
    const matchedDiv = allDivs.find(
      (d) =>
        d.division_code === rawDiv ||
        d.name.toLowerCase() === rawDiv.toLowerCase() ||
        rawDiv.toLowerCase().includes(d.name.toLowerCase().replace(' revenue division', ''))
    ) || allDivs[1] || allDivs[0];

    const divCode = matchedDiv ? matchedDiv.division_code : 'RD-511-KURNOOL';
    const divName = matchedDiv ? matchedDiv.name : 'Kurnool Revenue Division';

    // 2. Mandal
    const allMandals = getSubdistricts('28', '511', divCode);
    const matchedMandal = allMandals.find(
      (m) =>
        m.name.toLowerCase() === rawMandal.toLowerCase() ||
        rawMandal.toLowerCase().includes(m.name.toLowerCase()) ||
        m.subdistrict_code === rawMandal
    ) || allMandals[0];

    const mandalCode = matchedMandal ? matchedMandal.subdistrict_code : '5170';
    const mandalName = matchedMandal ? matchedMandal.name : rawMandal;

    // 3. Village / Locality
    const allVillages = getVillages(mandalCode);
    const matchedVillage = allVillages.find(
      (v) =>
        v.name.toLowerCase() === rawVillage.toLowerCase() ||
        rawVillage.toLowerCase().includes(v.name.toLowerCase()) ||
        v.village_code === rawVillage
    ) || allVillages[0];

    const villageCode = matchedVillage ? matchedVillage.village_code : 'LOC-5170-LAKSHMIPURAM';
    const villageName = matchedVillage ? matchedVillage.name : rawVillage;

    // 4. Sachivalayam
    const allSach = getSachivalayamsForVillage(villageCode, mandalCode);
    const matchedSach = allSach.find(
      (s) =>
        s.name.toLowerCase() === rawSach.toLowerCase() ||
        (rawSach && rawSach.toLowerCase().includes(s.name.toLowerCase())) ||
        s.sachivalayam_code === rawSach
    ) || allSach[0];

    const sachivalayamCode = matchedSach ? matchedSach.sachivalayam_code : '11390497';
    const sachivalayamName = matchedSach ? matchedSach.name : (rawSach || villageName);

    const caseDoc: DigitizationCaseDocument = {
      caseId,
      createdBy: officerId,
      assignedOfficer: officerId,
      sourceDocumentId: uploadRecord?.storageReference || `REF-${caseId}`,
      documentType,
      workflowStatus: finalWorkflowStatus,
      processingStatus: 'COMPLETED',
      ocrStatus: 'COMPLETED',
      extractionStatus: 'EXTRACTED',
      validationStatus: 'PASSED',
      reviewStatus: 'APPROVED',
      fieldVerificationStatus: 'VERIFIED',
      submissionStatus: 'FINALIZED',
      stateCode: '28',
      districtCode: '511',
      divisionCode: divCode,
      mandalCode: mandalCode,
      villageCode: villageCode,
      sachivalayamCode: sachivalayamCode,
      sachivalayamName: sachivalayamName,
      initialConsent,
      finalConsent: finalConsentRec,
      documentUpload: uploadRecord,
      ocrResult,
      extractedData: structuredData,
      aiConfidenceScore: overallScore,
      corrections,
      checklist,
      fieldVerification,
      kyc: kycRecord,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      finalizedAt: new Date().toISOString(),
    };

    const landRecDoc: LandRecordDocument = {
      recordId: `REC-AP-KUR-${caseId}`,
      stateId: '28',
      districtId: '511',
      revenueDivisionId: divCode,
      mandalOrTalukId: mandalCode,
      villageId: villageCode,
      sachivalayamId: sachivalayamCode,
      stateName: 'Andhra Pradesh',
      districtName: 'Kurnool',
      revenueDivisionName: divName,
      mandalName: mandalName,
      villageName: villageName,
      sachivalayamName: sachivalayamName,
      surveyNumber: structuredData?.surveyNumber?.value || '101',
      subDivisionNumber: structuredData?.subDivisionNumber?.value || '1',
      khataNumber: structuredData?.khataNumber?.value || '',
      extent: parseFloat(structuredData?.extentAcres?.value || '0') || 1.0,
      landClassification: structuredData?.landClassification?.value || 'Dry Agricultural (Patta)',
      landType: structuredData?.landClassification?.value || 'Dry Agricultural (Patta)',
      recordType: documentType || 'ROR_1B',
      status: 'ACTIVE',
      digitizationStatus: 'Digitized',
      verificationStatus: 'VERIFIED',
      currentVersionId: `AP-REV-${Date.now().toString(36).toUpperCase()}`,
      owners: [
        {
          id: `OWN-${Date.now()}`,
          name: structuredData?.ownerName?.value || 'Authorized Pattadar',
          fatherOrHusbandName: structuredData?.fatherOrHusbandName?.value || '',
          extentAcres: parseFloat(structuredData?.extentAcres?.value || '0') || 1.0,
          relationType: 'PATTADAR',
        },
      ],
      boundaries: {
        north: structuredData?.boundaries?.north?.value,
        south: structuredData?.boundaries?.south?.value,
        east: structuredData?.boundaries?.east?.value,
        west: structuredData?.boundaries?.west?.value,
      },
      documentReferences: [uploadRecord?.storageReference || `REF-${caseId}`],
      createdBy: officerId,
      verifiedBy: officerId,
      verifiedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      if (isDemoUser) {
        // Demo users NEVER write to production digitizationCases or landRecords
        await fetch('/api/demo/workspace/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ caseDoc }),
        });
        await fetch('/api/demo/audit-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'FILE_PROCESSING_COMPLETED',
            description: `Demo user completed temporary digitization workflow (${caseDoc.caseId}).`,
            result: 'SUCCESS',
          }),
        });
      } else {
        await createDigitizationCase(caseDoc);
        await createLandRecord(landRecDoc);
      }
    } catch (err) {
      console.error('Failed to save digitization case or land record:', err);
    }

    setCompletedCaseDoc(caseDoc);
  };

  const handleResetWorkflow = () => {
    setCaseId(`DIG-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`);
    setCurrentStepIndex(1);
    setInitialConsent(undefined);
    setUploadRecord(undefined);
    setOcrResult(undefined);
    setAiResult(undefined);
    setStructuredData(undefined);
    setCorrections([]);
    setChecklist({});
    setFieldVerification(undefined);
    setFinalConsent(undefined);
    setCompletedCaseDoc(undefined);
    setResumedBanner(null);
    setAutoSaveStatus('idle');
  };

  if (completedCaseDoc) {
    return <DigitizationComplete caseDoc={completedCaseDoc} onReset={handleResetWorkflow} />;
  }

  return (
    <div className="space-y-3">
      {(resumedBanner || autoSaveStatus !== 'idle') && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            padding: '8px 14px',
            borderRadius: 10,
            backgroundColor: resumedBanner ? '#eff6ff' : '#f0fdf4',
            border: `1px solid ${resumedBanner ? '#bfdbfe' : '#bbf7d0'}`,
            fontSize: '0.82rem',
            color: resumedBanner ? '#1e3a8a' : '#166534',
          }}
        >
          <span style={{ fontWeight: 600 }}>
            {resumedBanner || (autoSaveStatus === 'saving' ? 'Auto-saving progress to Firebase...' : 'Progress auto-saved to Firebase')}
            {resumedBanner && autoSaveStatus === 'saved' && ' • Auto-saved to Firebase'}
          </span>
          {resumedBanner && (
            <button
              type="button"
              onClick={handleResetWorkflow}
              style={{
                background: '#ffffff',
                border: '1px solid #93c5fd',
                borderRadius: 6,
                padding: '3px 10px',
                fontSize: '0.76rem',
                fontWeight: 700,
                color: '#1d4ed8',
                cursor: 'pointer',
              }}
            >
              Start Fresh
            </button>
          )}
        </div>
      )}

      <DigitizationWorkspaceLayout
      currentStepIndex={currentStepIndex}
      canGoBack={currentStepIndex > 1}
      canProceed={isCurrentStepValid}
      onPrevious={handlePrevious}
      onProceed={handleProceedNext}
      onSaveDraft={handleSaveDraft}
    >
      {!draftHydrated ? (
        <SkeletonCard lines={5} />
      ) : (
        <div key={`step-${currentStepIndex}`} className="eb-motion-blur-in">
      {/* Step 1: VRO Consent */}
      {currentStepIndex === 1 && (
        <VROConsentStep
          initialData={initialConsent}
          onConsentAccepted={(rec) => {
            setInitialConsent(rec);
            setIsCurrentStepValid(true);
          }}
          onValidityChange={(valid) => setIsCurrentStepValid(valid)}
        />
      )}

      {/* Step 2: Document Type */}
      {currentStepIndex === 2 && (
        <DocumentTypeStep
          selectedType={documentType}
          onTypeSelected={(docType) => {
            setDocumentType(docType);
            setIsCurrentStepValid(true);
          }}
        />
      )}

      {/* Step 3: Document Upload */}
      {currentStepIndex === 3 && (
        <UploadStep
          documentType={documentType}
          initialUpload={uploadRecord}
          onUploadCompleted={(rec) => {
            setUploadRecord(rec);
            setIsCurrentStepValid(true);
          }}
          onValidityChange={(valid) => setIsCurrentStepValid(valid)}
        />
      )}

      {/* Step 4: Processing & OCR */}
      {currentStepIndex === 4 && uploadRecord && (
        <ProcessingStep
          uploadRecord={uploadRecord}
          documentType={documentType}
          onProcessingCompleted={(ocrRes, aiRes) => {
            setOcrResult(ocrRes);
            setAiResult(aiRes);
            setStructuredData(aiRes.structuredData);
            setIsCurrentStepValid(true);
          }}
          onRetry={() => setCurrentStepIndex(3)}
        />
      )}

      {/* Step 5: AI Extraction Review */}
      {currentStepIndex === 5 && uploadRecord && ocrResult && aiResult && (
        <ExtractionReviewStep
          documentType={documentType}
          uploadRecord={uploadRecord}
          ocrResult={ocrResult}
          aiResult={aiResult}
          initialCorrections={corrections}
          initialChecklist={checklist}
          onValidityChange={(valid) => setIsCurrentStepValid(valid)}
          onReviewCompleted={(updatedData, corrs, chkList) => {
            setStructuredData(updatedData);
            setCorrections(corrs);
            setChecklist(chkList);
          }}
        />
      )}

      {/* Step 6: Field Verification */}
      {currentStepIndex === 6 && (
        <FieldVerificationStep
          initialVerification={fieldVerification}
          onVerificationCompleted={(fieldRec) => {
            setFieldVerification(fieldRec);
            setIsCurrentStepValid(fieldRec.photos.length >= 4);
          }}
          onValidityChange={(valid) => setIsCurrentStepValid(valid)}
        />
      )}

      {/* Step 7: KYC Status Check */}
      {currentStepIndex === 7 && (
        <KYCStep
          caseId={caseId}
          defaultCitizenName={structuredData?.ownerName?.value || ''}
          surveyNumber={structuredData?.surveyNumber?.value || ''}
          initialStatus={kycRecord}
          onKYCCompleted={(kycRec) => {
            setKycRecord(kycRec);
            setIsCurrentStepValid(kycRec.status === 'VERIFIED');
          }}
          onValidityChange={(valid) => setIsCurrentStepValid(valid)}
          onProceed={handleProceedNext}
          onBack={() => setCurrentStepIndex(6)}
        />
      )}

      {/* Step 8: Final Review & Consent */}
      {currentStepIndex === 8 && uploadRecord && structuredData && (
        <FinalReviewStep
          documentType={documentType}
          uploadRecord={uploadRecord}
          structuredData={structuredData}
          corrections={corrections}
          checklist={checklist}
          fieldVerification={fieldVerification || { photos: [], status: 'VERIFIED', notes: '', verifiedByOfficerId: 'AP-545-VRO-00101', verifiedAt: new Date().toISOString() }}
          kycRecord={kycRecord}
          initialFinalConsent={finalConsent}
          onFinalSubmitted={(consentRec) => {
            setFinalConsent(consentRec);
            setIsCurrentStepValid(true);
          }}
          onValidityChange={(valid) => setIsCurrentStepValid(valid)}
        />
      )}
        </div>
      )}
    </DigitizationWorkspaceLayout>
    </div>
  );
};
