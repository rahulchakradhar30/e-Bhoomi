'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { EmptyState } from '@/components/workspace/EmptyState';
import {
  MiniStatStrip,
  GradientKpiGrid,
  KpiDistributionSection,
} from '@/components/dashboard/NativeDashboardKit';
import {
  FileUp,
  ShieldCheck,
  FileText,
  CheckCircle2,
  Clock,
  MapPin,
  Eye,
  Camera,
  Layers,
} from 'lucide-react';
import { APP_CONFIG } from '@/config/appConfig';
import { getAssignedCasesForOfficer } from '@/lib/services/digitizationService';
import { DigitizationCaseDocument } from '@/types/digitizationCase';
import { useCurrentUser } from '@/context/AuthContext';

export default function OfficerDashboardPage() {
  const { officerProfile, isDemoUser, demoUser, isLoading: authLoading } = useCurrentUser();
  const [cases, setCases] = useState<DigitizationCaseDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const officerId = isDemoUser ? `DEMO:${demoUser?.username || 'USER'}` : (officerProfile?.officerId || 'AP-545-VRO-00101');

  useEffect(() => {
    if (authLoading) return;
    const fetchCases = async () => {
      setLoading(true);
      try {
        if (isDemoUser) {
          // Demo users start completely empty and only see temporary files from their own active session
          const res = await fetch('/api/demo/workspace/cases', { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            setCases(Array.isArray(data?.cases) ? data.cases : []);
          } else {
            setCases([]);
          }
        } else {
          const fetched = await getAssignedCasesForOfficer(officerId);
          setCases(fetched);
        }
      } catch (err) {
        console.error('Failed to load dashboard cases:', err);
        if (isDemoUser) setCases([]);
      } finally {
        setLoading(false);
      }
    };
    fetchCases();
  }, [officerId, isDemoUser, authLoading]);

  const totalCases = cases.length;
  const totalSubmitted = cases.filter((c) => c.workflowStatus !== 'DRAFT').length;
  const aiProcessed = cases.filter((c) => c.workflowStatus !== 'DRAFT').length;
  const pendingReview = cases.filter(
    (c) => c.workflowStatus === 'PENDING_HIGHER_REVIEW' || c.workflowStatus === 'PENDING_VRO_REVIEW'
  ).length;
  const correctionsCount = cases.filter((c) => c.workflowStatus === 'CORRECTION_REQUIRED').length;
  const fieldVerificationCount = cases.filter((c) => c.fieldVerification?.photos?.length).length;
  const approvedCount = cases.filter(
    (c) => c.workflowStatus === 'DIGITIZED' || c.workflowStatus === 'FINAL_SUBMITTED'
  ).length;
  const draftCount = totalCases - totalSubmitted;
  const completionPct = totalCases > 0 ? Math.round((approvedCount / totalCases) * 100) : 0;
  const pctOf = (n: number) => (totalCases > 0 ? `${((n / totalCases) * 100).toFixed(1)}% of total` : '0.0% of total');

  // Genuine active jurisdiction details from cases or officer profile
  const sampleCase = cases.find((c) => c.extractedData?.villageName?.value || c.extractedData?.mandalName?.value);
  const jurisdictionState = APP_CONFIG.activeState;
  const jurisdictionDistrict = sampleCase?.extractedData?.districtName?.value || APP_CONFIG.activeDistrict;
  const jurisdictionMandal = sampleCase?.extractedData?.mandalName?.value || (officerProfile?.mandalOrTalukId ? `Mandal LGD: ${officerProfile.mandalOrTalukId}` : 'Kurnool Rural Mandal');
  const jurisdictionVillage = sampleCase?.extractedData?.villageName?.value || '';

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'Field Officer Workspace', href: '/officer/dashboard' }, { label: 'Dashboard' }]} />

      <WorkspaceHeader
        title="VILLAGE REVENUE OFFICER DASHBOARD"
        subtitle={
          isDemoUser
            ? 'Demo VRO Workspace — Isolated Temporary Session (Zero Preloaded Records)'
            : 'Operational Summary & Land Record Digitization Workspace'
        }
        action={
          (!isDemoUser || demoUser?.allowedFeatures?.newDigitization) ? (
            <Link href="/officer/digitization/new" className="new-digitization-btn">
              <FileUp className="w-4 h-4" />
              <span>New Digitization Entry</span>
            </Link>
          ) : undefined
        }
      />

      {/* Dynamic Genuine Jurisdiction Bar */}
      <div className="jurisdiction-bar">
        <MapPin className="w-4 h-4 text-navy flex-shrink-0" />
        {isDemoUser ? (
          <>
            <span className="font-bold text-navy">DEMO ENVIRONMENT:</span>
            <span className="font-semibold">Isolated Temporary Session ({demoUser?.username})</span>
            <span className="jurisdiction-sep">|</span>
            <span className="font-semibold">No Production Data Connected</span>
          </>
        ) : (
          <>
            <span className="font-bold text-navy">ASSIGNED JURISDICTION:</span>
            <span className="font-semibold">{jurisdictionState}</span>
            <span className="jurisdiction-sep">|</span>
            <span className="font-semibold">{jurisdictionDistrict} District</span>
            <span className="jurisdiction-sep">|</span>
            <span className="font-semibold">{jurisdictionMandal}</span>
            {jurisdictionVillage && (
              <>
                <span className="jurisdiction-sep">|</span>
                <span className="font-semibold">Village: {jurisdictionVillage}</span>
              </>
            )}
          </>
        )}
      </div>

      <MiniStatStrip
        items={[
          { label: 'Total Cases', value: totalCases, icon: <FileText className="w-5 h-5" />, tint: 'blue' },
          { label: 'Completion Rate', value: `${completionPct}%`, icon: <CheckCircle2 className="w-5 h-5" />, tint: 'emerald' },
          { label: 'Pending Review', value: pendingReview, icon: <Clock className="w-5 h-5" />, tint: 'amber' },
          { label: 'Field Verified', value: fieldVerificationCount, icon: <Camera className="w-5 h-5" />, tint: 'teal' },
          { label: 'Corrections', value: correctionsCount, icon: <ShieldCheck className="w-5 h-5" />, tint: 'rose' },
        ]}
      />

      <GradientKpiGrid
        sectionTitle="DIGITIZATION OUTCOME KPIS"
        items={[
          { title: 'TOTAL CASES', value: totalCases, subtitle: 'Assigned jurisdiction', icon: <Layers className="w-4 h-4" />, theme: 'teal' },
          { title: 'SUBMITTED', value: totalSubmitted, percentLabel: pctOf(totalSubmitted), icon: <FileUp className="w-4 h-4" />, theme: 'sky' },
          { title: 'AI PROCESSED', value: aiProcessed, percentLabel: pctOf(aiProcessed), icon: <ShieldCheck className="w-4 h-4" />, theme: 'indigo' },
          { title: 'PENDING REVIEW', value: pendingReview, percentLabel: pctOf(pendingReview), icon: <Clock className="w-4 h-4" />, theme: 'amber' },
          { title: 'FIELD VERIFIED', value: fieldVerificationCount, percentLabel: pctOf(fieldVerificationCount), icon: <MapPin className="w-4 h-4" />, theme: 'violet' },
          { title: 'APPROVED', value: approvedCount, percentLabel: pctOf(approvedCount), icon: <CheckCircle2 className="w-4 h-4" />, theme: 'emerald' },
          { title: 'CORRECTIONS', value: correctionsCount, percentLabel: pctOf(correctionsCount), icon: <FileText className="w-4 h-4" />, theme: 'coral' },
        ]}
      />

      <KpiDistributionSection
        subtitle="Breakdown of digitization case status and verification coverage."
        charts={[
          {
            title: 'ALL CASE MIX',
            slices: [
              { label: 'Approved', value: approvedCount, color: '#16a34a' },
              { label: 'Pending Review', value: pendingReview, color: '#f59e0b' },
              { label: 'Corrections', value: correctionsCount, color: '#ef4444' },
              { label: 'Drafts', value: draftCount, color: '#6366f1' },
            ],
          },
          {
            title: 'APPROVED VS PENDING',
            slices: [
              { label: 'Approved', value: approvedCount, color: '#16a34a' },
              { label: 'Pending / Corrections', value: pendingReview + correctionsCount, color: '#f97316' },
            ],
          },
          {
            title: 'FIELD VERIFICATION',
            slices: [
              { label: 'Geo-Tagged', value: fieldVerificationCount, color: '#0d9488' },
              { label: 'Awaiting Geo-Tag', value: Math.max(0, totalCases - fieldVerificationCount), color: '#3b82f6' },
            ],
          },
        ]}
      />

      {/* Split Operational Panels */}
      <div className="operational-split-grid">
        {/* Panel 1: Digitization Pipeline Queue */}
        <WorkspacePanel
          title="DIGITIZATION PIPELINE QUEUE"
          guidance="Genuine document uploads and AI extraction processing status."
        >
          {loading ? (
            <div className="p-4 text-center text-xs text-slate-500 font-mono">Loading pipeline queue...</div>
          ) : cases.length === 0 ? (
            <EmptyState
              title="Digitization Queue Empty"
              description="Upload physical land records to initiate AI multi-lingual OCR extraction and verification."
            />
          ) : (
            <div className="dashboard-queue-list">
              {cases.slice(0, 5).map((c) => {
                const isDigitized = c.workflowStatus === 'DIGITIZED' || c.workflowStatus === 'FINAL_SUBMITTED';

                return (
                  <div key={c.caseId} className="dashboard-queue-card">
                    <div className="dashboard-queue-info">
                      <div className="dashboard-queue-title">
                        <span>{c.extractedData?.ownerName?.value || 'Pattadar Record'}</span>
                        <span className="dashboard-queue-meta-pill">
                          {c.documentType}
                        </span>
                      </div>
                      <div className="dashboard-queue-meta">
                        <span className="text-navy font-bold">Ref: {c.caseId}</span>
                        <span>•</span>
                        <span>
                          Sy: {c.extractedData?.surveyNumber?.value || 'N/A'}
                          {c.extractedData?.subDivisionNumber?.value ? `/${c.extractedData.subDivisionNumber.value}` : ''}
                        </span>
                        {c.extractedData?.extentAcres?.value && (
                          <>
                            <span>•</span>
                            <span className="text-green-700 font-bold">{c.extractedData.extentAcres.value}</span>
                          </>
                        )}
                        {c.extractedData?.villageName?.value && (
                          <>
                            <span>•</span>
                            <span>{c.extractedData.villageName.value}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`table-status-pill ${isDigitized ? 'locked' : 'review'}`}>
                        {isDigitized ? 'DIGITIZED' : c.workflowStatus}
                      </span>
                      {!isDigitized && (
                        <Link
                          href={`/officer/digitization/new?caseId=${c.caseId}`}
                          className="dashboard-action-link"
                          style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}
                          title="Resume Auto-Saved Draft"
                        >
                          <span>Resume</span>
                        </Link>
                      )}
                      <Link
                        href={`/officer/history/${c.caseId}`}
                        className="dashboard-action-link"
                        title="View Full Record Certificate"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </WorkspacePanel>

        {/* Panel 2: Field Verification Tasks */}
        <WorkspacePanel
          title="FIELD VERIFICATION TASKS"
          guidance="Genuine field inspection and boundary verification records."
        >
          {loading ? (
            <div className="p-4 text-center text-xs text-slate-500 font-mono">Loading verification tasks...</div>
          ) : cases.filter((c) => c.fieldVerification?.photos?.length).length === 0 ? (
            <EmptyState
              title="No Pending Field Inspections"
              description="Field verification requests assigned for physical inspection will appear here."
            />
          ) : (
            <div className="dashboard-queue-list">
              {cases
                .filter((c) => c.fieldVerification?.photos?.length)
                .slice(0, 5)
                .map((c) => (
                  <div key={c.caseId} className="dashboard-queue-card">
                    <div className="dashboard-queue-info">
                      <div className="dashboard-queue-title">
                        <Camera className="w-3.5 h-3.5 text-navy" />
                        <span>
                          Survey #{c.extractedData?.surveyNumber?.value || 'N/A'}
                          {c.extractedData?.subDivisionNumber?.value ? `/${c.extractedData.subDivisionNumber.value}` : ''} Field Inspection
                        </span>
                      </div>
                      <div className="dashboard-queue-meta">
                        <span>{c.fieldVerification?.photos?.length} Geo-tagged Photos</span>
                        {c.extractedData?.villageName?.value && (
                          <>
                            <span>•</span>
                            <span>Village: {c.extractedData.villageName.value}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="text-navy font-bold">Ref: {c.caseId}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="table-status-pill locked">
                        <CheckCircle2 className="w-3 h-3 text-green-600" />
                        VERIFIED
                      </span>
                      <Link
                        href={`/officer/history/${c.caseId}`}
                        className="dashboard-action-link"
                        title="Inspect Field Inspection"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </Link>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </WorkspacePanel>
      </div>
    </div>
  );
}
