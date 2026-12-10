 'use client';

import React, { useState } from 'react';
import { PublicSearchResultRecord } from '@/services/landRecordSearchService';
import { FieldVerificationPhoto } from '@/types/digitizationCase';
import {
  X,
  Printer,
  FileText,
  Camera,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCw,
  QrCode,
  CheckCircle2,
  ExternalLink,
  Lock,
  Download,
  Maximize2,
  Minimize2,
} from 'lucide-react';

interface DigitizedLandRecordModalProps {
  record: PublicSearchResultRecord;
  onClose: () => void;
}

type TabType = 'GAZETTE' | 'DOCUMENT' | 'FIELD_PHOTOS' | 'LEGAL_AUDIT';

export const DigitizedLandRecordModal: React.FC<DigitizedLandRecordModalProps> = ({
  record,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('GAZETTE');
  const [selectedPhoto, setSelectedPhoto] = useState<FieldVerificationPhoto | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Document Viewer Zoom / Rotation
  const [docZoom, setDocZoom] = useState(100);
  const [docRotation, setDocRotation] = useState(0);

  const handleDownloadPdf = () => {
    // 1. Ensure we are viewing the official Gazette Certificate tab
    if (activeTab !== 'GAZETTE') {
      setActiveTab('GAZETTE');
    }

    // 2. Set clean official PDF document filename for browser save dialog
    const prevTitle = typeof document !== 'undefined' ? document.title : '';
    const cleanSurvey = (record.surveyNumber || record.id).replace(/[/\\?%*:|"<>]/g, '_');
    const cleanKhata = (record.khataNumber || 'NA').replace(/[/\\?%*:|"<>]/g, '_');
    
    if (typeof document !== 'undefined') {
      document.title = `AP_Government_Certified_Land_Record_${cleanSurvey}_Khata_${cleanKhata}`;
    }

    // 3. Trigger Print to PDF
    setTimeout(() => {
      window.print();
      if (typeof document !== 'undefined') {
        document.title = prevTitle;
      }
    }, 120);
  };

  const handlePrint = () => {
    handleDownloadPdf();
  };

  const docUpload = record.documentUpload;
  const fieldVerification = record.fieldVerification;
  const boundaries = record.boundaries || {};

  const primaryOwnerName = record.pattadarName || record.owners?.[0]?.name || 'Not available';
  const fatherName = record.fatherOrHusbandName || record.owners?.[0]?.fatherOrHusbandName || 'Not available';
  const khataNo = record.khataNumber && record.khataNumber !== 'Not available' ? record.khataNumber : 'Not available';
  const surveyNo = record.surveyNumber || 'Not available';
  const subDiv = record.subdivisionNumber || record.subDivisionNumber || '-';
  const extentStr = record.extentAcres ? `${record.extentAcres} Acres` : 'Not available';
  const landClass = record.landClassification || record.landType || 'Not available';
  const photos = fieldVerification?.photos && fieldVerification.photos.length > 0 ? fieldVerification.photos : [];
  const auditTrail = record.auditTrail && record.auditTrail.length > 0 ? record.auditTrail : [];
  const isHttpOrRelativeUrl = (url?: string) => !!url && (/^https?:\/\//i.test(url) || url.startsWith('/'));

  return (
    <div
      className={`gov-gazette-overlay ${isFullScreen ? 'fullscreen-mode' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="gov-gazette-window" role="dialog" aria-modal="true">
        {/* OFFICIAL TOP CONTROLS & TRICOLOR BAR */}
        <div className="gov-gazette-top-control-bar no-print">
          <div className="gov-portal-tag-group">
            <span className="gov-portal-tag">MEEBHOOMI • BHOOMI-PORTAL</span>
            <span className="gov-portal-bullet">•</span>
            <span className="gov-portal-subtag">NATIONAL LAND RECORDS MODERNIZATION PROGRAMME (NLRMP)</span>
          </div>

          <div className="gov-control-buttons">
            <button
              type="button"
              className="gov-btn-download-pdf"
              onClick={handleDownloadPdf}
              title="Download Official Certified Certificate as PDF"
            >
              <Download className="w-4 h-4" />
              <span>Download Certificate (PDF)</span>
            </button>
            <button
              type="button"
              className="gov-btn-print"
              onClick={handlePrint}
              title="Print Official Certified Gazette Copy"
            >
              <Printer className="w-4 h-4" />
              <span>Print Copy</span>
            </button>
            <button
              type="button"
              className="gov-btn-icon"
              onClick={() => setIsFullScreen(!isFullScreen)}
              title={isFullScreen ? 'Exit Full Screen' : 'Full Screen View'}
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              className="gov-btn-close"
              onClick={onClose}
              title="Close Certificate View"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* TAB NAVIGATION BAR */}
        <div className="gov-gazette-tab-bar no-print">
          <button
            type="button"
            className={`gov-gazette-tab ${activeTab === 'GAZETTE' ? 'active' : ''}`}
            onClick={() => setActiveTab('GAZETTE')}
          >
            <Layers className="w-4 h-4" />
            <span>1. Certified Land Gazette (Form 1-B / ROR Extract)</span>
          </button>
          <button
            type="button"
            className={`gov-gazette-tab ${activeTab === 'DOCUMENT' ? 'active' : ''}`}
            onClick={() => setActiveTab('DOCUMENT')}
          >
            <FileText className="w-4 h-4" />
            <span>2. Uploaded Source Document & Scanned Deed</span>
          </button>
          <button
            type="button"
            className={`gov-gazette-tab ${activeTab === 'FIELD_PHOTOS' ? 'active' : ''}`}
            onClick={() => setActiveTab('FIELD_PHOTOS')}
          >
            <Camera className="w-4 h-4" />
            <span>3. VRO Field Inspection & Geo-Photos ({photos.length})</span>
          </button>
          <button
            type="button"
            className={`gov-gazette-tab ${activeTab === 'LEGAL_AUDIT' ? 'active' : ''}`}
            onClick={() => setActiveTab('LEGAL_AUDIT')}
          >
            <QrCode className="w-4 h-4" />
            <span>4. Digital Signature & Audit Certificate</span>
          </button>
        </div>

        {/* SCROLLABLE CERTIFICATE SHEET */}
        <div className="gov-gazette-sheet-container">
          {/* TAB 1: AUTHENTIC GOVERNMENT GAZETTE EXTRACT (FORM 1B / ADANGAL) */}
          {activeTab === 'GAZETTE' && (
            <div className="gov-paper-sheet">
              {/* TRICOLOR TOP ACCENT */}
              <div className="gov-sheet-tricolor-line" />

              {/* WATERMARK BACKGROUND EMBLEM */}
              <div className="gov-sheet-watermark">
                GOVERNMENT OF ANDHRA PRADESH • REVENUE DEPARTMENT • OFFICIAL RECORD
              </div>

              {/* OFFICIAL GOVERNMENT CERTIFICATE HEADER */}
              <div className="gov-sheet-header">
                <div className="gov-header-emblem-left">
                  <img
                    src="/assets/department-of-land-resources.svg"
                    alt="Emblem of Government"
                    className="gov-sheet-emblem-img"
                  />
                </div>

                <div className="gov-header-center-titles">
                  <h3 className="gov-title-telugu">ఆంధ్రప్రదేశ్ ప్రభుత్వము — రెవెన్యూ శాఖ</h3>
                  <h1 className="gov-title-english">GOVERNMENT OF ANDHRA PRADESH — REVENUE DEPARTMENT</h1>
                  <h2 className="gov-title-department">CHIEF COMMISSIONER OF LAND ADMINISTRATION (CCLA)</h2>
                  <div className="gov-title-docname">
                    CERTIFIED RECORD OF RIGHTS (ROR) EXTRACT • హక్కుల పత్రము (నమూనా 1-B / అడంగల్)
                  </div>
                  <div className="gov-title-legal-note">
                    (Issued under Section 3 & 5 of the Andhra Pradesh Rights in Land and Pattadar Pass Books Act, 1971)
                  </div>
                </div>

                <div className="gov-header-qr-right">
                  <div className="gov-qr-code-box">
                    <QrCode className="w-14 h-14 text-navy-900" />
                    <span className="gov-qr-label">DIGITAL VERIFIED</span>
                  </div>
                </div>
              </div>

              {/* DISPATCH / SECURITY IDENTIFIERS BAR */}
              <div className="gov-cert-dispatch-bar">
                <div className="gov-dispatch-item">
                  <span className="dispatch-k">ULPIN / Bhu-Aadhaar No:</span>
                  <span className="dispatch-v font-mono">{record.ulpin || 'Not assigned'}</span>
                </div>
                <div className="gov-dispatch-item">
                  <span className="dispatch-k">Certificate Reference:</span>
                  <span className="dispatch-v font-mono">{record.id}</span>
                </div>
                <div className="gov-dispatch-item">
                  <span className="dispatch-k">Digital Version:</span>
                  <span className="dispatch-v font-mono">{record.lastApprovedVersion || 'Not available'}</span>
                </div>
                <div className="gov-dispatch-item">
                  <span className="dispatch-k">Issue Date:</span>
                  <span className="dispatch-v">
                    {record.verifiedAt ? new Date(record.verifiedAt).toLocaleDateString('en-IN') : 'Not available'}
                  </span>
                </div>
              </div>

              {/* SECTION I: JURISDICTION TABLE */}
              <div className="gov-gazette-section">
                <div className="gov-section-heading">
                  <span className="section-num">SECTION I</span>
                  <span className="section-title">ADMINISTRATIVE JURISDICTION (పరిపాలనా అధికార పరిధి)</span>
                </div>

                <table className="gov-gazette-table">
                  <tbody>
                    <tr>
                      <th className="w-1/6">State (రాష్ట్రం)</th>
                      <td className="w-2/6">{record.stateName || 'Not available'}{record.stateId ? ` (Code: ${record.stateId})` : ''}</td>
                      <th className="w-1/6">District (జిల్లా)</th>
                      <td className="w-2/6">{record.districtName || 'Not available'}{record.districtId ? ` (LGD: ${record.districtId})` : ''}</td>
                    </tr>
                    <tr>
                      <th>Revenue Division (డివిజన్)</th>
                      <td>{record.revenueDivisionName || 'Not available'}</td>
                      <th>Mandal / Taluk (మండలం)</th>
                      <td>{record.mandalName || 'Not available'}{record.mandalOrTalukId ? ` (LGD: ${record.mandalOrTalukId})` : ''}</td>
                    </tr>
                    <tr>
                      <th>Village / Locality (గ్రామం)</th>
                      <td>{record.villageName || 'Not available'}{record.villageId ? ` (Code: ${record.villageId})` : ''}</td>
                      <th>Gram Sachivalayam (సచివాలయం)</th>
                      <td>{record.sachivalayamName || record.villageName || 'Not available'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* SECTION II: LAND PARCEL & PATTADAR DETAILS TABLE */}
              <div className="gov-gazette-section">
                <div className="gov-section-heading">
                  <span className="section-num">SECTION II</span>
                  <span className="section-title">LAND PARCEL & PATTADAR PARTICULARS (భూమి మరియు పట్టాదారు వివరాలు)</span>
                </div>

                <table className="gov-gazette-table">
                  <thead>
                    <tr className="gov-table-header-row">
                      <th style={{ width: '14%' }}>Survey / Sub-Div<br /><span className="te-sub">సర్వే / సబ్-డివిజన్</span></th>
                      <th style={{ width: '12%' }}>Khata No.<br /><span className="te-sub">ఖాతా నంబరు</span></th>
                      <th style={{ width: '24%' }}>Pattadar / Owner Name<br /><span className="te-sub">పట్టాదారుని పేరు</span></th>
                      <th style={{ width: '22%' }}>Father / Husband Name<br /><span className="te-sub">తండ్రి / భర్త పేరు</span></th>
                      <th style={{ width: '14%' }}>Extent (Area)<br /><span className="te-sub">విస్తీర్ణం</span></th>
                      <th style={{ width: '14%' }}>Land Classification<br /><span className="te-sub">భూమి వర్గీకరణ</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="font-mono font-bold text-center" style={{ fontSize: '0.95rem', color: '#002B49' }}>
                        {surveyNo} / {subDiv}
                      </td>
                      <td className="font-mono font-bold text-center" style={{ fontSize: '0.95rem', color: '#854d0e' }}>
                        {khataNo}
                      </td>
                      <td className="font-bold" style={{ color: '#0b2545', fontSize: '0.92rem' }}>
                        {primaryOwnerName}
                        {record.kyc?.status === 'VERIFIED' && (
                          <span className="gov-kyc-tag-inline">
                            ✓ Aadhaar Verified
                          </span>
                        )}
                      </td>
                      <td>
                        {fatherName}
                      </td>
                      <td className="font-mono font-bold text-center" style={{ color: '#166534', fontSize: '0.92rem' }}>
                        {extentStr}
                      </td>
                      <td>
                        {landClass}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="gov-subtable-meta-strip">
                  <div className="subtable-meta-item">
                    <span>Verification Status:</span> <strong>{record.verificationStatus || 'Not available'}</strong>
                  </div>
                  <div className="subtable-meta-item">
                    <span>Digitization Status:</span> <strong>{record.digitizationStatus || 'Not available'}</strong>
                  </div>
                  <div className="subtable-meta-item">
                    <span>Record Type:</span> <strong>{record.recordType || 'Not available'}</strong>
                  </div>
                  <div className="subtable-meta-item">
                    <span>KYC Status:</span> <strong>{record.kyc?.status || 'Not available'}</strong>
                  </div>
                </div>
              </div>

              {/* SECTION III: CADASTRAL BOUNDARIES (CHATHUSSIMA) */}
              <div className="gov-gazette-section">
                <div className="gov-section-heading">
                  <span className="section-num">SECTION III</span>
                  <span className="section-title">CADASTRAL BOUNDARIES — CHATHUSSIMA (నలుదిక్కుల సరిహద్దులు)</span>
                </div>

                <table className="gov-boundaries-official-table">
                  <tbody>
                    <tr>
                      <th className="bound-dir-th north">NORTH (ఉత్తరం)</th>
                      <td className="bound-desc-td">{boundaries.north || 'Not available'}</td>
                      <th className="bound-dir-th south">SOUTH (దక్షిణం)</th>
                      <td className="bound-desc-td">{boundaries.south || 'Not available'}</td>
                    </tr>
                    <tr>
                      <th className="bound-dir-th east">EAST (తూర్పు)</th>
                      <td className="bound-desc-td">{boundaries.east || 'Not available'}</td>
                      <th className="bound-dir-th west">WEST (పశ్చిమం)</th>
                      <td className="bound-desc-td">{boundaries.west || 'Not available'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* SECTION IV: DIGITIZATION AUDIT & FIELD VERIFICATION DETAILS */}
              <div className="gov-gazette-section">
                <div className="gov-section-heading">
                  <span className="section-num">SECTION IV</span>
                  <span className="section-title">REVENUE OFFICER VERIFICATION & ATTESTATION (అధికారిక క్షేత్ర స్థాయి ధృవీకరణ)</span>
                </div>

                <div className="gov-vro-attestation-grid">
                  <div className="gov-vro-statement-box">
                    <p className="vro-decl-text">
                      "Certified that the land parcel in Survey No. <strong>{surveyNo}/{subDiv}</strong> (Khata No. <strong>{khataNo}</strong>) situated at <strong>{record.villageName || 'Not available'}</strong> village, <strong>{record.mandalName || 'Not available'}</strong> Mandal has been physically verified on-site. The boundaries, physical possession, crop classification, and original revenue registers have been inspected and found correct. Digitally locked into the Andhra Pradesh State Revenue Registry."
                    </p>
                    <div className="vro-officer-meta">
                      <div>Inspecting Officer: <strong>Village Revenue Officer (VRO)</strong></div>
                      <div>Jurisdiction: <strong>{record.mandalName || 'Not available'} Mandal, {record.districtName || 'Not available'} District</strong></div>
                      <div>Physical Verification Date: <strong>{record.verifiedAt ? new Date(record.verifiedAt).toLocaleString('en-IN') : 'Not available'}</strong></div>
                    </div>
                  </div>

                  {/* OFFICIAL DIGITAL SIGNATURE CERTIFICATE BLOCK */}
                  <div className="gov-dsc-seal-box">
                    <div className="gov-dsc-seal-header">
                      <div className="gov-dsc-tick-circle">✓</div>
                      <div>
                        <div className="dsc-title">DIGITALLY SIGNED</div>
                        <div className="dsc-subtitle">Govt. of Andhra Pradesh DSC</div>
                      </div>
                    </div>

                    <div className="gov-dsc-seal-body font-mono">
                      <div>Signer: VRO {record.mandalName || 'Not available'}</div>
                      <div>Officer ID: {record.verifiedByOfficerId || 'Not available'}</div>
                      <div>Issuer: National Informatics Centre (NIC-CA)</div>
                      <div className="text-[10px] break-all text-slate-500 mt-1">
                        Ref: {record.id}
                      </div>
                    </div>

                    <div className="gov-dsc-seal-footer">
                      VALID SECURE REVENUE CERTIFICATE
                    </div>
                  </div>
                </div>
              </div>

              {/* LEGAL STATUTORY DISCLAIMER FOOTER */}
              <div className="gov-sheet-legal-footer">
                <div className="gov-legal-disclaimer">
                  <strong>STATUTORY NOTICE:</strong> This is a digitally signed electronic Record of Rights (ROR-1B) generated from the centralized e-Bhoomi / MeeBhoomi database. Under Section 65B of the Indian Evidence Act, 1872 and the Information Technology Act, 2000, this digitally signed certified copy is legally valid and admissible in all courts of law, financial institutions, and registration offices without physical ink signature.
                </div>
                <div className="gov-sheet-page-counter">
                  Page 1 of 1 • e-Bhoomi Digital Land Records
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ORIGINAL SCANNED DEED & EMBEDDED DOCUMENT VIEWER */}
          {activeTab === 'DOCUMENT' && (
            <div className="gov-document-tab-view">
              <div className="gov-doc-toolbar">
                <div className="gov-doc-toolbar-info">
                  <FileText className="w-5 h-5 text-amber-400 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      {docUpload?.originalFileName || 'No source document attached'}
                    </h4>
                    <p className="text-xs text-slate-300">
                      Uploaded by Officer {docUpload?.uploadedByOfficerId || record.verifiedByOfficerId || 'Not available'} • Category: {record.recordType || 'Not available'}
                    </p>
                  </div>
                </div>

                <div className="gov-doc-toolbar-controls">
                  <button
                    type="button"
                    className="gov-doc-btn"
                    onClick={() => setDocZoom((z) => Math.max(60, z - 15))}
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="gov-doc-zoom-text font-mono">{docZoom}%</span>
                  <button
                    type="button"
                    className="gov-doc-btn"
                    onClick={() => setDocZoom((z) => Math.min(200, z + 15))}
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    className="gov-doc-btn"
                    onClick={() => setDocRotation((r) => (r + 90) % 360)}
                    title="Rotate 90deg"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* ARCHIVE DOCUMENT CANVAS */}
              <div className="gov-doc-viewport">
                <div
                  className="gov-doc-sheet"
                  style={{
                    width: `${Math.max(360, Math.min(980, (720 * docZoom) / 100))}px`,
                    transform: `rotate(${docRotation}deg)`,
                    transition: 'transform 0.15s ease',
                  }}
                >
                  <div className="gov-doc-header-stamp">
                    OFFICIAL STATE ARCHIVES • VERIFIED RECORD
                  </div>

                  <div className="text-center pb-4 border-b-2 border-slate-800 mb-6">
                    <h3 className="font-bold text-base uppercase text-navy-900 tracking-wider">
                      GOVERNMENT OF ANDHRA PRADESH • REVENUE DEPARTMENT
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      RECORD OF RIGHTS (ROR 1-B / ADANGAL REGISTER ARCHIVE)
                    </p>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">
                      Village: {record.villageName || 'Not available'} • Mandal: {record.mandalName || 'Not available'} • District: {record.districtName || 'Not available'}
                    </p>
                  </div>

                  {isHttpOrRelativeUrl(docUpload?.documentUrl) ? (
                    <div className="my-4">
                      {docUpload!.documentUrl!.toLowerCase().includes('.pdf') ? (
                        <iframe
                          src={`${docUpload!.documentUrl}#toolbar=0&navpanes=0`}
                          className="w-full h-[600px] border rounded bg-white"
                          title="Original Document Scanned Copy"
                        />
                      ) : (
                        <img
                          src={docUpload!.documentUrl}
                          alt="Scanned Document"
                          className="max-w-full h-auto mx-auto border rounded shadow-sm"
                          style={{ maxHeight: '650px', objectFit: 'contain' }}
                        />
                      )}
                    </div>
                  ) : (
                    /* Structured Document Archival Form */
                    <div className="gov-doc-archive-form">
                      <table className="gov-gazette-table">
                        <tbody>
                          <tr>
                            <th className="bg-slate-100 w-1/4">Survey No. / సబ్-డివిజన్:</th>
                            <td className="font-mono font-bold text-navy-900 w-1/4">{surveyNo} / {subDiv}</td>
                            <th className="bg-slate-100 w-1/4">Khata No. / ఖాతా:</th>
                            <td className="font-mono font-bold text-amber-800 w-1/4">{khataNo}</td>
                          </tr>
                          <tr>
                            <th className="bg-slate-100">Pattadar Name (పట్టాదారు):</th>
                            <td className="font-bold text-navy-900">{primaryOwnerName}</td>
                            <th className="bg-slate-100">Father Name (తండ్రి పేరు):</th>
                            <td>{fatherName}</td>
                          </tr>
                          <tr>
                            <th className="bg-slate-100">Extent (విస్తీర్ణం):</th>
                            <td className="font-mono font-bold text-emerald-800">{extentStr}</td>
                            <th className="bg-slate-100">Classification (రకం):</th>
                            <td>{landClass}</td>
                          </tr>
                          <tr>
                            <th className="bg-slate-100">Jurisdiction (గ్రామము):</th>
                            <td colSpan={3}>
                              {record.villageName}, {record.mandalName} Mandal, {record.revenueDivisionName || 'Kurnool Division'}, {record.districtName} District
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="mt-6 p-4 bg-slate-50 border border-slate-300 rounded">
                        <h5 className="font-bold text-xs text-navy-900 uppercase tracking-wider mb-2">
                          Cadastral Four-Side Boundaries (నలుదిక్కుల సరిహద్దులు)
                        </h5>
                        <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                          <div><strong className="text-slate-600">NORTH:</strong> {boundaries.north}</div>
                          <div><strong className="text-slate-600">SOUTH:</strong> {boundaries.south}</div>
                          <div><strong className="text-slate-600">EAST:</strong> {boundaries.east}</div>
                          <div><strong className="text-slate-600">WEST:</strong> {boundaries.west}</div>
                        </div>
                      </div>

                      <div className="mt-8 pt-4 border-t-2 border-slate-300 flex justify-between items-end text-xs">
                        <div>
                          <p className="text-slate-500 font-mono">
                            Archive Ref: {docUpload?.storageReference || docUpload?.documentUrl || 'Not available'}
                          </p>
                          <p className="text-emerald-700 font-bold">✓ Digitally Converted & Verified</p>
                        </div>
                        <div className="border border-dashed border-slate-400 p-2 text-center rounded bg-amber-50">
                          <span className="block font-bold text-navy-900 text-[11px]">VILLAGE REVENUE OFFICER</span>
                          <span className="block text-[10px] text-slate-600">{record.mandalName || 'Not available'} Mandal, {record.districtName || 'Not available'}</span>
                          <span className="block text-[10px] text-emerald-700 font-bold">✓ Official Digital Seal</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: VRO FIELD VERIFICATION & GEO-PHOTOS GALLERY */}
          {activeTab === 'FIELD_PHOTOS' && (
            <div className="gov-field-photos-tab-view">
              {/* Inspection Summary Card */}
              <div className="gov-field-report-header-card">
                <div className="flex items-center gap-3 border-b border-slate-200 pb-3 mb-3">
                  <div className="p-2.5 bg-emerald-800 text-white rounded">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-navy-900 uppercase tracking-wide">
                      Village Revenue Officer (VRO) On-Site Physical Inspection Report
                    </h3>
                    <p className="text-xs text-slate-600">
                      Mandatory cadastral field inspection with 4 geo-tagged directional photographs.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-slate-500 block uppercase text-[10px] font-bold">Verification Status</span>
                    <strong className="text-emerald-800 font-bold flex items-center gap-1.5 mt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      {fieldVerification?.status || record.verificationStatus || 'Not available'}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-slate-500 block uppercase text-[10px] font-bold">Field Officer UID</span>
                    <strong className="font-mono text-navy-900 mt-0.5 block">
                      {fieldVerification?.verifiedByOfficerId || record.verifiedByOfficerId || 'Not available'}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-slate-500 block uppercase text-[10px] font-bold">Inspection Date & Time</span>
                    <strong className="text-slate-800 mt-0.5 block">
                      {fieldVerification?.verifiedAt ? new Date(fieldVerification.verifiedAt).toLocaleString('en-IN') : 'Not available'}
                    </strong>
                  </div>
                </div>

                <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded text-xs text-slate-800">
                  <strong className="block text-amber-900 font-bold mb-0.5">VRO Inspection Remarks:</strong>
                  <span>{fieldVerification?.notes || 'No inspection remarks recorded.'}</span>
                </div>
              </div>

              {/* Geo Photos Grid */}
              <div className="gov-inspection-gallery">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-xs text-navy-900 uppercase tracking-wider">
                    Geo-Tagged Inspection Photographs ({photos.length} Photos on Record)
                  </h4>
                  <span className="text-xs text-slate-500">Click any photo to inspect full high-resolution image</span>
                </div>

                <div className="gov-gallery-cards-grid">
                  {photos.length === 0 ? (
                    <div className="col-span-full p-6 text-center text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded">
                      No field inspection photographs recorded in Firestore for this parcel.
                    </div>
                  ) : photos.map((photo, idx) => (
                    <div
                      key={photo.photoId || idx}
                      className="gov-inspection-card"
                      onClick={() => setSelectedPhoto(photo)}
                    >
                      <div className="gov-inspection-card-thumb">
                        {isHttpOrRelativeUrl(photo.imageUrl) ? (
                          <img
                            src={photo.imageUrl}
                            alt={photo.caption || photo.fileName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="gov-photo-mock-canvas">
                            <Camera className="w-8 h-8 text-slate-400 mb-2" />
                            <span className="font-bold text-xs text-navy-900 text-center px-2">{photo.caption || photo.fileName}</span>
                            {photo.storageReference && (
                              <span className="text-[10px] text-slate-500 font-mono mt-1 break-all px-2">{photo.storageReference}</span>
                            )}
                          </div>
                        )}
                        <div className="gov-inspection-card-overlay">
                          <ZoomIn className="w-6 h-6 text-white" />
                        </div>
                      </div>

                      <div className="gov-inspection-card-meta">
                        <span className="gov-photo-badge">Inspection Photo #{idx + 1}</span>
                        <h5 className="gov-photo-title">{photo.caption || photo.fileName}</h5>
                        <div className="gov-photo-sub">
                          <span>Captured by: {photo.uploadedBy || 'Not available'}</span>
                          <span>{photo.uploadedAt ? new Date(photo.uploadedAt).toLocaleDateString('en-IN') : 'Not available'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: DIGITAL SIGNATURE & AUDIT CERTIFICATE */}
          {activeTab === 'LEGAL_AUDIT' && (
            <div className="gov-audit-tab-view">
              <div className="gov-cert-seal-box-large">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-navy-900 text-amber-400 rounded-full">
                    <QrCode className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-900 uppercase">
                      ELECTRONICALLY CERTIFIED LAND RECORD DIGITIZATION CERTIFICATE
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Cryptographically signed under the Information Technology Act, 2000 and the AP Land Revenue Records Act.
                    </p>
                  </div>
                </div>

                <div className="mt-4 p-3 bg-white border border-amber-300 rounded font-mono text-xs">
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Record &amp; Version Identifier</span>
                  <code className="text-navy-900 font-bold break-all block mt-1">
                    {record.lastApprovedVersion || record.id}
                  </code>
                </div>
              </div>

              {/* Complete Audit Timeline */}
              <div className="gov-gazette-section mt-4">
                <div className="gov-section-heading">
                  <span className="section-num">AUDIT LOG</span>
                  <span className="section-title">CHRONOLOGICAL DIGITIZATION & VERIFICATION LIFECYCLE</span>
                </div>

                <div className="gov-timeline-list">
                  {auditTrail.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded">
                      No audit trail entries recorded in Firestore for this record.
                    </div>
                  ) : auditTrail.map((ev, i) => (
                    <div key={ev.eventId || i} className="gov-timeline-row">
                      <div className="gov-timeline-step-num">{i + 1}</div>
                      <div className="gov-timeline-data">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-xs text-navy-900">{ev.action.replace(/_/g, ' ')}</h4>
                          <span className="text-[11px] font-mono text-slate-500">
                            {ev.timestamp ? new Date(ev.timestamp).toLocaleString('en-IN') : 'Completed'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Executed by: <strong className="text-navy-900">{ev.performedBy}</strong> ({ev.role})
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM ACTION BAR */}
        <div className="gov-gazette-bottom-bar no-print">
          <div className="gov-bottom-left-info">
            <Lock className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <span className="text-xs text-slate-600 font-mono">
              Digitally Verified Record • Reference ID: <strong className="text-navy-900">{record.id}</strong>
            </span>
          </div>

          <div className="gov-bottom-right-actions">
            <button
              type="button"
              className="gov-btn-download-pdf"
              onClick={handleDownloadPdf}
            >
              <Download className="w-4 h-4" />
              <span>Download as PDF</span>
            </button>
            <button
              type="button"
              className="gov-btn-print"
              onClick={handlePrint}
            >
              <Printer className="w-4 h-4" />
              <span>Print Certificate</span>
            </button>
            <button
              type="button"
              className="gov-btn-done"
              onClick={onClose}
            >
              <span>Done Viewing</span>
            </button>
          </div>
        </div>

        {/* LIGHTBOX PHOTO PREVIEW */}
        {selectedPhoto && (
          <div className="gov-lightbox-overlay" onClick={() => setSelectedPhoto(null)}>
            <div className="gov-lightbox-box" onClick={(e) => e.stopPropagation()}>
              <div className="gov-lightbox-head">
                <div>
                  <h4 className="text-sm font-bold text-white">{selectedPhoto.caption || selectedPhoto.fileName}</h4>
                  <span className="text-xs text-slate-300">Geo-Tagged Cadastral Field Verification Photograph</span>
                </div>
                <button
                  type="button"
                  className="p-1 rounded bg-slate-800 text-white hover:bg-slate-700"
                  onClick={() => setSelectedPhoto(null)}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="gov-lightbox-content">
                {isHttpOrRelativeUrl(selectedPhoto.imageUrl) ? (
                  <img
                    src={selectedPhoto.imageUrl}
                    alt={selectedPhoto.caption || selectedPhoto.fileName}
                    className="max-h-[75vh] max-w-full object-contain mx-auto rounded"
                  />
                ) : (
                  <div className="p-12 text-center text-slate-200">
                    <Camera className="w-16 h-16 mx-auto mb-3 text-slate-400" />
                    <h5 className="font-bold text-base text-white">{selectedPhoto.caption || selectedPhoto.fileName}</h5>
                    <p className="text-xs text-slate-400 mt-1">
                      {selectedPhoto.storageReference ? `Storage Ref: ${selectedPhoto.storageReference}` : 'No preview URL available'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
