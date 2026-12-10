export type NotificationScope = 'GLOBAL' | 'STATE' | 'DISTRICT' | 'DIVISION' | 'MANDAL';
export type NotificationStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'REJECTED' | 'ARCHIVED';

export interface NotificationDocument {
  notificationId: string;
  title: string;
  body: string;
  description?: string;
  scope: NotificationScope;
  createdBy: string;
  createdByName?: string;
  createdByRole?: string;
  requiredApproverRole?: 'DISTRICT_COLLECTOR' | 'SYSTEM_ADMIN' | 'NONE';
  approvedBy?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalReason?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  publishedAt: string | null;
  status: NotificationStatus;
  targetJurisdiction?: string;
  createdAt: string;
}
