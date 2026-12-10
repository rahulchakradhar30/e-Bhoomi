import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerCaseInspectionView } from '@/components/cases/OfficerCaseInspectionView';

export default function StateCaseDetailPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'State Workspace', href: '/state/dashboard' },
          { label: 'Reports', href: '/state/reports' },
          { label: 'Record Inspection' },
        ]}
      />
      <WorkspaceHeader
        title="STATE RECORD INSPECTION (READ-ONLY)"
        subtitle="State Authority — View Digitized Fields, Source Deed & VRO Field Photos"
      />
      <OfficerCaseInspectionView viewerTitle="State Land Records Commissioner" />
    </div>
  );
}
