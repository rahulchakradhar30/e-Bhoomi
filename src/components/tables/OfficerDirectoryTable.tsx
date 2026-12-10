'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { EmptyState } from '../workspace/EmptyState';
import { Users, Search, Download, ArrowUpDown, Loader2, X } from 'lucide-react';
import { getAllOfficers } from '@/lib/services/officerService';
import { getCasesForJurisdiction } from '@/lib/services/digitizationService';
import { useCurrentUser } from '@/context/AuthContext';
import {
  getHierarchyRank,
  isOfficerInSubordinateScope,
  resolvePostingLabels,
} from '@/lib/utils/hierarchyHelpers';
import { OfficerProfile } from '@/types/officer';
import * as XLSX from 'xlsx';

function getOfficerDetailHref(pathname: string, officerId: string): string {
  if (pathname.startsWith('/mro/field-officers')) return `/mro/field-officers/${officerId}`;
  if (pathname.startsWith('/rdo/field-officers')) return `/rdo/field-officers/${officerId}`;
  if (pathname.startsWith('/rdo/mros')) return `/rdo/mros/${officerId}`;
  if (pathname.startsWith('/district/field-officers')) return `/district/field-officers/${officerId}`;
  if (pathname.startsWith('/district/mros')) return `/district/mros/${officerId}`;
  if (pathname.startsWith('/state/field-officers')) return `/state/field-officers/${officerId}`;
  if (pathname.startsWith('/state/mros')) return `/state/mros/${officerId}`;
  if (pathname.startsWith('/state/rdo')) return `/state/districts/${officerId}`;
  return `/admin/officers/${officerId}`;
}

function getDefaultCategory(pathname: string): string {
  if (pathname.includes('/field-officers')) return 'FIELD_VRO';
  if (pathname.includes('/mros')) return 'TAHSILDAR_MRO';
  if (pathname.startsWith('/state/rdo')) return 'RDO_OFFICER';
  return 'ALL';
}

const CATEGORY_ROLE_GROUPS: Record<string, string[]> = {
  FIELD_VRO: ['FIELD_VRO', 'FIELD_OFFICER', 'FIELD_VA'],
  TAHSILDAR_MRO: ['TAHSILDAR_MRO', 'TAHSILDAR', 'MRO'],
  RDO_OFFICER: ['RDO_OFFICER', 'RDO', 'AC_OFFICER'],
  DISTRICT_COLLECTOR: ['DISTRICT_COLLECTOR', 'DISTRICT_ADMIN', 'DISTRICT_DEPUTY_COMMISSIONER'],
  STATE_ADMIN: ['STATE_ADMIN'],
  SYSTEM_ADMIN: ['SYSTEM_ADMIN'],
};

export const OfficerDirectoryTable: React.FC = () => {
  const pathname = usePathname() || '';
  const { role: viewerRole, officerProfile: viewerProfile } = useCurrentUser();
  const [officers, setOfficers] = useState<OfficerProfile[]>([]);
  const [workStats, setWorkStats] = useState<Record<string, { total: number; digitized: number }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(() => getDefaultCategory(pathname));
  const [sortField, setSortField] = useState<'hierarchy' | 'name' | 'districtId' | 'createdAt'>('hierarchy');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Excel Export Modal State
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportCols, setExportCols] = useState({
    name: true,
    loginId: true,
    designation: true,
    roleId: true,
    districtId: true,
    officialEmail: true,
    officialMobile: true,
    accountStatus: true
  });

  useEffect(() => {
    Promise.all([
      getAllOfficers(),
      getCasesForJurisdiction().catch(() => []),
    ])
      .then(([data, cases]) => {
        setOfficers(data);
        const stats: Record<string, { total: number; digitized: number }> = {};
        cases.forEach((c) => {
          const id = c.assignedOfficer || c.createdBy;
          if (!id) return;
          if (!stats[id]) stats[id] = { total: 0, digitized: 0 };
          if (c.workflowStatus !== 'DRAFT') stats[id].total += 1;
          if (['DIGITIZED', 'FINAL_SUBMITTED'].includes(c.workflowStatus)) {
            stats[id].digitized += 1;
          }
        });
        setWorkStats(stats);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const filteredOfficers = useMemo(() => {
    return officers.filter(o => {
      if (!isOfficerInSubordinateScope(viewerRole, viewerProfile, o)) {
        return false;
      }
      const loginId = o.loginId || '';
      const posting = resolvePostingLabels(o);
      const matchSearch = (o.name?.toLowerCase() || '').includes(search.toLowerCase()) ||
                          loginId.toLowerCase().includes(search.toLowerCase()) ||
                          (o.districtId?.toLowerCase() || '').includes(search.toLowerCase()) ||
                          posting.districtName.toLowerCase().includes(search.toLowerCase()) ||
                          posting.mandalName.toLowerCase().includes(search.toLowerCase()) ||
                          posting.villageName.toLowerCase().includes(search.toLowerCase());
      const allowedGroup = CATEGORY_ROLE_GROUPS[category];
      const matchCategory = category === 'ALL' || (allowedGroup ? allowedGroup.includes(o.roleId) : o.roleId === category);
      return matchSearch && matchCategory;
    }).sort((a, b) => {
      if (sortField === 'hierarchy') {
        const rankDiff = getHierarchyRank(a.roleId) - getHierarchyRank(b.roleId);
        if (rankDiff !== 0) return sortOrder === 'asc' ? rankDiff : -rankDiff;
        return (a.name || '').localeCompare(b.name || '');
      }
      const valA = String((a as any)[sortField] || '');
      const valB = String((b as any)[sortField] || '');
      if (sortOrder === 'desc') {
        return valB.localeCompare(valA);
      }
      return valA.localeCompare(valB);
    });
  }, [officers, viewerRole, viewerProfile, search, category, sortField, sortOrder]);

  const toggleSort = (field: 'name' | 'districtId' | 'createdAt') => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const handleExport = () => {
    const data = filteredOfficers.map(o => {
      const row: any = {};
      const loginId = (o as any).loginId || o.officerId;
      if (exportCols.name) row['Full Name'] = o.name;
      if (exportCols.loginId) row['Login ID'] = loginId;
      if (exportCols.designation) row['Designation'] = o.designation;
      if (exportCols.roleId) row['Role Category'] = o.roleId;
      if (exportCols.districtId) row['Working District (LGD)'] = o.districtId;
      if (exportCols.officialEmail) row['Official Email'] = o.officialEmail;
      if (exportCols.officialMobile) row['Mobile Number'] = o.officialMobile;
      if (exportCols.accountStatus) row['Status'] = o.accountStatus;
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Officers');
    XLSX.writeFile(workbook, 'Officer_Directory.xlsx');
    setShowExportModal(false);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
        <Loader2 className="w-8 h-8 animate-spin text-navy" />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ color: 'red', padding: '20px' }}>
        Error loading officers: {error}
      </div>
    );
  }

  return (
    <div className="table-responsive-wrapper" style={{ minHeight: '400px' }}>
      
      {/* Filters Bar */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        <div style={{ display: 'flex', gap: '12px', flex: '1 1 280px', flexWrap: 'wrap', minWidth: 0 }}>
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '160px' }}>
            <Search className="w-4 h-4 text-gray-400" style={{ position: 'absolute', left: 12, top: 10 }} />
            <input 
              type="text" 
              placeholder="Search by Name, ID, or District..." 
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '36px', height: '38px', margin: 0, width: '100%' }}
            />
          </div>
          <select 
            className="form-select" 
            value={category} 
            onChange={e => setCategory(e.target.value)}
            style={{ flex: '1 1 180px', minWidth: '150px', height: '38px', margin: 0 }}
          >
            <option value="ALL">All Categories</option>
            <option value="FIELD_VRO">Village Revenue Officers</option>
            <option value="TAHSILDAR_MRO">Mandal Revenue Officers</option>
            <option value="RDO_OFFICER">Revenue Div. Officers</option>
            <option value="DISTRICT_COLLECTOR">District Collectors</option>
          </select>
        </div>
        <button className="gov-nav-btn login-btn" style={{ height: '38px', padding: '0 16px', flexShrink: 0 }} onClick={() => setShowExportModal(true)}>
          <Download className="w-4 h-4" />
          <span>Export Excel</span>
        </button>
      </div>

      {filteredOfficers.length === 0 ? (
        <EmptyState
          title="No Officers Found"
          description="Try adjusting your search or filters, or provision a new officer."
          icon={Users}
        />
      ) : (
        <table className="gov-data-table">
          <thead>
            <tr>
              <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>
                Officer Name <ArrowUpDown className="w-3 h-3 inline ml-1" />
              </th>
              <th>Designation & Role</th>
              <th onClick={() => toggleSort('districtId')} style={{ cursor: 'pointer' }}>
                Present Posting <ArrowUpDown className="w-3 h-3 inline ml-1" />
              </th>
              <th>Work Done</th>
              <th>Posting Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredOfficers.map(officer => {
              const loginId = officer.loginId || officer.officerId;
              const posting = resolvePostingLabels(officer);
              const stats = workStats[officer.officerId] || { total: 0, digitized: 0 };
              const postingBadge = officer.isDeputation
                ? { label: 'ON DEPUTATION', bg: '#fef3c7', color: '#92400e' }
                : officer.postingStatus === 'TRANSFERRED'
                ? { label: 'TRANSFERRED', bg: '#e0f2fe', color: '#075985' }
                : { label: officer.accountStatus, bg: officer.accountStatus === 'ACTIVE' ? '#dcfce7' : '#fee2e2', color: officer.accountStatus === 'ACTIVE' ? '#166534' : '#991b1b' };

              return (
                <tr key={officer.officerId}>
                  <td>
                    <div style={{ fontWeight: 600, color: '#1e293b' }}>{officer.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{loginId}</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{officer.officialEmail}</div>
                  </td>
                  <td>
                    <div>{officer.designation}</div>
                    <span className="case-badge" style={{ backgroundColor: '#e2e8f0', color: '#334155', marginTop: 4 }}>
                      {officer.roleId.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{posting.districtName}</div>
                    {posting.mandalName && (
                      <div style={{ fontSize: '0.8rem', color: '#475569' }}>Mandal: {posting.mandalName}</div>
                    )}
                    {posting.villageName && (
                      <div style={{ fontSize: '0.78rem', color: '#0369a1' }}>Village: {posting.villageName}</div>
                    )}
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{stats.total} Cases</div>
                    <div style={{ color: '#15803d', fontWeight: 600 }}>{stats.digitized} Digitized</div>
                  </td>
                  <td>
                    <span className="case-badge" style={{ backgroundColor: postingBadge.bg, color: postingBadge.color }}>
                      {postingBadge.label}
                    </span>
                  </td>
                  <td>
                    <Link href={getOfficerDetailHref(pathname, officer.officerId)} className="gov-nav-btn login-btn" style={{ padding: '4px 12px', fontSize: '0.8rem', minHeight: 'auto' }}>
                      View Details
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Export Modal */}
      {showExportModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
          <div style={{ backgroundColor: 'white', padding: '24px', borderRadius: '8px', width: '400px', maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: '#1e293b', fontWeight: 600 }}>Excel Export Options</h3>
              <button onClick={() => setShowExportModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}><X className="w-5 h-5 text-gray-500" /></button>
            </div>
            <div style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {Object.keys(exportCols).map((col) => (
                <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
                  <input 
                    type="checkbox" 
                    checked={(exportCols as any)[col]} 
                    onChange={(e) => setExportCols({ ...exportCols, [col]: e.target.checked })} 
                  />
                  {col.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button onClick={() => setShowExportModal(false)} style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleExport} className="gov-nav-btn login-btn" style={{ padding: '8px 16px', minHeight: 'auto' }}>Download</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
