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
  ShieldCheck,
  FileText,
  CheckCircle2,
  Clock,
  MapPin,
  Users,
  Eye,
  CheckSquare,
} from 'lucide-react';
import { APP_CONFIG } from '@/config/appConfig';
import { getCasesForJurisdiction } from '@/lib/services/digitizationService';
import { DigitizationCaseDocument } from '@/types/digitizationCase';

export default function MroDashboardPage() {
  const [cases, setCases] = useState<DigitizationCaseDocument[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCases = async () => {
      try {
        const fetched = await getCasesForJurisdiction(undefined, '5102');
        setCases(fetched);
      } catch (err) {
        console.error('Failed to load MRO dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchCases();
  }, []);

  const pendingApprovals = cases.filter(
    (c) => c.workflowStatus === 'PENDING_HIGHER_REVIEW' || c.workflowStatus === 'PENDING_VRO_REVIEW'
  );
  const approvedRecords = cases.filter(
    (c) => c.workflowStatus === 'DIGITIZED' || c.workflowStatus === 'FINAL_SUBMITTED'
  );
  const correctionsSent = cases.filter((c) => c.workflowStatus === 'CORRECTION_REQUIRED');
  const fieldVerifications = cases.filter((c) => c.fieldVerification?.photos?.length);

  // Dynamically extract genuine subordinate VROs from active cases
  const vroMap = new Map<string, { id: string; totalCases: number; villages: Set<string>; digitized: number }>();
  cases.forEach((c) => {
    const officerId = c.createdBy || c.assignedOfficer || 'VRO-Officer';
    const village = c.extractedData?.villageName?.value;
    const isDigi = c.workflowStatus === 'DIGITIZED' || c.workflowStatus === 'FINAL_SUBMITTED';

    if (!vroMap.has(officerId)) {
      vroMap.set(officerId, { id: officerId, totalCases: 0, villages: new Set(), digitized: 0 });
    }
    const rec = vroMap.get(officerId)!;
    rec.totalCases += 1;
    if (isDigi) rec.digitized += 1;
    if (village) rec.villages.add(village);
  });
  const genuineVros = Array.from(vroMap.values());

  const sampleCase = cases.find((c) => c.extractedData?.mandalName?.value);
  const mandalName = sampleCase?.extractedData?.mandalName?.value || 'Kurnool Rural Mandal (LGD: 5102)';
  const districtName = sampleCase?.extractedData?.districtName?.value || APP_CONFIG.activeDistrict;

  const totalMandalCases = cases.length;
  const mroCompletionPct = totalMandalCases > 0 ? Math.round((approvedRecords.length / totalMandalCases) * 100) : 0;
  const mroPctOf = (n: number) => (totalMandalCases > 0 ? `${((n / totalMandalCases) * 100).toFixed(1)}% of mandal` : '0.0% of mandal');

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'MRO Workspace', href: '/mro/dashboard' }, { label: 'Dashboard' }]} />

      <WorkspaceHeader
        title="MANDAL REVENUE ADMINISTRATION DASHBOARD"
        subtitle="Jurisdictional Monitoring, Field Officer Management & Record Endorsement Console"
        action={
          <Link href="/mro/approvals" className="new-digitization-btn">
            <CheckSquare className="w-4 h-4" />
            <span>Review Pending Approvals ({pendingApprovals.length})</span>
          </Link>
        }
      />

      <div className="jurisdiction-bar">
        <MapPin className="w-4 h-4 text-navy flex-shrink-0" />
        <span className="font-bold text-navy">MANDAL JURISDICTION:</span>
        <span className="font-semibold">{mandalName}</span>
        <span className="jurisdiction-sep">|</span>
        <span className="font-semibold">{districtName} District</span>
        <span className="jurisdiction-sep">|</span>
        <span className="font-semibold">{APP_CONFIG.activeState}</span>
      </div>

      <MiniStatStrip
        items={[
          { label: 'Active VROs', value: genuineVros.length, icon: <Users className="w-5 h-5" />, tint: 'blue' },
          { label: 'Approval Rate', value: `${mroCompletionPct}%`, icon: <CheckCircle2 className="w-5 h-5" />, tint: 'emerald' },
          { label: 'Pending Approvals', value: pendingApprovals.length, icon: <Clock className="w-5 h-5" />, tint: 'amber' },
          { label: 'Field Verified', value: fieldVerifications.length, icon: <ShieldCheck className="w-5 h-5" />, tint: 'teal' },
          { label: 'Corrections Sent', value: correctionsSent.length, icon: <FileText className="w-5 h-5" />, tint: 'rose' },
        ]}
      />

      <GradientKpiGrid
        sectionTitle="MANDAL REVENUE OUTCOME KPIS"
        items={[
          { title: 'TOTAL SUBMISSIONS', value: totalMandalCases, subtitle: 'Mandal jurisdiction', icon: <FileText className="w-4 h-4" />, theme: 'teal' },
          { title: 'ACTIVE VROs', value: genuineVros.length, subtitle: 'Reporting officers', icon: <Users className="w-4 h-4" />, theme: 'sky' },
          { title: 'PENDING APPROVALS', value: pendingApprovals.length, percentLabel: mroPctOf(pendingApprovals.length), icon: <Clock className="w-4 h-4" />, theme: 'amber' },
          { title: 'APPROVED & LOCKED', value: approvedRecords.length, percentLabel: mroPctOf(approvedRecords.length), icon: <CheckCircle2 className="w-4 h-4" />, theme: 'emerald' },
          { title: 'CORRECTIONS SENT', value: correctionsSent.length, percentLabel: mroPctOf(correctionsSent.length), icon: <FileText className="w-4 h-4" />, theme: 'coral' },
          { title: 'FIELD VERIFIED', value: fieldVerifications.length, percentLabel: mroPctOf(fieldVerifications.length), icon: <ShieldCheck className="w-4 h-4" />, theme: 'indigo' },
        ]}
      />

      <KpiDistributionSection
        subtitle="Mandal approval status and field verification distribution."
        charts={[
          {
            title: 'APPROVAL MIX',
            slices: [
              { label: 'Approved', value: approvedRecords.length, color: '#16a34a' },
              { label: 'Pending', value: pendingApprovals.length, color: '#f59e0b' },
              { label: 'Corrections', value: correctionsSent.length, color: '#ef4444' },
            ],
          },
          {
            title: 'APPROVED VS PENDING',
            slices: [
              { label: 'Approved', value: approvedRecords.length, color: '#16a34a' },
              { label: 'Awaiting Action', value: pendingApprovals.length + correctionsSent.length, color: '#6366f1' },
            ],
          },
          {
            title: 'VERIFICATION STATUS',
            slices: [
              { label: 'Field Verified', value: fieldVerifications.length, color: '#0d9488' },
              { label: 'Without Field Photo', value: Math.max(0, totalMandalCases - fieldVerifications.length), color: '#38bdf8' },
            ],
          },
        ]}
      />

      <div className="operational-split-grid">
        <WorkspacePanel
          title="PENDING MUTATION & DIGITIZATION APPROVALS"
          guidance="Genuine records submitted by Village Revenue Officers awaiting statutory endorsement."
        >
          {loading ? (
            <div className="p-4 text-center text-xs text-slate-500 font-mono">Loading approval queue...</div>
          ) : pendingApprovals.length === 0 ? (
            <EmptyState
              title="No Pending Approvals"
              description="Submissions from subordinate Village Revenue Officers awaiting your endorsement will appear here."
            />
          ) : (
            <div className="dashboard-queue-list">
              {pendingApprovals.slice(0, 5).map((c) => (
                <div key={c.caseId} className="dashboard-queue-card">
                  <div className="dashboard-queue-info">
                    <div className="dashboard-queue-title">
                      <span>{c.extractedData?.ownerName?.value || 'Pattadar Record'}</span>
                      <span className="dashboard-queue-meta-pill">{c.documentType}</span>
                    </div>
                    <div className="dashboard-queue-meta">
                      <span className="text-navy font-bold">Ref: {c.caseId}</span>
                      <span>•</span>
                      <span>
                        Sy: {c.extractedData?.surveyNumber?.value || 'N/A'}
                        {c.extractedData?.subDivisionNumber?.value ? `/${c.extractedData.subDivisionNumber.value}` : ''}
                      </span>
                      {c.extractedData?.villageName?.value && (
                        <>
                          <span>•</span>
                          <span>{c.extractedData.villageName.value}</span>
                        </>
                      )}
                      <span>•</span>
                      <span>Officer: {c.createdBy}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="table-status-pill review">REQUIRES REVIEW</span>
                    <Link href={`/mro/cases/${c.caseId}`} className="dashboard-action-link">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Review</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </WorkspacePanel>

        <WorkspacePanel
          title="SUBORDINATE FIELD OFFICER DIRECTORY"
          guidance="Field officers who have submitted digitization records in this jurisdiction."
        >
          {loading ? (
            <div className="p-4 text-center text-xs text-slate-500 font-mono">Loading officer directory...</div>
          ) : genuineVros.length === 0 ? (
            <EmptyState
              title="No Active Field Submissions"
              description="Officers submitting digitized records will be listed here dynamically."
            />
          ) : (
            <div className="dashboard-queue-list">
              {genuineVros.map((vro) => (
                <div key={vro.id} className="dashboard-queue-card">
                  <div className="dashboard-queue-info">
                    <div className="dashboard-queue-title">
                      <span>Officer ID: {vro.id}</span>
                      <span className="dashboard-queue-meta-pill">{vro.totalCases} Submitted</span>
                    </div>
                    <div className="dashboard-queue-meta">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      <span>
                        Jurisdiction:{' '}
                        {vro.villages.size > 0 ? Array.from(vro.villages).join(', ') : 'Assigned Jurisdiction'}
                      </span>
                      <span>•</span>
                      <span className="text-green-700 font-bold">{vro.digitized} Digitized</span>
                    </div>
                  </div>

                  <span className="table-status-pill locked">
                    <CheckCircle2 className="w-3 h-3 text-green-600" />
                    ACTIVE
                  </span>
                </div>
              ))}
            </div>
          )}
        </WorkspacePanel>
      </div>
    </div>
  );
}
