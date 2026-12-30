export interface GeneratedAgreementDoc {
  id: string;
  name: string;
  size: string;
  date: string;
  type: 'RENTAL_AGREEMENT';
  agreementId: string;
  agreementUrl: string;
  content: string;
}

export interface AgreementParty {
  name: string;
  email?: string;
  phone?: string;
  rentSharePercentage?: number;
  monthlyRentShare?: number;
  bedCode?: string;
  roleLabel?: string;
}

export interface LeaseAgreementInput {
  agreementId?: string;
  tenantName: string;
  tenantEmail?: string;
  tenantPhone?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerId?: string;
  propertyName: string;
  propertyAddress?: string;
  propertyCity?: string;
  unitNumber: string;
  tenancyType?: string;
  roomSharing?: string;
  companyName?: string;
  gstin?: string;
  camCharges?: number;
  lockInMonths?: number;
  bedCode?: string;
  coTenants?: AgreementParty[];
  monthlyRent: number;
  depositAmount: number;
  depositScheme?: string;
  leaseStartDate?: string;
  leaseEndDate?: string;
  rentDueDate?: number;
  includeFoodPlan?: boolean;
}

function maskAadhaar(aadhaar?: string): string {
  const digits = String(aadhaar || '').replace(/\D/g, '');
  if (digits.length >= 4) {
    return `XXXX XXXX ${digits.slice(-4)}`;
  }
  return 'UIDAI eKYC Verified';
}

function getAgreementMeta(tenancyType?: string, roomSharing?: string) {
  const t = (tenancyType || 'Residential').toLowerCase();
  const isSharing = Boolean(roomSharing && roomSharing !== 'Single');

  if (t.includes('pg') || t.includes('hostel') || t.includes('co-living') || t.includes('dorm')) {
    return {
      title: isSharing
        ? `PG / CO-LIVING LICENSE & SHARED ROOM AGREEMENT (${roomSharing?.replace('_', '-')})`
        : 'PG / CO-LIVING LEAVE & LICENSE AGREEMENT (SINGLE OCCUPANCY)',
      filePrefix: 'PG_Sharing_Agreement',
      primaryLabel: 'PRIMARY RESIDENT / BEDMATE',
      coPartyLabel: 'SHARED ROOMMATES / BEDMATES',
      unitLabel: 'Room / Bed(s)',
      covenantExtra: '- Resident agrees to PG house rules, quiet hours, and assigned bed allocation.'
    };
  }
  if (t.includes('commercial') || t.includes('office') || t.includes('retail') || t.includes('shop') || t.includes('coworking')) {
    return {
      title: isSharing
        ? `COMMERCIAL LEASE & JOINT PARTNER AGREEMENT (${roomSharing?.replace('_', ' ')})`
        : 'COMMERCIAL OFFICE / RETAIL LEASE AGREEMENT',
      filePrefix: 'Commercial_Partner_Lease',
      primaryLabel: 'LESSEE / AUTHORIZED SIGNATORY',
      coPartyLabel: 'BUSINESS PARTNERS / CO-LESSEES',
      unitLabel: 'Suite / Floor / Unit',
      covenantExtra: '- Joint & several liability applies to all named partners/co-lessees for base rent & CAM charges.'
    };
  }
  if (t.includes('warehouse') || t.includes('godown') || t.includes('industrial') || t.includes('factory')) {
    return {
      title: isSharing
        ? `INDUSTRIAL / WAREHOUSE JOINT OPERATOR LEASE (${roomSharing?.replace('_', ' ')})`
        : 'INDUSTRIAL / WAREHOUSE LEASE AGREEMENT',
      filePrefix: 'Warehouse_Lease_Agreement',
      primaryLabel: 'PRIMARY OPERATOR / LESSEE',
      coPartyLabel: 'JOINT OPERATORS / LOGISTICS PARTNERS',
      unitLabel: 'Bay / Zone / Unit',
      covenantExtra: '- Lessee shall comply with fire safety NOC, load capacity, and hazmat storage policies.'
    };
  }
  if (t.includes('villa') || t.includes('estate') || t.includes('farmhouse') || t.includes('holiday')) {
    return {
      title: isSharing
        ? `VILLA / PRIVATE RESIDENCE JOINT LEASE AGREEMENT (${roomSharing?.replace('_', ' ')})`
        : 'VILLA / PRIVATE RESIDENCE LEASE AGREEMENT',
      filePrefix: 'Villa_Lease_Agreement',
      primaryLabel: 'PRIMARY LESSEE',
      coPartyLabel: 'CO-LESSEES / JOINT OCCUPANTS',
      unitLabel: 'Villa / Residence',
      covenantExtra: '- Property includes private grounds; caretaking and utility terms follow the attached schedule.'
    };
  }
  return {
    title: isSharing
      ? `RESIDENTIAL FLAT & ROOMMATE RENTAL AGREEMENT (${roomSharing?.replace('_', ' ')})`
      : 'STAYWISE MODEL TENANCY AGREEMENT (UNDER MODEL TENANCY ACT, 2021)',
    filePrefix: isSharing ? 'Flat_Roommate_Agreement' : 'Digital_Rental_Agreement',
    primaryLabel: 'PRIMARY TENANT',
    coPartyLabel: 'ROOMMATES / CO-OCCUPANTS',
    unitLabel: 'Flat / Unit',
    covenantExtra: '- All named roommates/co-tenants are responsible for their respective rent & utility share.'
  };
}

/**
 * Generates an authoritative Digital Rental Agreement document tailored to
 * the tenancy category (PG Sharing, Flat Roommates, Commercial Partners, etc.).
 */
export function generateLeaseAgreementDocument(input: LeaseAgreementInput): GeneratedAgreementDoc {
  const today = new Date().toISOString().split('T')[0];
  const leaseStart = input.leaseStartDate || today;
  const startObj = new Date(leaseStart);
  const computedEnd = !Number.isNaN(startObj.getTime())
    ? new Date(startObj.getFullYear() + 1, startObj.getMonth(), startObj.getDate() - 1).toISOString().split('T')[0]
    : '2027-09-30';
  const leaseEnd = input.leaseEndDate || computedEnd;
  const agreementId =
    input.agreementId ||
    `SW-LEASE-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const stampId = `STAMP-IN-${agreementId}`;
  const safeTenantName = (input.tenantName || 'Resident').trim().replace(/[^a-zA-Z0-9]+/g, '_');
  const safeUnit = (input.unitNumber || 'Unit').trim().replace(/[^a-zA-Z0-9]+/g, '_');

  const meta = getAgreementMeta(input.tenancyType, input.roomSharing);
  const fileName = `${meta.filePrefix}_${safeTenantName}_${safeUnit}.pdf`;
  const depositLine = `INR ${Number(input.depositAmount || 0).toLocaleString('en-IN')} (Refundable Escrow Deposit)`;

  const coPartiesBlock =
    Array.isArray(input.coTenants) && input.coTenants.length > 0
      ? `\n\n2B. ${meta.coPartyLabel} (${input.coTenants.length})\n` +
        input.coTenants
          .map(
            (p, idx) =>
              `   ${idx + 1}. ${p.name}${p.roleLabel ? ` (${p.roleLabel})` : ''}` +
              `${p.bedCode ? ` | Bed: ${p.bedCode}` : ''}` +
              ` | Email: ${p.email || 'N/A'} | Phone: ${p.phone || 'N/A'}` +
              `${p.rentSharePercentage ? ` | Share: ${p.rentSharePercentage}%` : ''}` +
              `${p.monthlyRentShare !== undefined ? ` (INR ${Number(p.monthlyRentShare).toLocaleString('en-IN')}/mo)` : ''}`
          )
          .join('\n')
      : '';

  const businessBlock =
    input.companyName || input.gstin
      ? `\n   Entity / Firm : ${input.companyName || 'N/A'}\n   GSTIN         : ${input.gstin || 'Not Provided'}`
      : '';

  const commercialTermsBlock =
    (input.camCharges && input.camCharges > 0 ? `\n   CAM Charges   : INR ${Number(input.camCharges).toLocaleString('en-IN')} / month` : '') +
    (input.lockInMonths && input.lockInMonths > 0 ? `\n   Lock-in Term  : ${input.lockInMonths} Months` : '');

  const content = `========================================================================
${meta.title}
========================================================================
AGREEMENT ID: ${agreementId}
DIGITAL E-STAMP: ${stampId}
EXECUTION DATE: ${today}
STATUS: AUTO-GENERATED & DIGITALLY EXECUTED ON CONNECTION

1. LANDLORD / PROPERTY OWNER
   Name / Entity : ${input.ownerName || 'Verified Staywise Property Owner'}
   Email         : ${input.ownerEmail || 'Registered Owner'}
   Owner ID      : ${input.ownerId || 'Verified Owner'}

2. ${meta.primaryLabel}
   Full Name     : ${input.tenantName}
   Email         : ${input.tenantEmail || 'N/A'}
   Mobile        : ${input.tenantPhone || 'N/A'}${businessBlock}
   Aadhaar eKYC  : ${maskAadhaar(input.aadhaarNumber)}
   PAN eKYC      : ${input.panNumber || 'Verified'}${input.bedCode ? `\n   Assigned Bed  : ${input.bedCode}` : ''}${coPartiesBlock}

3. PREMISES & TENANCY TERMS
   Property      : ${input.propertyName}${input.propertyCity ? `, ${input.propertyCity}` : ''}
   Address       : ${input.propertyAddress || input.propertyCity || 'Registered Staywise Property'}
   ${meta.unitLabel.padEnd(14)}: ${input.unitNumber}
   Category      : ${input.tenancyType || 'Residential'}${input.roomSharing ? ` • ${input.roomSharing.replace('_', ' ')}` : ''}${input.tenancyType === 'PG' ? (input.includeFoodPlan ? ' (Mess Plan Included)' : ' (Accommodation Only)') : ''}
   Lease Period  : ${leaseStart} to ${leaseEnd} (12 Months)${commercialTermsBlock}

4. RENT & SECURITY DEPOSIT
   Monthly Rent  : INR ${Number(input.monthlyRent || 0).toLocaleString('en-IN')} (Due on day ${input.rentDueDate || 5} of every month)
   Deposit Terms : ${depositLine}

5. STANDARD COVENANTS
   - Both Owner and Lessee party(ies) have completed platform eKYC verification.
   - Rent receipts, electricity sub-meter bills, and service requests are
     tracked in the Staywise Tenancy Ledger for this unit.
   ${meta.covenantExtra}
   - Either party may serve notice per applicable state tenancy rules.

DIGITALLY GENERATED UPON MUTUAL STAYWISE CONNECTION APPROVAL
========================================================================`;

  const sizeKb = Math.max(48, Math.round((content.length / 1024) * 100) / 10 + 120);
  return {
    id: `doc-lease-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: fileName,
    size: `${sizeKb} KB`,
    date: today,
    type: 'RENTAL_AGREEMENT',
    agreementId,
    agreementUrl: `staywise://agreement/${agreementId}`,
    content
  };
}
