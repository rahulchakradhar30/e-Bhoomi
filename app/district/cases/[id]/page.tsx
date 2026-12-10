import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerCaseInspectionView } from '@/components/cases/OfficerCaseInspectionView';

export default function DistrictCaseDetailPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'District Workspace', href: '/district/dashboard' },
          { label: 'District Records', href: '/district/records' },
          { label: 'Record Inspection' },
        ]}
      />
      <WorkspaceHeader
        title="DIGITIZED RECORD INSPECTION & EDIT APPROVAL"
        subtitle="District Collector — Read-Only Inspection & MRO Edit Request Approval"
      />
      <OfficerCaseInspectionView viewerTitle="District Collector" />
    </div>
  );
}
