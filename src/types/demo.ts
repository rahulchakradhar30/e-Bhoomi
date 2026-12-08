export type DemoAccountStatus = 'ACTIVE' | 'INACTIVE';

export interface DemoFeaturePermissions {
  dashboard: boolean;
  newDigitization: boolean;
  fileUpload: boolean;
  aiProcessing: boolean;
  reviewQueue: boolean;
  historyArchive: boolean;
  exportExcel: boolean;
  fieldVerification: boolean;
}

export const DEFAULT_DEMO_FEATURES: DemoFeaturePermissions = {
  dashboard: true,
  newDigitization: true,
  fileUpload: true,
  aiProcessing: true,
  reviewQueue: true,
  historyArchive: true,
  exportExcel: true,
  fieldVerification: true,
};

export const DEMO_FEATURE_LABELS: Record<keyof DemoFeaturePermissions, { label: string; description: string }> = {
  dashboard: {
    label: 'VRO Dashboard',
    description: 'Access the Village Revenue Officer operational summary dashboard.',
  },
  newDigitization: {
    label: 'New Digitization Workflow',
    description: 'Initiate the 8-step land record digitization workflow.',
  },
  fileUpload: {
    label: 'Temporary File Upload',
    description: 'Upload personal test PDF/image files into isolated temporary storage.',
  },
  aiProcessing: {
    label: 'AI / OCR Processing Pipeline',
    description: 'Run OpenCV preprocessing, Llama OCR, Groq extraction, and validation.',
  },
  reviewQueue: {
    label: 'AI Review & Extraction Queue',
    description: 'Review extracted fields and AI confidence results.',
  },
  historyArchive: {
    label: 'Session History & Submitted Records',
    description: 'View temporary records processed within the current demo session.',
  },
  exportExcel: {
    label: 'Export Results (Excel)',
    description: 'Export temporary session processing results to Excel.',
  },
  fieldVerification: {
    label: 'Field Verification Step',
    description: 'Access the field verification step in the digitization workflow.',
  },
};

export interface DemoAccountRecord {
  id: string;
  username: string;
  usernameLower: string;
  displayName?: string;
  status: DemoAccountStatus;
  allowedFeatures: DemoFeaturePermissions;
  createdBy: string;
  createdByEmail?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
  activeSessionCount?: number;
}

export interface DemoSessionLocation {
  city: string;
  region: string;
  country: string;
  source: 'IP_GEOLOCATION';
  approximate: true;
  note?: string;
}

export type DemoSessionStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED' | 'LOGGED_OUT';

export interface DemoSessionRecord {
  sessionId: string;
  demoAccountId: string;
  username: string;
  status: DemoSessionStatus;
  createdAt: string;
  expiresAt: string;
  lastActivityAt: string;
  ipAddress: string;
  userAgent: string;
  deviceInfo: string;
  location: DemoSessionLocation;
  revokedBy?: string | null;
  revokedAt?: string | null;
  revokeReason?: string | null;
}

export interface DemoUserContextState {
  id: string;
  username: string;
  displayName?: string;
  sessionId: string;
  expiresAt: string;
  allowedFeatures: DemoFeaturePermissions;
}

export type DemoAuditCategory =
  | 'ACCOUNT_MANAGEMENT'
  | 'AUTH_SESSION'
  | 'DEMO_WORKFLOW'
  | 'ADMIN_ACTIVITY';

export interface DemoAuditLogRecord {
  id: string;
  category: DemoAuditCategory;
  action: string;
  description: string;
  actorType: 'ADMIN' | 'DEMO_USER' | 'SYSTEM';
  actorId: string;
  actorName: string;
  targetDemoAccountId?: string | null;
  targetUsername?: string | null;
  sessionId?: string | null;
  ipAddress?: string | null;
  result: 'SUCCESS' | 'FAILURE';
  metadata?: Record<string, string | number | boolean | null>;
  timestamp: string;
  expiresAt?: string;
}
