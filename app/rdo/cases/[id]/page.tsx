import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerCaseInspectionView } from '@/components/cases/OfficerCaseInspectionView';

export default function RdoCaseDetailPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'RDO Workspace', href: '/rdo/dashboard' },
          { label: 'Division Cases', href: '/rdo/cases' },
          { label: 'Record Inspection' },
        ]}
      />
      <WorkspaceHeader
        title="DIGITIZED RECORD INSPECTION & EDIT APPROVAL"
        subtitle="Revenue Divisional Officer — Read-Only Inspection & MRO Edit Request Approval"
      />
      <OfficerCaseInspectionView viewerTitle="Revenue Divisional Officer (RDO)" />
    </div>
  );
}
