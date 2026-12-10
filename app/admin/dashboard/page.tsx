'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import {
  MiniStatStrip,
  GradientKpiGrid,
  KpiDistributionSection,
} from '@/components/dashboard/NativeDashboardKit';
import { ShieldCheck, UserPlus, Database, Lock, Users, Layers, CheckCircle2, Server, Key } from 'lucide-react';
import { APP_CONFIG } from '@/config/appConfig';
import { getAllOfficers } from '@/lib/services/officerService';
import { OfficerProfile } from '@/types/officer';

export default function AdminDashboardPage() {
  const [officers, setOfficers] = useState<OfficerProfile[]>([]);

  useEffect(() => {
    getAllOfficers()
      .then((list) => setOfficers(list))
      .catch(() => setOfficers([]));
  }, []);

  const totalOfficers = officers.length;
  const activeOfficers = officers.filter((o) => o.accountStatus === 'ACTIVE').length;
  const suspendedOfficers = Math.max(0, totalOfficers - activeOfficers);
  const vroCount = officers.filter((o) => ['FIELD_VRO', 'FIELD_OFFICER', 'FIELD_VA'].includes(o.roleId)).length;
  const mroCount = officers.filter((o) => ['TAHSILDAR_MRO', 'TAHSILDAR', 'MRO'].includes(o.roleId)).length;
  const rdoCount = officers.filter((o) => ['RDO_OFFICER', 'RDO', 'AC_OFFICER'].includes(o.roleId)).length;
  const districtCount = officers.filter((o) => ['DISTRICT_COLLECTOR', 'DISTRICT_ADMIN', 'DISTRICT_DEPUTY_COMMISSIONER'].includes(o.roleId)).length;
  const activePct = totalOfficers > 0 ? Math.round((activeOfficers / totalOfficers) * 100) : 100;
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'System Admin Console', href: '/admin/dashboard' }, { label: 'Dashboard' }]} />

      <WorkspaceHeader
        title="SYSTEM ADMINISTRATION CONTROL CONSOLE"
        subtitle="Master Data Infrastructure, Officer Provisioning & System Security Management"
        action={
          <Link href="/admin/officers/create" className="new-digitization-btn">
            <UserPlus className="w-4 h-4" />
            <span>Provision Officer Account</span>
          </Link>
        }
      />

      <div className="jurisdiction-bar">
        <Server className="w-4 h-4 text-navy flex-shrink-0" />
        <span className="font-bold text-navy">SYSTEM ENVIRONMENT:</span>
        <span className="font-semibold">Next.js 15 App Router</span>
        <span className="jurisdiction-sep">|</span>
        <span className="font-semibold">Firebase Firestore Engine</span>
        <span className="jurisdiction-sep">|</span>
        <span className="font-semibold">Groq Llama-3.3-70b Multimodal AI</span>
        <span className="jurisdiction-sep">|</span>
        <span className="font-semibold">Production Status: ACTIVE</span>
      </div>

      <MiniStatStrip
        items={[
          { label: 'Total Officers', value: totalOfficers, icon: <Users className="w-5 h-5" />, tint: 'blue' },
          { label: 'Active Accounts', value: `${activePct}%`, icon: <CheckCircle2 className="w-5 h-5" />, tint: 'emerald' },
          { label: 'Officer Roles', value: 6, icon: <ShieldCheck className="w-5 h-5" />, tint: 'purple' },
          { label: 'Jurisdictions', value: 21, icon: <Layers className="w-5 h-5" />, tint: 'amber' },
          { label: 'Security Mode', value: 'AES-256', icon: <Lock className="w-5 h-5" />, tint: 'teal' },
        ]}
      />

      <GradientKpiGrid
        sectionTitle="SYSTEM ADMINISTRATION KPIS"
        items={[
          { title: 'TOTAL OFFICERS', value: totalOfficers, subtitle: 'Provisioned directory', icon: <Users className="w-4 h-4" />, theme: 'teal' },
          { title: 'ACTIVE ACCOUNTS', value: activeOfficers, subtitle: `${activePct}% active`, icon: <CheckCircle2 className="w-4 h-4" />, theme: 'emerald' },
          { title: 'FIELD OFFICERS', value: vroCount, subtitle: 'Village level', icon: <Users className="w-4 h-4" />, theme: 'sky' },
          { title: 'MRO / TAHSILDARS', value: mroCount, subtitle: 'Mandal level', icon: <Users className="w-4 h-4" />, theme: 'indigo' },
          { title: 'RDO & COLLECTORS', value: rdoCount + districtCount, subtitle: 'Division & District', icon: <Layers className="w-4 h-4" />, theme: 'violet' },
          { title: 'INACTIVE / SUSPENDED', value: suspendedOfficers, subtitle: 'Restricted accounts', icon: <Lock className="w-4 h-4" />, theme: 'coral' },
        ]}
      />

      <KpiDistributionSection
        subtitle="Officer role distribution, account status, and infrastructure health."
        charts={[
          {
            title: 'OFFICER ROLE MIX',
            slices: [
              { label: 'Field Officers', value: vroCount, color: '#0d9488' },
              { label: 'MROs', value: mroCount, color: '#3b82f6' },
              { label: 'RDOs', value: rdoCount, color: '#6366f1' },
              { label: 'District', value: districtCount, color: '#ec4899' },
            ],
          },
          {
            title: 'ACCOUNT STATUS',
            slices: [
              { label: 'Active', value: activeOfficers, color: '#16a34a' },
              { label: 'Inactive', value: suspendedOfficers, color: '#ef4444' },
            ],
          },
          {
            title: 'MASTER LGD COVERAGE',
            slices: [
              { label: 'Active State', value: 1, color: '#0d9488' },
              { label: 'Jurisdictions', value: 21, color: '#38bdf8' },
            ],
          },
        ]}
      />

      <div className="operational-split-grid">
        <WorkspacePanel
          title="MASTER DATA SEED STATUS"
          guidance="Local Government Directory (LGD) State, District, Division, Mandal, and Village datasets."
        >
          <div className="dashboard-queue-list">
            <div className="dashboard-queue-card">
              <div className="dashboard-queue-info">
                <div className="dashboard-queue-title">
                  <span>{APP_CONFIG.activeState} Master LGD Data ({APP_CONFIG.activeStateShortCode}-{APP_CONFIG.activeStateCode})</span>
                  <span className="dashboard-queue-meta-pill">LGD: 28</span>
                </div>
                <div className="dashboard-queue-meta">
                  <span className="text-green-700 font-bold">LOADED & ACTIVE</span>
                  <span>•</span>
                  <span>{APP_CONFIG.activeDistrict} District (LGD {APP_CONFIG.activeDistrictCode})</span>
                </div>
              </div>

              <span className="table-status-pill locked">
                <CheckCircle2 className="w-3 h-3 text-green-600" />
                SEEDED
              </span>
            </div>
          </div>
        </WorkspacePanel>

        <WorkspacePanel
          title="SYSTEM SECURITY AUDIT STREAM"
          guidance="Real-time administrative actions and authentication security events."
        >
          <div className="dashboard-queue-list">
            {[
              { event: 'RBAC Access Verification Passed', detail: 'Role-based authorization checks active for all officer tiers.', time: 'System Health: 100%' },
              { event: 'Cloud Firestore Connection Initialized', detail: 'Secure collections: digitizationCases, users, auditLogs.', time: 'Encrypted at rest' },
            ].map((e, idx) => (
              <div key={idx} className="dashboard-queue-card">
                <div className="dashboard-queue-info">
                  <div className="dashboard-queue-title">
                    <Key className="w-3.5 h-3.5 text-navy" />
                    <span>{e.event}</span>
                  </div>
                  <div className="dashboard-queue-meta">
                    <span>{e.detail}</span>
                  </div>
                </div>

                <span className="table-status-pill locked">
                  <CheckCircle2 className="w-3 h-3 text-green-600" />
                  SECURE
                </span>
              </div>
            ))}
          </div>
        </WorkspacePanel>
      </div>
    </div>
  );
}
