import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin-init';
import { PUBLIC_CAPTCHA_COOKIE, verifySearchToken } from '@/lib/security/publicCaptcha';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const districtId = searchParams.get('districtId');
    const divisionId = searchParams.get('divisionId') || searchParams.get('revenueDivisionId');
    const mandalId = searchParams.get('mandalId') || searchParams.get('mandalOrTalukId');
    const villageId = searchParams.get('villageId') || searchParams.get('localityCode');
    const sachivalayamId = searchParams.get('sachivalayamId') || searchParams.get('sachivalayamCode');
    const locId = sachivalayamId || villageId;
    const surveyNumber = searchParams.get('surveyNumber');
    const khataNumber = searchParams.get('khataNumber');
    const lookupType = searchParams.get('type');
    const isLookup = lookupType === 'surveys' || lookupType === 'lookup' || searchParams.get('surveys') === 'true';

    const checkLocationMatch = (data: any) => {
      const matchMandal =
        !mandalId ||
        data.mandalOrTalukId === mandalId ||
        data.mandalCode === mandalId ||
        data.mandalId === mandalId ||
        (data.mandalName && typeof mandalId === 'string' && data.mandalName.toLowerCase().includes(mandalId.toLowerCase())) ||
        (data.extractedData?.mandalName?.value && typeof mandalId === 'string' && data.extractedData.mandalName.value.toLowerCase().includes(mandalId.toLowerCase()));

      if (!matchMandal) return false;

      if (!villageId && !sachivalayamId && !locId) return true;

      const matchVillage =
        (villageId && (
          data.villageId === villageId ||
          data.villageCode === villageId ||
          data.sachivalayamId === villageId ||
          data.sachivalayamCode === villageId ||
          (data.villageName && data.villageName.toLowerCase() === villageId.toLowerCase()) ||
          (data.extractedData?.villageName?.value && data.extractedData.villageName.value.toLowerCase() === villageId.toLowerCase())
        )) ||
        (sachivalayamId && (
          data.sachivalayamId === sachivalayamId ||
          data.sachivalayamCode === sachivalayamId ||
          data.villageId === sachivalayamId ||
          data.villageCode === sachivalayamId ||
          (data.sachivalayamName && data.sachivalayamName.toLowerCase() === sachivalayamId.toLowerCase()) ||
          (data.extractedData?.sachivalayamName?.value && data.extractedData.sachivalayamName.value.toLowerCase() === sachivalayamId.toLowerCase())
        )) ||
        (locId && (
          data.villageId === locId ||
          data.villageCode === locId ||
          data.sachivalayamId === locId ||
          data.sachivalayamCode === locId ||
          (data.villageName && data.villageName.toLowerCase() === locId.toLowerCase()) ||
          (data.sachivalayamName && data.sachivalayamName.toLowerCase() === locId.toLowerCase())
        ));

      return !!matchVillage;
    };

    // 1. Survey & Khata Numbers Lookup for Location
    if (isLookup) {
      try {
        const surveySet = new Set<string>();
        const khataSet = new Set<string>();

        // Query landRecords
        const snap = await adminDb.collection('landRecords').get();
        snap.docs.forEach((doc) => {
          const data = doc.data();
          if (checkLocationMatch(data)) {
            const vStatus = data.verificationStatus;
            if (!vStatus || ['VERIFIED', 'FIELD_VERIFIED', 'MRO_APPROVED'].includes(vStatus)) {
              if (data.surveyNumber) surveySet.add(data.surveyNumber);
              if (data.khataNumber && data.khataNumber !== 'Not available') khataSet.add(data.khataNumber);
            }
          }
        });

        // Also query digitizationCases
        const caseSnap = await adminDb.collection('digitizationCases').get();
        caseSnap.docs.forEach((doc) => {
          const data = doc.data();
          if (checkLocationMatch(data)) {
            const wStatus = data.workflowStatus;
            const ext = data.extractedData;
            const surv = ext?.surveyNumber?.value;
            const khata = ext?.khataNumber?.value;

            if (['DIGITIZED', 'APPROVED', 'VERIFIED', 'FINAL_SUBMITTED', 'PENDING_HIGHER_REVIEW', 'COMPLETED'].includes(wStatus)) {
              if (surv) surveySet.add(surv);
              if (khata && khata !== 'Not available') khataSet.add(khata);
            }
          }
        });

        const surveyNumbers = Array.from(surveySet).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true })
        );
        const khataNumbers = Array.from(khataSet).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true })
        );

        return NextResponse.json({
          success: true,
          surveyNumbers,
          khataNumbers,
          count: surveyNumbers.length,
        });
      } catch (err) {
        console.error('Error fetching survey/khata numbers from Firestore Admin:', err);
        return NextResponse.json({
          success: true,
          surveyNumbers: [],
          khataNumbers: [],
          count: 0,
        });
      }
    }

    // 2. Full Land Record Search for Specific Location & Survey / Khata
    const captchaToken =
      request.cookies.get(PUBLIC_CAPTCHA_COOKIE)?.value ||
      request.headers.get('x-captcha-token');
    if (!verifySearchToken(captchaToken)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Security captcha verification required before searching land records.',
        },
        { status: 403 }
      );
    }

    const [querySnap, caseSnap] = await Promise.all([
      adminDb.collection('landRecords').get(),
      adminDb.collection('digitizationCases').get(),
    ]);

    // Build map of digitization cases for enriching land records with upload docs, field inspection photos, etc.
    const casesBySurvey = new Map<string, any>();
    const casesById = new Map<string, any>();

    caseSnap.docs.forEach((doc) => {
      const data = doc.data();
      const surv = data.extractedData?.surveyNumber?.value;
      if (surv) casesBySurvey.set(surv, data);
      casesById.set(doc.id, data);
      if (data.caseId) casesById.set(data.caseId, data);
    });

    let matchingDocs = querySnap.docs.filter((doc) => {
      const data = doc.data();
      if (!checkLocationMatch(data)) return false;

      const vStatus = data.verificationStatus;
      const matchSurvey = !surveyNumber || data.surveyNumber === surveyNumber;
      const matchKhata = !khataNumber || data.khataNumber === khataNumber;
      return (!vStatus || ['VERIFIED', 'FIELD_VERIFIED', 'MRO_APPROVED'].includes(vStatus)) && matchSurvey && matchKhata;
    });

    let publicRecords: any[] = [];

    if (matchingDocs.length > 0) {
      publicRecords = matchingDocs.map((doc) => {
        const data = doc.data();
        const relatedCase =
          casesById.get(data.caseId) ||
          casesById.get(doc.id.replace('REC-AP-KUR-', '')) ||
          casesBySurvey.get(data.surveyNumber);

        const primaryOwner = data.owners?.[0];
        const pattadarName = primaryOwner?.name || relatedCase?.extractedData?.ownerName?.value || '';
        const fatherName = primaryOwner?.fatherOrHusbandName || relatedCase?.extractedData?.fatherOrHusbandName?.value || '';
        const rawExtent = data.extent ?? (relatedCase?.extractedData?.extentAcres?.value ? parseFloat(relatedCase.extractedData.extentAcres.value) : undefined);

        return {
          id: doc.id,
          recordId: doc.id,
          caseId: data.caseId || relatedCase?.caseId || doc.id,
          stateId: data.stateId || relatedCase?.stateCode || '',
          districtId: data.districtId || relatedCase?.districtCode || '',
          revenueDivisionId: data.revenueDivisionId || relatedCase?.divisionCode || '',
          mandalOrTalukId: data.mandalOrTalukId || relatedCase?.mandalCode || '',
          villageId: data.villageId || relatedCase?.villageCode || '',
          sachivalayamId: data.sachivalayamId || data.sachivalayamCode || relatedCase?.sachivalayamCode || '',
          stateName: data.stateName || '',
          districtName: data.districtName || relatedCase?.extractedData?.districtName?.value || '',
          revenueDivisionName: data.revenueDivisionName || relatedCase?.extractedData?.revenueDivision?.value || '',
          mandalName: data.mandalName || relatedCase?.extractedData?.mandalName?.value || '',
          villageName: data.villageName || relatedCase?.extractedData?.villageName?.value || '',
          sachivalayamName: data.sachivalayamName || relatedCase?.sachivalayamName || data.villageName || '',
          surveyNumber: data.surveyNumber || relatedCase?.extractedData?.surveyNumber?.value || '',
          subdivisionNumber: data.subDivisionNumber || data.subdivisionNumber || relatedCase?.extractedData?.subDivisionNumber?.value || '',
          subDivisionNumber: data.subDivisionNumber || data.subdivisionNumber || relatedCase?.extractedData?.subDivisionNumber?.value || '',
          khataNumber: data.khataNumber || relatedCase?.extractedData?.khataNumber?.value || '',
          extent: rawExtent ?? 0,
          extentAcres: rawExtent !== undefined && !Number.isNaN(rawExtent) ? rawExtent.toString() : (relatedCase?.extractedData?.extentAcres?.value || ''),
          landClassification: data.landClassification || data.landType || relatedCase?.extractedData?.landClassification?.value || '',
          landType: data.landType || data.landClassification || relatedCase?.extractedData?.landClassification?.value || '',
          recordType: data.recordType || relatedCase?.documentType || '',
          status: data.status || '',
          digitizationStatus: data.digitizationStatus || '',
          verificationStatus: data.verificationStatus || '',
          lastApprovedVersion: data.currentVersionId || relatedCase?.currentVersionId || undefined,
          sourceRecordReference: data.sourceRecordReference || relatedCase?.sourceDocumentId || undefined,
          ulpin: data.ulpin || relatedCase?.ulpin || undefined,
          createdAt: data.createdAt || relatedCase?.createdAt || undefined,
          finalizedAt: data.updatedAt || relatedCase?.finalizedAt || undefined,
          verifiedAt: data.verifiedAt || relatedCase?.fieldVerification?.verifiedAt || undefined,
          verifiedByOfficerId: data.verifiedBy || relatedCase?.fieldVerification?.verifiedByOfficerId || relatedCase?.assignedOfficer || undefined,

          // Enriched Pattadar & Ownership Data
          pattadarName,
          fatherOrHusbandName: fatherName,
          owners: data.owners && data.owners.length > 0 ? data.owners : undefined,

          // Four-Side Boundaries
          boundaries: data.boundaries || (relatedCase?.extractedData?.boundaries ? {
            north: relatedCase.extractedData.boundaries.north?.value,
            south: relatedCase.extractedData.boundaries.south?.value,
            east: relatedCase.extractedData.boundaries.east?.value,
            west: relatedCase.extractedData.boundaries.west?.value,
          } : undefined),

          // Uploaded Source Document Record
          documentUpload: relatedCase?.documentUpload || (data.documentReferences?.[0] ? {
            originalFileName: `${data.recordType || 'Document'}_Survey_${data.surveyNumber || doc.id}`,
            fileType: 'application/octet-stream',
            fileSizeBytes: 0,
            pageCount: 1,
            storageReference: data.documentReferences[0],
            uploadedAt: data.createdAt || '',
            uploadedByOfficerId: data.verifiedBy || '',
            documentUrl: data.documentReferences[0],
          } : undefined),

          // VRO Field Verification & Photos
          fieldVerification: relatedCase?.fieldVerification || data.fieldVerification || undefined,

          // Audit Timeline
          auditTrail: relatedCase?.auditTrail || data.auditTrail || undefined,

          kyc: relatedCase?.kyc || data.kyc || undefined,

          extractedData: relatedCase?.extractedData,
          initialConsent: relatedCase?.initialConsent,
          finalConsent: relatedCase?.finalConsent,
        };
      });
    } else {
      // If landRecords collection had no match, check finalized digitizationCases
      publicRecords = caseSnap.docs
        .filter((doc) => {
          const data = doc.data();
          if (!checkLocationMatch(data)) return false;

          const wStatus = data.workflowStatus;
          const ext = data.extractedData;
          const surv = ext?.surveyNumber?.value;
          const khata = ext?.khataNumber?.value;
          const matchesSurvey = !surveyNumber || surv === surveyNumber;
          const matchesKhata = !khataNumber || khata === khataNumber;
          return ['DIGITIZED', 'APPROVED', 'VERIFIED', 'FINAL_SUBMITTED', 'PENDING_HIGHER_REVIEW', 'COMPLETED'].includes(wStatus) && matchesSurvey && matchesKhata;
        })
        .map((doc) => {
          const data = doc.data();
          const ext = data.extractedData;
          const pattadarName = ext?.ownerName?.value || '';
          const fatherName = ext?.fatherOrHusbandName?.value || '';
          const rawExtent = ext?.extentAcres?.value ? parseFloat(ext.extentAcres.value) : undefined;

          return {
            id: doc.id,
            recordId: doc.id,
            caseId: data.caseId || doc.id,
            stateId: data.stateCode || '',
            districtId: data.districtCode || '',
            revenueDivisionId: data.divisionCode || '',
            mandalOrTalukId: data.mandalCode || '',
            villageId: data.villageCode || '',
            sachivalayamId: data.sachivalayamCode || '',
            stateName: ext?.stateName?.value || '',
            districtName: ext?.districtName?.value || '',
            revenueDivisionName: ext?.revenueDivision?.value || '',
            mandalName: ext?.mandalName?.value || '',
            villageName: ext?.villageName?.value || '',
            sachivalayamName: data.sachivalayamName || ext?.sachivalayamName?.value || ext?.villageName?.value || '',
            surveyNumber: ext?.surveyNumber?.value || '',
            subdivisionNumber: ext?.subDivisionNumber?.value || '',
            subDivisionNumber: ext?.subDivisionNumber?.value || '',
            khataNumber: ext?.khataNumber?.value || '',
            extent: rawExtent && !Number.isNaN(rawExtent) ? rawExtent : 0,
            extentAcres: ext?.extentAcres?.value || '',
            landClassification: ext?.landClassification?.value || '',
            landType: ext?.landClassification?.value || '',
            recordType: data.documentType || '',
            status: data.status || '',
            digitizationStatus: data.workflowStatus || '',
            verificationStatus: data.fieldVerification?.status || data.workflowStatus || '',
            lastApprovedVersion: data.currentVersionId || undefined,
            sourceRecordReference: data.sourceDocumentId || undefined,
            ulpin: data.ulpin || undefined,
            createdAt: data.createdAt || undefined,
            finalizedAt: data.finalizedAt || data.updatedAt || undefined,
            verifiedAt: data.fieldVerification?.verifiedAt || undefined,
            verifiedByOfficerId: data.fieldVerification?.verifiedByOfficerId || data.assignedOfficer || data.createdBy || undefined,

            pattadarName,
            fatherOrHusbandName: fatherName,
            owners: data.owners && data.owners.length > 0 ? data.owners : undefined,

            boundaries: ext?.boundaries ? {
              north: ext.boundaries.north?.value,
              south: ext.boundaries.south?.value,
              east: ext.boundaries.east?.value,
              west: ext.boundaries.west?.value,
            } : undefined,

            documentUpload: data.documentUpload || undefined,

            fieldVerification: data.fieldVerification || undefined,

            auditTrail: data.auditTrail || undefined,

            kyc: data.kyc || undefined,

            extractedData: ext,
            initialConsent: data.initialConsent,
            finalConsent: data.finalConsent,
          };
        });
    }

    return NextResponse.json({
      success: true,
      records: publicRecords,
      count: publicRecords.length,
      message:
        publicRecords.length === 0
          ? 'No digitized records found for the selected location.'
          : undefined,
    });
  } catch (error) {
    console.error('Error during public record query:', error);
    return NextResponse.json(
      { success: false, code: 'public/search-failed', message: 'Failed to retrieve public record.' },
      { status: 500 }
    );
  }
}
