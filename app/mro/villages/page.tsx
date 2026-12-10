'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { WorkspacePanel } from '@/components/workspace/WorkspacePanel';
import { EmptyState } from '@/components/workspace/EmptyState';
import { useCurrentUser } from '@/context/AuthContext';
import { APP_CONFIG } from '@/config/appConfig';
import { getSubdistricts, getSachivalayams } from '@/services/administrativeDataService';
import { getAllOfficers } from '@/lib/services/officerService';
import { getCasesForJurisdiction } from '@/lib/services/digitizationService';
import { OfficerProfile } from '@/types/officer';
import { DigitizationCaseDocument } from '@/types/digitizationCase';
import { MapPin, Users, CheckCircle2, AlertCircle, Eye } from 'lucide-react';

export default function MroVillagesPage() {
  const { officerProfile } = useCurrentUser();
  const [officers, setOfficers] = useState<OfficerProfile[]>([]);
  const [cases, setCases] = useState<DigitizationCaseDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const stateCode = officerProfile?.stateId || APP_CONFIG.activeStateCode;
  const districtCode = officerProfile?.districtId || APP_CONFIG.activeDistrictCode;
  const subdistricts = useMemo(() => getSubdistricts(stateCode, districtCode), [stateCode, districtCode]);

  const activeMandalCode =
    officerProfile?.mandalId ||
    officerProfile?.mandalOrTalukId ||
    subdistricts[0]?.subdistrict_code ||
    '';

  const activeMandalObj = subdistricts.find((m) => m.subdistrict_code === activeMandalCode);
  const villages = useMemo(
    () => (activeMandalCode ? getSachivalayams(activeMandalCode) : []),
    [activeMandalCode]
  );

  useEffect(() => {
    Promise.all([
      getAllOfficers().catch(() => []),
      getCasesForJurisdiction().catch(() => []),
    ])
      .then(([offList, caseList]) => {
        setOfficers(offList);
        setCases(caseList);
      })
      .finally(() => setLoading(false));
  }, []);

  const vrosInMandal = officers.filter((o) =>
    ['FIELD_VRO', 'FIELD_OFFICER', 'FIELD_VA'].includes(o.roleId) &&
    (!activeMandalCode || !(o.mandalId || o.mandalOrTalukId) || (o.mandalId || o.mandalOrTalukId) === activeMandalCode)
  );

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'MRO Workspace', href: '/mro/dashboard' }, { label: 'Villages' }]} />
      <WorkspaceHeader
        title="MANDAL VILLAGE BOUNDARIES & VRO ASSIGNMENT"
        subtitle={`${activeMandalObj?.name || 'Mandal'} — All LGD Villages & Assigned Field Officers`}
      />

      <div className="jurisdiction-bar">
        <MapPin className="w-4 h-4 text-navy flex-shrink-0" />
        <span className="font-bold text-navy">MANDAL:</span>
        <span className="font-semibold">{activeMandalObj?.name || activeMandalCode}</span>
        <span className="jurisdiction-sep">|</span>
        <span className="font-semibold">{villages.length} Total Villages / Sachivalayams</span>
        <span className="jurisdiction-sep">|</span>
        <span className="font-semibold">{vrosInMandal.length} Assigned VROs</span>
      </div>

      <WorkspacePanel
        title="MANDAL VILLAGES & ASSIGNED VRO DIRECTORY"
        guidance="All villages under your mandal are listed below, including villages where no VRO is currently assigned."
      >
        {loading ? (
          <div className="p-4 text-center text-xs text-slate-500 font-mono">Loading mandal villages...</div>
        ) : villages.length === 0 ? (
          <EmptyState title="No Villages Found" description="No LGD villages matched this mandal code." />
        ) : (
          <div className="table-responsive-wrapper" style={{ padding: 0, border: 'none', boxShadow: 'none' }}>
            <table className="gov-data-table">
              <thead>
                <tr>
                  <th>Village / Sachivalayam</th>
                  <th>LGD Code</th>
                  <th>Assigned VRO</th>
                  <th>Work Done</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {villages.map((v) => {
                  const assignedVro = vrosInMandal.find(
                    (o) =>
                      o.sachivalayamId === v.sachivalayam_code ||
                      (Array.isArray(o.assignedJurisdictionIds) &&
                        o.assignedJurisdictionIds.includes(v.sachivalayam_code))
                  );
                  const villageCases = cases.filter(
                    (c) =>
                      c.sachivalayamCode === v.sachivalayam_code ||
                      c.extractedData?.villageName?.value?.toLowerCase() === v.name.toLowerCase()
                  );
                  const digitizedCount = villageCases.filter((c) =>
                    ['DIGITIZED', 'FINAL_SUBMITTED', 'APPROVED'].includes(c.workflowStatus)
                  ).length;

                  return (
                    <tr key={v.sachivalayam_code}>
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{v.name}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{v.area_type}</div>
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{v.sachivalayam_code}</td>
                      <td>
                        {assignedVro ? (
                          <div>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>{assignedVro.name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                              {assignedVro.loginId || assignedVro.officerId} • {assignedVro.officialMobile}
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '0.82rem' }}>
                            No VRO Assigned
                          </span>
                        )}
                      </td>
                      <td style={{ fontSize: '0.82rem' }}>
                        <span style={{ fontWeight: 700 }}>{villageCases.length}</span> Submitted •{' '}
                        <span style={{ color: '#15803d', fontWeight: 700 }}>{digitizedCount}</span> Digitized
                      </td>
                      <td>
                        {assignedVro ? (
                          <span className="case-badge" style={{ backgroundColor: '#dcfce7', color: '#166534' }}>
                            <CheckCircle2 className="w-3 h-3 inline mr-1" />
                            ASSIGNED
                          </span>
                        ) : (
                          <span className="case-badge" style={{ backgroundColor: '#fef3c7', color: '#92400e' }}>
                            <AlertCircle className="w-3 h-3 inline mr-1" />
                            UNASSIGNED
                          </span>
                        )}
                      </td>
                      <td>
                        {assignedVro ? (
                          <Link
                            href={`/mro/field-officers/${assignedVro.officerId}`}
                            className="dashboard-action-link"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>VRO Details</span>
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">Awaiting Posting</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </WorkspacePanel>
    </div>
  );
}
