import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { OfficerHierarchyDetailView } from '@/components/officers/OfficerHierarchyDetailView';

export default function RdoFieldOfficerDetailViewPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: 'RDO Workspace', href: '/rdo/dashboard' },
          { label: 'Field Officers', href: '/rdo/field-officers' },
          { label: 'Officer Profile & Work History' },
        ]}
      />
      <WorkspaceHeader
        title="FIELD OFFICER DIRECTORY & WORK HISTORY"
        subtitle="Present Posting, Transfer History & Digitization Tasks Completed"
      />
      <OfficerHierarchyDetailView portalPrefix="/rdo" />
    </div>
  );
}
