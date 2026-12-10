import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerCaseInspectionView } from '@/components/cases/OfficerCaseInspectionView';

export default function MroCaseDetailPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'MRO Workspace', href: '/mro/dashboard' },
          { label: 'Pending Approvals', href: '/mro/approvals' },
          { label: 'Record Inspection' },
        ]}
      />
      <WorkspaceHeader
        title="DIGITIZED RECORD INSPECTION & EDIT GOVERNANCE"
        subtitle="Mandal Revenue Officer — View Digitized Fields, Source Deed & VRO Field Photos"
      />
      <OfficerCaseInspectionView viewerTitle="Mandal Revenue Officer (MRO)" />
    </div>
  );
}
