import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { PortalCasesRegistryView } from '@/components/cases/PortalCasesRegistryView';

export default function RdoCasesPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'RDO Workspace', href: '/rdo/dashboard' }, { label: 'Division Cases' }]} />
      <WorkspaceHeader
        title="REVENUE DIVISION CASES & EDIT APPROVALS"
        subtitle="Inspect Digitized Records & Approve or Reject MRO Edit Permission Requests"
      />
      <PortalCasesRegistryView
        portalPrefix="/rdo"
        panelTitle="DIVISIONAL DIGITIZATION REGISTRY"
        panelGuidance="Open any case to view digitized records in read-only mode or review pending MRO edit requests."
        actionLabel="Inspect / Approve"
      />
    </div>
  );
}
