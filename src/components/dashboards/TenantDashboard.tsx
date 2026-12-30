'use client';

import React, { useState, useEffect } from 'react';
import { useAppState } from '../../context/AppStateContext';
import StaywiseWalletPanel from '../modules/wallet/StaywiseWalletPanel';
import { 
  CreditCard, 
  CheckCircle,
  CheckCircle2, 
  Clock, 
  Wrench, 
  ShieldCheck, 
  Gift, 
  FileText, 
  Download, 
  Zap, 
  Calendar,
  Fingerprint,
  X,
  Users,
  Share2,
  Send,
  UserPlus,
  Phone,
  Video,
  MoreVertical,
  Paperclip,
  Smile,
  Mic,
  ArrowUpRight,
  Sparkles,
  Building,
  Home,
  AlertCircle,
  Utensils,
  UploadCloud,
  Check,
  Trash2,
  BedDouble,
  Building2,
  LogOut,
  Search,
  Lock
} from 'lucide-react';
import { Roommate, TenancyType, ChatMessage } from '../../types';
import { color } from '../../lib/colors';
import ViewElectricityBillDocumentModal from '../modules/rentflow/ViewElectricityBillDocumentModal';

export default function TenantDashboard() {
  const { 
    tenants, 
    invoices, 
    tickets, 
    currentUser,
    setIsPayRentOpen, 
    setSelectedInvoiceForPay, 
    setSelectedReceiptInvoice, 
    setIsCreateTicketOpen, 
    setActiveView,
    electricityBills,
    updateElectricityBill,
    pgMeals,
    foodMenuItems,
    properties,
    tenantConnectionRequests,
    createTenantConnectionRequest,
    cancelTenantConnectionRequest,
    requestTenantMoveOut,
    escalateMoveOutRequest,
    addNotification,
    rewardsAccount,
    protectionContracts,
    conditionReports,
    users,
    refreshData
  } = useAppState();

  const isDemoTenant = currentUser?.email === 'tenant@staywise.com' || currentUser?.id === 'user-tenant-shyam';

  // Tenancy Property Category: PG, Residential, Commercial, Warehouse, Villa, etc.
  const [activeTenancyType, setActiveTenancyType] = useState<TenancyType>('PG');

  // Connect to Landlord Modal State
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [connectForm, setConnectForm] = useState({
    ownerIdentifier: '',
    ownerEmail: '',
    propertyId: '',
    propertyName: '',
    unitNumber: '',
    monthlyRent: 15000,
    depositAmount: 30000,
    leaseStartDate: '2026-11-01',
    tenancyType: 'Residential' as TenancyType,
    includeFoodPlan: false,
    depositScheme: 'STANDARD_ADVANCE' as 'ZERO_DEPOSIT_PROTECT' | 'STANDARD_ADVANCE',
    aadhaarNumber: '',
    panNumber: '',
    documents: [] as Array<{ id: string; name: string; size: string; type: string; uploadDate: string; dataUrl?: string }>
  });
  const [connectValidationError, setConnectValidationError] = useState('');

  // Move-Out Modal State
  const [isMoveOutModalOpen, setIsMoveOutModalOpen] = useState(false);
  const [moveOutForm, setMoveOutForm] = useState({
    moveOutDate: '2026-11-30',
    moveOutReason: 'Job relocation / lease completion',
    forwardingUpi: currentUser.email || ''
  });

  // Check connection requests for this user directly from live DB-backed context state
  // (Never resurrect declined or cancelled requests from stale localStorage!)
  const userMatchingConnections = tenantConnectionRequests
    .filter(r =>
      r.tenantUserId === currentUser?.id ||
      (currentUser?.email && r.tenantEmail?.toLowerCase() === currentUser.email?.toLowerCase()) ||
      ((currentUser as any)?.phone && r.tenantPhone && r.tenantPhone.replace(/\D/g, '') === (currentUser as any).phone?.replace(/\D/g, ''))
    )
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const rawUserConnection = userMatchingConnections[0];

  // Strict tenant scoping: demo account maps to Shyam Sundar, new accounts ONLY match their own records
  const currentTenant = isDemoTenant
    ? tenants.find(t => (t.id === 'tenant-shyam' || t.id === 't-shyam' || t.email?.toLowerCase() === 'tenant@staywise.com' || t.userId === currentUser?.id) && t.status !== 'Moved Out')
    : tenants.find(t => 
        ((currentUser?.email && t.email.toLowerCase() === currentUser.email.toLowerCase()) ||
        (currentUser?.id && (t.userId === currentUser.id || t.id === currentUser.id))) &&
        t.status !== 'Moved Out'
      );

  const pastTenant = !currentTenant
    ? (isDemoTenant
        ? (tenants.find(t => (t.id === 'tenant-shyam' || t.id === 't-shyam' || t.email?.toLowerCase() === 'tenant@staywise.com' || t.userId === currentUser?.id) && t.status === 'Moved Out') ||
           tenants.find(t => (t.id === 'tenant-shyam' || t.id === 't-shyam') && t.status === 'Moved Out'))
        : tenants.find(t => 
            ((currentUser?.email && t.email.toLowerCase() === currentUser.email.toLowerCase()) ||
            (currentUser?.id && (t.userId === currentUser.id || t.id === currentUser.id))) &&
            t.status === 'Moved Out'
          )
      )
    : null;

  const userConnection = (!currentTenant && pastTenant && rawUserConnection?.status === 'APPROVED')
    ? { 
        ...rawUserConnection, 
        status: 'MOVED_OUT' as const, 
        propertyName: rawUserConnection.propertyName || pastTenant.propertyName, 
        unitNumber: rawUserConnection.unitNumber || pastTenant.unitNumber,
        depositSettledAmount: rawUserConnection.depositSettledAmount ?? (pastTenant.depositPaid ? Math.max(0, pastTenant.depositPaid - pastTenant.monthlyRent) : 10000)
      }
    : rawUserConnection;

  // Keep track of any older unanswered/escalated move-out request even after tenant switches to a new Staywise owner!
  const activeEscrowMoveOutClaim = userMatchingConnections.find(
    r => r.status === 'MOVE_OUT_PENDING' && r.id !== userConnection?.id
  ) || (userConnection?.status === 'MOVE_OUT_PENDING' ? userConnection : null);

  // Strictly scope invoices to the CURRENT active owner/property tenancy (never show old owner payment details)
  const matchesCurrentTenancy = (i: any) =>
    Boolean(currentTenant) && (
      i.tenantId === currentTenant!.id ||
      (
        Boolean(currentTenant!.propertyId) &&
        i.propertyId === currentTenant!.propertyId &&
        Boolean(currentTenant!.unitNumber) &&
        String(i.unitNumber || '').toLowerCase() === String(currentTenant!.unitNumber || '').toLowerCase() &&
        Boolean(currentTenant!.name) &&
        String(i.tenantName || '').toLowerCase() === String(currentTenant!.name || '').toLowerCase()
      )
    );

  const pendingInvoice = currentTenant
    ? invoices.find(i => matchesCurrentTenancy(i) && (i.status === 'Due' || i.status === 'Overdue'))
    : null;

  const lastPaidInvoice = currentTenant
    ? invoices.find(i => matchesCurrentTenancy(i) && i.status === 'Paid')
    : null;

  const tenantTickets = currentTenant 
    ? tickets.filter(t => t.propertyId === currentTenant.propertyId && t.unitNumber === currentTenant.unitNumber) 
    : [];

  const [roommates, setRoommates] = useState<Array<Roommate & { kycVerified?: boolean; inviteLink?: string }>>([]);
  const [residentDocs, setResidentDocs] = useState<any[]>([]);
  const [isAddRoommateModalOpen, setIsAddRoommateModalOpen] = useState(false);
  const [roommateSaving, setRoommateSaving] = useState(false);
  const [roommateError, setRoommateError] = useState('');
  const [roommateInviteResult, setRoommateInviteResult] = useState<{ name: string; inviteLink: string } | null>(null);
  const [newRoommate, setNewRoommate] = useState({
    name: '',
    phone: '',
    email: '',
    splitPercentage: 50,
    requestAdvanceShare: true
  });

  // Connect to Landlord Property Search State
  const [propertySearchQuery, setPropertySearchQuery] = useState('');
  const [showPropertyResults, setShowPropertyResults] = useState(false);
  const [remoteSearchedProperties, setRemoteSearchedProperties] = useState<any[]>([]);
  const [isSearchingProperties, setIsSearchingProperties] = useState(false);
  const [ekycOption, setEkycOption] = useState<'UIDAI_AADHAAR_PAN' | 'DIGILOCKER_EKYC' | 'UPLOAD_KYC_DOCS'>('UIDAI_AADHAAR_PAN');

  // Live fetch registered properties from backend when typing property name, owner ID, or owner email
  useEffect(() => {
    if (!isConnectModalOpen) return;
    const rawSearch = propertySearchQuery.trim();
    const rawOwner = connectForm.ownerIdentifier.trim();
    const isInviteUrl = rawOwner.includes('?') || rawOwner.includes('invite');
    const queryTerm = rawSearch || (!isInviteUrl && rawOwner.length >= 2 ? rawOwner : '');

    if (!queryTerm) {
      setRemoteSearchedProperties([]);
      setIsSearchingProperties(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingProperties(true);
      try {
        const res = await fetch(`/api/properties?q=${encodeURIComponent(queryTerm)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success && Array.isArray(data.data)) {
          setRemoteSearchedProperties(data.data);
        }
      } catch {
        // Ignore aborted or transient fetch errors; fallback uses local catalog
      } finally {
        setIsSearchingProperties(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isConnectModalOpen, propertySearchQuery, connectForm.ownerIdentifier]);

  const mergedCatalogProperties = React.useMemo(() => {
    const byId = new Map<string, any>();
    for (const p of properties) {
      if (p?.id) byId.set(p.id, p);
    }
    for (const rp of remoteSearchedProperties) {
      if (rp?.id) {
        const existing = byId.get(rp.id);
        byId.set(rp.id, existing ? { ...existing, ...rp } : rp);
      }
    }
    return Array.from(byId.values());
  }, [properties, remoteSearchedProperties]);

  const ownerLookupById = React.useMemo(() => {
    const map = new Map<string, { id: string; email?: string; name?: string }>();
    for (const u of users || []) {
      if (u?.id) map.set(u.id, { id: u.id, email: u.email, name: u.name });
    }
    return map;
  }, [users]);

  const filteredSearchProperties = mergedCatalogProperties
    .filter(p => p.verificationStatus === 'APPROVED' || p.status === 'ACTIVE')
    .filter(p => {
      const ownerMeta = p.ownerId ? ownerLookupById.get(p.ownerId) : undefined;
      const ownerEmail = (p.ownerEmail || ownerMeta?.email || '').toLowerCase();
      const ownerName = (p.ownerName || ownerMeta?.name || '').toLowerCase();
      const q = propertySearchQuery.toLowerCase().trim();
      const ownerQuery = connectForm.ownerIdentifier.trim();
      const isInviteUrl = ownerQuery.includes('?') || ownerQuery.includes('invite');

      if (!q) {
        if (!isInviteUrl && ownerQuery.length >= 2) {
          const oq = ownerQuery.toLowerCase();
          return (
            (p.ownerId && p.ownerId.toLowerCase().includes(oq)) ||
            ownerEmail.includes(oq) ||
            ownerName.includes(oq) ||
            (p.portfolio && p.portfolio.toLowerCase().includes(oq))
          );
        }
        return true;
      }

      return (
        p.name.toLowerCase().includes(q) ||
        (p.id && p.id.toLowerCase().includes(q)) ||
        (p.city && p.city.toLowerCase().includes(q)) ||
        (p.address && p.address.toLowerCase().includes(q)) ||
        (p.type && p.type.toLowerCase().includes(q)) ||
        (p.portfolio && p.portfolio.toLowerCase().includes(q)) ||
        (p.ownerId && p.ownerId.toLowerCase().includes(q)) ||
        ownerEmail.includes(q) ||
        ownerName.includes(q)
      );
    });

  const [ekycStatus, setEkycStatus] = useState<'Verified' | 'Pending'>(() => {
    if (typeof window === 'undefined') return 'Pending';
    if (isDemoTenant) return 'Verified';
    try {
      const saved = localStorage.getItem(`staywise_tenant_ekyc_${currentUser?.id || currentUser?.email}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.verified) return 'Verified';
      }
    } catch {}
    if ((currentUser as any)?.ekycVerified) return 'Verified';
    return 'Pending';
  });

  const [isEKYCModalOpen, setIsEKYCModalOpen] = useState(false);
  const [ekycError, setEkycError] = useState('');
  const [isSavingEkyc, setIsSavingEkyc] = useState(false);
  const [ecName, setEcName] = useState('');
  const [ecPhone, setEcPhone] = useState('');
  const [isSubmittingConnect, setIsSubmittingConnect] = useState(false);
  const [aadhaarNumber, setAadhaarNumber] = useState(() => {
    if (typeof window === 'undefined') return '';
    if (isDemoTenant) return '5481 9028 1142';
    try {
      const saved = localStorage.getItem(`staywise_tenant_ekyc_${currentUser?.id || currentUser?.email}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.aadhaar) return parsed.aadhaar;
      }
    } catch {}
    return (currentUser as any)?.aadhaarNumber || '';
  });

  const [panNumber, setPanNumber] = useState(() => {
    if (typeof window === 'undefined') return '';
    if (isDemoTenant) return 'BLRPS9912A';
    try {
      const saved = localStorage.getItem(`staywise_tenant_ekyc_${currentUser?.id || currentUser?.email}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.pan) return parsed.pan;
      }
    } catch {}
    return (currentUser as any)?.panNumber || '';
  });

  // Synchronize pre-verified Aadhaar & PAN into connect form
  useEffect(() => {
    if (isConnectModalOpen) {
      setConnectForm(prev => ({
        ...prev,
        aadhaarNumber: prev.aadhaarNumber || aadhaarNumber,
        panNumber: prev.panNumber || panNumber
      }));
    }
  }, [isConnectModalOpen, aadhaarNumber, panNumber]);

  // Populate strictly from real currentTenant, persistent storage, and database
  useEffect(() => {
    if (currentTenant) {
      if (currentTenant.tenancyType) {
        setActiveTenancyType(currentTenant.tenancyType);
      }
      if (currentTenant.aadhaarNumber) {
        setAadhaarNumber(currentTenant.aadhaarNumber);
        setEkycStatus('Verified');
      } else {
        setEkycStatus(currentTenant.kycVerified ? 'Verified' : 'Pending');
      }
      if (currentTenant.panNumber) {
        setPanNumber(currentTenant.panNumber);
      }
      if (currentTenant.documents && Array.isArray(currentTenant.documents) && currentTenant.documents.length > 0) {
        setResidentDocs(currentTenant.documents.map((d: any) => ({
          id: d.id,
          name: d.name,
          size: d.size || '1.0 MB',
          date: d.date || d.uploadDate || '2026-10-16',
          type: d.type,
          content: d.content,
          agreementId: d.agreementId
        })));
      } else {
        const docs: any[] = [];
        if (userConnection?.documents && Array.isArray(userConnection.documents)) {
          userConnection.documents.forEach((d: any) => {
            docs.push({
              id: d.id,
              name: d.name,
              size: d.size || '250 KB',
              date: d.date || 'Active',
              type: d.type,
              content: d.content,
              agreementId: d.agreementId
            });
          });
        }
        if (protectionContracts && protectionContracts.length > 0) {
          docs.push({
            id: 'doc-prot-cert',
            name: `Deposit Protect Certificate (${protectionContracts[0].policyNumber})`,
            size: '420 KB',
            date: 'Active'
          });
        }
        if (conditionReports && conditionReports.length > 0) {
          docs.push({
            id: 'doc-cond-rep',
            name: `Move-in Digital Condition Audit (${conditionReports[0].overallCondition})`,
            size: '1.8 MB',
            date: conditionReports[0].inspectionDate
          });
        }
        setResidentDocs(docs);
      }

      // Automatically sync roommates from persisted unit tenants in database first, then coTenant metadata fallback
      const matchedRoommates: Array<Roommate & { kycVerified?: boolean; inviteLink?: string }> = [];
      const matchedProp = properties.find(p => p.id === currentTenant.propertyId);
      const origin = typeof window !== 'undefined' ? window.location.origin : '';

      const unitRoommates = tenants.filter(t => 
        t.id !== currentTenant.id && 
        t.status !== 'Moved Out' &&
        ((currentTenant.roommateGroupId && t.roommateGroupId === currentTenant.roommateGroupId) ||
          (t.propertyId === currentTenant.propertyId && 
            String(t.unitNumber || '').trim().toLowerCase() === String(currentTenant.unitNumber || '').trim().toLowerCase()))
      );
      const totalInUnit = 1 + unitRoommates.length;
      const mySharePct = Number(currentTenant.rentSharePercentage) || Math.round(100 / totalInUnit);
      const myPendingInvForUnit = invoices.find(i => i.tenantId === currentTenant.id && i.status !== 'Paid');
      const fullUnitMaintForDisplay = Number(matchedProp?.maintenanceFee || 0) > 0
        ? Number(matchedProp!.maintenanceFee)
        : (myPendingInvForUnit && Number(myPendingInvForUnit.camCharges) > 0
            ? (mySharePct < 100 ? Math.round((Number(myPendingInvForUnit.camCharges) * 100) / mySharePct) : Number(myPendingInvForUnit.camCharges))
            : 0);
      const fullUnitDepositForDisplay = Number(currentTenant.originalUnitDeposit) ||
        Math.max(
          Number(currentTenant.depositPaid || 0),
          ...unitRoommates.map(u => Number(u.originalUnitDeposit || u.depositPaid || 0)),
          0
        );

      for (const urm of unitRoommates) {
        const rShare = Math.round(urm.monthlyRent || 0);
        const rmSplitPct = Number(urm.rentSharePercentage) || Math.round(100 / totalInUnit);
        const rmInv = invoices.find(i => i.tenantId === urm.id && i.status !== 'Paid');
        const mShare = rmInv && rmInv.camCharges !== undefined
          ? Math.round(Number(rmInv.camCharges) || 0)
          : Math.round((fullUnitMaintForDisplay * rmSplitPct) / 100);
        const dShare = urm.depositShareAmount != null
          ? Number(urm.depositShareAmount)
          : (fullUnitDepositForDisplay > 0 ? Math.round(fullUnitDepositForDisplay / totalInUnit) : 0);
        const ownerUser = matchedProp?.ownerId ? users.find(u => u.id === matchedProp.ownerId) : undefined;
        const inviteUrl = `${origin}/invite?propertyId=${encodeURIComponent(urm.propertyId)}&propertyName=${encodeURIComponent(urm.propertyName || matchedProp?.name || '')}&unitNumber=${encodeURIComponent(urm.unitNumber)}&rent=${rShare}&maintenance=${mShare}&deposit=${dShare}&name=${encodeURIComponent(urm.name)}&email=${encodeURIComponent(urm.email)}&phone=${encodeURIComponent(urm.phone || '')}&ownerId=${encodeURIComponent(matchedProp?.ownerId || '')}&ownerEmail=${encodeURIComponent(ownerUser?.email || '')}&type=${encodeURIComponent(urm.tenancyType || 'Residential')}&isCoTenant=true&roommateTenantId=${encodeURIComponent(urm.id)}`;
        matchedRoommates.push({
          id: urm.id,
          name: urm.name,
          phone: urm.phone,
          email: urm.email,
          splitPercentage: rmSplitPct,
          rentShare: rShare,
          maintenanceShare: mShare,
          depositShare: dShare,
          depositReimburseStatus: urm.depositReimburseStatus || 'NONE',
          depositReimburseToTenantId: urm.depositReimburseToTenantId,
          roommateGroupId: urm.roommateGroupId || currentTenant.roommateGroupId,
          utilityShare: 0,
          totalPayable: rShare + mShare,
          status: urm.status === 'Pending' ? 'Pending' : (urm.kycVerified ? 'Paid' : 'Pending'),
          inviteStatus: urm.status === 'Pending' ? 'Pending' : 'Active',
          kycVerified: Boolean(urm.kycVerified),
          inviteLink: inviteUrl,
          isPrimary: false
        });
      }

      // Include exited roommates ONLY when their deposit share refund is still pending/processed for the primary holder
      const pendingRefundRoommates = tenants.filter(
        t =>
          t.id !== currentTenant.id &&
          t.status === 'Moved Out' &&
          t.depositReimburseToTenantId === currentTenant.id &&
          (t.depositReimburseStatus === 'REFUND_PENDING' ||
            t.depositReimburseStatus === 'OWNER_REFUNDED_PENDING_ROOMMATE' ||
            t.depositReimburseStatus === 'REFUNDED')
      );
      for (const prm of pendingRefundRoommates) {
        const dShare = Number(prm.depositShareAmount || prm.depositPaid || 0);
        matchedRoommates.push({
          id: prm.id,
          name: `${prm.name} (Moved Out)`,
          phone: prm.phone,
          email: prm.email,
          splitPercentage: 0,
          rentShare: 0,
          maintenanceShare: 0,
          depositShare: dShare,
          depositReimburseStatus: prm.depositReimburseStatus,
          depositReimburseToTenantId: prm.depositReimburseToTenantId,
          roommateGroupId: prm.roommateGroupId || currentTenant.roommateGroupId,
          utilityShare: 0,
          totalPayable: 0,
          status: prm.depositReimburseStatus === 'REFUNDED' ? 'Paid' : 'Pending',
          inviteStatus: 'Active',
          kycVerified: Boolean(prm.kycVerified),
          isPrimary: false
        });
      }

      if (currentTenant.coTenantName) {
        const alreadyIncluded = matchedRoommates.some(
          m =>
            (currentTenant.coTenantId && m.id === currentTenant.coTenantId) ||
            (currentTenant.coTenantEmail && m.email?.toLowerCase() === currentTenant.coTenantEmail.toLowerCase()) ||
            m.name.toLowerCase() === currentTenant.coTenantName!.toLowerCase()
        );
        if (!alreadyIncluded) {
          const splitPct = currentTenant.rentSharePercentage ? Math.max(10, 100 - currentTenant.rentSharePercentage) : 50;
          const rShare = Math.round(((currentTenant.monthlyRent || 20000) * splitPct) / 100);
          const mShare = Math.round((fullUnitMaintForDisplay * splitPct) / 100);
          matchedRoommates.push({
            id: currentTenant.coTenantId || 'rm-cotenant',
            name: currentTenant.coTenantName,
            phone: currentTenant.coTenantPhone || '',
            email: currentTenant.coTenantEmail || '',
            splitPercentage: splitPct,
            rentShare: rShare,
            maintenanceShare: mShare,
            utilityShare: 0,
            totalPayable: rShare + mShare,
            status: 'Pending',
            inviteStatus: 'Pending',
            kycVerified: false,
            isPrimary: false
          });
        }
      }
      setRoommates(matchedRoommates);
    } else {
      setRoommates([]);
      setResidentDocs([]);

      // Strictly check persistent eKYC from storage, database user, pending connection, or demo
      let hasPersistentKyc = false;
      let persistentAadhaar = '';
      let persistentPan = '';

      if (typeof window !== 'undefined') {
        try {
          const saved = localStorage.getItem(`staywise_tenant_ekyc_${currentUser?.id || currentUser?.email}`);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed.verified) {
              hasPersistentKyc = true;
              persistentAadhaar = parsed.aadhaar || '';
              persistentPan = parsed.pan || '';
            }
          }
        } catch {}
      }
      if (!hasPersistentKyc && (currentUser as any)?.ekycVerified) {
        hasPersistentKyc = true;
        persistentAadhaar = (currentUser as any)?.aadhaarNumber || '';
        persistentPan = (currentUser as any)?.panNumber || '';
      }
      if (!hasPersistentKyc && userConnection && (userConnection.aadhaarNumber || (userConnection as any).ekycVerified)) {
        hasPersistentKyc = true;
        persistentAadhaar = userConnection.aadhaarNumber || '';
        persistentPan = userConnection.panNumber || '';
      }
      if (!hasPersistentKyc && isDemoTenant) {
        hasPersistentKyc = true;
        persistentAadhaar = '5481 9028 1142';
        persistentPan = 'BLRPS9912A';
      }

      if (hasPersistentKyc) {
        setEkycStatus('Verified');
        if (persistentAadhaar) setAadhaarNumber(persistentAadhaar);
        if (persistentPan) setPanNumber(persistentPan);
      } else {
        setEkycStatus('Pending');
      }
    }
  }, [isDemoTenant, currentTenant, tenants, currentUser, userConnection]);

  // Tenant Mess & Food Plan State
  const [isMealCustomizerOpen, setIsMealCustomizerOpen] = useState(false);
  const [isViewMenuModalOpen, setIsViewMenuModalOpen] = useState(false);
  const [foodOptedOut, setFoodOptedOut] = useState(false);

  // Tenant Mandatory Bank Account & Auto-Debit State (synced with SQLite /api/settings)
  const [tenantBankConfirmed, setTenantBankConfirmed] = useState<boolean>(isDemoTenant);
  const [tenantAutopayEnabled, setTenantAutopayEnabled] = useState<boolean>(isDemoTenant);
  const [tenantBankLoaded, setTenantBankLoaded] = useState<boolean>(isDemoTenant);
  const [isTenantBankModalOpen, setIsTenantBankModalOpen] = useState(false);
  const [tenantBankForm, setTenantBankForm] = useState({
    bankName: '',
    bankAccount: '',
    confirmBankAccount: '',
    ifsc: '',
    upiId: '',
    autopayMethod: 'UPI_AUTOPAY' as 'UPI_AUTOPAY' | 'CARD' | 'BANK_MANDATE',
    autopayDetails: '',
    consent: false,
    rentProtectionOpted: false
  });
  const [tenantBankError, setTenantBankError] = useState('');
  const [tenantBankSaving, setTenantBankSaving] = useState(false);

  // Mandatory Security Deposit Payment State (synced to SQLite, Owner & Admin via /api/tenants/deposit-payment)
  const [isDepositPayModalOpen, setIsDepositPayModalOpen] = useState(false);
  const [depositPayMethod, setDepositPayMethod] = useState<'UPI' | 'CARD' | 'BANK_TRANSFER'>('UPI');
  const [depositPayRef, setDepositPayRef] = useState('');
  const [depositPaySaving, setDepositPaySaving] = useState(false);
  const [depositPayError, setDepositPayError] = useState('');
  const [depositRecipientType, setDepositRecipientType] = useState<'OWNER_ESCROW' | 'PRIMARY_ROOMMATE'>('OWNER_ESCROW');
  const [depositRecipientOverride, setDepositRecipientOverride] = useState<'OWNER_ESCROW' | 'PRIMARY_ROOMMATE' | null>(null);
  const [depositRoutingLoading, setDepositRoutingLoading] = useState(false);
  const [depositRoutingOptions, setDepositRoutingOptions] = useState<{
    depositAmount: number;
    originalUnitDeposit: number;
    ownerDepositAlreadyHeld: boolean;
    ownerOptionLocked?: boolean;
    recommendedRecipient: 'OWNER_ESCROW' | 'PRIMARY_ROOMMATE';
    ownerOption: {
      recipientType: 'OWNER_ESCROW';
      recipientName: string;
      bankName: string;
      accountMasked: string;
      ifsc: string;
      upiId: string;
      bankVerified: boolean;
      hasDestination: boolean;
      destinationMasked: string;
      amount: number;
    };
    roommateOption: {
      recipientType: 'PRIMARY_ROOMMATE';
      recipientTenantId?: string;
      recipientName: string;
      bankName: string;
      accountMasked: string;
      ifsc: string;
      upiId: string;
      bankVerified: boolean;
      hasDestination: boolean;
      destinationMasked: string;
      amount: number;
    } | null;
  } | null>(null);
  const [lastDepositReceipt, setLastDepositReceipt] = useState<{
    escrowTxnRef: string;
    recipientType: 'OWNER_ESCROW' | 'PRIMARY_ROOMMATE';
    recipientName: string;
    destinationMasked: string;
    amount: number;
    paidAt: string;
  } | null>(null);

  const openDepositPayModal = React.useCallback((preferredRecipient?: 'OWNER_ESCROW' | 'PRIMARY_ROOMMATE') => {
    setDepositPayError('');
    setDepositRecipientOverride(preferredRecipient || null);
    if (preferredRecipient) {
      setDepositRecipientType(preferredRecipient);
    }
    setIsDepositPayModalOpen(true);
  }, []);

  useEffect(() => {
    if (!isDepositPayModalOpen || !currentTenant?.id) return;
    let cancelled = false;
    const loadRouting = async () => {
      setDepositRoutingLoading(true);
      try {
        const candidates = typeof window !== 'undefined'
          ? [sessionStorage.getItem('staywise_token'), localStorage.getItem('staywise_token')].filter(Boolean) as string[]
          : [];
        const token = candidates[0] || null;
        const res = await fetch(`/api/tenants/deposit-payment?tenantId=${encodeURIComponent(currentTenant.id)}`, {
          cache: 'no-store',
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const json = await res.json();
        if (!cancelled && res.ok && json?.success && json.data) {
          setDepositRoutingOptions(json.data);
          if (json.data.ownerOptionLocked && json.data.roommateOption) {
            setDepositRecipientType('PRIMARY_ROOMMATE');
          } else if (depositRecipientOverride === 'PRIMARY_ROOMMATE' && json.data.roommateOption) {
            setDepositRecipientType('PRIMARY_ROOMMATE');
          } else if (depositRecipientOverride === 'OWNER_ESCROW') {
            setDepositRecipientType('OWNER_ESCROW');
          } else {
            setDepositRecipientType(json.data.recommendedRecipient || 'OWNER_ESCROW');
          }
        }
      } catch {
      } finally {
        if (!cancelled) setDepositRoutingLoading(false);
      }
    };
    loadRouting();
    return () => {
      cancelled = true;
    };
  }, [isDepositPayModalOpen, currentTenant?.id, depositRecipientOverride]);

  // Authoritative Escrow & Bank Verification Gate for Agreement Unlock (SQLite-backed)
  const [agreementReadiness, setAgreementReadiness] = useState<{
    agreementRequired?: boolean;
    agreementUnlocked: boolean;
    depositReady: boolean;
    tenantBankReady: boolean;
    tenantAutopayReady: boolean;
    ownerKycReady: boolean;
    ownerBankReady: boolean;
    unpaidDuesTotal: number;
    depositHeld: number;
    estimatedRefund: number;
    refundDestination: string;
    blockers: string[];
  } | null>(null);

  const loadAgreementReadiness = React.useCallback(async () => {
    if (!currentTenant?.id) return;
    try {
      const candidates = typeof window !== 'undefined'
        ? [sessionStorage.getItem('staywise_token'), localStorage.getItem('staywise_token')].filter(Boolean) as string[]
        : [];
      const token = candidates[0] || null;
      const res = await fetch(`/api/tenants/agreement-readiness?tenantId=${encodeURIComponent(currentTenant.id)}`, {
        cache: 'no-store',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const json = await res.json();
      if (res.ok && json?.success && json.data) {
        setAgreementReadiness(json.data);
      }
    } catch {}
  }, [currentTenant?.id]);

  useEffect(() => {
    loadAgreementReadiness();
    if (typeof window === 'undefined') return;
    const onBankUpdated = () => loadAgreementReadiness();
    window.addEventListener('staywise:tenant-banking-updated', onBankUpdated);
    return () => window.removeEventListener('staywise:tenant-banking-updated', onBankUpdated);
  }, [loadAgreementReadiness, currentTenant?.depositStatus, tenantBankConfirmed, tenantAutopayEnabled]);

  const handlePaySecurityDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTenant) return;
    setDepositPayError('');
    setDepositPaySaving(true);
    const activeRecipient =
      depositRecipientType === 'PRIMARY_ROOMMATE' && depositRoutingOptions?.roommateOption
        ? 'PRIMARY_ROOMMATE'
        : 'OWNER_ESCROW';
    const effectiveAmount =
      depositRoutingOptions?.depositAmount ||
      Number(currentTenant.depositShareAmount || 0) ||
      Number(currentTenant.depositPaid || 0);
    try {
      const candidates = typeof window !== 'undefined'
        ? [sessionStorage.getItem('staywise_token'), localStorage.getItem('staywise_token')].filter(Boolean) as string[]
        : [];
      const token = candidates[0] || null;
      const res = await fetch('/api/tenants/deposit-payment', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          tenantId: currentTenant.id,
          amount: effectiveAmount,
          paymentMethod: depositPayMethod,
          paymentReference: depositPayRef.trim() || undefined,
          recipientType: activeRecipient
        })
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setDepositPayError(json?.error || 'Failed to record security deposit payment.');
        return;
      }
      if (json.routingReceipt) {
        setLastDepositReceipt(json.routingReceipt);
      }
      setIsDepositPayModalOpen(false);
      setDepositPayRef('');
      setDepositRecipientOverride(null);
      addNotification(
        activeRecipient === 'PRIMARY_ROOMMATE' ? 'Advance Share Routed via Escrow' : 'Security Deposit Paid via Escrow',
        json.message || `₹${effectiveAmount.toLocaleString('en-IN')} recorded in Staywise Escrow ledger.`,
        'RENT'
      );
      await refreshData();
    } catch {
      setDepositPayError('Network error processing deposit payment.');
    } finally {
      setDepositPaySaving(false);
    }
  };

  const loadTenantBankingStatus = React.useCallback(async () => {
    if (!currentUser?.id || isDemoTenant) {
      setTenantBankLoaded(true);
      return;
    }
    try {
      const res = await fetch(`/api/settings?userId=${encodeURIComponent(currentUser.id)}`, { cache: 'no-store' });
      const json = await res.json();
      if (json?.success && json?.data) {
        const s = json.data;
        const hasBank = Boolean(s.bankAccount && s.ifsc && s.bankName);
        const hasAutopay = Boolean(s.preferences?.autopayEnabled);
        setTenantBankConfirmed(hasBank);
        setTenantAutopayEnabled(hasAutopay);
        setTenantBankForm(prev => ({
          ...prev,
          bankName: s.bankName || '',
          bankAccount: s.bankAccount || '',
          ifsc: s.ifsc || '',
          upiId: s.upiId || '',
          autopayMethod: s.preferences?.autopayMethod || 'UPI_AUTOPAY',
          autopayDetails: s.preferences?.autopayDetails || '',
          consent: hasAutopay,
          rentProtectionOpted: Boolean(s.preferences?.rentProtectionOpted)
        }));
      }
    } catch {}
    setTenantBankLoaded(true);
  }, [currentUser?.id, isDemoTenant]);

  useEffect(() => {
    loadTenantBankingStatus();
    if (typeof window === 'undefined') return;
    const onUpdated = () => loadTenantBankingStatus();
    window.addEventListener('staywise:tenant-banking-updated', onUpdated);
    return () => window.removeEventListener('staywise:tenant-banking-updated', onUpdated);
  }, [loadTenantBankingStatus]);

  const handleSaveTenantBankAndAutopay = async (e: React.FormEvent) => {
    e.preventDefault();
    setTenantBankError('');
    if (!tenantBankForm.bankName.trim() || !tenantBankForm.bankAccount.trim() || !tenantBankForm.ifsc.trim()) {
      setTenantBankError('Mandatory: Enter Bank Name, Account Number, and IFSC Code.');
      return;
    }
    if (tenantBankForm.bankAccount.trim() !== tenantBankForm.confirmBankAccount.trim()) {
      setTenantBankError('Bank Account Number and Confirm Account Number do not match.');
      return;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(tenantBankForm.ifsc.trim().toUpperCase())) {
      setTenantBankError('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }
    if (tenantBankForm.autopayMethod === 'UPI_AUTOPAY' && !tenantBankForm.upiId.trim()) {
      setTenantBankError('Mandatory Auto-Debit: Enter your UPI ID for UPI AutoPay.');
      return;
    }
    if (tenantBankForm.autopayMethod !== 'UPI_AUTOPAY' && !tenantBankForm.autopayDetails.trim()) {
      setTenantBankError('Mandatory Auto-Debit: Enter card last 4 digits or eNACH mandate reference.');
      return;
    }
    if (!tenantBankForm.consent) {
      setTenantBankError('Please tick the box to confirm your bank account and mandatory auto-debit mandate.');
      return;
    }
    setTenantBankSaving(true);
    try {
      const res = await fetch('/api/tenants/verify-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          accountHolderName: currentUser.name,
          bankName: tenantBankForm.bankName.trim(),
          bankAccount: tenantBankForm.bankAccount.trim(),
          ifsc: tenantBankForm.ifsc.trim().toUpperCase(),
          upiId: tenantBankForm.upiId.trim(),
          autopayMethod: tenantBankForm.autopayMethod,
          autopayDetails: tenantBankForm.autopayMethod === 'UPI_AUTOPAY' ? tenantBankForm.upiId.trim() : tenantBankForm.autopayDetails.trim(),
          autopayConsent: tenantBankForm.consent,
          rentProtectionOpted: tenantBankForm.rentProtectionOpted
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setTenantBankError(data?.error || 'Failed to verify bank account & auto-debit.');
        return;
      }
      setTenantBankConfirmed(true);
      setTenantAutopayEnabled(true);
      setIsTenantBankModalOpen(false);
      addNotification(
        'Bank Verified (₹1 Test) & Auto-Debit Active',
        `Ref ${data.data?.verificationRef || 'VERIFIED'} • Mandatory auto-debit enabled${tenantBankForm.rentProtectionOpted ? ' • Rent Protection opted in' : ''}.`,
        'SYSTEM'
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('staywise:tenant-banking-updated'));
      }
    } catch {
      setTenantBankError('Network error while verifying bank account & auto-debit.');
    } finally {
      setTenantBankSaving(false);
    }
  };
  const [subscribedMeals, setSubscribedMeals] = useState<{ breakfast: boolean; lunch: boolean; dinner: boolean }>({
    breakfast: true,
    lunch: true,
    dinner: true
  });

  // Live & Historical Chat with Property Owner (cross-checked by ownerId & tenantId)
  const [tenantChatMessages, setTenantChatMessages] = useState<ChatMessage[]>([]);
  const [tenantChatInput, setTenantChatInput] = useState('');
  const [tenantChatSending, setTenantChatSending] = useState(false);
  const [tenantChatError, setTenantChatError] = useState<string | null>(null);

  const activeOwnerId = React.useMemo(() => {
    if (!currentTenant) return '';
    const prop = properties.find(p => p.id === currentTenant.propertyId);
    return prop?.ownerId || userConnection?.ownerId || '';
  }, [currentTenant, properties, userConnection?.ownerId]);

  const fetchTenantChats = React.useCallback(async () => {
    if (!currentTenant?.id || !activeOwnerId) return;
    try {
      const token =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
          : null;
      const res = await fetch(
        `/api/chats?ownerId=${encodeURIComponent(activeOwnerId)}&tenantId=${encodeURIComponent(currentTenant.id)}`,
        {
          headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        }
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && Array.isArray(data.data)) {
        setTenantChatMessages(data.data);
        setTenantChatError(null);
      }
    } catch {}
  }, [currentTenant?.id, activeOwnerId]);

  useEffect(() => {
    if (!currentTenant?.id || !activeOwnerId) return;
    fetchTenantChats();
    const timer = setInterval(fetchTenantChats, 5000);
    return () => clearInterval(timer);
  }, [fetchTenantChats, currentTenant?.id, activeOwnerId]);

  const handleSendTenantChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantChatInput.trim() || !currentTenant?.id || !activeOwnerId || tenantChatSending) return;
    setTenantChatSending(true);
    setTenantChatError(null);
    try {
      const token =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
          : null;
      const res = await fetch('/api/chats', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          ownerId: activeOwnerId,
          tenantId: currentTenant.id,
          message: tenantChatInput.trim()
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setTenantChatError(data?.error || 'Failed to send message.');
        return;
      }
      setTenantChatMessages(prev => [...prev, data.data]);
      setTenantChatInput('');
    } catch {
      setTenantChatError('Network error while sending chat.');
    } finally {
      setTenantChatSending(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && currentTenant?.id) {
      const optOutSaved = localStorage.getItem(`staywise_food_optout_${currentTenant.id}`);
      if (optOutSaved !== null) setFoodOptedOut(optOutSaved === 'true');
      const mealsSaved = localStorage.getItem(`staywise_meals_${currentTenant.id}`);
      if (mealsSaved) {
        try { setSubscribedMeals(JSON.parse(mealsSaved)); } catch (e) {}
      }
    }
  }, [currentTenant?.id]);

  const handleSaveEkyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setEkycError('');
    const rawAadhaar = aadhaarNumber.replace(/[\s\-]/g, '');
    if (!/^\d{12}$/.test(rawAadhaar)) {
      const msg = 'Please enter a valid 12-digit Indian Aadhaar number.';
      setEkycError(msg);
      addNotification('Invalid Aadhaar', msg, 'SYSTEM');
      return;
    }
    const rawPan = panNumber.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(rawPan)) {
      const msg = 'Please enter a valid 10-character Permanent Account Number (e.g. ABCDE1234F).';
      setEkycError(msg);
      addNotification('Invalid PAN', msg, 'SYSTEM');
      return;
    }

    const isCommercialEkyc = /commercial|office|warehouse/i.test(
      String(currentTenant?.tenancyType || (userConnection as any)?.tenancyType || '')
    );
    const cleanEcPhone = ecPhone.replace(/\D/g, '');
    if (!isCommercialEkyc && (!ecName.trim() || !/^[6-9]\d{9}$/.test(cleanEcPhone))) {
      const msg = 'Mandatory for PG & Residential: Enter your Guardian / Reference Name and a valid 10-digit mobile number.';
      setEkycError(msg);
      addNotification('Guardian Contact Required', msg, 'SYSTEM');
      return;
    }
    if (isCommercialEkyc && cleanEcPhone && !/^[6-9]\d{9}$/.test(cleanEcPhone)) {
      const msg = 'Enter a valid 10-digit mobile number (or leave blank for Commercial).';
      setEkycError(msg);
      return;
    }

    setIsSavingEkyc(true);
    try {
      const readMatchingToken = () => {
        if (typeof window === 'undefined') return null;
        const candidates = [sessionStorage.getItem('staywise_token'), localStorage.getItem('staywise_token')].filter(Boolean) as string[];
        for (const c of candidates) {
          if (c.startsWith('sw_') && currentUser?.id) {
            try {
              const b64 = c.slice(3).split('.')[0];
              const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
              const uid = atob(norm + '='.repeat((4 - (norm.length % 4)) % 4)).split(':')[0];
              if (uid === currentUser.id) return c;
            } catch {}
          }
        }
        return candidates[0] || null;
      };
      const token = readMatchingToken();
      const res = await fetch('/api/auth/ekyc', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          userId: currentUser?.id,
          email: currentUser?.email,
          aadhaarNumber,
          panNumber: rawPan,
          emergencyContactName: ecName.trim(),
          emergencyContactPhone: cleanEcPhone,
          ekycVerified: true
        })
      });
      const text = await res.text();
      let data: any = null;
      try { data = JSON.parse(text); } catch {}

      if (!res.ok || !data?.success) {
        const errMsg =
          res.status === 401
            ? 'Your session expired or was signed out in another tab. Please sign out and sign in again to verify eKYC.'
            : (data?.message ||
              data?.error ||
              (res.status === 429
                ? 'Too many verification requests. Please wait a moment and try again.'
                : 'Unable to verify eKYC right now. Please try again.'));
        setEkycError(errMsg);
        addNotification('eKYC Verification Failed', errMsg, 'SYSTEM');
        return;
      }

      setIsEKYCModalOpen(false);
      setEkycError('');
      setEkycStatus('Verified');
      setConnectForm(prev => ({ ...prev, aadhaarNumber, panNumber: rawPan }));
      addNotification('eKYC Verified', 'Your resident digital identity (Aadhaar & PAN) has been verified and permanently recorded.', 'SYSTEM');

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`staywise_tenant_ekyc_${currentUser?.id || currentUser?.email}`, JSON.stringify({
            verified: true,
            aadhaar: aadhaarNumber,
            pan: rawPan,
            verifiedAt: new Date().toISOString()
          }));
        } catch {}
      }
    } catch {
      const errMsg = 'Network error while verifying eKYC. Please try again.';
      setEkycError(errMsg);
      addNotification('eKYC Verification Failed', errMsg, 'SYSTEM');
    } finally {
      setIsSavingEkyc(false);
    }
  };

  const toggleMealOption = (mealKey: 'breakfast' | 'lunch' | 'dinner') => {
    const next = { ...subscribedMeals, [mealKey]: !subscribedMeals[mealKey] };
    setSubscribedMeals(next);
    if (typeof window !== 'undefined' && currentTenant?.id) {
      localStorage.setItem(`staywise_meals_${currentTenant.id}`, JSON.stringify(next));
    }
  };

  const toggleFoodPlanStatus = () => {
    const nextOptOut = !foodOptedOut;
    setFoodOptedOut(nextOptOut);
    if (typeof window !== 'undefined' && currentTenant?.id) {
      localStorage.setItem(`staywise_food_optout_${currentTenant.id}`, String(nextOptOut));
    }
    if (nextOptOut) {
      addNotification(
        'Food Plan Removed',
        'Mess subscription removed from your resident plan.',
        'RENT'
      );
    } else {
      addNotification(
        'Food Plan Re-activated',
        'Mess subscription opt-in saved. Contact owner for meal plan charges.',
        'RENT'
      );
    }
  };

  // Assigned Parking Slots (live from SQLite /api/parking — works for PG, Residential, Commercial, Warehouse)
  const [tenantParkingSlots, setTenantParkingSlots] = useState<Array<{
    id: string;
    slotNumber: string;
    vehicleType: string;
    status: string;
    monthlyFee: number;
    allocatedTenantId?: string;
    propertyName?: string;
  }>>([]);

  useEffect(() => {
    let active = true;
    const token = typeof window !== 'undefined'
      ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
      : null;
    if (!token) return;
    fetch('/api/parking', {
      headers: { 'Authorization': `Bearer ${token}` },
      cache: 'no-store'
    })
      .then(r => r.json())
      .then(json => {
        if (active && json?.success && Array.isArray(json.data)) {
          setTenantParkingSlots(json.data);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [currentUser?.id]);

  const unitBill = isDemoTenant
    ? electricityBills.find(b => b.unitNumber === '302')
    : (currentTenant
        ? electricityBills.find(b =>
            (b.propertyId === currentTenant.propertyId &&
              (b.unitNumber || '').trim().toLowerCase() === (currentTenant.unitNumber || '').trim().toLowerCase()) ||
            (b.roommateGroupId && currentTenant.roommateGroupId && b.roommateGroupId === currentTenant.roommateGroupId) ||
            (b.tenantId && (b.tenantId === currentTenant.id || (currentTenant.userId && b.tenantId === currentTenant.userId))) ||
            (Array.isArray(b.sharedWithTenants) && (b.sharedWithTenants.includes(currentTenant.id) || (currentTenant.userId ? b.sharedWithTenants.includes(currentTenant.userId) : false)))
          )
        : null);

  const renderConnectModal = () => {
    if (!isConnectModalOpen) return null;

    const handleDocumentAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!e.target.files || e.target.files.length === 0) return;
      const newDocs = Array.from(e.target.files).map((file, idx) => ({
        id: `doc-${Date.now()}-${idx}`,
        name: file.name,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        type: 'EKYC_IDENTITY',
        uploadDate: new Date().toISOString().split('T')[0]
      }));
      setConnectForm(prev => ({ ...prev, documents: [...prev.documents, ...newDocs] }));
      setConnectValidationError('');
    };

    const handleAttachSampleDocs = () => {
      const sampleDocs = [
        {
          id: `doc-${Date.now()}-1`,
          name: 'Aadhaar_Card_eKYC_Verified.pdf',
          size: '420.5 KB',
          type: 'EKYC_IDENTITY',
          uploadDate: new Date().toISOString().split('T')[0]
        },
        {
          id: `doc-${Date.now()}-2`,
          name: 'PAN_Card_ITD_Verified.pdf',
          size: '285.0 KB',
          type: 'EKYC_IDENTITY',
          uploadDate: new Date().toISOString().split('T')[0]
        }
      ];
      setConnectForm(prev => ({
        ...prev,
        aadhaarNumber: prev.aadhaarNumber || '5481 9028 1142',
        panNumber: prev.panNumber || 'BLRPS9912A',
        documents: [...prev.documents, ...sampleDocs]
      }));
      setConnectValidationError('');
    };

    const removeDoc = (id: string) => {
      setConnectForm(prev => ({
        ...prev,
        documents: prev.documents.filter(d => d.id !== id)
      }));
    };

    const handleInviteInputChange = (input: string) => {
      setConnectForm(prev => ({ ...prev, ownerIdentifier: input }));
      try {
        if (input.includes('?') || input.includes('invite')) {
          const urlStr = input.startsWith('http') ? input : `http://localhost/${input.replace(/^\/?/, '')}`;
          const url = new URL(urlStr);
          const params = url.searchParams;

          const pId = params.get('propertyId') || '';
          const pName = params.get('propertyName') || '';
          const uNum = params.get('unitNumber') || '';
          const rent = Number(params.get('rent')) || 0;
          const dep = Number(params.get('deposit')) || 0;
          const type = (params.get('type') as TenancyType) || 'Residential';
          const oId = params.get('ownerId') || '';
          const oEmail = params.get('ownerEmail') || '';
          const hasFood = type === 'PG' && params.get('includeFoodPlan') === 'true';

          if (pName || pId || rent > 0) {
            setConnectForm(prev => ({
              ...prev,
              propertyId: pId || prev.propertyId,
              propertyName: pName || prev.propertyName,
              unitNumber: uNum || prev.unitNumber,
              monthlyRent: rent > 0 ? rent : prev.monthlyRent,
              depositAmount: dep > 0 ? dep : (rent > 0 ? rent * 2 : prev.depositAmount),
              tenancyType: type,
              includeFoodPlan: hasFood,
              ownerEmail: oEmail || prev.ownerEmail,
              ownerIdentifier: oEmail || oId || prev.ownerIdentifier
            }));
            if (pName) setPropertySearchQuery(pName);
            setActiveTenancyType(type);
          }
        } else if (input.trim().length >= 2) {
          // Allow typing owner email or owner ID directly to show their registered properties
          const matchedOwner = (users || []).find(
            u =>
              u.id.toLowerCase() === input.trim().toLowerCase() ||
              (u.email && u.email.toLowerCase() === input.trim().toLowerCase())
          );
          if (matchedOwner) {
            setConnectForm(prev => ({
              ...prev,
              ownerEmail: matchedOwner.email || prev.ownerEmail
            }));
          }
          if (!connectForm.propertyId) {
            setShowPropertyResults(true);
          }
        }
      } catch (e) {}
    };

    const handleConnectSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setConnectValidationError('');

      // Strictly require a valid listed property before sending a connection request
      const matchedProp = mergedCatalogProperties.find(
        p => (connectForm.propertyId && p.id === connectForm.propertyId) ||
             (connectForm.propertyName && connectForm.propertyName.toLowerCase() !== 'property' && p.name.toLowerCase() === connectForm.propertyName.toLowerCase())
      );
      if (!matchedProp) {
        setConnectValidationError('No listed property selected. Please search and select an actual listed property (owners with zero listed properties cannot receive connection requests).');
        return;
      }

      if (!connectForm.unitNumber.trim()) {
        setConnectValidationError('Please enter a valid unit, flat, room, or bed number.');
        return;
      }

      if (!Number(connectForm.monthlyRent) || Number(connectForm.monthlyRent) <= 0) {
        setConnectValidationError('Please enter a valid monthly rent greater than ₹0.');
        return;
      }

      if (Number(connectForm.depositAmount) < 0) {
        setConnectValidationError('Security deposit cannot be negative.');
        return;
      }

      if (!connectForm.leaseStartDate) {
        setConnectValidationError('Please choose a valid lease start date.');
        return;
      }

      const effectiveAadhaar = connectForm.aadhaarNumber || aadhaarNumber;
      const effectivePan = connectForm.panNumber || panNumber;

      const rawAadhaar = effectiveAadhaar.replace(/[\s\-]/g, '');
      if (!/^\d{12}$/.test(rawAadhaar)) {
        setConnectValidationError('Mandatory eKYC: Please enter a valid 12-digit Aadhaar number or complete Digital KYC verification first.');
        return;
      }

      const rawPan = effectivePan.trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(rawPan)) {
        setConnectValidationError('Mandatory eKYC: Please enter a valid 10-character PAN (e.g. ABCDE1234F).');
        return;
      }

      if (ekycOption === 'UPLOAD_KYC_DOCS' && connectForm.documents.length === 0) {
        setConnectValidationError('Mandatory eKYC: Please upload at least one eKYC identity document (Aadhaar, PAN, Passport, or Voter ID).');
        return;
      }

      const effectiveDocuments =
        connectForm.documents.length > 0
          ? connectForm.documents
          : [
              {
                id: `doc-ekyc-${Date.now()}`,
                name:
                  ekycOption === 'DIGILOCKER_EKYC'
                    ? 'DigiLocker_Aadhaar_PAN_eKYC.pdf'
                    : 'UIDAI_Aadhaar_PAN_eKYC_Verified.pdf',
                size: '310.0 KB',
                type: 'EKYC_IDENTITY',
                uploadDate: new Date().toISOString().split('T')[0]
              }
            ];

      const identifier = connectForm.ownerIdentifier.trim();
      const isEmail = identifier.includes('@');
      const isPhone = /^(\+91[\-\s]?)?[0-9]{10}$/.test(identifier.replace(/[\s\-]/g, '')) || (!isEmail && !identifier.startsWith('usr-') && !identifier.startsWith('owner-') && /\d{6,}/.test(identifier));

      // Resolve ownerId directly from matched property or identifier
      const resolvedOwnerId = matchedProp.ownerId || (!isEmail && !isPhone && identifier ? identifier : undefined);

      setIsSubmittingConnect(true);
      try {
        const res = await createTenantConnectionRequest({
          tenantUserId: currentUser.id || 'usr-tenant',
          tenantName: currentUser.name || 'Tenant',
          tenantEmail: currentUser.email || '',
          tenantPhone: (currentUser as any).phone || '+91 98450 11928',
          ownerEmail: isEmail ? identifier : (connectForm.ownerEmail || matchedProp.ownerEmail || undefined),
          ownerPhone: isPhone ? identifier : undefined,
          ownerId: resolvedOwnerId,
          ownerCode: identifier || resolvedOwnerId,
          propertyId: matchedProp.id,
          propertyName: matchedProp.name,
          unitNumber: connectForm.unitNumber.trim(),
          monthlyRent: Number(connectForm.monthlyRent),
          depositAmount: Number(connectForm.depositAmount) || 0,
          leaseStartDate: connectForm.leaseStartDate,
          tenancyType: connectForm.tenancyType,
          depositScheme: 'STANDARD_ADVANCE',
          hasFood: connectForm.tenancyType === 'PG' ? Boolean(connectForm.includeFoodPlan) : false,
          includeFoodPlan: connectForm.tenancyType === 'PG' ? Boolean(connectForm.includeFoodPlan) : false,
          aadhaarNumber: effectiveAadhaar,
          panNumber: rawPan,
          documents: effectiveDocuments.map(d => ({
            id: d.id,
            name: d.name,
            size: d.size,
            date: d.uploadDate || new Date().toISOString().split('T')[0],
            type: d.type
          }))
        });

        if (!res.success) {
          setConnectValidationError(res.error || 'Failed to send connection request. Please try again.');
          return;
        }

        setEkycStatus('Verified');
        setAadhaarNumber(effectiveAadhaar);
        setPanNumber(rawPan);
        setIsConnectModalOpen(false);

        addNotification(
          'Connection & eKYC Sent',
          `Your connection request with verified eKYC (${effectiveDocuments.length} proof(s)) was sent to the landlord. Your Rental Agreement will auto-generate once approved.`,
          'RENT'
        );
      } finally {
        setIsSubmittingConnect(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
            <div>
              <h3 className="text-base font-extrabold text-[#171717]">Connect to Landlord &amp; Complete eKYC</h3>
              <p className="text-xs text-[#546E7A]">Mandatory Digital eKYC &amp; Unit Linking (Agreement Auto-Generated on Connect)</p>
            </div>
            <button onClick={() => setIsConnectModalOpen(false)} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
              <X className="h-5 w-5" />
            </button>
          </div>

          {connectValidationError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{connectValidationError}</span>
            </div>
          )}

          <form onSubmit={handleConnectSubmit} className="space-y-4 text-xs">
            {/* Landlord Invite Link or Code (Owner Initiated) */}
            <div>
              <label className="block text-[#171717] font-bold mb-1">
                Landlord Invite Link / Code / Owner ID <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Paste landlord invite link (e.g. /invite?propertyId=...) or enter owner email"
                value={connectForm.ownerIdentifier}
                onChange={(e) => handleInviteInputChange(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
              />
              <span className="text-[10px] text-[#546E7A] mt-0.5 block">
                Paste the invite link shared by your property owner via WhatsApp/SMS to auto-lock the authorized rent and unit.
              </span>
            </div>

            {/* Verified Invitation Terms Card if Property or Rent Detected */}
            {connectForm.propertyName && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 bg-emerald-200/60 px-2 py-0.5 rounded-md">
                    ✓ Landlord-Authorized Lease Terms
                  </span>
                  <span className="text-[10px] font-bold text-emerald-800">Verified by Owner</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-slate-800">
                  <div>Property: <b className="text-slate-900">{connectForm.propertyName}</b></div>
                  <div>Unit / Bed: <b className="text-slate-900">{connectForm.unitNumber || 'Assigned by Landlord'}</b></div>
                  <div>Monthly Rent: <b className="text-emerald-900">₹{connectForm.monthlyRent.toLocaleString('en-IN')}</b></div>
                  <div>Advance Deposit: <b className="text-slate-900">₹{connectForm.depositAmount.toLocaleString('en-IN')}</b></div>
                  <div>Category: <b className="text-slate-900">{connectForm.tenancyType}</b></div>
                  <div>Mess/Food: <b className="text-slate-900">{connectForm.includeFoodPlan ? 'Included' : 'Not Included'}</b></div>
                </div>
              </div>
            )}

            {/* Property Search & Selection (Supports property name, city, owner ID, or owner email) */}
            <div>
              <label className="block text-[#171717] font-bold mb-1">
                Property / Campus Name <span className="text-[#546E7A] font-normal text-[11px]">(Search registered properties by name, owner ID, or owner email)</span>
              </label>

              {connectForm.propertyId ? (
                <div className="p-3 mb-2 rounded-2xl bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-2 shadow-2xs">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <Building2 className="h-4 w-4 text-emerald-700 shrink-0" />
                    <div>
                      <div className="font-black text-[#171717] text-xs truncate">
                        {connectForm.propertyName}
                      </div>
                      <div className="text-[10px] text-[#546E7A]">
                        Property ID: <span className="font-mono font-bold text-[#171717]">{connectForm.propertyId}</span>
                        {connectForm.ownerEmail ? ` • Owner: ${connectForm.ownerEmail}` : (connectForm.ownerIdentifier ? ` • Owner ID: ${connectForm.ownerIdentifier}` : '')}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setConnectForm(prev => ({ ...prev, propertyId: '', propertyName: '' }));
                      setPropertySearchQuery('');
                      setShowPropertyResults(true);
                    }}
                    className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 underline shrink-0 cursor-pointer px-2 py-1"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-[#546E7A] pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Type property name, city, owner ID, or owner email..."
                      value={propertySearchQuery}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPropertySearchQuery(val);
                        setConnectForm(prev => ({ ...prev, propertyName: val, propertyId: '' }));
                        setShowPropertyResults(true);
                      }}
                      onFocus={() => setShowPropertyResults(true)}
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium text-xs focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    />
                  </div>

                  {showPropertyResults && (propertySearchQuery.trim().length > 0 || (connectForm.ownerIdentifier.trim().length >= 2 && !connectForm.ownerIdentifier.includes('?'))) && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto bg-white rounded-xl border border-[#D2DDD7] shadow-xl divide-y divide-[#E8F0EC]">
                      {isSearchingProperties && filteredSearchProperties.length === 0 ? (
                        <div className="p-3 text-center text-xs text-[#546E7A]">
                          Fetching registered properties...
                        </div>
                      ) : filteredSearchProperties.length > 0 ? (
                        filteredSearchProperties.map(p => {
                          const ownerMeta = p.ownerId ? ownerLookupById.get(p.ownerId) : undefined;
                          const resolvedOwnerEmail = p.ownerEmail || ownerMeta?.email || '';
                          const resolvedOwnerName = p.ownerName || ownerMeta?.name || p.portfolio || '';
                          return (
                            <div
                              key={p.id}
                              onClick={() => {
                                const autoTenancy: TenancyType = (p.type?.toLowerCase().includes('pg') || p.type?.toLowerCase().includes('co-living') || p.type?.toLowerCase().includes('hostel'))
                                  ? 'PG'
                                  : (p.type?.toLowerCase().includes('commercial') || p.type?.toLowerCase().includes('office'))
                                    ? 'Commercial'
                                    : 'Residential';

                                const propRent = Number(p.expectedMonthlyRent) || (p.units && p.units.length > 0 && Number(p.units[0].rentAmount)) || 10000;
                                const propDeposit = propRent * 2;

                                setConnectForm(prev => ({
                                  ...prev,
                                  propertyId: p.id,
                                  propertyName: p.name,
                                  tenancyType: autoTenancy,
                                  monthlyRent: propRent,
                                  depositAmount: propDeposit,
                                  includeFoodPlan: false,
                                  ownerEmail: resolvedOwnerEmail || prev.ownerEmail,
                                  ownerIdentifier: resolvedOwnerEmail || p.ownerId || prev.ownerIdentifier || 'Landlord'
                                }));
                                setActiveTenancyType(autoTenancy);
                                setPropertySearchQuery(p.name);
                                setShowPropertyResults(false);
                              }}
                              className="p-2.5 hover:bg-[#F7F8F6] cursor-pointer transition flex items-center justify-between gap-2"
                            >
                              <div className="overflow-hidden">
                                <div className="font-bold text-xs text-[#171717] truncate">{p.name}</div>
                                <div className="text-[10px] text-[#546E7A] truncate">
                                  {p.address || p.city} • {p.city}
                                  {resolvedOwnerEmail ? ` • ${resolvedOwnerEmail}` : ''}
                                  {p.ownerId ? ` • ID: ${p.ownerId}` : ''}
                                  {resolvedOwnerName ? ` (${resolvedOwnerName})` : ''}
                                </div>
                              </div>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] font-bold shrink-0">
                                {p.type || 'Residential'}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-3 text-center text-xs text-[#546E7A]">
                          No registered properties found matching &ldquo;{propertySearchQuery || connectForm.ownerIdentifier}&rdquo;.
                          <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                            Connection requires a listed property. Ask the owner to add &amp; list their property first.
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Tenancy Type */}
            <div>
              <label className="block text-[#171717] font-bold mb-1">
                Tenancy Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={connectForm.tenancyType}
                onChange={(e) => {
                  const newType = e.target.value as 'PG' | 'Residential' | 'Commercial';
                  setConnectForm({ ...connectForm, tenancyType: newType });
                  setActiveTenancyType(newType);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
              >
                <option value="PG">PG &amp; Co-Living (Hostel / Bed / Shared Room)</option>
                <option value="Residential">Residential (Apartment / Flat / Independent Home)</option>
                <option value="Commercial">Commercial (Office Space / Retail Shop / Warehouse)</option>
              </select>
            </div>

            {connectForm.tenancyType === 'PG' && (
              <div className="p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] flex items-center justify-between">
                <div>
                  <div className="font-bold text-[#171717] text-xs">Include Mess &amp; Daily Meals</div>
                  <div className="text-[10px] text-[#546E7A]">Optional — confirm meal availability &amp; pricing with the property owner</div>
                </div>
                <input
                  type="checkbox"
                  checked={connectForm.includeFoodPlan}
                  onChange={(e) => setConnectForm({ ...connectForm, includeFoodPlan: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#06110c] cursor-pointer"
                />
              </div>
            )}

            {/* Unit & Lease Date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[#171717] font-bold mb-1">
                  Unit / Flat / Room <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 302 or Bed A-1"
                  value={connectForm.unitNumber}
                  onChange={(e) => setConnectForm({ ...connectForm, unitNumber: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
                />
              </div>
              <div>
                <label className="block text-[#171717] font-bold mb-1">Lease Start Date</label>
                <input
                  type="date"
                  value={connectForm.leaseStartDate}
                  onChange={(e) => setConnectForm({ ...connectForm, leaseStartDate: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
                />
              </div>
            </div>

            {/* Rent & Security Deposit (Escrow) */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[#171717] font-bold mb-1">Monthly Rent (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 15000"
                  value={connectForm.monthlyRent ? String(connectForm.monthlyRent) : ''}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
                    const val = clean === '' ? 0 : Number(clean);
                    setConnectForm(prev => ({ ...prev, monthlyRent: val, depositAmount: val * 2 }));
                  }}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-bold font-tabular"
                />
              </div>
              <div>
                <label className="block text-[#171717] font-bold mb-1">
                  Security Deposit (₹)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 30000"
                  value={connectForm.depositAmount ? String(connectForm.depositAmount) : ''}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
                    setConnectForm({ ...connectForm, depositAmount: clean === '' ? 0 : Number(clean) });
                  }}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-bold font-tabular"
                />
              </div>
            </div>

            {/* MANDATORY eKYC SECTION */}
            <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-black text-[#171717]">
                  <Fingerprint className="h-4 w-4 text-[#06110c]" />
                  <span>Mandatory Resident eKYC</span>
                </div>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  UIDAI &amp; ITD Mandated
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#546E7A] font-bold mb-1">
                    Aadhaar Number (12 Digits) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={14}
                    placeholder="XXXX XXXX XXXX"
                    value={connectForm.aadhaarNumber}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^\d]/g, '').slice(0, 12);
                      const formatted = val.replace(/(\d{4})/g, '$1 ').trim();
                      setConnectForm({ ...connectForm, aadhaarNumber: formatted });
                    }}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-mono font-bold"
                  />
                  <span className="text-[10px] text-[#546E7A] mt-0.5 block">12-digit Indian Aadhaar</span>
                </div>

                <div>
                  <label className="block text-[#546E7A] font-bold mb-1">
                    PAN Card (10 Characters) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="e.g. ABCDE1234F"
                    value={connectForm.panNumber}
                    onChange={(e) => setConnectForm({ ...connectForm, panNumber: e.target.value.toUpperCase().trim() })}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-mono font-bold uppercase"
                  />
                  <span className="text-[10px] text-[#546E7A] mt-0.5 block">10-digit Permanent Account Number</span>
                </div>
              </div>
            </div>

            {/* eKYC VERIFICATION OPTIONS & IDENTITY PROOF (Agreement generated automatically on approval) */}
            <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1.5 font-black text-[#171717]">
                  <ShieldCheck className="h-4 w-4 text-[#06110c]" />
                  <span>eKYC Verification Options <span className="text-rose-500">*</span></span>
                </div>
                <button
                  type="button"
                  onClick={handleAttachSampleDocs}
                  className="text-[11px] font-bold text-[#06110c] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <Sparkles className="h-3 w-3 text-[#a31c1b]" />
                  <span>+ Auto-attach Sample eKYC Docs</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEkycOption('UIDAI_AADHAAR_PAN');
                    setConnectValidationError('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    ekycOption === 'UIDAI_AADHAAR_PAN'
                      ? 'bg-[#E8F0EC] border-[#06110c] ring-1 ring-[#06110c]'
                      : 'bg-white border-[#D2DDD7] hover:border-[#06110c]/50'
                  }`}
                >
                  <div className="font-extrabold text-[11px] text-[#171717]">UIDAI Aadhaar &amp; PAN</div>
                  <div className="text-[10px] text-[#546E7A] mt-0.5">Instant Aadhaar + PAN eKYC verification</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEkycOption('DIGILOCKER_EKYC');
                    setConnectValidationError('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    ekycOption === 'DIGILOCKER_EKYC'
                      ? 'bg-[#E8F0EC] border-[#06110c] ring-1 ring-[#06110c]'
                      : 'bg-white border-[#D2DDD7] hover:border-[#06110c]/50'
                  }`}
                >
                  <div className="font-extrabold text-[11px] text-[#171717]">DigiLocker eKYC</div>
                  <div className="text-[10px] text-[#546E7A] mt-0.5">Fetch verified Aadhaar &amp; PAN pull</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEkycOption('UPLOAD_KYC_DOCS');
                    setConnectValidationError('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    ekycOption === 'UPLOAD_KYC_DOCS'
                      ? 'bg-[#E8F0EC] border-[#06110c] ring-1 ring-[#06110c]'
                      : 'bg-white border-[#D2DDD7] hover:border-[#06110c]/50'
                  }`}
                >
                  <div className="font-extrabold text-[11px] text-[#171717]">Upload KYC ID</div>
                  <div className="text-[10px] text-[#546E7A] mt-0.5">Aadhaar, PAN, Passport or Voter ID</div>
                </button>
              </div>

              {/* Optional / Supporting eKYC Document Upload Dropzone */}
              <label className="border-2 border-dashed border-[#D2DDD7] hover:border-[#06110c] rounded-2xl p-3.5 text-center block cursor-pointer transition bg-white">
                <UploadCloud className="h-5 w-5 text-[#06110c] mx-auto mb-1" />
                <span className="font-bold text-[#171717] block text-xs">
                  {ekycOption === 'UPLOAD_KYC_DOCS' ? 'Upload Mandatory KYC Identity Proof' : 'Upload Supporting eKYC Document (Optional)'}
                </span>
                <span className="text-[10px] text-[#546E7A] block">Upload Aadhaar Card, PAN Card, Passport, Voter ID, or Driving License (PDF, PNG, JPG)</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                  onChange={handleDocumentAdd}
                  className="hidden"
                />
              </label>

              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-semibold flex items-center gap-2">
                <FileText className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                <span>No rental agreement upload required — your Digital Rental Agreement will be generated automatically once the owner connects.</span>
              </div>

              {/* Attached eKYC Documents List */}
              {connectForm.documents.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-[#546E7A]">Attached eKYC Proofs ({connectForm.documents.length}):</div>
                  {connectForm.documents.map((doc) => (
                    <div key={doc.id} className="p-2.5 rounded-xl bg-white border border-[#D2DDD7] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 overflow-hidden">
                        <FileText className="h-4 w-4 text-[#06110c] shrink-0" />
                        <span className="font-bold text-[#171717] truncate text-[11px]">{doc.name}</span>
                        <span className="text-[10px] text-[#546E7A] shrink-0">({doc.size})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeDoc(doc.id)}
                        className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer shrink-0"
                        title="Remove Document"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmittingConnect}
              className="w-full py-3.5 rounded-full bg-[#06110c] hover:bg-[#171717] disabled:opacity-50 text-white font-black text-xs transition shadow-md cursor-pointer mt-2 flex items-center justify-center gap-2"
            >
              <ShieldCheck className="h-4 w-4 text-[#a31c1b]" />
              <span>{isSubmittingConnect ? 'Verifying & Sending...' : 'Verify eKYC & Send Connection Request'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  };

  // If new tenant is not assigned to any property yet, show dedicated unassigned onboarding dashboard
  if (!currentTenant) {
    return (
      <div className="space-y-6 pb-12 font-sans text-[#171717]">
        {/* Unassigned Greeting Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#D2DDD7]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#171717]">
                Welcome, {currentUser?.name || 'Resident'}!
              </h1>
              <span className={`text-xs px-3 py-1 rounded-full font-extrabold border flex items-center gap-1 shadow-2xs ${
                ekycStatus === 'Verified' 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300' 
                  : 'bg-[#fbebeb] text-[#7a1413] border-[#f5c2c2]'
              }`}>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{ekycStatus === 'Verified' ? 'eKYC Verified' : 'KYC Pending'}</span>
              </span>
            </div>
            <p className="text-xs text-[#546E7A] mt-1 font-medium">
              Tenant Portal • No active lease assigned yet
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsEKYCModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#E8F0EC] text-[#171717] text-xs font-bold border border-[#D2DDD7] transition shadow-2xs cursor-pointer"
            >
              <Fingerprint className="h-4 w-4 text-[#06110c]" />
              <span>Complete Digital KYC</span>
            </button>
          </div>
        </div>

        {/* Connection Status or Connect Button */}
        {userConnection?.status === 'PENDING_APPROVAL' ? (
          <div className="rounded-3xl bg-[#E8F0EC] border border-[#06110c]/30 p-6 sm:p-8 shadow-sm">
            <div className="max-w-2xl space-y-4">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-amber-500 animate-pulse"></span>
                <span className="text-xs font-black tracking-wide text-amber-900 uppercase">
                  Connection Request Pending Approval
                </span>
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-[#171717]">
                  Connecting to {userConnection.propertyName || 'Property'} • Unit {userConnection.unitNumber}
                </h2>
                <p className="text-xs text-[#546E7A] mt-1 leading-relaxed">
                  Your tenancy connection request has been sent to the property owner ({userConnection.ownerEmail || 'Owner'}). Once verified and approved, your lease ledger, power bills, and keys will activate immediately.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                <div className="p-3 bg-white rounded-xl border border-[#D2DDD7]">
                  <span className="text-[10px] text-[#546E7A] block">Unit Number</span>
                  <span className="font-bold text-[#171717]">{userConnection.unitNumber}</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-[#D2DDD7]">
                  <span className="text-[10px] text-[#546E7A] block">Monthly Rent</span>
                  <span className="font-bold text-[#06110c] font-tabular">₹{userConnection.monthlyRent?.toLocaleString('en-IN')}</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-[#D2DDD7]">
                  <span className="text-[10px] text-[#546E7A] block">Security Deposit</span>
                  <span className="font-bold text-[#171717] font-tabular">₹{userConnection.depositAmount?.toLocaleString('en-IN')}</span>
                </div>
                <div className="p-3 bg-white rounded-xl border border-[#D2DDD7]">
                  <span className="text-[10px] text-[#546E7A] block">Lease Start</span>
                  <span className="font-bold text-[#171717]">{userConnection.leaseStartDate}</span>
                </div>
              </div>

              {(userConnection.tenantUserId === currentUser?.id ||
                (currentUser?.email && userConnection.tenantEmail?.toLowerCase() === currentUser.email.toLowerCase())) && (
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await cancelTenantConnectionRequest(userConnection.id);
                    }}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel / Remove Request</span>
                  </button>
                  <span className="text-[11px] text-[#546E7A]">
                    Only you can cancel this pending request before owner approval.
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : userConnection?.status === 'REJECTED' ? (
          <div className="rounded-3xl bg-rose-50 border border-rose-200 p-6 sm:p-8 shadow-sm">
            <div className="max-w-2xl space-y-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-700" />
                <span className="text-xs font-black tracking-wide text-rose-900 uppercase">
                  Connection Request Declined
                </span>
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-[#171717]">
                  Request to {userConnection.propertyName || 'Property'} • Unit {userConnection.unitNumber} was declined
                </h2>
                <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                  The property owner declined this connection request. You can remove it and submit a new request with updated details.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await cancelTenantConnectionRequest(userConnection.id);
                  }}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Dismiss &amp; Remove</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await cancelTenantConnectionRequest(userConnection.id);
                    setIsConnectModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition cursor-pointer"
                >
                  Send New Request
                </button>
              </div>
            </div>
          </div>
        ) : ((userConnection?.status === 'MOVED_OUT') || pastTenant) ? (
          <div className="rounded-3xl bg-white border border-[#D2DDD7] p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full inline-block">
                  ✓ Tenancy Concluded &amp; Ledger Settled
                </span>
                <h2 className="text-xl font-black text-[#171717]">
                  Lease Vacated: {pastTenant?.propertyName || userConnection?.propertyName || 'Staywise Property'} • Unit {pastTenant?.unitNumber || userConnection?.unitNumber || '101'}
                </h2>
                <p className="text-xs text-[#546E7A]">
                  Your landlord finalized the tenancy move-out. Last month rent was settled directly from your security deposit held in escrow.
                </p>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            </div>

            {/* Advance Reconciliation Ledger */}
            {(() => {
              const depositHeld = pastTenant?.depositPaid || (pastTenant?.monthlyRent ? pastTenant.monthlyRent * 2 : 20000);
              const lastRent = pastTenant?.monthlyRent || 10000;
              const refundAmount = userConnection?.depositSettledAmount ?? Math.max(0, depositHeld - lastRent);

              return (
                <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-700">
                    <span>1. Security Deposit / Advance Held:</span>
                    <span className="font-black text-slate-900">₹{depositHeld.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-slate-700">
                    <span>2. Deduct Last Month Rent (Auto-Settled):</span>
                    <span className="font-black text-rose-600">- ₹{lastRent.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="pt-2 border-t border-[#D2DDD7] flex items-center justify-between font-black text-sm">
                    <span className="text-emerald-800">3. Net Refund Dispatched to Resident Bank:</span>
                    <span className="text-emerald-800 text-base font-black">₹{refundAmount.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="pt-1 flex items-center justify-between font-bold text-[11px] text-slate-500">
                    <span>Outstanding Rent Balance:</span>
                    <span className="text-emerald-700 font-black">₹0.00 (All dues cleared — No rent payable)</span>
                  </div>
                  {userConnection?.refundTxnRef && (
                    <div className="pt-2 border-t border-dashed border-[#D2DDD7] grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      <div className="text-slate-600">
                        Transaction Ref: <b className="font-mono text-slate-900">{userConnection.refundTxnRef}</b>
                      </div>
                      <div className="text-slate-600 sm:text-right">
                        Method: <b className="text-emerald-800">
                          {userConnection.settledBy === 'ADMIN_ESCROW_RESOLUTION'
                            ? 'Admin Escrow Resolution'
                            : userConnection.settledBy === 'AUTO_SLA_EXPIRY'
                            ? 'Auto-SLA Escrow Release'
                            : 'Owner Instant Settlement'}
                        </b>
                      </div>
                      {userConnection.refundDestination && (
                        <div className="text-slate-600 sm:col-span-2">
                          Dispatched To: <b className="text-slate-900">{userConnection.refundDestination}</b>
                          {userConnection.refundSettledAt && (
                            <span className="text-slate-500"> • {new Date(userConnection.refundSettledAt).toLocaleString('en-IN')}</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="pt-2 flex flex-wrap items-center gap-3">
              {ekycStatus === 'Verified' ? (
                <button
                  onClick={() => setIsConnectModalOpen(true)}
                  className="px-6 py-3 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-2"
                >
                  <Home className="h-4 w-4 text-emerald-400" />
                  <span>+ Connect via Landlord Invite Link</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    addNotification('eKYC Required', 'Please complete your resident digital eKYC before connecting with a landlord.', 'SYSTEM');
                    setIsEKYCModalOpen(true);
                  }}
                  className="px-6 py-3 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-2"
                >
                  <Lock className="h-4 w-4 text-amber-400" />
                  <span>Complete eKYC to Connect Landlord</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-white border border-[#D2DDD7] p-6 sm:p-8 shadow-sm">
            <div className="max-w-2xl space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-[#E8F0EC] text-[#06110c] border border-[#06110c]/20 flex items-center justify-center">
                <Home className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-black text-[#171717]">Connect with Your Landlord (Invite-Only)</h2>
                <p className="text-xs text-[#546E7A] mt-1.5 leading-relaxed">
                  In Staywise, leases are initiated by property owners to ensure guaranteed rent accuracy, exact unit allocation, and verified legal security. Ask your landlord to share their Staywise Invite Link or Code with you.
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                {ekycStatus === 'Verified' ? (
                  <button
                    onClick={() => setIsConnectModalOpen(true)}
                    className="px-6 py-3 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-2"
                  >
                    <Home className="h-4 w-4 text-emerald-400" />
                    <span>+ Enter Landlord Invite Link / Code</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      addNotification('eKYC Required', 'Please complete your resident digital eKYC before connecting with a landlord.', 'SYSTEM');
                      setIsEKYCModalOpen(true);
                    }}
                    className="px-6 py-3 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-2"
                  >
                    <Lock className="h-4 w-4 text-amber-400" />
                    <span>Complete eKYC to Connect with Owner</span>
                  </button>
                )}
                <div className="p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs text-[#171717] font-bold flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[#06110c]" />
                  <span className="text-[#546E7A] font-normal">Resident:</span>
                  <span className="font-black text-[#171717]">
                    {currentUser?.name || users?.find(u => u.id === currentUser?.id || (currentUser?.email && u.email?.toLowerCase() === currentUser?.email?.toLowerCase()))?.name || 'Resident'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3 Onboarding Steps */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className={`rounded-2xl p-5 space-y-2.5 transition border ${
            ekycStatus === 'Verified'
              ? 'bg-emerald-50/40 border-emerald-300 shadow-2xs'
              : 'bg-white border-[#D2DDD7]'
          }`}>
            <div className={`h-9 w-9 rounded-xl flex items-center justify-center font-bold text-xs ${
              ekycStatus === 'Verified'
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                : 'bg-[#E8F0EC] text-[#06110c]'
            }`}>
              {ekycStatus === 'Verified' ? <CheckCircle2 className="h-5 w-5" /> : '1'}
            </div>
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-[#171717]">Quick Identity Verification</h3>
              {ekycStatus === 'Verified' && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                  Verified ✓
                </span>
              )}
            </div>
            <p className="text-xs text-[#546E7A]">
              {ekycStatus === 'Verified'
                ? `Aadhaar (${aadhaarNumber ? '•••• ' + aadhaarNumber.slice(-4) : 'Linked'}) & PAN (${panNumber ? panNumber.slice(0, 2) + '••••' + panNumber.slice(-2) : 'Linked'}) verified. You are authorized to connect with any landlord.`
                : 'Verify your Aadhaar and PAN so your landlord can prepare your rental agreement without paperwork.'}
            </p>
            <button
              onClick={() => setIsEKYCModalOpen(true)}
              className={`text-xs font-bold pt-1 inline-flex items-center gap-1 cursor-pointer hover:underline ${
                ekycStatus === 'Verified' ? 'text-emerald-700' : 'text-[#06110c]'
              }`}
            >
              <span>{ekycStatus === 'Verified' ? 'View / Update KYC Details →' : 'Verify identity now →'}</span>
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[#D2DDD7] p-5 space-y-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs">
              2
            </div>
            <h3 className="font-extrabold text-sm text-[#171717]">Rent Protect Guarantee</h3>
            <p className="text-xs text-[#546E7A]">
              Partner-backed rental guarantee protection for eligible leases and documented move-ins.
            </p>
            <button
              onClick={() => setActiveView('rent_protect')}
              className="text-xs font-bold text-[#06110c] hover:underline pt-1 inline-flex items-center gap-1 cursor-pointer"
            >
              Open Rent Protect →
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[#D2DDD7] p-5 space-y-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#fbebeb] text-[#7a1413] flex items-center justify-center font-bold text-xs">
              3
            </div>
            <h3 className="font-extrabold text-sm text-[#171717]">WisePoints Rent Rewards</h3>
            <p className="text-xs text-[#546E7A]">
              Earn WisePoints on every on-time rent payment. Redeem for rent discounts, home deep cleaning, and local perks.
            </p>
            <button
              onClick={() => setActiveView('rewards')}
              className="text-xs font-bold text-[#7a1413] hover:underline pt-1 inline-flex items-center gap-1 cursor-pointer"
            >
              Open Rewards Wallet ({rewardsAccount?.currentBalance ?? 650} pts) →
            </button>
          </div>
        </div>

        {/* Digital ID & KYC Modal */}
        {isEKYCModalOpen && (
          <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
                <div className="flex items-center gap-2">
                  <Fingerprint className="h-5 w-5 text-[#06110c]" />
                  <h3 className="font-extrabold text-base text-[#171717]">Resident Digital KYC</h3>
                </div>
                <button onClick={() => { setIsEKYCModalOpen(false); setEkycError(''); }} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEkyc} className="space-y-3.5 text-xs">
                {ekycError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>{ekycError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Aadhaar Number (12 Digits)</label>
                  <input
                    type="text"
                    maxLength={14}
                    placeholder="XXXX XXXX XXXX"
                    value={aadhaarNumber}
                    onChange={e => {
                      const val = e.target.value.replace(/[^\d]/g, '').slice(0, 12);
                      const formatted = val.replace(/(\d{4})/g, '$1 ').trim();
                      setAadhaarNumber(formatted);
                    }}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Permanent Account Number (PAN)</label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="e.g. ABCDE1234F"
                    value={panNumber}
                    onChange={e => setPanNumber(e.target.value.toUpperCase().trim().slice(0, 10))}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold font-mono uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    required
                  />
                </div>

                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Instant UIDAI OTP & NSDL verification will link your lease legally.</span>
                </div>

                <button
                  type="submit"
                  disabled={isSavingEkyc}
                  className="w-full py-3 rounded-full bg-[#06110c] text-white font-bold text-xs hover:bg-[#171717] disabled:opacity-50 transition shadow-md cursor-pointer"
                >
                  {isSavingEkyc ? 'Verifying KYC...' : 'Verify & Save KYC'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Connect to Landlord Modal */}
        {renderConnectModal()}
      </div>
    );
  }

  // Active / Assigned Tenant View
  // Tenancy Category fetched from Database (tenants.tenancy_type or connection request or property)
  const tenantProperty = properties.find(p => 
    (currentTenant?.propertyId && p.id === currentTenant.propertyId) ||
    (currentTenant?.propertyName && p.name.toLowerCase() === currentTenant.propertyName.toLowerCase())
  );
  const tenantSharePct = Number(currentTenant.rentSharePercentage) || 100;
  const fullPropMaintenance = Math.max(0, Number(tenantProperty?.maintenanceFee || 0));
  const effectiveMaintenance = pendingInvoice && pendingInvoice.camCharges !== undefined
    ? Math.max(0, Number(pendingInvoice.camCharges) || 0)
    : Math.round((fullPropMaintenance * tenantSharePct) / 100);
  const effectiveBaseRent = Number(pendingInvoice?.baseRent ?? currentTenant.monthlyRent ?? 0) || 0;
  const rentAmount = pendingInvoice
    ? (Number(pendingInvoice.totalAmount) || (effectiveBaseRent + effectiveMaintenance))
    : (effectiveBaseRent + effectiveMaintenance);

  const dbTenancyType = String(
    currentTenant?.tenancyType ||
    userConnection?.tenancyType ||
    activeTenancyType ||
    (tenantProperty?.type?.toLowerCase().includes('pg') || tenantProperty?.type?.toLowerCase().includes('co-living') || tenantProperty?.type?.toLowerCase().includes('hostel') ? 'PG' :
     tenantProperty?.type?.toLowerCase().includes('commercial') || tenantProperty?.type?.toLowerCase().includes('office') || tenantProperty?.type?.toLowerCase().includes('shop') || tenantProperty?.type?.toLowerCase().includes('warehouse') || tenantProperty?.type?.toLowerCase().includes('industrial') || tenantProperty?.type?.toLowerCase().includes('godown') || tenantProperty?.type?.toLowerCase().includes('retail') || tenantProperty?.type?.toLowerCase().includes('factory') ? 'Commercial' : 'Residential')
  );

  const upperDbTenancy = dbTenancyType.toUpperCase();
  const normalizedCategory: 'PG' | 'Commercial' | 'Residential' =
    upperDbTenancy.includes('PG') || upperDbTenancy.includes('HOSTEL') || upperDbTenancy.includes('CO-LIVING') || upperDbTenancy.includes('COLIVING')
      ? 'PG'
      : upperDbTenancy.includes('COMMERCIAL') ||
        upperDbTenancy.includes('OFFICE') ||
        upperDbTenancy.includes('SHOP') ||
        upperDbTenancy.includes('WAREHOUSE') ||
        upperDbTenancy.includes('INDUSTRIAL') ||
        upperDbTenancy.includes('GODOWN') ||
        upperDbTenancy.includes('RETAIL') ||
        upperDbTenancy.includes('FACTORY')
        ? 'Commercial'
        : 'Residential';

  const isCommercialOrWarehouse = normalizedCategory === 'Commercial';
  const peerSingular = isCommercialOrWarehouse ? 'Partner' : 'Roommate';
  const peerPlural = isCommercialOrWarehouse ? 'Partners' : 'Roommates';
  const isWarehouseTenancy = upperDbTenancy.includes('WAREHOUSE') || upperDbTenancy.includes('GODOWN') || upperDbTenancy.includes('INDUSTRIAL');

  const categoryDetails = {
    PG: {
      label: 'PG & Co-Living',
      badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      icon: <BedDouble className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
    },
    Commercial: {
      label: isWarehouseTenancy ? 'Warehouse / Industrial' : 'Commercial Space',
      badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
      icon: <Building2 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
    },
    Residential: {
      label: 'Residential Flat',
      badgeClass: 'bg-emerald-50 text-[#06110c] border-emerald-200',
      icon: <Home className="h-3.5 w-3.5 text-[#06110c] shrink-0" />
    }
  }[normalizedCategory];

  const isTenantVerificationGateActive =
    !isDemoTenant && tenantBankLoaded && (ekycStatus !== 'Verified' || !tenantBankConfirmed);

  return (
    <div className="space-y-6 pb-12 font-sans text-[#171717]">
      {isTenantVerificationGateActive ? (
        <div className="max-w-2xl mx-auto mt-4 bg-white rounded-3xl border-2 border-amber-300 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-2xl bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                Mandatory Post-Signup Verification
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-[#171717] mt-1">
                Complete Your Verification to Unlock Dashboard
              </h1>
              <p className="text-xs text-[#546E7A] mt-1">
                Finish both tenant verification steps below after account creation. Your full dashboard, lease details, rent payments, and Rent Protection unlock immediately once verified.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              ekycStatus === 'Verified' ? 'bg-emerald-50 border-emerald-200' : 'bg-[#F7F8F6] border-[#D2DDD7]'
            }`}>
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-[#171717] flex items-center gap-2">
                  {ekycStatus === 'Verified' ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> : <Fingerprint className="h-4 w-4 text-amber-700 shrink-0" />}
                  <span>1. Tenant Identity / eKYC (Aadhaar &amp; PAN)</span>
                </div>
                <p className="text-xs text-[#546E7A] mt-0.5">
                  {ekycStatus === 'Verified' ? 'Verified and permanently recorded in database.' : 'Required to verify your identity as a Staywise tenant.'}
                </p>
              </div>
              {ekycStatus !== 'Verified' ? (
                <button
                  type="button"
                  onClick={() => setIsEKYCModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Verify eKYC
                </button>
              ) : (
                <span className="text-xs font-bold text-emerald-700 shrink-0">Completed ✓</span>
              )}
            </div>

            <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              tenantBankConfirmed ? 'bg-emerald-50 border-emerald-200' : 'bg-[#F7F8F6] border-[#D2DDD7]'
            }`}>
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-[#171717] flex items-center gap-2">
                  {tenantBankConfirmed ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> : <CreditCard className="h-4 w-4 text-amber-700 shrink-0" />}
                  <span>2. Bank Account &amp; Auto-Debit Verification</span>
                </div>
                <p className="text-xs text-[#546E7A] mt-0.5">
                  {tenantBankConfirmed ? 'Bank account linked and verified for rent & deposit refunds.' : 'Required for safe deposit refunds and seamless rent auto-debit.'}
                </p>
              </div>
              {!tenantBankConfirmed ? (
                <button
                  type="button"
                  onClick={() => setIsTenantBankModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Verify Bank Account
                </button>
              ) : (
                <span className="text-xs font-bold text-emerald-700 shrink-0">Completed ✓</span>
              )}
            </div>
          </div>

          <div className="text-[11px] text-[#546E7A] flex items-center justify-between pt-2 border-t border-[#EEF2F0]">
            <span>Progress: <b className="text-[#171717]">{[ekycStatus === 'Verified', tenantBankConfirmed].filter(Boolean).length} / 2 completed</b></span>
            <span>Need help? Use the Help &amp; Support tab.</span>
          </div>
        </div>
      ) : (
      <>
      {/* Resident Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-[#D2DDD7]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-[#171717] flex flex-wrap items-center gap-2">
              <span>Welcome home, {currentTenant.name.split(' ')[0]}!</span>
              <span 
                className={`text-xs px-2.5 py-1 rounded-full font-extrabold border inline-flex items-center gap-1.5 shadow-2xs ${categoryDetails.badgeClass}`}
                title={`Tenancy Category: ${categoryDetails.label} (Database Record)`}
              >
                {categoryDetails.icon}
                <span>{categoryDetails.label}</span>
              </span>
            </h1>
            <span className={`text-xs px-2.5 sm:px-3 py-1 rounded-full font-extrabold border flex items-center gap-1 shadow-2xs shrink-0 ${
              ekycStatus === 'Verified' 
                ? 'bg-[#06110c] text-white border-[#06110c]' 
                : 'bg-[#fbebeb] text-[#7a1413] border-[#f5c2c2]'
            }`}>
              <ShieldCheck className="h-3.5 w-3.5 text-[#a31c1b] shrink-0" />
              <span>{ekycStatus === 'Verified' ? 'eKYC Verified' : 'KYC Pending'}</span>
            </span>
          </div>
          <p className="text-xs text-[#546E7A] font-medium">
            Unit {currentTenant.unitNumber}, {currentTenant.propertyName} • Active lease until {currentTenant.leaseEnd || '2027'}
          </p>
        </div>

        {/* Action Buttons: Responsive with small icons on mobile to avoid overflow */}
        <div className="flex items-center gap-1.5 sm:gap-2 self-start sm:self-auto shrink-0">
          {userConnection?.status === 'MOVE_OUT_PENDING' ? (
            <span className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 shadow-2xs shrink-0">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Move-Out Pending Verification</span>
              <span className="sm:hidden text-[11px]">Move-Out Pending</span>
            </span>
          ) : (
            <button
              onClick={() => setIsMoveOutModalOpen(true)}
              className="flex items-center justify-center gap-1.5 h-8 w-8 sm:h-auto sm:w-auto p-0 sm:px-3.5 sm:py-2 rounded-full bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200 transition shadow-2xs cursor-pointer shrink-0"
              title="Request Move-Out"
              aria-label="Request Move-Out"
            >
              <LogOut className="h-4 w-4 shrink-0 text-rose-600" />
              <span className="hidden sm:inline">Request Move-Out</span>
            </button>
          )}
          <button
            onClick={() => setIsEKYCModalOpen(true)}
            className="flex items-center justify-center gap-1.5 h-8 w-8 sm:h-auto sm:w-auto p-0 sm:px-3.5 sm:py-2 rounded-full bg-white hover:bg-[#E8F0EC] text-[#171717] text-xs font-bold border border-[#D2DDD7] transition shadow-2xs cursor-pointer shrink-0"
            title="Digital ID / eKYC"
            aria-label="Digital ID"
          >
            <Fingerprint className="h-4 w-4 text-[#06110c] shrink-0" />
            <span className="hidden sm:inline">Digital ID</span>
          </button>
          <button
            onClick={() => setIsCreateTicketOpen(true)}
            className="flex items-center justify-center gap-1.5 h-8 w-8 sm:h-auto sm:w-auto p-0 sm:px-4 sm:py-2 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0"
            title="Request Repair / Maintenance"
            aria-label="Request Repair"
          >
            <Wrench className="h-4 w-4 text-[#a31c1b] shrink-0" />
            <span className="hidden sm:inline">Request Repair</span>
          </button>
        </div>
      </div>

      {/* Pending Roommate Confirmation Banner (for invited roommate to explicitly verify & accept or decline) */}
      {currentTenant?.status === 'Pending' && (() => {
        const mySharePctConfirm = Number(currentTenant.rentSharePercentage) || 50;
        const unitFullMaint = Math.max(0, Number(tenantProperty?.maintenanceFee || 0));
        const myMaintShareConfirm = pendingInvoice && pendingInvoice.camCharges !== undefined
          ? Number(pendingInvoice.camCharges)
          : Math.round((unitFullMaint * mySharePctConfirm) / 100);
        const myRentShareConfirm = Number(currentTenant.monthlyRent) || 0;
        const handleRoommateDecision = async (action: 'ACCEPT' | 'DECLINE') => {
          try {
            const token = typeof window !== 'undefined'
              ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
              : null;
            const res = await fetch('/api/tenants/roommates/confirm', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {})
              },
              body: JSON.stringify({ roommateTenantId: currentTenant.id, action })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.success) {
              addNotification('Action Failed', data?.error || 'Could not process roommate confirmation.', 'SYSTEM');
              return;
            }
            addNotification(
              action === 'ACCEPT' ? 'Roommate Split Confirmed!' : 'Invitation Declined',
              data.message || (action === 'ACCEPT' ? 'Your split rent & maintenance are now active.' : 'Invitation declined.'),
              'SYSTEM'
            );
            await refreshData();
          } catch {
            addNotification('Network Error', 'Could not reach server to confirm invitation.', 'SYSTEM');
          }
        };
        return (
          <div className="rounded-3xl bg-indigo-50 border-2 border-indigo-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                Verification Required
              </span>
              <h3 className="text-sm font-black text-indigo-950">
                {currentTenant.coTenantName || 'A resident'} invited you as a roommate in {currentTenant.propertyName} • Unit {currentTenant.unitNumber}
              </h3>
              <p className="text-xs text-indigo-900">
                Proposed <b>{mySharePctConfirm}% Split</b>: Rent <b>₹{myRentShareConfirm.toLocaleString('en-IN')}</b>
                {myMaintShareConfirm > 0 && <> + Maintenance <b>₹{myMaintShareConfirm.toLocaleString('en-IN')}</b></>}
                {' '}= <b>₹{(myRentShareConfirm + myMaintShareConfirm).toLocaleString('en-IN')}/mo</b>.
                Splitting takes effect only after you verify and accept.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleRoommateDecision('ACCEPT')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition cursor-pointer"
              >
                ✓ Verify &amp; Accept
              </button>
              <button
                type="button"
                onClick={() => handleRoommateDecision('DECLINE')}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold transition cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        );
      })()}

      {/* Mandatory Security Deposit Payment Banner (Hidden if owner marked Advance Already Paid or refunded) */}
      {currentTenant && (currentTenant.depositPaid || 0) > 0 && currentTenant.depositStatus !== 'PAID' && currentTenant.depositStatus !== 'REFUNDED' && (
        <div className="rounded-3xl bg-rose-50 border-2 border-rose-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-2xl bg-rose-100 text-rose-800 border border-rose-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-rose-950">
                  Mandatory: Pay Security Deposit (₹{Number(currentTenant.depositPaid).toLocaleString('en-IN')})
                </h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-white text-rose-800 border border-rose-300">
                  Deposit Unpaid
                </span>
              </div>
              <p className="text-xs text-rose-900 mt-0.5">
                Your refundable escrow deposit is required to finalize onboarding. Payment is recorded in the Staywise ledger and visible to your owner and admin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              openDepositPayModal(
                currentTenant.depositReimburseStatus === 'REQUESTED' || currentTenant.depositReimburseToTenantId
                  ? 'PRIMARY_ROOMMATE'
                  : 'OWNER_ESCROW'
              )
            }
            className="px-4 py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 self-start sm:self-auto"
          >
            Pay Deposit Now
          </button>
        </div>
      )}

      {/* Mandatory Tenant Bank Account & Auto-Debit Setup Banner */}
      {tenantBankLoaded && (!tenantBankConfirmed || !tenantAutopayEnabled) && (
        <div className="rounded-3xl bg-amber-50 border-2 border-amber-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center shrink-0">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-amber-950">Mandatory: Confirm Bank Account &amp; Auto-Debit</h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                  Required
                </span>
              </div>
              <p className="text-xs text-amber-900 mt-0.5">
                Link your bank account for deposit refunds and activate your rent auto-debit mandate (UPI AutoPay, Card, or eNACH).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsTenantBankModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 self-start sm:self-auto"
          >
            Confirm Bank &amp; Auto-Debit
          </button>
        </div>
      )}

      {/* Move-Out Escrow SLA Protection & New-Owner Freedom Banner */}
      {activeEscrowMoveOutClaim && (() => {
        const deadlineMs = activeEscrowMoveOutClaim.moveOutDeadlineAt
          ? Date.parse(activeEscrowMoveOutClaim.moveOutDeadlineAt)
          : (activeEscrowMoveOutClaim.moveOutRequestedAt
              ? Date.parse(activeEscrowMoveOutClaim.moveOutRequestedAt) + 7 * 24 * 60 * 60 * 1000
              : Date.now() + 7 * 24 * 60 * 60 * 1000);
        const msLeft = deadlineMs - Date.now();
        const isOverdue = msLeft <= 0;
        const daysLeft = Math.max(0, Math.floor(msLeft / (24 * 60 * 60 * 1000)));
        const hrsLeft = Math.max(0, Math.floor((msLeft % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000)));
        const isEscalated = activeEscrowMoveOutClaim.moveOutDisputeStatus === 'ESCALATED';
        const depHeld = currentTenant?.depositStatus === 'PAID'
          ? Number(currentTenant.depositPaid || activeEscrowMoveOutClaim.depositAmount || 0)
          : 0;
        const estUnpaid = currentTenant
          ? invoices
              .filter(i => i.tenantId === currentTenant.id && i.status !== 'Paid')
              .reduce((s, i) => s + Math.max(0, (Number(i.totalAmount) || 0) - (Number(i.paidAmount) || 0)), 0)
          : 0;
        const estRefund = Math.max(0, depHeld - estUnpaid);

        return (
          <div className="rounded-3xl bg-amber-50 border-2 border-amber-300 p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 border border-amber-400">
                    {isEscalated ? 'Escalated — Admin Escrow Active' : isOverdue ? 'SLA Overdue — Eligible for Release' : `Owner SLA: ${daysLeft}d ${hrsLeft}h left`}
                  </span>
                  <span className="text-[10px] font-bold text-slate-600">
                    {activeEscrowMoveOutClaim.propertyName} • Unit {activeEscrowMoveOutClaim.unitNumber}
                  </span>
                </div>
                <h3 className="text-sm font-black text-[#171717]">
                  Move-Out Protected by Staywise Escrow Guarantee
                </h3>
                <p className="text-xs text-amber-950/85 leading-relaxed">
                  Your owner has until <b>{new Date(deadlineMs).toLocaleDateString('en-IN')}</b> to inspect and release your deposit instantly.
                  If they don&apos;t respond, Staywise Admin releases your refund from escrow automatically — and you are <b>NOT locked in</b>: you can connect to a new Staywise owner anytime.
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-amber-200 text-right shrink-0">
                <div className="text-[10px] text-slate-500 font-semibold">Protected Net Refund</div>
                <div className="text-base font-black text-emerald-800 font-tabular">₹{estRefund.toLocaleString('en-IN')}</div>
                <div className="text-[9px] text-slate-500">Held ₹{depHeld.toLocaleString('en-IN')} − Dues ₹{estUnpaid.toLocaleString('en-IN')}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isEscalated ? (
                <span className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Dispute Ticket Open — Admin Reviewing Refund</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await escalateMoveOutRequest(
                      activeEscrowMoveOutClaim.id,
                      `Owner has not accepted move-out request (${activeEscrowMoveOutClaim.moveOutDate || 'N/A'}). Requesting Staywise Admin escrow release of ₹${estRefund.toLocaleString('en-IN')}.`
                    );
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                >
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>Escalate to Admin &amp; Claim Refund</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsConnectModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Home className="h-3.5 w-3.5 text-emerald-400" />
                <span>Connect to New Staywise Owner</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Top 3 Metric Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Metric 1: Monthly Rent */}
        {/* Metric 1: Monthly Rent + Owner Due-Date Advance / Pay Now */}
        {(() => {
          const ownerDueDay = Math.max(1, Math.min(28, Number(currentTenant.rentDueDate || 5)));
          const now = new Date();
          const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          const paidYearMonths = new Set(
            invoices
              .filter(i => matchesCurrentTenancy(i) && i.status === 'Paid' && i.dueDate)
              .map(i => String(i.dueDate).slice(0, 7))
          );
          let nextDue = new Date(now.getFullYear(), now.getMonth(), ownerDueDay);
          // Skip current month if already past due window or already paid, AND skip any future advance-paid month!
          const curMonthKey = `${nextDue.getFullYear()}-${String(nextDue.getMonth() + 1).padStart(2, '0')}`;
          if (paidYearMonths.has(curMonthKey) || now.getDate() > ownerDueDay) {
            nextDue = new Date(now.getFullYear(), now.getMonth() + 1, ownerDueDay);
          }
          for (let step = 0; step < 12; step++) {
            const key = `${nextDue.getFullYear()}-${String(nextDue.getMonth() + 1).padStart(2, '0')}`;
            if (!paidYearMonths.has(key)) break;
            nextDue = new Date(nextDue.getFullYear(), nextDue.getMonth() + 1, ownerDueDay);
          }
          const daysUntilDue = Math.ceil((nextDue.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
          const isDueWindow = daysUntilDue <= 5;
          const nextDueIso = `${nextDue.getFullYear()}-${String(nextDue.getMonth() + 1).padStart(2, '0')}-${String(nextDue.getDate()).padStart(2, '0')}`;
          const nextMonthLabel = nextDue.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
          const nextBillingMonth = nextDue.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

          return (
            <div className="bg-[#E8F0EC] rounded-2xl p-4 border border-[#D2DDD7] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#546E7A]">
                  {pendingInvoice ? 'Your Monthly Rent' : (isDueWindow ? 'Next Rent Due' : 'Current Month Settled')}
                </div>
                <div className="text-xl font-black text-[#171717] mt-0.5 font-tabular">
                  ₹{rentAmount.toLocaleString('en-IN')}
                </div>
                {effectiveMaintenance > 0 && (
                  <span className="text-[10px] font-bold text-emerald-800 block mt-0.5">
                    Rent ₹{effectiveBaseRent.toLocaleString('en-IN')} + Maint. ₹{effectiveMaintenance.toLocaleString('en-IN')}
                  </span>
                )}
                <span className={`text-[10px] font-bold flex items-center gap-1 mt-1 ${
                  pendingInvoice || isDueWindow ? 'text-amber-800' : 'text-emerald-800'
                }`}>
                  <Clock className="h-3 w-3 text-[#a31c1b] shrink-0" />
                  {pendingInvoice
                    ? `Due: ${pendingInvoice.dueDate}`
                    : isDueWindow
                    ? `Due ${nextMonthLabel} (${daysUntilDue <= 0 ? 'Today' : `${daysUntilDue}d left`})`
                    : `Next due: ${nextMonthLabel} (day ${ownerDueDay})`}
                </span>
              </div>
              {pendingInvoice ? (
                <button
                  onClick={() => {
                    setSelectedInvoiceForPay({
                      ...pendingInvoice,
                      tenantName: currentTenant.name,
                      unitNumber: currentTenant.unitNumber,
                      totalAmount: pendingInvoice.totalAmount
                    });
                    setIsPayRentOpen(true);
                  }}
                  className="px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-black shadow-xs transition cursor-pointer shrink-0"
                >
                  Pay Now
                </button>
              ) : (
                <button
                  onClick={() => {
                    setSelectedInvoiceForPay({
                      id: `adv-${currentTenant.id}-${nextDueIso}`,
                      propertyId: currentTenant.propertyId,
                      propertyName: currentTenant.propertyName,
                      tenantId: currentTenant.id,
                      tenantName: currentTenant.name,
                      unitNumber: currentTenant.unitNumber,
                      month: nextBillingMonth,
                      dueDate: nextDueIso,
                      baseRent: effectiveBaseRent,
                      camCharges: effectiveMaintenance,
                      electricityAmount: 0,
                      totalAmount: rentAmount,
                      status: 'Due',
                      isAdvance: !isDueWindow
                    } as any);
                    setIsPayRentOpen(true);
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-black shadow-xs transition cursor-pointer shrink-0 whitespace-nowrap ${
                    isDueWindow
                      ? 'bg-[#06110c] hover:bg-[#171717] text-white'
                      : 'bg-white hover:bg-[#F7F8F6] text-[#06110c] border border-[#06110c]/30'
                  }`}
                >
                  {isDueWindow ? 'Pay Now' : 'Pay in Advance'}
                </button>
              )}
            </div>
          );
        })()}

        {/* Metric 2: Reliability Score */}
        <div className="bg-[#E8F0EC] rounded-2xl p-4 border border-[#D2DDD7] flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-[#546E7A]">Reliability Score</div>
            <div className="text-xl font-black text-[#171717] mt-0.5 font-tabular">
              {currentTenant.reliabilityScore || 96} / 100
            </div>
            <span className="text-[10px] font-bold text-[#06110c] mt-1 block">
              ✓ On-Time Payment Profile
            </span>
          </div>
          <div className="h-10 w-10 rounded-full bg-white border border-[#D2DDD7] text-[#06110c] flex items-center justify-center font-bold shadow-2xs">
            <ShieldCheck className="h-5 w-5 text-[#06110c]" />
          </div>
        </div>

        {/* Metric 3: Resident Points & Rewards */}
        <div 
          onClick={() => setActiveView('rewards')}
          className="bg-[#E8F0EC] hover:bg-[#dce8e1] transition rounded-2xl p-4 border border-[#D2DDD7] flex items-center justify-between cursor-pointer group shadow-2xs"
        >
          <div>
            <div className="text-[11px] font-semibold text-[#546E7A] flex items-center gap-1">
              <span>Resident Points</span>
              <span className="text-[9px] font-extrabold text-[#7a1413] bg-[#fbebeb] px-1.5 py-0.5 rounded-full">WisePoints</span>
            </div>
            <div className="text-xl font-black text-[#171717] mt-0.5 font-tabular">
              {rewardsAccount?.currentBalance ?? currentTenant.rewardsBalance ?? 650} pts
            </div>
            <span className="text-[10px] font-bold text-[#a31c1b] mt-1 flex items-center gap-1 group-hover:underline">
              <span>View perks &amp; redeem</span>
              <span>→</span>
            </span>
          </div>
          <div className="h-10 w-10 rounded-full bg-white border border-[#D2DDD7] text-[#a31c1b] flex items-center justify-center font-bold shadow-2xs group-hover:scale-105 transition">
            <Gift className="h-5 w-5 text-[#a31c1b]" />
          </div>
        </div>
      </div>

      {/* Main 2-Column Resident Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Span 8: Roommates Split + Documents */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Roommates / Partners & Split Rent Card */}
          <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#D1D5DB] pb-3 gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">
                  {normalizedCategory === 'PG' ? 'Room / Bed Allocation' : `${peerPlural} & Split Rent`}
                </h3>
                <p className="text-xs text-[#666666]">
                  {normalizedCategory === 'PG'
                    ? 'PG bed-space assignments are managed directly by your property owner'
                    : isCommercialOrWarehouse
                    ? (roommates.length > 0
                        ? 'Split suite/bay rent & utilities with verified business partners'
                        : 'Add business partners or co-lessees to split monthly rent & charges')
                    : (roommates.length > 0
                        ? 'Split unit rent & utilities with verified flatmates'
                        : 'Add co-tenants or flatmates to split monthly rent & utility bills')}
                </p>
              </div>
              {normalizedCategory === 'PG' ? (
                <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold shrink-0">
                  Owner-Managed Bed
                </span>
              ) : (
                <button
                  onClick={() => {
                    setRoommateError('');
                    setRoommateInviteResult(null);
                    setIsAddRoommateModalOpen(true);
                  }}
                  className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer shrink-0"
                  title={`Add ${peerSingular}`}
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#a31c1b] shrink-0" />
                  <span className="hidden sm:inline">Add {peerSingular}</span>
                  <span className="sm:hidden text-[11px]">+ Add</span>
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {/* Original Unit Rent / Maintenance / Advance & Group ID Summary Strip (visible to ALL roommates) */}
              {roommates.length > 0 && (() => {
                const totalPeers = 1 + roommates.length;
                const origUnitRentSummary = Number(currentTenant.originalUnitRent) ||
                  Math.round(effectiveBaseRent + roommates.reduce((s, r) => s + r.rentShare, 0));
                const origUnitMaintSummary = fullPropMaintenance > 0
                  ? fullPropMaintenance
                  : (effectiveMaintenance + roommates.reduce((s, r) => s + (r.maintenanceShare || 0), 0));
                const origUnitDepositSummary = Number(currentTenant.originalUnitDeposit) ||
                  Math.max(Number(currentTenant.depositPaid || 0), ...roommates.map(r => r.depositShare || 0), 0);
                const eachDepositSummary = origUnitDepositSummary > 0 ? Math.round(origUnitDepositSummary / totalPeers) : 0;
                const displayGroupId = currentTenant.roommateGroupId || roommates.find(r => r.roommateGroupId)?.roommateGroupId;
                const myReimburseTarget = currentTenant.depositReimburseToTenantId
                  ? roommates.find(r => r.id === currentTenant.depositReimburseToTenantId)
                  : undefined;

                return (
                  <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-black text-[#171717]">
                        Original Unit Totals ({totalPeers} {peerPlural} • Equal Split)
                      </span>
                      {displayGroupId && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                          Group ID: {displayGroupId}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="p-2 rounded-xl bg-white border border-[#D2DDD7]">
                        <span className="text-[10px] text-[#666666] block">Original Rent</span>
                        <span className="font-black text-[#171717]">₹{origUnitRentSummary.toLocaleString('en-IN')}/mo</span>
                        <span className="block text-[9px] font-bold text-emerald-700">
                          Your Share: ₹{effectiveBaseRent.toLocaleString('en-IN')} ({tenantSharePct}%)
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-[#D2DDD7]">
                        <span className="text-[10px] text-[#666666] block">Maintenance</span>
                        <span className="font-black text-[#171717]">₹{origUnitMaintSummary.toLocaleString('en-IN')}/mo</span>
                        <span className="block text-[9px] font-bold text-emerald-700">
                          Your Share: ₹{effectiveMaintenance.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-[#D2DDD7]">
                        <span className="text-[10px] text-[#666666] block">Original Advance</span>
                        <span className="font-black text-[#171717]">₹{origUnitDepositSummary.toLocaleString('en-IN')}</span>
                        <span className="block text-[9px] font-bold text-indigo-700">
                          Equal Share: ₹{eachDepositSummary.toLocaleString('en-IN')} each
                        </span>
                      </div>
                    </div>

                    {currentTenant.depositReimburseStatus === 'REQUESTED' && myReimburseTarget && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="font-semibold">
                          Advance Share Due: Pay your equal share of <b>₹{Number(currentTenant.depositShareAmount || eachDepositSummary).toLocaleString('en-IN')}</b> to <b>{myReimburseTarget.name}</b> (who paid the original ₹{origUnitDepositSummary.toLocaleString('en-IN')} advance) via Staywise Escrow — or choose Owner if applicable.
                        </span>
                        {currentTenant.depositStatus !== 'PAID' && (
                          <button
                            type="button"
                            onClick={() => openDepositPayModal('PRIMARY_ROOMMATE')}
                            className="px-3 py-1.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-[11px] font-bold transition cursor-pointer shrink-0 self-start sm:self-auto"
                          >
                            Pay ₹{Number(currentTenant.depositShareAmount || eachDepositSummary).toLocaleString('en-IN')} via Escrow
                          </button>
                        )}
                      </div>
                    )}
                    {lastDepositReceipt && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-[11px] space-y-0.5">
                        <div className="font-black">✓ Staywise Escrow Receipt: {lastDepositReceipt.escrowTxnRef}</div>
                        <div>
                          ₹{lastDepositReceipt.amount.toLocaleString('en-IN')} routed to{' '}
                          <b>{lastDepositReceipt.recipientType === 'PRIMARY_ROOMMATE' ? `Primary ${peerSingular}` : 'Property Owner'} {lastDepositReceipt.recipientName}</b>{' '}
                          ({lastDepositReceipt.destinationMasked})
                        </div>
                      </div>
                    )}
                    {currentTenant.depositReimburseStatus === 'PAID' && myReimburseTarget && (
                      <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                        ✓ Your equal advance share (₹{Number(currentTenant.depositShareAmount || eachDepositSummary).toLocaleString('en-IN')}) is marked reimbursed to {myReimburseTarget.name}.
                      </div>
                    )}
                  </div>
                );
              })()}

              {roommates.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[#D2DDD7] rounded-2xl">
                  <Users className="h-7 w-7 text-[#D2DDD7] mx-auto mb-2 opacity-50" />
                  <p className="text-xs font-bold text-[#546E7A]">
                    {normalizedCategory === 'PG' ? 'Individual Bed-Space Tenancy' : `No ${peerPlural.toLowerCase()} registered`}
                  </p>
                  <p className="text-[11px] text-[#78909C] mt-0.5">
                    {normalizedCategory === 'PG'
                      ? 'Adding roommates is disabled for PG / bed-space bookings. Contact your property owner for bed or room changes.'
                      : `Click "Add ${peerSingular}" above to split rent payments seamlessly via WhatsApp UPI links.`}
                  </p>
                </div>
              ) : (
                roommates.map((rm) => (
                  <div
                    key={rm.id}
                    className="p-3.5 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-[#06110c] text-[#a31c1b] font-black flex items-center justify-center text-xs shrink-0">
                        {rm.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-black text-[#171717] flex items-center gap-1.5 flex-wrap">
                          <span>{rm.name}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#06110c] text-white font-black">
                            {rm.splitPercentage}% Split
                          </span>
                        </div>
                        <div className="text-[11px] text-[#546E7A]">
                          Rent: ₹{rm.rentShare.toLocaleString('en-IN')}
                          {(rm.maintenanceShare || 0) > 0 && <> + Maint.: ₹{(rm.maintenanceShare || 0).toLocaleString('en-IN')}</>}
                          /mo
                          {(rm.depositShare || 0) > 0 && <> • Adv. Share: ₹{(rm.depositShare || 0).toLocaleString('en-IN')}</>}
                          {rm.email ? ` • ${rm.email}` : ''}
                        </div>
                        {rm.depositReimburseStatus === 'REQUESTED' && rm.depositReimburseToTenantId === currentTenant.id && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-full">
                              Advance Due to You: ₹{(rm.depositShare || 0).toLocaleString('en-IN')}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const token = typeof window !== 'undefined'
                                  ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
                                  : null;
                                const res = await fetch('/api/tenants/roommates/confirm', {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    ...(token ? { Authorization: `Bearer ${token}` } : {})
                                  },
                                  body: JSON.stringify({ roommateTenantId: rm.id, action: 'MARK_ADVANCE_PAID' })
                                });
                                const d = await res.json().catch(() => ({}));
                                if (res.ok && d?.success) {
                                  addNotification('Advance Received', d.message || `Marked advance share from ${rm.name} as paid.`, 'SYSTEM');
                                  await refreshData();
                                } else {
                                  addNotification('Failed', d?.error || 'Could not mark advance received.', 'SYSTEM');
                                }
                              }}
                              className="px-2 py-0.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              ✓ Mark Advance Received
                            </button>
                          </div>
                        )}
                        {(rm.depositReimburseStatus === 'REFUND_PENDING' || rm.depositReimburseStatus === 'OWNER_REFUNDED_PENDING_ROOMMATE') &&
                          rm.depositReimburseToTenantId === currentTenant.id && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold text-rose-800 bg-rose-50 border border-rose-300 px-2 py-0.5 rounded-full">
                              {rm.depositReimburseStatus === 'OWNER_REFUNDED_PENDING_ROOMMATE'
                                ? `Owner Refunded Full Deposit — Return ₹${(rm.depositShare || 0).toLocaleString('en-IN')}`
                                : `${peerSingular} Exiting — Refund Share ₹${(rm.depositShare || 0).toLocaleString('en-IN')}`}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const token = typeof window !== 'undefined'
                                  ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
                                  : null;
                                const res = await fetch('/api/tenants/deposit-payment', {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    ...(token ? { Authorization: `Bearer ${token}` } : {})
                                  },
                                  body: JSON.stringify({
                                    action: 'REFUND_ROOMMATE_SHARE',
                                    roommateTenantId: rm.id,
                                    amount: rm.depositShare || 0
                                  })
                                });
                                const d = await res.json().catch(() => ({}));
                                if (res.ok && d?.success) {
                                  addNotification('Roommate Share Refunded', d.message || `Refunded ₹${(rm.depositShare || 0).toLocaleString('en-IN')} to ${rm.name}.`, 'RENT');
                                  await refreshData();
                                } else {
                                  addNotification('Refund Failed', d?.error || 'Could not process roommate refund.', 'SYSTEM');
                                }
                              }}
                              className="px-2.5 py-0.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-[10px] font-bold cursor-pointer"
                            >
                              Refund ₹{(rm.depositShare || 0).toLocaleString('en-IN')} via Escrow
                            </button>
                          </div>
                        )}
                        {rm.depositReimburseStatus === 'REFUNDED' && rm.depositReimburseToTenantId === currentTenant.id && (
                          <div className="mt-1">
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              ✓ Share Refunded via Escrow
                            </span>
                          </div>
                        )}
                        {(() => {
                          const rmMoveOutReq = (tenantConnectionRequests || []).find(
                            r =>
                              r.status === 'MOVE_OUT_PENDING' &&
                              ((rm.email && r.tenantEmail?.toLowerCase() === rm.email.toLowerCase()) ||
                                (r.propertyId === currentTenant.propertyId &&
                                  String(r.unitNumber || '').trim().toLowerCase() === String(currentTenant.unitNumber || '').trim().toLowerCase() &&
                                  r.tenantName?.toLowerCase() === rm.name.toLowerCase()))
                          );
                          if (!rmMoveOutReq) return null;
                          return (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-bold text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-full">
                                Move-Out Pending ({rmMoveOutReq.moveOutDate || 'Requested'})
                              </span>
                              <button
                                type="button"
                                onClick={() => setIsMoveOutModalOpen(true)}
                                className="px-2 py-0.5 rounded-full bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Sync My Move-Out Too
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#D2DDD7]">
                      <span className="font-black text-sm text-[#171717] font-tabular">
                        ₹{rm.totalPayable.toLocaleString('en-IN')}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        rm.inviteStatus === 'Pending'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : rm.kycVerified
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-[#fbebeb] text-[#7a1413] border border-[#f5c2c2]'
                      }`}>
                        {rm.inviteStatus === 'Pending'
                          ? 'Pending Confirmation'
                          : rm.kycVerified
                          ? 'Confirmed & Verified'
                          : 'eKYC Pending'}
                      </span>
                      {rm.inviteLink && !rm.kycVerified && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(rm.inviteLink!);
                            addNotification('Invite Link Copied', `Copied account & eKYC link for ${rm.name}.`, 'SYSTEM');
                          }}
                          className="px-2.5 py-1 rounded-full bg-white hover:bg-[#06110c] hover:text-white border border-[#D2DDD7] text-[10px] font-bold text-[#06110c] transition cursor-pointer"
                        >
                          Copy Invite
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Tenancy Documents */}
          <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-base font-extrabold text-[#171717]">My Tenancy Documents</h3>
            <div className="space-y-2">
              {agreementReadiness && normalizedCategory !== 'PG' && agreementReadiness.agreementRequired !== false && (
                <div className={`p-3 rounded-2xl border space-y-2 text-[11px] ${
                  agreementReadiness.agreementUnlocked
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-black flex items-center gap-1.5">
                      {agreementReadiness.agreementUnlocked ? (
                        <ShieldCheck className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-700" />
                      )}
                      <span>
                        {agreementReadiness.agreementUnlocked
                          ? 'Escrow Protected • Agreement Unlocked'
                          : 'Agreement Locked — Complete Deposit & Bank Verification'}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className={`px-2 py-0.5 rounded-full border ${agreementReadiness.depositReady ? 'bg-white text-emerald-800 border-emerald-300' : 'bg-white text-rose-800 border-rose-300'}`}>
                      {agreementReadiness.depositReady ? '✓ Deposit Secured' : '✕ Deposit Pending'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border ${agreementReadiness.tenantBankReady && agreementReadiness.tenantAutopayReady ? 'bg-white text-emerald-800 border-emerald-300' : 'bg-white text-rose-800 border-rose-300'}`}>
                      {agreementReadiness.tenantBankReady && agreementReadiness.tenantAutopayReady ? '✓ Your Bank & Auto-Debit' : '✕ Your Bank & Auto-Debit'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border ${agreementReadiness.ownerKycReady && agreementReadiness.ownerBankReady ? 'bg-white text-emerald-800 border-emerald-300' : 'bg-white text-amber-800 border-amber-300'}`}>
                      {agreementReadiness.ownerKycReady && agreementReadiness.ownerBankReady ? '✓ Owner KYC & Bank' : '✕ Owner KYC & Bank'}
                    </span>
                  </div>
                  {!agreementReadiness.agreementUnlocked && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {!agreementReadiness.depositReady && (
                        <button
                          type="button"
                          onClick={() => setIsDepositPayModalOpen(true)}
                          className="px-3 py-1 rounded-lg bg-[#06110c] text-white text-[10px] font-bold cursor-pointer"
                        >
                          Pay Deposit
                        </button>
                      )}
                      {(!agreementReadiness.tenantBankReady || !agreementReadiness.tenantAutopayReady) && (
                        <button
                          type="button"
                          onClick={() => setIsTenantBankModalOpen(true)}
                          className="px-3 py-1 rounded-lg bg-[#06110c] text-white text-[10px] font-bold cursor-pointer"
                        >
                          Verify Bank &amp; Auto-Debit
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {residentDocs.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[#D2DDD7] rounded-2xl">
                  <FileText className="h-7 w-7 text-[#D2DDD7] mx-auto mb-2 opacity-50" />
                  <p className="text-xs font-bold text-[#546E7A]">No lease documents uploaded yet</p>
                  <p className="text-[11px] text-[#78909C] mt-0.5">Your signed rental agreement and deposit certificates will appear here once executed.</p>
                </div>
              ) : (
                residentDocs.map(doc => {
                  const isAgreementDoc = doc.type === 'RENTAL_AGREEMENT' || doc.name?.toLowerCase().includes('agreement');
                  const isLockedAgreement =
                    isAgreementDoc &&
                    normalizedCategory !== 'PG' &&
                    agreementReadiness !== null &&
                    agreementReadiness.agreementRequired !== false &&
                    !agreementReadiness.agreementUnlocked;
                  return (
                  <div key={doc.id} className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 text-[#06110c] shrink-0" />
                      <div className="min-w-0">
                        <span className="font-bold text-[#171717] truncate block">{doc.name}</span>
                        {isAgreementDoc && (
                          <span className={`text-[10px] font-bold ${isLockedAgreement ? 'text-rose-700' : 'text-emerald-700'}`}>
                            {isLockedAgreement
                              ? 'Locked — complete Deposit & Bank Verification to download'
                              : 'Escrow Verified Digital Agreement'}
                          </span>
                        )}
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        if (isLockedAgreement) {
                          addNotification(
                            'Agreement Locked',
                            agreementReadiness?.blockers?.[0] || 'Complete deposit payment and bank/auto-debit verification to unlock your agreement.',
                            'SYSTEM'
                          );
                          if (!agreementReadiness?.depositReady) {
                            setIsDepositPayModalOpen(true);
                          } else if (!agreementReadiness?.tenantBankReady || !agreementReadiness?.tenantAutopayReady) {
                            setIsTenantBankModalOpen(true);
                          }
                          return;
                        }
                        const docText = doc.content || `STAYWISE OFFICIAL RESIDENT DOCUMENT
DOCUMENT: ${doc.name}
TENANT: ${currentTenant?.name || currentUser?.name || 'Resident'}
PROPERTY: ${currentTenant?.propertyName || properties.find(p => p.id === currentTenant?.propertyId)?.name || 'Staywise Asset'}
UNIT: ${currentTenant?.unitNumber || 'Unit 101'}
GENERATED: ${doc.date || new Date().toLocaleDateString('en-IN')}
STATUS: DIGITALLY VERIFIED
---------------------------------------------------------
Official copy registered in the Staywise Tenancy Portal.`;
                        const blob = new Blob([docText], { type: 'application/pdf' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = doc.name.endsWith('.pdf') ? doc.name : `${doc.name.replace(/\s+/g, '_')}.pdf`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        addNotification('Document Downloaded', `Downloaded ${doc.name}`, 'SYSTEM');
                      }}
                      className={`p-1.5 rounded-full transition cursor-pointer shrink-0 ${
                        isLockedAgreement
                          ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                          : 'hover:bg-[#DCE8E1] text-[#546E7A] hover:text-[#171717]'
                      }`}
                      title={isLockedAgreement ? 'Locked until Deposit & Bank Verification completed' : 'Download document'}
                    >
                      {isLockedAgreement ? (
                        <AlertCircle className="h-3.5 w-3.5 text-rose-700" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-[#06110c]" />
                      )}
                    </button>
                  </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Tenancy Category Specific Service Card */}
          {activeTenancyType === 'PG' ? (
            !currentTenant?.hasFood ? (
              /* Mess & Dining Service Disabled / Accommodation Only Message Card */
              <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-3 border-b border-[#D1D5DB] pb-3">
                  <div className="h-10 w-10 rounded-2xl bg-[#fbebeb] text-[#7a1413] border border-[#f5c2c2] flex items-center justify-center font-bold">
                    <Utensils className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#171717]">Mess &amp; Dining Service — Accommodation Only</h3>
                    <p className="text-xs text-[#546E7A]">No meal plan is registered for Room {currentTenant?.unitNumber || 'assigned'}</p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#fbebeb] border border-[#f5c2c2] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider bg-white text-[#7a1413] border border-[#f5c2c2]">
                        No Food Facility Active
                      </span>
                      <span className="text-xs font-bold text-[#7a1413]">No mess charges added to your rent</span>
                    </div>
                    <p className="text-xs text-[#171717] leading-relaxed">
                      Your room/bed was onboarded without a meal plan (Accommodation Only). No mess price has been set by the property owner. You can request meal availability and pricing directly from the owner.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      onClick={() => {
                        addNotification(
                          'Meal Plan Inquiry Sent',
                          'Your request asking for meal plan availability & pricing has been sent to the property owner.',
                          'RENT'
                        );
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Utensils className="h-3.5 w-3.5 text-[#a31c1b]" />
                      <span>Ask Owner About Meals</span>
                    </button>
                    <button
                      onClick={() => setIsViewMenuModalOpen(true)}
                      className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7] text-xs font-bold transition cursor-pointer flex items-center gap-1"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>View Menu</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Mess & Dining Subscription Management Card (PG Tenants with Food Enabled) */
              <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D1D5DB] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-10 w-10 rounded-2xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center font-bold">
                      <Utensils className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-[#171717]">Mess &amp; Dining Subscription</h3>
                      <p className="text-xs text-[#546E7A]">
                        {foodOptedOut
                          ? 'You have opted out of the mess plan'
                          : `Active Plan: ${[subscribedMeals.breakfast && 'Breakfast', subscribedMeals.lunch && 'Lunch', subscribedMeals.dinner && 'Dinner'].filter(Boolean).join(', ') || 'No meals selected'}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      onClick={() => setIsViewMenuModalOpen(true)}
                      className="px-3 py-1.5 rounded-full bg-[#E8F0EC] hover:bg-[#DCE8E1] text-[#06110c] text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>View Menu</span>
                    </button>
                    <button
                      onClick={() => setIsMealCustomizerOpen(true)}
                      className="px-3.5 py-1.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer"
                    >
                      <Utensils className="h-3.5 w-3.5 text-[#a31c1b]" />
                      <span>Customize Meals</span>
                    </button>
                  </div>
                </div>

                {/* Plan Details & Cost Strip */}
                <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                        foodOptedOut
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7]'
                      }`}>
                        {foodOptedOut ? 'Opted Out / No Food' : 'Active Resident Plan'}
                      </span>
                      <span className="text-xs font-bold text-[#546E7A]">
                        {pgMeals[0]?.vendor ? `Vendor: ${pgMeals[0].vendor}` : (foodMenuItems[0]?.vendor ? `Vendor: ${foodMenuItems[0].vendor}` : 'Managed by PG Owner')}
                      </span>
                    </div>
                    <p className="text-xs text-[#171717] mt-1 font-medium">
                      {foodOptedOut
                        ? 'No meal charges will be billed to your account. You can opt back in anytime.'
                        : 'Unlimited mess dining pass during scheduled serving hours.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <div className="text-right">
                      <div className="text-[10px] text-[#546E7A] font-semibold">Monthly Mess Fee</div>
                      <div className="text-sm font-black text-[#06110c]">
                        {foodOptedOut ? '₹0' : 'As agreed with owner'}
                      </div>
                    </div>

                    <button
                      onClick={toggleFoodPlanStatus}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition border cursor-pointer ${
                        foodOptedOut
                          ? 'bg-[#06110c] text-white hover:bg-[#171717] border-[#06110c]'
                          : 'bg-white text-rose-700 hover:bg-rose-50 border-rose-200'
                      }`}
                    >
                      {foodOptedOut ? 'Opt Back In' : 'Remove Food Plan'}
                    </button>
                  </div>
                </div>

                {/* Included Daily Meals Pills */}
                {!foodOptedOut && (
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className={`p-3 rounded-2xl border transition ${
                      subscribedMeals.breakfast 
                        ? 'bg-[#E8F0EC] border-[#06110c]/30 text-[#06110c]' 
                        : 'bg-white border-[#D2DDD7] text-[#546E7A] opacity-60'
                    }`}>
                      <div className="font-extrabold text-[11px] flex items-center justify-between">
                        <span>Breakfast</span>
                        <span>{subscribedMeals.breakfast ? '✓ Included' : 'Paused'}</span>
                      </div>
                      <div className="text-[10px] text-[#546E7A] mt-0.5">7:30 - 9:30 AM</div>
                    </div>

                    <div className={`p-3 rounded-2xl border transition ${
                      subscribedMeals.lunch 
                        ? 'bg-[#E8F0EC] border-[#06110c]/30 text-[#06110c]' 
                        : 'bg-white border-[#D2DDD7] text-[#546E7A] opacity-60'
                    }`}>
                      <div className="font-extrabold text-[11px] flex items-center justify-between">
                        <span>Lunch</span>
                        <span>{subscribedMeals.lunch ? '✓ Included' : 'Paused'}</span>
                      </div>
                      <div className="text-[10px] text-[#546E7A] mt-0.5">12:30 - 2:30 PM</div>
                    </div>

                    <div className={`p-3 rounded-2xl border transition ${
                      subscribedMeals.dinner 
                        ? 'bg-[#E8F0EC] border-[#06110c]/30 text-[#06110c]' 
                        : 'bg-white border-[#D2DDD7] text-[#546E7A] opacity-60'
                    }`}>
                      <div className="font-extrabold text-[11px] flex items-center justify-between">
                        <span>Dinner</span>
                        <span>{subscribedMeals.dinner ? '✓ Included' : 'Paused'}</span>
                      </div>
                      <div className="text-[10px] text-[#546E7A] mt-0.5">7:30 - 9:30 PM</div>
                    </div>
                  </div>
                )}
              </div>
            )
          ) : activeTenancyType === 'Residential' ? (
            /* Residential Community & Amenities Card (No Food Option) */
            <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D1D5DB] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-2xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center font-bold">
                    <Home className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#171717]">Society Amenities &amp; Access</h3>
                    <p className="text-xs text-[#546E7A]">Residential apartment privileges, visitor gatepass, and parking slot</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Active Resident
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
                  <div className="font-bold text-[#171717]">Designated Parking</div>
                  <div className="text-[11px] text-[#06110c] mt-1 font-mono font-bold">Slot P-204 (Basement 1)</div>
                  <div className="text-[10px] text-[#546E7A] mt-0.5">Four-wheeler &amp; two-wheeler permit</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
                  <div className="font-bold text-[#171717]">Visitor Gatepass Code</div>
                  <div className="text-[11px] text-[#06110c] mt-1 font-mono font-bold">#SW-9842</div>
                  <div className="text-[10px] text-[#546E7A] mt-0.5">Share with guests for security entry</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
                  <div className="font-bold text-[#171717]">Clubhouse &amp; Gym</div>
                  <div className="text-[11px] text-[#06110c] mt-1 font-mono font-bold">Digital Access Active</div>
                  <div className="text-[10px] text-[#546E7A] mt-0.5">6:00 AM – 10:00 PM Daily</div>
                </div>
              </div>
            </div>
          ) : (() => {
            /* Commercial Tenancy & GST Card — Strictly Database-Backed (No Mock Data) */
            const commercialGstin = String(currentTenant.gstin || (userConnection as any)?.gstin || '').trim();
            const commercialCompany = String(currentTenant.companyName || '').trim();
            const commercialDocsCount = Array.isArray(tenantProperty?.submittedDocs)
              ? tenantProperty.submittedDocs.length
              : 0;
            const isCommercialPropApproved = tenantProperty?.verificationStatus === 'APPROVED';

            return (
              <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D1D5DB] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-10 w-10 rounded-2xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center font-bold">
                      <Building className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-[#171717]">Commercial Lease &amp; Business GST</h3>
                      <p className="text-xs text-[#546E7A]">
                        {commercialCompany ? `${commercialCompany} • ` : ''}Registered GSTIN, maintenance / CAM schedule, and property compliance from database
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold px-3 py-1 rounded-full bg-[#06110c] text-white">
                      {isWarehouseTenancy ? 'Warehouse Lease' : 'Commercial Lease'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
                    <div className="font-bold text-[#171717]">Registered Business GSTIN</div>
                    <div className="text-[11px] text-[#06110c] mt-1 font-mono font-bold">
                      {commercialGstin || 'Not provided'}
                    </div>
                    <div className="text-[10px] text-[#546E7A] mt-0.5">
                      {commercialGstin ? '18% GST Input Credit applicable' : 'Add GSTIN in lease onboarding'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
                    <div className="font-bold text-[#171717]">Monthly Maintenance / CAM</div>
                    <div className="text-[11px] text-[#06110c] mt-1 font-mono font-bold">
                      ₹{effectiveMaintenance.toLocaleString('en-IN')} / month
                    </div>
                    <div className="text-[10px] text-[#546E7A] mt-0.5">
                      {effectiveMaintenance > 0 ? 'Fetched from property lease record' : 'No monthly maintenance / CAM set'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
                    <div className="font-bold text-[#171717]">Property Safety &amp; Approval</div>
                    <div className="text-[11px] text-[#06110c] mt-1 font-mono font-bold">
                      {isCommercialPropApproved ? 'Admin Approved' : 'Pending Approval'}
                    </div>
                    <div className="text-[10px] text-[#546E7A] mt-0.5">
                      {commercialDocsCount > 0 ? `${commercialDocsCount} compliance doc(s) attached` : 'No compliance docs uploaded yet'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        </div>

        {/* Right Span 4: Power Bill & Service Requests */}
        <div className="lg:col-span-4 space-y-5">
          
          {/* Unit Electricity Bill (Hidden for PG — PG electricity is paid as a building expense by the owner) */}
          {normalizedCategory !== 'PG' && (
          <div className="rounded-3xl bg-[#E8F0EC] border border-[#D2DDD7] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-[#a31c1b]" />
                <span>Unit Electricity Bill</span>
              </span>
              {unitBill && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  unitBill.status === 'Paid' ? 'bg-[#DCE8E1] text-[#06110c]' : 'bg-[#fbebeb] text-[#7a1413]'
                }`}>
                  {unitBill.status}
                </span>
              )}
            </div>

            {unitBill ? (
              <>
                <div className="text-2xl font-black text-[#171717] font-tabular">
                  ₹{unitBill.totalAmount.toLocaleString('en-IN')}
                </div>
                <p className="text-xs text-[#546E7A]">{unitBill.discom} • Due {unitBill.dueDate}</p>

                {unitBill.status === 'Due' && (
                  <button
                    onClick={() => {
                      updateElectricityBill(unitBill.id, { status: 'Paid' });
                      addNotification('Power Bill Settled', `₹${unitBill.totalAmount.toLocaleString('en-IN')} electricity bill paid via instant UPI.`, 'RENT');
                    }}
                    className="w-full py-2 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    Pay Electricity Bill
                  </button>
                )}
              </>
            ) : (
              <div className="py-4 text-center">
                <p className="text-xs font-bold text-[#546E7A]">No pending power bills</p>
                <p className="text-[11px] text-[#78909C] mt-0.5">Sub-meter bills will show here when generated.</p>
              </div>
            )}
          </div>
          )}

          {/* Assigned Parking Slots (All Property Types: PG, Residential, Commercial, Warehouse) */}
          {(() => {
            const myIds = new Set(
              [currentTenant?.id, currentTenant?.userId, currentUser?.id].filter(Boolean) as string[]
            );
            const myAssignedSlots = tenantParkingSlots.filter(
              s => s.status === 'Allocated' && s.allocatedTenantId && myIds.has(s.allocatedTenantId)
            );
            if (myAssignedSlots.length === 0) return null;
            return (
              <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 space-y-2.5 shadow-xs">
                <h3 className="text-sm font-extrabold text-[#171717]">My Allocated Parking</h3>
                <div className="space-y-2 text-xs">
                  {myAssignedSlots.map(slot => (
                    <div key={slot.id} className="p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] flex items-center justify-between">
                      <div>
                        <div className="font-extrabold text-[#171717]">{slot.slotNumber}</div>
                        <div className="text-[11px] text-[#546E7A]">{slot.vehicleType}</div>
                      </div>
                      <span className="text-[11px] font-bold text-[#06110c]">
                        {slot.monthlyFee > 0 ? `₹${slot.monthlyFee.toLocaleString('en-IN')}/mo` : 'Included'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Service Requests */}
          <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#171717]">Active Repairs</h3>
            <div className="space-y-2 text-xs">
              {tenantTickets.length === 0 ? (
                <div className="py-6 text-center">
                  <Wrench className="h-6 w-6 text-[#D2DDD7] mx-auto mb-1 opacity-50" />
                  <p className="text-xs font-bold text-[#546E7A]">No active repair tickets</p>
                  <p className="text-[10px] text-[#78909C] mt-0.5">Use &ldquo;Request Repair&rdquo; to notify maintenance.</p>
                </div>
              ) : (
                tenantTickets.map(t => (
                  <div key={t.id} className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] space-y-1">
                    <div className="flex justify-between font-bold text-[#171717]">
                      <span>{t.title}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#06110c] text-white font-black">{t.status}</span>
                    </div>
                    <p className="text-[11px] text-[#546E7A]">{t.description}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Live Chat with Property Owner (Cross-checked by Owner ID & Tenant ID) */}
          {activeOwnerId && currentTenant?.id && (
            <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#171717]">
                  {roommates.length > 0 ? 'Live Unit Chat (Owner & Roommates)' : 'Live Chat with Owner'}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Live &amp; Old Chats
                </span>
              </div>

              {tenantChatError && (
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold">
                  {tenantChatError}
                </div>
              )}

              <div className="max-h-56 overflow-y-auto space-y-2 pr-1 text-xs">
                {tenantChatMessages.length === 0 ? (
                  <p className="text-[11px] text-[#546E7A] py-3 text-center">
                    {roommates.length > 0
                      ? 'No chats yet. Send a message to your property owner and roommates.'
                      : 'No chats yet. Send a message to your property owner.'}
                  </p>
                ) : (
                  Array.from(
                    new Map(
                      tenantChatMessages.map(msg => [`${msg.senderId}:${(msg.message || '').trim().toLowerCase()}`, msg])
                    ).values()
                  ).map((m) => {
                    const isMine = currentUser?.id ? m.senderId === currentUser.id : m.senderRole === 'tenant';
                    const isOwnerSender =
                      m.senderRole === 'owner' || m.senderRole === 'admin' || m.senderRole === 'estate_manager';
                    const tStr = new Date(m.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit'
                    });
                    return (
                      <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} space-y-0.5`}>
                        <span className="text-[10px] text-[#546E7A] px-1 flex items-center gap-1">
                          <b>{m.senderName}</b>
                          {!isMine && (
                            <span className="px-1.5 py-0.2 rounded bg-white border border-[#D2DDD7] text-[9px] uppercase font-bold text-[#171717]">
                              {isOwnerSender ? 'Owner' : 'Roommate'}
                            </span>
                          )}
                          <span>• {tStr}</span>
                        </span>
                        <div className={`max-w-[90%] px-3 py-2 rounded-2xl text-xs border ${
                          isMine
                            ? 'bg-[#06110c] text-white border-[#06110c]'
                            : 'bg-[#E8F0EC] text-[#171717] border-[#D2DDD7]'
                        }`}>
                          {m.message}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSendTenantChat} className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs">
                <input
                  type="text"
                  value={tenantChatInput}
                  onChange={e => setTenantChatInput(e.target.value)}
                  placeholder={roommates.length > 0 ? 'Message owner & roommates...' : 'Message owner...'}
                  className="flex-1 bg-transparent outline-none text-[#171717] placeholder-[#546E7A] text-xs font-medium"
                />
                <button
                  type="submit"
                  disabled={!tenantChatInput.trim() || tenantChatSending}
                  className="text-[#06110c] hover:text-[#171717] disabled:opacity-40 cursor-pointer"
                  title="Send message to owner"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {/* WisePoints Rewards Promo Card */}
          <div className="rounded-3xl bg-[#E8F0EC] border border-[#D2DDD7] p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-[#fbebeb] text-[#7a1413] flex items-center justify-center font-bold">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-[#171717]">WisePoints Balance</h4>
                  <div className="text-base font-black text-[#171717] font-tabular">
                    {rewardsAccount?.currentBalance ?? 650} pts <span className="text-[11px] font-medium text-[#546E7A]">(~₹{(rewardsAccount?.currentBalance ?? 650) * 0.5})</span>
                  </div>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#546E7A] leading-relaxed">
              Redeem towards your next rent invoice, Urban Company deep cleaning, or Cult.fit gym memberships.
            </p>
            <button
              onClick={() => setActiveView('rewards')}
              className="w-full py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Gift className="h-3.5 w-3.5 text-[#a31c1b]" />
              <span>Explore Rewards &amp; Offers</span>
            </button>
          </div>

        </div>

      </div>

      {/* Tenant Verification Checklist (Wait for settings load to prevent pending flash) */}
      {tenantBankLoaded && (() => {
        const tInvs = invoices.filter(
          i => i.tenantId === currentTenant.id || (currentTenant.email && (i as any).tenantEmail?.toLowerCase() === currentTenant.email.toLowerCase())
        );
        const tPaid = tInvs.filter(i => i.status === 'Paid').length;
        const tOverdue = tInvs.filter(i => i.status === 'Overdue').length;
        const tIdentityOk = ekycStatus === 'Verified';
        const tAgreementOk = Boolean(userConnection?.agreementUrl);
        const tRiskOk = tIdentityOk && tOverdue === 0;
        const tenantChecks = [
          {
            label: 'Identity / KYC (Aadhaar & PAN)',
            ok: tIdentityOk,
            detail: tIdentityOk ? 'Verified in database' : 'Pending KYC submission',
            action: !tIdentityOk ? () => setIsEKYCModalOpen(true) : undefined,
            actionLabel: 'Verify KYC'
          },
          {
            label: 'Tenant Verification',
            ok: tIdentityOk,
            detail: tIdentityOk ? 'Tenant eKYC completed' : 'Pending eKYC verification',
            action: !tIdentityOk ? () => setIsEKYCModalOpen(true) : undefined,
            actionLabel: 'Verify eKYC'
          },
          {
            label: 'Bank Account & Auto-Debit',
            ok: tenantBankConfirmed && tenantAutopayEnabled,
            detail: tenantBankConfirmed
              ? (tenantAutopayEnabled ? 'Bank linked & auto-debit active' : 'Bank linked — enable auto-debit')
              : 'Required for refunds & rent auto-debit',
            action: (!tenantBankConfirmed || !tenantAutopayEnabled) ? () => setIsTenantBankModalOpen(true) : undefined,
            actionLabel: !tenantBankConfirmed ? 'Verify Bank' : 'Enable Auto-Debit'
          },
          {
            label: 'Agreement e-Signed',
            ok: tAgreementOk,
            detail: tAgreementOk ? 'Lease agreement linked in DB' : 'No e-signed agreement attached yet',
            action: !tAgreementOk ? () => setActiveView('agreements') : undefined,
            actionLabel: 'View Lease'
          },
          {
            label: 'Rental History / Past Tenancies',
            ok: tPaid > 0,
            detail: `${tPaid} paid invoice(s) recorded`,
            action: tPaid === 0 ? () => window.scrollTo({ top: 0, behavior: 'smooth' }) : undefined,
            actionLabel: 'Pay Rent'
          },
          {
            label: 'Risk Assessment',
            ok: tRiskOk,
            detail: tOverdue > 0 ? `${tOverdue} overdue invoice(s)` : (tIdentityOk ? 'Zero overdue dues' : 'Complete KYC first'),
            action: !tRiskOk
              ? (!tIdentityOk ? () => setIsEKYCModalOpen(true) : () => window.scrollTo({ top: 0, behavior: 'smooth' }))
              : undefined,
            actionLabel: !tIdentityOk ? 'Verify KYC' : 'Pay Dues'
          }
        ];
        const doneCount = tenantChecks.filter(c => c.ok).length;

        return (
          <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">Tenant Verification Checklist</h3>
                <p className="text-[11px] text-[#546E7A]">For CIBIL eligibility checks &amp; Rent Protection details, visit the Rent Protect tab.</p>
              </div>
              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                doneCount === tenantChecks.length
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}>
                {doneCount} / {tenantChecks.length} Verified
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {tenantChecks.map(item => (
                <div
                  key={item.label}
                  className={`p-3 rounded-2xl border flex items-start justify-between gap-2 ${
                    item.ok ? 'bg-emerald-50/60 border-emerald-200' : 'bg-[#F7F8F6] border-[#D2DDD7]'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {item.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <Clock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-[#171717]">{item.label}</div>
                      <div className="text-[10px] text-[#546E7A] mt-0.5">{item.detail}</div>
                    </div>
                  </div>
                  {item.action && (
                    <button
                      type="button"
                      onClick={item.action}
                      className="px-2.5 py-1 rounded-lg bg-[#06110c] text-white text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      {item.actionLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}
      {/* Staywise Escrow Wallet (Tenant) */}
      <StaywiseWalletPanel />
      </>
      )}

      {/* Modal Add Roommate (Persists to SQLite + Generates Account & eKYC Invite Link) */}
      {isAddRoommateModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="font-extrabold text-base text-[#171717]">Add {peerSingular}</h3>
                <p className="text-[11px] text-[#546E7A]">Saves to unit database &amp; generates account + eKYC invite link</p>
              </div>
              <button
                onClick={() => {
                  setIsAddRoommateModalOpen(false);
                  setRoommateError('');
                  setRoommateInviteResult(null);
                }}
                className="text-[#546E7A] hover:text-[#171717] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {roommateError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{roommateError}</span>
              </div>
            )}

            {roommateInviteResult ? (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>{roommateInviteResult.name} saved to database!</span>
                  </div>
                  <p className="text-[11px]">
                    Send this link to your {peerSingular.toLowerCase()} so they can set their password, connect to the unit, and complete Aadhaar/PAN eKYC.
                  </p>
                </div>
                <input
                  type="text"
                  readOnly
                  value={roommateInviteResult.inviteLink}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[11px] font-mono text-[#171717] select-all"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(roommateInviteResult.inviteLink);
                      addNotification('Invite Link Copied', `Share this link with ${roommateInviteResult.name} to activate their account & eKYC.`, 'SYSTEM');
                    }}
                    className="flex-1 py-2.5 rounded-full bg-[#06110c] text-white font-bold text-xs hover:bg-[#171717] cursor-pointer"
                  >
                    Copy Account &amp; eKYC Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddRoommateModalOpen(false);
                      setRoommateInviteResult(null);
                    }}
                    className="px-4 py-2.5 rounded-full border border-[#D2DDD7] font-bold text-xs text-[#171717] hover:bg-[#E8F0EC] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setRoommateError('');
                  if (!currentTenant?.id) {
                    setRoommateError('Active tenant record required to add a roommate.');
                    return;
                  }
                  setRoommateSaving(true);
                  try {
                    const token =
                      typeof window !== 'undefined'
                        ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
                        : null;
                    const res = await fetch('/api/tenants/roommates', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {})
                      },
                      body: JSON.stringify({
                        primaryTenantId: currentTenant.id,
                        name: newRoommate.name.trim(),
                        phone: newRoommate.phone.trim(),
                        email: newRoommate.email.trim(),
                        splitPercentage: newRoommate.splitPercentage,
                        splitMode: 'equal',
                        requestAdvanceShare: newRoommate.requestAdvanceShare
                      })
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok || !data?.success) {
                      setRoommateError(data?.error || 'Could not save roommate. Please check details.');
                      return;
                    }
                    const rm = data.data?.roommate;
                    const splitPreview = data.data?.splitPreview;
                    const inviteLink = data.data?.inviteLink || '';
                    if (rm) {
                      const previewMaint = splitPreview?.roommateMaintenance ?? 0;
                      const previewRent = splitPreview?.roommateRent ?? rm.monthlyRent;
                      setRoommates(prev => [
                        ...prev,
                        {
                          id: rm.id,
                          name: rm.name,
                          phone: rm.phone,
                          email: rm.email,
                          splitPercentage: rm.rentSharePercentage || newRoommate.splitPercentage,
                          rentShare: previewRent,
                          maintenanceShare: previewMaint,
                          utilityShare: 0,
                          totalPayable: previewRent + previewMaint,
                          status: 'Pending',
                          inviteStatus: 'Pending',
                          kycVerified: Boolean(rm.kycVerified),
                          inviteLink,
                          isPrimary: false
                        }
                      ]);
                    }
                    setRoommateInviteResult({ name: newRoommate.name.trim(), inviteLink });
                    setNewRoommate({ name: '', phone: '', email: '', splitPercentage: 50, requestAdvanceShare: true });
                    addNotification('Confirmation Invite Sent', `Waiting for ${rm?.name || 'roommate'} to verify & accept the rent + maintenance split.`, 'SYSTEM');
                    await refreshData();
                  } catch {
                    setRoommateError('Network error while saving roommate.');
                  } finally {
                    setRoommateSaving(false);
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Roommate Name <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    value={newRoommate.name}
                    onChange={e => setNewRoommate({ ...newRoommate, name: e.target.value })}
                    placeholder="e.g. Rohan Verma"
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Phone Number (10 digits) <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    value={newRoommate.phone}
                    onChange={e => setNewRoommate({ ...newRoommate, phone: e.target.value })}
                    placeholder="9876543210"
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Email (Required for Account &amp; eKYC Link) <span className="text-rose-500">*</span></label>
                  <input
                    type="email"
                    value={newRoommate.email}
                    onChange={e => setNewRoommate({ ...newRoommate, email: e.target.value })}
                    placeholder="rohan@example.com"
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Split Percentage ({newRoommate.splitPercentage}%)</label>
                  <input
                    type="range"
                    min="10"
                    max="90"
                    step="5"
                    value={newRoommate.splitPercentage}
                    onChange={e => setNewRoommate({ ...newRoommate, splitPercentage: Number(e.target.value) })}
                    className="w-full accent-[#06110c]"
                  />
                  {(() => {
                    const totalPeersAfter = 2 + roommates.length;
                    const unitRent = Number(currentTenant?.originalUnitRent) ||
                      (tenantSharePct < 100 ? Math.round((effectiveBaseRent * 100) / tenantSharePct) : effectiveBaseRent);
                    const unitMaint = fullPropMaintenance > 0 ? fullPropMaintenance : effectiveMaintenance;
                    const unitAdv = Number(currentTenant?.originalUnitDeposit) || Number(currentTenant?.depositPaid) || 0;
                    const eachRent = Math.round(unitRent / totalPeersAfter);
                    const eachMaint = Math.round(unitMaint / totalPeersAfter);
                    const eachAdv = unitAdv > 0 ? Math.round(unitAdv / totalPeersAfter) : 0;
                    return (
                      <div className="mt-2 space-y-2">
                        {unitAdv > 0 && (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-[10px]">
                            <div className="font-black text-amber-950">Payment Routing (Default: Pay {peerSingular})</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <div className="p-2 rounded-lg bg-[#06110c] text-white font-bold flex items-center justify-between gap-1">
                                <span>✓ Pay to Primary {peerSingular}</span>
                                <span className="text-[8px] uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Default</span>
                              </div>
                              <div className="p-2 rounded-lg bg-slate-100 text-slate-400 border border-slate-200 font-semibold flex items-center justify-between gap-1 opacity-75 cursor-not-allowed">
                                <span>Pay Owner Directly</span>
                                <span className="text-[8px] uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-500">Disabled</span>
                              </div>
                            </div>
                            <label className="flex items-start gap-2 cursor-pointer pt-0.5">
                              <input
                                type="checkbox"
                                checked={newRoommate.requestAdvanceShare}
                                onChange={(e) => setNewRoommate({ ...newRoommate, requestAdvanceShare: e.target.checked })}
                                className="mt-0.5 accent-[#06110c] cursor-pointer"
                              />
                              <span className="text-amber-950 leading-snug">
                                <b>Request equal advance share (₹{eachAdv.toLocaleString('en-IN')})</b> from {peerSingular.toLowerCase()}
                                {currentTenant?.depositStatus === 'PAID'
                                  ? ` (since you already paid ₹${unitAdv.toLocaleString('en-IN')}, they reimburse ₹${eachAdv.toLocaleString('en-IN')} to you).`
                                  : ` (of ₹${unitAdv.toLocaleString('en-IN')} total deposit).`}
                              </span>
                            </label>
                          </div>
                        )}
                        <div className="p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[10px] space-y-1">
                          <div className="font-black text-[#171717]">
                            Equal Split Across {totalPeersAfter} {peerPlural}
                          </div>
                          <div className="flex flex-wrap justify-between gap-1 font-bold text-[#171717]">
                            <span>Each Monthly Rent + Maint.:</span>
                            <span>
                              ₹{(eachRent + eachMaint).toLocaleString('en-IN')}/mo
                              {unitMaint > 0 && ` (₹${eachRent.toLocaleString('en-IN')} + ₹${eachMaint.toLocaleString('en-IN')})`}
                            </span>
                          </div>
                          {unitAdv > 0 && newRoommate.requestAdvanceShare && (
                            <div className="flex flex-wrap justify-between gap-1 font-bold text-indigo-800">
                              <span>Each Advance Share:</span>
                              <span>₹{eachAdv.toLocaleString('en-IN')} (of ₹{unitAdv.toLocaleString('en-IN')})</span>
                            </div>
                          )}
                          <p className="text-[9px] text-[#546E7A] pt-0.5">
                            Original unit total: ₹{unitRent.toLocaleString('en-IN')} rent{unitMaint > 0 ? ` + ₹${unitMaint.toLocaleString('en-IN')} maint.` : ''} • Split applies after {peerSingular.toLowerCase()} verifies &amp; accepts.
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
                <button
                  type="submit"
                  disabled={roommateSaving}
                  className="w-full py-2.5 rounded-full bg-[#06110c] text-white font-bold text-xs hover:bg-[#171717] disabled:opacity-50 transition cursor-pointer"
                >
                  {roommateSaving ? 'Sending Invite...' : `Send ${peerSingular} Invite for Confirmation`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Digital ID & KYC Modal */}
      {isEKYCModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div className="flex items-center gap-2">
                <Fingerprint className="h-5 w-5 text-[#06110c]" />
                <h3 className="font-extrabold text-base text-[#171717]">Resident Digital KYC</h3>
              </div>
              <button onClick={() => { setIsEKYCModalOpen(false); setEkycError(''); }} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEkyc} className="space-y-3.5 text-xs">
              {ekycError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{ekycError}</span>
                </div>
              )}
              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Aadhaar Number (12 Digits)</label>
                <input
                  type="text"
                  placeholder="XXXX XXXX XXXX"
                  value={aadhaarNumber}
                  onChange={e => setAadhaarNumber(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                  required
                />
              </div>

              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Permanent Account Number (PAN)</label>
                <input
                  type="text"
                  placeholder="e.g. ABCDE1234F"
                  value={panNumber}
                  onChange={e => setPanNumber(e.target.value.toUpperCase())}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold font-mono uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-[#EEF2F0]">
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Emergency Contact Name *</label>
                  <input
                    type="text"
                    placeholder="Parent / Guardian Name"
                    value={ecName}
                    onChange={e => setEcName(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Emergency Phone (10 Digits) *</label>
                  <input
                    type="tel"
                    maxLength={10}
                    placeholder="9876543210"
                    value={ecPhone}
                    onChange={e => setEcPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-bold font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                    required
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Instant UIDAI OTP & NSDL verification will link your lease legally.</span>
              </div>

              <button
                type="submit"
                disabled={isSavingEkyc}
                className="w-full py-3 rounded-full bg-[#06110c] text-white font-bold text-xs hover:bg-[#171717] disabled:opacity-50 transition shadow-md cursor-pointer"
              >
                {isSavingEkyc ? 'Verifying KYC...' : 'Verify & Save KYC'}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Customize Meals (PG Tenants Only) */}
      {activeTenancyType === 'PG' && isMealCustomizerOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#D2DDD7] p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="font-extrabold text-base text-[#171717]">Customize Daily Meal Plan</h3>
                <p className="text-xs text-[#546E7A]">Select which meals you want included in your monthly rent</p>
              </div>
              <button onClick={() => setIsMealCustomizerOpen(false)} className="text-[#546E7A] hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {[
                { key: 'breakfast' as const, label: 'Breakfast', timing: '7:30 - 9:30 AM', price: '₹1,200/mo', defaultMenu: 'Idli, Dosa, Poha, Coffee/Tea' },
                { key: 'lunch' as const, label: 'Lunch', timing: '12:30 - 2:30 PM', price: '₹1,400/mo', defaultMenu: 'Rice, Dal, 2 Sabzi, Curd, Salad' },
                { key: 'dinner' as const, label: 'Dinner', timing: '7:30 - 9:30 PM', price: '₹1,400/mo', defaultMenu: 'Roti, Paneer/Egg/Chicken, Rice, Kheer' }
              ].map(meal => (
                <div
                  key={meal.key}
                  onClick={() => toggleMealOption(meal.key)}
                  className={`p-3.5 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                    subscribedMeals[meal.key] && !foodOptedOut
                      ? 'bg-[#E8F0EC] border-[#06110c] text-[#171717]'
                      : 'bg-[#F7F8F6] border-[#D2DDD7] text-[#546E7A]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-extrabold text-sm text-[#171717] flex items-center gap-2">
                      <span>{meal.label}</span>
                      <span className="text-[10px] text-[#546E7A] font-normal">({meal.timing})</span>
                    </div>
                    <div className="text-[11px] text-[#546E7A]">{meal.defaultMenu}</div>
                  </div>

                  <div className="text-right">
                    <span className="font-bold text-xs text-[#06110c] block">{meal.price}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full mt-1 inline-block ${
                      subscribedMeals[meal.key] && !foodOptedOut ? 'bg-[#06110c] text-white' : 'bg-slate-200 text-[#546E7A]'
                    }`}>
                      {subscribedMeals[meal.key] && !foodOptedOut ? 'Included' : 'Paused'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs text-[#171717]">
              <b>Flexible Policy:</b> Any meal plan updates take effect immediately on your digital rent ledger.
            </div>

            <button
              onClick={() => {
                setIsMealCustomizerOpen(false);
                addNotification('Meal Plan Updated', 'Your customized daily dining preferences have been saved.', 'RENT');
              }}
              className="w-full py-3 rounded-full bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition shadow-xs cursor-pointer"
            >
              Save Meal Preferences
            </button>
          </div>
        </div>
      )}

      {/* Modal: View Food Menu (PG Tenants Only) */}
      {activeTenancyType === 'PG' && isViewMenuModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#D2DDD7] p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="font-extrabold text-base text-[#171717]">Hostel &amp; Mess Dining Menu</h3>
                <p className="text-xs text-[#546E7A]">
                  {pgMeals[0]?.vendor ? `${pgMeals[0].vendor} • Daily Rotation` : (foodMenuItems[0]?.vendor ? `${foodMenuItems[0].vendor} • Daily Rotation` : 'Daily Resident Menu')}
                </p>
              </div>
              <button onClick={() => setIsViewMenuModalOpen(false)} className="text-[#546E7A] hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs max-h-80 overflow-y-auto">
              {(() => {
                const combinedMeals = foodMenuItems.length > 0 
                  ? foodMenuItems.map(m => ({
                      id: m.id,
                      mealType: m.mealType,
                      menu: m.description ? `${m.name ? `${m.name} — ` : ''}${m.description}` : (m.name || m.menu || ''),
                      costPerMeal: m.price ?? m.costPerMeal ?? 0,
                      vendor: m.vendor || '',
                      dietaryType: m.dietaryTag || m.dietaryType || ''
                    }))
                  : pgMeals.map(m => ({
                      id: m.id,
                      mealType: m.mealType,
                      menu: m.menu,
                      costPerMeal: m.costPerMeal,
                      vendor: m.vendor,
                      dietaryType: ''
                    }));

                if (combinedMeals.length === 0) {
                  return (
                    <div className="p-8 text-center rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2">
                      <Utensils className="h-8 w-8 text-[#546E7A] mx-auto opacity-50" />
                      <div className="font-extrabold text-sm text-[#171717]">No Meal Plan Published Yet</div>
                      <p className="text-xs text-[#546E7A] max-w-xs mx-auto">
                        Your property manager has not published the dining menu for this hostel/residence.
                      </p>
                    </div>
                  );
                }

                return combinedMeals.map((m, idx) => (
                  <div key={idx} className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[#171717] text-sm">{m.mealType}</span>
                        {m.dietaryType && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {m.dietaryType}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-[#06110c] bg-[#E8F0EC] px-2 py-0.5 rounded-md border border-[#D2DDD7]">
                        ₹{m.costPerMeal}/plate
                      </span>
                    </div>
                    <p className="text-xs text-[#546E7A] leading-relaxed">{m.menu}</p>
                  </div>
                ));
              })()}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => {
                  setIsViewMenuModalOpen(false);
                  setIsMealCustomizerOpen(true);
                }}
                className="px-4 py-2 rounded-full bg-[#06110c] text-white text-xs font-bold hover:bg-[#171717] transition shadow-xs cursor-pointer"
              >
                Customize My Plan
              </button>
              <button
                onClick={() => setIsViewMenuModalOpen(false)}
                className="px-4 py-2 rounded-full bg-[#E8F0EC] text-[#171717] text-xs font-bold hover:bg-[#DCE8E1] transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Connect to Landlord / Property */}
      {renderConnectModal()}

      {/* Modal: Escrow-Routed Security Deposit / Advance Share Payment */}
      {isDepositPayModalOpen && currentTenant && (() => {
        const ownerOpt = depositRoutingOptions?.ownerOption;
        const rmOpt = depositRoutingOptions?.roommateOption || null;
        const activeOpt = depositRecipientType === 'PRIMARY_ROOMMATE' && rmOpt ? rmOpt : ownerOpt;
        const displayAmount =
          activeOpt?.amount ||
          depositRoutingOptions?.depositAmount ||
          Number(currentTenant.depositShareAmount || 0) ||
          Number(currentTenant.depositPaid || 0);

        return (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">Pay Deposit / Advance Share</h3>
                <p className="text-xs text-[#546E7A]">
                  {currentTenant.propertyName} • Unit {currentTenant.unitNumber}
                </p>
              </div>
              <button
                onClick={() => {
                  setIsDepositPayModalOpen(false);
                  setDepositRecipientOverride(null);
                }}
                className="text-[#546E7A] hover:text-[#171717] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-[#171717] block">
                  {depositRecipientType === 'PRIMARY_ROOMMATE' && rmOpt
                    ? 'Advance Share Reimbursement'
                    : 'Refundable Deposit Due'}
                </span>
                <span className="text-[10px] text-[#546E7A]">
                  Staywise Escrow-Routed Settlement
                </span>
              </div>
              <span className="text-xl font-black text-[#06110c] font-tabular">
                ₹{displayAmount.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Recipient Selector: Property Owner vs Primary Roommate */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <label className="font-bold text-[#171717]">Escrow Payout Destination *</label>
                {depositRoutingLoading && (
                  <span className="text-[10px] text-[#546E7A]">Loading verified banks...</span>
                )}
              </div>

              <div className={`grid gap-2 ${rmOpt ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {(() => {
                  const ownerLocked = Boolean(depositRoutingOptions?.ownerOptionLocked && rmOpt);
                  return (
                    <button
                      type="button"
                      disabled={ownerLocked}
                      onClick={() => {
                        if (!ownerLocked) setDepositRecipientType('OWNER_ESCROW');
                      }}
                      title={ownerLocked ? `Disabled: ${rmOpt?.recipientName} already paid the full deposit to the owner` : 'Route payment to property owner'}
                      className={`p-2.5 rounded-2xl border text-left transition ${
                        ownerLocked
                          ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-70 cursor-not-allowed'
                          : depositRecipientType === 'OWNER_ESCROW' || !rmOpt
                          ? 'bg-[#06110c] text-white border-[#06110c] cursor-pointer'
                          : 'bg-[#F7F8F6] text-[#171717] border-[#D2DDD7] hover:border-[#06110c]/40 cursor-pointer'
                      }`}
                    >
                      <div className="text-[11px] font-black flex items-center justify-between gap-1">
                        <span>Property Owner</span>
                        {ownerLocked ? (
                          <span className="text-[8px] uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-bold">
                            Disabled
                          </span>
                        ) : depositRoutingOptions?.recommendedRecipient === 'OWNER_ESCROW' && (
                          <span className="text-[8px] uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                            Rec
                          </span>
                        )}
                      </div>
                      <div className={`text-[10px] truncate mt-0.5 ${
                        ownerLocked
                          ? 'text-slate-400'
                          : depositRecipientType === 'OWNER_ESCROW' || !rmOpt
                          ? 'text-white/75'
                          : 'text-[#546E7A]'
                      }`}>
                        {ownerLocked
                          ? `Held via ${rmOpt?.recipientName}`
                          : (ownerOpt?.recipientName || 'Owner Escrow')}
                      </div>
                    </button>
                  );
                })()}

                {rmOpt && (
                  <button
                    type="button"
                    onClick={() => setDepositRecipientType('PRIMARY_ROOMMATE')}
                    className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                      depositRecipientType === 'PRIMARY_ROOMMATE'
                        ? 'bg-[#06110c] text-white border-[#06110c]'
                        : 'bg-[#F7F8F6] text-[#171717] border-[#D2DDD7] hover:border-[#06110c]/40'
                    }`}
                  >
                    <div className="text-[11px] font-black flex items-center justify-between gap-1">
                      <span>Primary {peerSingular}</span>
                      {depositRoutingOptions?.recommendedRecipient === 'PRIMARY_ROOMMATE' && (
                        <span className="text-[8px] uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                          Rec
                        </span>
                      )}
                    </div>
                    <div className={`text-[10px] truncate mt-0.5 ${
                      depositRecipientType === 'PRIMARY_ROOMMATE' ? 'text-white/75' : 'text-[#546E7A]'
                    }`}>
                      {rmOpt.recipientName}
                    </div>
                  </button>
                )}
              </div>

              {/* Dynamic Verified Bank / UPI Destination Card */}
              {activeOpt && (
                <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-[#546E7A]">
                      Verified Payout Account
                    </span>
                    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${
                      activeOpt.bankVerified
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {activeOpt.bankVerified ? 'Verified ✓' : 'Bank Setup Pending'}
                    </span>
                  </div>
                  <div className="font-black text-[#171717] text-xs">{activeOpt.recipientName}</div>
                  <div className="font-mono text-[11px] text-[#334155]">
                    {activeOpt.destinationMasked}
                    {activeOpt.ifsc ? ` • IFSC ${activeOpt.ifsc}` : ''}
                  </div>
                  {activeOpt.upiId && activeOpt.accountMasked && (
                    <div className="font-mono text-[10px] text-[#546E7A]">UPI: {activeOpt.upiId}</div>
                  )}
                </div>
              )}

              {depositRoutingOptions?.ownerDepositAlreadyHeld && depositRecipientType === 'OWNER_ESCROW' && rmOpt && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[10px] font-semibold">
                  Note: {rmOpt.recipientName} already paid the full original deposit (₹{depositRoutingOptions.originalUnitDeposit.toLocaleString('en-IN')}) to the owner. Selecting <b>Primary {peerSingular}</b> avoids double-charging the owner.
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-indigo-950 text-[10px] leading-snug">
                <b>Why Staywise Escrow?</b> Funds are collected once into Staywise Escrow and auto-routed to the verified bank/UPI above with an immutable double-entry <span className="font-mono font-bold">SW-ESC</span> ledger receipt — safer than direct P2P transfers.
              </div>
            </div>

            {depositPayError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{depositPayError}</span>
              </div>
            )}

            <form onSubmit={handlePaySecurityDeposit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#171717] mb-1.5">Payment Method *</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'UPI', label: 'UPI' },
                    { id: 'CARD', label: 'Card' },
                    { id: 'BANK_TRANSFER', label: 'Bank NEFT/IMPS' }
                  ] as const).map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDepositPayMethod(m.id)}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        depositPayMethod === m.id
                          ? 'bg-[#06110c] text-white border-[#06110c]'
                          : 'bg-[#F7F8F6] text-[#171717] border-[#D2DDD7]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#171717] mb-1">UTR / Transaction Reference (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. UPI-432198765432"
                  value={depositPayRef}
                  onChange={e => setDepositPayRef(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] text-[#171717] font-mono font-bold"
                />
              </div>

              <button
                type="submit"
                disabled={depositPaySaving || depositRoutingLoading}
                className="w-full py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {depositPaySaving
                  ? 'Routing via Staywise Escrow...'
                  : `Pay ₹${displayAmount.toLocaleString('en-IN')} via Escrow → ${
                      depositRecipientType === 'PRIMARY_ROOMMATE' && rmOpt ? rmOpt.recipientName : 'Owner'
                    }`}
              </button>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Modal: Mandatory Tenant Bank Account & Auto-Debit Confirmation */}
      {isTenantBankModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">Bank Account &amp; Auto-Debit</h3>
                <p className="text-xs text-[#546E7A]">Mandatory setup for rent auto-debit &amp; deposit refunds</p>
              </div>
              <button onClick={() => setIsTenantBankModalOpen(false)} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {tenantBankError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{tenantBankError}</span>
              </div>
            )}

            <form onSubmit={handleSaveTenantBankAndAutopay} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#171717] mb-1">Bank Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HDFC Bank, SBI, Axis Bank"
                  value={tenantBankForm.bankName}
                  onChange={e => setTenantBankForm(prev => ({ ...prev, bankName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] text-[#171717] font-bold"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Account Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="Bank A/C number"
                    value={tenantBankForm.bankAccount}
                    onChange={e => setTenantBankForm(prev => ({ ...prev, bankAccount: e.target.value.replace(/\D/g, '') }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] text-[#171717] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Confirm Account Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="Re-enter A/C number"
                    value={tenantBankForm.confirmBankAccount}
                    onChange={e => setTenantBankForm(prev => ({ ...prev, confirmBankAccount: e.target.value.replace(/\D/g, '') }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] text-[#171717] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">IFSC Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HDFC0001234"
                    value={tenantBankForm.ifsc}
                    onChange={e => setTenantBankForm(prev => ({ ...prev, ifsc: e.target.value.toUpperCase() }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] text-[#171717] font-mono font-bold"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#D2DDD7] space-y-2.5">
                <label className="block font-bold text-[#171717]">Auto-Debit Mandate Method *</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'UPI_AUTOPAY', label: 'UPI AutoPay' },
                    { id: 'CARD', label: 'Card' },
                    { id: 'BANK_MANDATE', label: 'eNACH Bank' }
                  ] as const).map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTenantBankForm(prev => ({ ...prev, autopayMethod: m.id }))}
                      className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        tenantBankForm.autopayMethod === m.id
                          ? 'bg-[#06110c] text-white border-[#06110c]'
                          : 'bg-[#F7F8F6] text-[#171717] border-[#D2DDD7]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {tenantBankForm.autopayMethod === 'UPI_AUTOPAY' ? (
                  <input
                    type="text"
                    required
                    placeholder="UPI ID (e.g. name@okhdfcbank)"
                    value={tenantBankForm.upiId}
                    onChange={e => setTenantBankForm(prev => ({ ...prev, upiId: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] text-[#171717] font-bold"
                  />
                ) : (
                  <input
                    type="text"
                    required
                    placeholder={tenantBankForm.autopayMethod === 'CARD' ? 'Card last 4 digits (e.g. 4242)' : 'eNACH mandate reference'}
                    value={tenantBankForm.autopayDetails}
                    onChange={e => setTenantBankForm(prev => ({ ...prev, autopayDetails: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] text-[#171717] font-mono font-bold"
                  />
                )}
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={tenantBankForm.consent}
                  onChange={e => setTenantBankForm(prev => ({ ...prev, consent: e.target.checked }))}
                  className="mt-0.5 accent-[#06110c]"
                />
                <span className="text-[11px] font-semibold text-[#171717] leading-snug">
                  I confirm this bank account and authorize mandatory rent &amp; deposit auto-debit mandate activation.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tenantBankForm.rentProtectionOpted}
                  onChange={e => setTenantBankForm(prev => ({ ...prev, rentProtectionOpted: e.target.checked }))}
                  className="mt-0.5 accent-emerald-700"
                />
                <span className="text-[11px] font-semibold text-emerald-950 leading-snug">
                  Optional: Enable <b>Rent &amp; Deposit Protection</b> add-on for this lease.
                </span>
              </label>

              <p className="text-[10px] text-[#546E7A] leading-tight">
                Sandbox note: clicking below runs a simulated ₹1 penny-drop test — no real bank debit occurs.
              </p>

              <button
                type="submit"
                disabled={tenantBankSaving}
                className="w-full py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition cursor-pointer"
              >
                {tenantBankSaving ? 'Running ₹1 Test & Activating...' : 'Verify Bank (₹1 Test - Sandbox) & Activate Auto-Debit'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Request Move-Out */}
      {isMoveOutModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">Request Move-Out &amp; Settlement</h3>
                <p className="text-xs text-[#546E7A]">Initiate move-out inspection and escrow deposit release</p>
              </div>
              <button onClick={() => setIsMoveOutModalOpen(false)} className="text-[#546E7A] hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={async (e) => {
              e.preventDefault();
              const targetReqId = userConnection?.id || currentTenant?.id || '';
              if (!targetReqId) return;
              const res = await requestTenantMoveOut(targetReqId, {
                moveOutDate: moveOutForm.moveOutDate,
                moveOutReason: moveOutForm.moveOutReason,
                refundDestination: moveOutForm.forwardingUpi ? `UPI: ${moveOutForm.forwardingUpi}` : undefined
              });
              if (res?.success) {
                setIsMoveOutModalOpen(false);
              }
            }} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[#171717] font-bold mb-1">Expected Move-Out Date</label>
                <input
                  type="date"
                  value={moveOutForm.moveOutDate}
                  onChange={(e) => setMoveOutForm({ ...moveOutForm, moveOutDate: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
                />
              </div>

              <div>
                <label className="block text-[#171717] font-bold mb-1">Reason for Move-Out</label>
                <select
                  value={moveOutForm.moveOutReason}
                  onChange={(e) => setMoveOutForm({ ...moveOutForm, moveOutReason: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
                >
                  <option value="Job relocation">Job relocation</option>
                  <option value="Lease tenure completed">Lease tenure completed</option>
                  <option value="Moving to larger apartment">Moving to larger apartment</option>
                  <option value="Personal reasons">Personal reasons</option>
                </select>
              </div>

              <div>
                <label className="block text-[#171717] font-bold mb-1">Refund Bank UPI ID (For Escrow Release)</label>
                <input
                  type="text"
                  placeholder="e.g. resident@okhdfcbank"
                  value={moveOutForm.forwardingUpi}
                  onChange={(e) => setMoveOutForm({ ...moveOutForm, forwardingUpi: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium font-mono"
                />
              </div>

              <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] text-[11px] text-[#171717] leading-relaxed">
                <b>7-Day Escrow Guarantee:</b> When your owner approves, your deposit is settled <b>instantly</b> minus any unpaid dues. If your owner doesn&apos;t respond within 7 days, you can escalate to Staywise Admin for forced escrow release — and connect to a new Staywise owner anytime with zero lock-in.
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition shadow-xs cursor-pointer"
              >
                Confirm Move-Out Request
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
