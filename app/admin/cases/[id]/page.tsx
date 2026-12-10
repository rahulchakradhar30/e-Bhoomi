import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerCaseInspectionView } from '@/components/cases/OfficerCaseInspectionView';

export default function AdminCaseDetailPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'System Admin Console', href: '/admin/dashboard' },
          { label: 'Officer Directory', href: '/admin/officers' },
          { label: 'Record Inspection' },
        ]}
      />
      <WorkspaceHeader
        title="ADMIN RECORD INSPECTION & AUDIT"
        subtitle="System Administrator — Read-Only Inspection & Edit Governance"
      />
      <OfficerCaseInspectionView viewerTitle="System Administrator" />
    </div>
  );
}
