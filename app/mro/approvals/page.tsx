import React from 'react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { WorkspaceHeader } from '@/components/workspace/WorkspaceHeader';
import { PortalCasesRegistryView } from '@/components/cases/PortalCasesRegistryView';

export default function MroApprovalsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: 'MRO Workspace', href: '/mro/dashboard' }, { label: 'Pending Approvals' }]} />
      <WorkspaceHeader
        title="MANDAL RECORDS & APPROVALS QUEUE"
        subtitle="Inspect Digitized Land Records, Source Documents & Request Edit Permission"
      />
      <PortalCasesRegistryView
        portalPrefix="/mro"
        panelTitle="MANDAL DIGITIZED & SUBMITTED RECORDS"
        panelGuidance="Open any record to inspect digitized fields and VRO field photos, or request edit permission from RDO / District Collector."
        actionLabel="Inspect / Request Edit"
      />
    </div>
  );
}
