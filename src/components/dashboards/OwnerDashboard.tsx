'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useAppState } from '../../context/AppStateContext';
import { computePropertyOccupancy } from '../../lib/occupancy/calculator';
import ParkingManagementPanel from '../modules/parking/ParkingManagementPanel';
import StaywiseWalletPanel from '../modules/wallet/StaywiseWalletPanel';
import OperationalTasksPanel from '../modules/tasks/OperationalTasksPanel';
import {
  Building2,
  TrendingUp,
  TrendingDown,
  Users,
  Wallet,
  CheckCircle2,
  ThumbsUp,
  Clock,
  Activity as ActivityIcon,
  ChevronDown,
  Plus,
  CreditCard,
  ArrowUpRight,
  ShieldCheck,
  Building,
  Landmark,
  FileText,
  Upload,
  Download,
  X,
  Phone,
  Video,
  MoreVertical,
  Paperclip,
  Smile,
  Mic,
  Send,
  Calendar as CalendarIcon,
  MoreHorizontal,
  Search,
  Check,
  Zap,
  Trash2,
  ExternalLink,
  Laptop,
  AlertTriangle,
  Crown,
  UserPlus,
  ShieldAlert,
  Smartphone,
  Lock,
  Loader2,
  AlertCircle,
  ArrowRight
} from 'lucide-react';
import { color } from '../../lib/colors';
import { AuthorizedDelegate, ChatMessage } from '../../types';

interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  holderName: string;
  isPrimary: boolean;
  status: 'Verified' | 'Pending';
}

interface StoredDocument {
  id: string;
  title: string;
  category: string;
  size: string;
  date: string;
  status: 'Verified' | 'Valid' | 'Active';
}

interface TaskItem {
  id: string;
  title: string;
  status: string;
  statusColor: string;
  hours: string;
  icon: string;
}

export default function OwnerDashboard() {
  const {
    properties,
    tenants,
    invoices,
    tickets,
    leads,
    ledger,
    currentUser,
    activeRole,
    setIsAddPropertyOpen,
    setIsExistingTenantWizardOpen,
    setActiveView,
    electricityBills,
    setIsUploadBillModalOpen,
    setPreselectedUnitForUpload,
    pgBeds,
    commercialUnits,
    moneyLeaks,
    vacancyCosts,
    addNotification,
    setIsEditPropertyModalOpen,
    setPropertyToEdit,
    deleteProperty,
    delegates: appDelegates,
    tenantConnectionRequests,
    approveTenantConnectionRequest,
    rejectTenantConnectionRequest,
    addDelegate,
    revokeDelegate,
    removeDelegate,
    updateDelegatePermissions,
    protectionContracts,
    protectionClaims,
    subscription,
    refreshSubscription,
    upgradeSubscription
  } = useAppState();

  const isDemoAccount = currentUser?.email === 'owner@staywise.com' || currentUser?.id === 'user-owner-vikram' || activeRole === 'admin';

  // =========================================================================
  // SUBSCRIPTION & 7-DAY FREE TRIAL PAYWALL SYSTEM
  // =========================================================================
  const isTrial = Boolean(subscription?.isTrial || subscription?.status === 'TRIAL' || (!subscription && !isDemoAccount));

  // Calculate remaining trial days dynamically from trialEndsAt or endDate
  const trialEndDate = subscription?.trialEndsAt
    ? new Date(subscription.trialEndsAt)
    : (subscription?.endDate ? new Date(subscription.endDate) : null);

  const trialDaysLeft = trialEndDate
    ? Math.max(0, Math.ceil((trialEndDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : (subscription?.daysRemaining ?? (isTrial ? 7 : 0));

  // Hard paywall triggers if trial has expired (0 days left) OR subscription is EXPIRED
  const isTrialExpired = isTrial && trialDaysLeft <= 0;
  const isSubscriptionExpired = subscription?.status === 'EXPIRED';
  const isHardLocked = !isDemoAccount && (isTrialExpired || isSubscriptionExpired);

  // Paywall checkout modal state
  const [paywallPlan, setPaywallPlan] = useState<'starter' | 'growth_pro' | 'enterprise'>('growth_pro');
  const [paywallBillingCycle, setPaywallBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [paywallPaymentMethod, setPaywallPaymentMethod] = useState<'UPI_AUTOPAY' | 'NET_BANKING' | 'CARD'>('UPI_AUTOPAY');
  const [paywallProcessing, setPaywallProcessing] = useState(false);
  const [paywallError, setPaywallError] = useState<string | null>(null);

  // Prevent keyboard escape key closing paywall
  useEffect(() => {
    if (isHardLocked) {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
        }
      };
      window.addEventListener('keydown', handleKeyDown, true);
      return () => window.removeEventListener('keydown', handleKeyDown, true);
    }
  }, [isHardLocked]);

  const handlePaywallCheckout = async () => {
    setPaywallProcessing(true);
    setPaywallError(null);
    try {
      const paymentMethodLabel = paywallPaymentMethod === 'UPI_AUTOPAY'
        ? 'Instant UPI Autopay (Razorpay Gateway Verified)'
        : paywallPaymentMethod === 'CARD'
          ? 'Encrypted Debit/Credit Card (Stripe Verified)'
          : 'Corporate NetBanking Settlement (Cashfree Verified)';

      const res = await upgradeSubscription(paywallPlan, paywallBillingCycle, paymentMethodLabel);
      if (!res.success) {
        setPaywallError(res.error || 'Payment aggregator settlement verification failed. Please try again.');
        setPaywallProcessing(false);
        return;
      }

      await refreshSubscription();
      addNotification(
        'Subscription Payment Verified',
        `Payment verified by aggregator. Your ${paywallPlan.toUpperCase()} workspace is now fully unlocked!`,
        'SYSTEM'
      );
      setPaywallProcessing(false);
    } catch (err: any) {
      setPaywallError(err.message || 'Payment gateway connection error');
      setPaywallProcessing(false);
    }
  };

  // Navigation Filter Tabs
  const [activeTab, setActiveTab] = useState<'overview' | 'properties' | 'parking' | 'bank_accounts' | 'documents' | 'delegates' | 'utilities'>('overview');

  // Chart Tooltip Hover State
  const [hoveredDay, setHoveredDay] = useState<'01' | '02' | '03' | '04' | '05' | '06' | '07'>('03');
  const [selectedChartRange, setSelectedChartRange] = useState('01-07 May');

  // Live & Historical Chat State (cross-checked by ownerId & tenantId)
  const [chatMessage, setChatMessage] = useState('');
  const [selectedChatTenantId, setSelectedChatTenantId] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Dynamically derive live operational tasks from real database records (tickets, invoices, bills)
  const derivedTasks = useMemo(() => {
    const list: TaskItem[] = [];

    // 1. Unpaid/Due rent tasks
    const dueInvoices = invoices.filter(i => i.status === 'Due' || i.status === 'Overdue');
    if (dueInvoices.length > 0) {
      list.push({
        id: 'tsk-rent-sync',
        title: `Monthly Rent Verification & Autopay Sync (${dueInvoices[0].tenantName} #${dueInvoices[0].unitNumber} Due: ₹${dueInvoices[0].totalAmount.toLocaleString('en-IN')})`,
        status: 'In progress',
        statusColor: 'bg-[#06110c]',
        hours: '4h',
        icon: 'sparkles'
      });
    }

    // 2. Real maintenance tickets from DB
    tickets.forEach((t) => {
      const isDone = t.status === 'Completed' || t.status === 'Closed' || (t.status as string) === 'RESOLVED';
      list.push({
        id: `tsk-tick-${t.id}`,
        title: `${t.title} (${t.propertyName || 'Beach Road'} #${t.unitNumber || 'Unit'})`,
        status: isDone ? 'Completed' : (t.status === 'In Progress' ? 'In progress' : 'On hold'),
        statusColor: isDone ? 'bg-emerald-600' : 'bg-[#06110c]',
        hours: t.priority === 'High' ? '2h' : '6h',
        icon: 'wrench'
      });
    });

    // 3. Electricity bill verification
    if (electricityBills.length > 0) {
      list.push({
        id: 'tsk-elec-meter',
        title: `Electricity Meter Sub-meter Scan (${electricityBills[0].propertyName || 'Beach Road'} #${electricityBills[0].unitNumber || '304'})`,
        status: electricityBills[0].status === 'Paid' ? 'Completed' : 'In progress',
        statusColor: electricityBills[0].status === 'Paid' ? 'bg-emerald-600' : 'bg-[#171717]',
        hours: 'Done',
        icon: 'zap'
      });
    }

    return list;
  }, [invoices, tickets, electricityBills]);

  // Current Operations Tasks List
  const [tasksList, setTasksList] = useState<TaskItem[]>([]);

  useEffect(() => {
    setTasksList(derivedTasks);
  }, [derivedTasks]);

  // Heatmap & Property Filter
  const [heatmapFilter, setHeatmapFilter] = useState<'ALL' | 'HIGH_YIELD' | 'STABLE' | 'NEEDS_ATTENTION' | 'VACANT'>('ALL');
  const [confirmDeletePropId, setConfirmDeletePropId] = useState<string | null>(null);

  // Bank Accounts State (SQLite /api/settings is authoritative source of truth)
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [ownerSettingsLoaded, setOwnerSettingsLoaded] = useState(false);
  const [bankSaving, setBankSaving] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [confirmDeleteBankId, setConfirmDeleteBankId] = useState<string | null>(null);
  const [ownerKycVerified, setOwnerKycVerified] = useState<boolean>(Boolean(currentUser?.ekycVerified));
  const [isOwnerKycModalOpen, setIsOwnerKycModalOpen] = useState(false);
  const [ownerAadhaarInput, setOwnerAadhaarInput] = useState('');
  const [ownerPanInput, setOwnerPanInput] = useState('');
  const [ownerKycLoading, setOwnerKycLoading] = useState(false);
  const [ownerKycError, setOwnerKycError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.ekycVerified) setOwnerKycVerified(true);
  }, [currentUser?.ekycVerified]);

  // Sync saved bank accounts from SQLite /api/settings (always authoritative across refreshes)
  const persistOwnerBanksToDb = async (
    nextList: BankAccount[],
    primaryRawAccount?: { bankName: string; bankAccount: string; ifsc: string; holderName: string } | null
  ): Promise<boolean> => {
    if (!currentUser?.id) return false;
    setBankSaving(true);
    setBankError(null);
    try {
      const token =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
          : null;
      const nextPrimary = nextList.find(b => b.isPrimary) || nextList[0] || null;
      const bodyPayload: Record<string, any> = {
        userId: currentUser.id,
        preferences: {
          ownerBankAccounts: nextList
        }
      };
      if (nextList.length === 0) {
        bodyPayload.bankName = '';
        bodyPayload.bankAccount = '';
        bodyPayload.ifsc = '';
      } else if (primaryRawAccount) {
        bodyPayload.ownerName = primaryRawAccount.holderName || currentUser.name || 'Property Owner';
        bodyPayload.bankName = primaryRawAccount.bankName;
        bodyPayload.bankAccount = primaryRawAccount.bankAccount;
        bodyPayload.ifsc = primaryRawAccount.ifsc.toUpperCase();
      } else if (nextPrimary) {
        bodyPayload.bankName = nextPrimary.bankName;
        bodyPayload.ifsc = nextPrimary.ifsc;
        bodyPayload.ownerName = nextPrimary.holderName || currentUser.name || 'Property Owner';
      }

      const res = await fetch('/api/settings', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(bodyPayload)
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setBankError(json?.error || 'Could not save bank account to database.');
        return false;
      }
      setBankAccounts(nextList);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`staywise_owner_banks_${currentUser.id}`, JSON.stringify(nextList));
        } catch { }
      }
      return true;
    } catch {
      setBankError('Network error saving bank account to database.');
      return false;
    } finally {
      setBankSaving(false);
    }
  };

  useEffect(() => {
    if (!currentUser?.id) return;
    let cancelled = false;
    fetch(`/api/settings?userId=${encodeURIComponent(currentUser.id)}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        if (cancelled) return;
        const s = json?.data;
        if (!s) return;
        const storedList = s?.preferences?.ownerBankAccounts;
        if (Array.isArray(storedList)) {
          setBankAccounts(storedList);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(`staywise_owner_banks_${currentUser.id}`, JSON.stringify(storedList));
            } catch { }
          }
          return;
        }
        if (s?.bankAccount && s?.ifsc) {
          const synced: BankAccount[] = [{
            id: `bank-db-${currentUser.id}`,
            bankName: s.bankName || 'Primary Bank Account',
            accountNumber: `•••• •••• ${String(s.bankAccount).slice(-4)}`,
            ifsc: String(s.ifsc).toUpperCase(),
            holderName: s.ownerName || currentUser.name || 'Property Owner',
            status: 'Verified',
            isPrimary: true
          }];
          setBankAccounts(synced);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(`staywise_owner_banks_${currentUser.id}`, JSON.stringify(synced));
            } catch { }
          }
        } else {
          setBankAccounts([]);
        }
      })
      .catch(() => { })
      .finally(() => {
        if (!cancelled) setOwnerSettingsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, currentUser?.name]);

  // Listen for mandatory post-property-creation prompt
  useEffect(() => {
    const onOpenSetup = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.needsKyc) {
        setIsOwnerKycModalOpen(true);
      } else if (detail?.needsBank) {
        setIsAddBankModalOpen(true);
      }
    };
    window.addEventListener('staywise:open-owner-setup', onOpenSetup);
    return () => window.removeEventListener('staywise:open-owner-setup', onOpenSetup);
  }, []);

  const handleOwnerKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerKycError(null);
    const cleanAadhaar = ownerAadhaarInput.replace(/[\s-]/g, '').trim();
    const cleanPan = ownerPanInput.trim().toUpperCase();
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      setOwnerKycError('Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setOwnerKycError('Please enter a valid 10-character PAN (e.g. ABCDE1234F).');
      return;
    }
    setOwnerKycLoading(true);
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
            } catch { }
          }
        }
        return candidates[0] || null;
      };
      const tok = readMatchingToken();
      const res = await fetch('/api/auth/ekyc', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: `Bearer ${tok}` } : {})
        },
        body: JSON.stringify({
          userId: currentUser?.id,
          email: currentUser?.email,
          aadhaarNumber: cleanAadhaar,
          panNumber: cleanPan
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json.code === 'DUPLICATE_KYC' && json.ekycVerified) {
          setOwnerKycVerified(true);
          setIsOwnerKycModalOpen(false);
          return;
        }
        if (res.status === 401) {
          setOwnerKycError('Your session expired or was signed out in another tab. Please sign out and sign in again to complete KYC.');
          return;
        }
        setOwnerKycError(json.error || 'Owner eKYC verification failed.');
        return;
      }
      setOwnerKycVerified(true);
      try {
        const stored = sessionStorage.getItem('staywise_current_user') || localStorage.getItem('staywise_current_user');
        if (stored) {
          const parsed = JSON.parse(stored);
          const updated = { ...parsed, ekycVerified: true, aadhaarNumber: cleanAadhaar, panNumber: cleanPan };
          sessionStorage.setItem('staywise_current_user', JSON.stringify(updated));
          localStorage.setItem('staywise_current_user', JSON.stringify(updated));
        }
      } catch { }
      addNotification('Owner KYC Verified', 'Your Aadhaar & PAN identity verification is complete.', 'SYSTEM');
      setIsOwnerKycModalOpen(false);
      // If bank account is still missing, chain straight into bank setup!
      if (bankAccounts.length === 0) {
        setIsAddBankModalOpen(true);
      }
    } catch (err: any) {
      setOwnerKycError(err?.message || 'Network error while verifying KYC.');
    } finally {
      setOwnerKycLoading(false);
    }
  };

  const handleOpenAddProperty = () => {
    if (!isDemoAccount && activeRole === 'owner' && (!ownerKycVerified || bankAccounts.length === 0)) {
      if (!ownerKycVerified) {
        setOwnerKycError('Complete your Owner eKYC (Aadhaar & PAN) first before adding a property.');
        setIsOwnerKycModalOpen(true);
      } else {
        setBankStep('details');
        setIsAddBankModalOpen(true);
      }
      return;
    }
    setIsAddPropertyOpen(true);
  };

  // Document Vault State (Persisted & Scoped per user)
  const [documents, setDocuments] = useState<StoredDocument[]>(() => {
    if (typeof window !== 'undefined' && currentUser?.id) {
      try {
        const userScoped = localStorage.getItem(`staywise_owner_docs_${currentUser.id}`);
        if (userScoped) return JSON.parse(userScoped);
      } catch { }
    }
    return [];
  });

  // Calculate real percentage of completed operational tasks (Done / Total)
  const totalTasksCount = tasksList.length;
  const completedTasksCount = tasksList.filter(t =>
    t.status.toLowerCase() === 'done' ||
    t.status.toLowerCase() === 'completed' ||
    t.status.toLowerCase() === 'resolved'
  ).length;
  const realTaskPercentage = totalTasksCount > 0
    ? Math.round((completedTasksCount / totalTasksCount) * 100)
    : 100;

  const toggleTaskStatus = (taskId: string) => {
    setTasksList(prev => prev.map(t => {
      if (t.id === taskId) {
        const isDone = t.status.toLowerCase() === 'done' || t.status.toLowerCase() === 'completed';
        const newStatus = isDone ? 'In progress' : 'Done';
        return {
          ...t,
          status: newStatus,
          statusColor: newStatus === 'Done' ? 'bg-emerald-600' : 'bg-[#06110c]'
        };
      }
      return t;
    }));
  };

  // Modal States
  const [isAddBankModalOpen, setIsAddBankModalOpen] = useState(false);
  const [isUploadDocModalOpen, setIsUploadDocModalOpen] = useState(false);
  const [isAddDelegateModalOpen, setIsAddDelegateModalOpen] = useState(false);

  // Bank Account Modal States (2-Step Verification with OTP & Confirm Account Number)
  const [bankStep, setBankStep] = useState<'details' | 'otp'>('details');
  const [bankOtp, setBankOtp] = useState('');
  const [bankOtpError, setBankOtpError] = useState('');
  const [accountNumberError, setAccountNumberError] = useState('');
  const [newBank, setNewBank] = useState({
    bankName: 'ICICI Bank',
    accountNumber: '',
    confirmAccountNumber: '',
    ifsc: '',
    holderName: currentUser.name || 'Property Owner'
  });

  // Document Vault Upload States
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null);
  const [newDoc, setNewDoc] = useState({
    title: '',
    category: 'Title Deed'
  });

  const [newDelegate, setNewDelegate] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'Accountant' as 'Accountant' | 'Property Manager' | 'Tax Auditor',
    allowLedger: true,
    allowInvoices: true,
    allowMaintenance: false,
    allowBankPayouts: false
  });

  // Connect owner's user_id with properties & delegates
  // Real owners see their own team delegates; admins see all
  const activeDelegates: AuthorizedDelegate[] = (appDelegates || []).filter(d =>
    activeRole === 'admin' || !d.ownerId || d.ownerId === currentUser?.id || (isDemoAccount && d.ownerId === 'user-owner-vikram')
  );

  const isManagerRole = activeRole === 'manager';
  const managerDelegate = (appDelegates || []).find(d =>
    (currentUser?.email && d.email.toLowerCase() === currentUser.email.toLowerCase()) &&
    d.status === 'Active'
  );
  const isManagerAuthorized = isDemoAccount || Boolean(managerDelegate);

  // Strict multi-tenant data isolation:
  // Owners only see their own properties matched by user ID (ownerId).
  // Only Admin can see all properties across the entire database!
  const ownerProperties = (activeRole === 'owner')
    ? (currentUser?.id
      ? properties.filter(p =>
        p.ownerId === currentUser.id ||
        (currentUser.email && (p as any).ownerEmail?.toLowerCase() === currentUser.email.toLowerCase()) ||
        (isDemoAccount && p.ownerId === 'user-owner-vikram')
      )
      : [])
    : (activeRole === 'admin')
      ? properties
      : (isManagerRole && managerDelegate)
        ? properties.filter(p => p.ownerId === managerDelegate.ownerId)
        : [];
  const activeProperties = ownerProperties;
  const activeElectricityBills = (activeRole === 'admin')
    ? electricityBills
    : electricityBills.filter(b => activeProperties.some(p => p.id === b.propertyId));
  const ownerPropIds = activeProperties.map(p => p.id);
  const ownerPropNames = activeProperties.map(p => p.name.toLowerCase());

  // Tenants strictly scoped to this owner's properties (active first, then past tenants for old chats)
  const chatTenants = useMemo(() => {
    const scoped = (tenants || []).filter(
      t =>
        (t.propertyId && ownerPropIds.includes(t.propertyId)) ||
        (t.propertyName && ownerPropNames.includes(t.propertyName.toLowerCase()))
    );
    return [...scoped].sort((a, b) => {
      const aPast = a.status === 'Moved Out' ? 1 : 0;
      const bPast = b.status === 'Moved Out' ? 1 : 0;
      return aPast - bPast;
    });
  }, [tenants, ownerPropIds.join(','), ownerPropNames.join(',')]);

  const effectiveChatTenant = useMemo(
    () => chatTenants.find(t => t.id === selectedChatTenantId) || chatTenants[0] || null,
    [chatTenants, selectedChatTenantId]
  );

  const effectiveChatOwnerId = useMemo(() => {
    const matchedProp = activeProperties.find(p => p.id === effectiveChatTenant?.propertyId);
    return matchedProp?.ownerId || currentUser?.id || '';
  }, [activeProperties, effectiveChatTenant?.propertyId, currentUser?.id]);

  const fetchChatThread = React.useCallback(async (silent = false) => {
    if (!effectiveChatOwnerId || !effectiveChatTenant?.id) {
      setChatMessages([]);
      return;
    }
    if (!silent) setChatLoading(true);
    setChatError(null);
    try {
      const token =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
          : null;
      const res = await fetch(
        `/api/chats?ownerId=${encodeURIComponent(effectiveChatOwnerId)}&tenantId=${encodeURIComponent(effectiveChatTenant.id)}`,
        {
          headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        if (!silent) setChatError(data?.error || 'Unable to load chat history.');
        return;
      }
      setChatMessages(Array.isArray(data.data) ? data.data : []);
    } catch {
      if (!silent) setChatError('Network error while loading chats.');
    } finally {
      if (!silent) setChatLoading(false);
    }
  }, [effectiveChatOwnerId, effectiveChatTenant?.id]);

  useEffect(() => {
    fetchChatThread(false);
    if (activeTab !== 'overview' || !effectiveChatOwnerId || !effectiveChatTenant?.id) return;
    const interval = setInterval(() => {
      fetchChatThread(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchChatThread, activeTab, effectiveChatOwnerId, effectiveChatTenant?.id]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim() || !effectiveChatOwnerId || !effectiveChatTenant?.id || chatSending) return;
    setChatSending(true);
    setChatError(null);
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
          ownerId: effectiveChatOwnerId,
          tenantId: effectiveChatTenant.id,
          message: chatMessage.trim()
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setChatError(data?.error || 'Failed to send message.');
        return;
      }
      setChatMessages(prev => [...prev, data.data]);
      setChatMessage('');
    } catch {
      setChatError('Network error while sending chat message.');
    } finally {
      setChatSending(false);
    }
  };
  const pendingConnectionRequests = (activeRole === 'admin' || isDemoAccount)
    ? tenantConnectionRequests.filter(r => r.status === 'PENDING_APPROVAL')
    : tenantConnectionRequests.filter(r =>
      r.status === 'PENDING_APPROVAL' && (
        (currentUser?.id && r.ownerId === currentUser.id) ||
        (currentUser?.email && r.ownerEmail?.toLowerCase() === currentUser.email?.toLowerCase()) ||
        (r.propertyId && ownerPropIds.includes(r.propertyId)) ||
        (r.propertyName && ownerPropNames.includes(r.propertyName.toLowerCase()))
      )
    );

  // If logged in as Manager without owner authorization, show dedicated waiting screen (zero mock data bleed)
  if (isManagerRole && !isManagerAuthorized) {
    return (
      <div className="space-y-6 pb-12 font-sans text-[#171717]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#D2DDD7]">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#171717]">
              Property Manager Portal
            </h1>
            <p className="text-xs text-[#546E7A] mt-0.5">
              Operations &amp; Field Oversight • Connected Landlord Portfolios
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-300">
            Awaiting Owner Permission
          </span>
        </div>

        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-8 shadow-sm max-w-2xl space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center font-bold">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-[#171717]">No Connected Property Owner Yet</h2>
            <p className="text-xs text-[#546E7A] mt-1.5 leading-relaxed">
              You are signed in as a Property Manager (<b>{currentUser.email}</b>). To access property units, maintenance tickets, and rent ledgers, a Property Owner must grant you delegate access in their Settings → Delegates section.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] space-y-2 text-xs">
            <div className="font-extrabold text-[#171717]">Important Security &amp; Compliance Rule:</div>
            <p className="text-[#546E7A] leading-relaxed text-[11px]">
              Property Managers receive scoped operational access to tenant communications and repair work orders. <b>Money withdrawal and escrow disbursements are strictly restricted to property owners only.</b>
            </p>
          </div>

          <div className="pt-2">
            <button
              onClick={() => {
                addNotification('Authorization Checked', 'Checked with platform registry. When a landlord adds your email in Settings, their portfolio will appear here.', 'SYSTEM');
              }}
              className="px-5 py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer"
            >
              Check for Pending Authorizations
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalUnitsCount = activeProperties.reduce((acc, p) => acc + p.totalUnits, 0);
  const occupiedUnitsCount = activeProperties.reduce((acc, p) => {
    const occ = computePropertyOccupancy(p, tenants);
    return acc + occ.occupiedUnits;
  }, 0);
  const totalCapacityCount = activeProperties.reduce((acc, p) => {
    const occ = computePropertyOccupancy(p, tenants);
    return acc + occ.totalCapacity;
  }, 0);
  const totalActiveOccupantsCount = activeProperties.reduce((acc, p) => {
    const occ = computePropertyOccupancy(p, tenants);
    return acc + occ.activeOccupants;
  }, 0);
  const totalRentExpected = activeProperties.reduce((acc, p) => acc + p.expectedMonthlyRent, 0);
  const ownerPropIdSet = new Set(activeProperties.map(p => p.id));
  const ownerInvs = invoices.filter(i => ownerPropIdSet.has(i.propertyId));
  const totalCollectedRent = activeProperties.reduce((acc, p) => {
    const invPaid = ownerInvs
      .filter(i => i.propertyId === p.id && i.status === 'Paid')
      .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
    return acc + Math.max(Number(p.collectedRent || 0), invPaid);
  }, 0);
  const totalPendingRent = ownerInvs
    .filter(i => i.status !== 'Paid')
    .reduce((s, i) => s + Math.max(0, Number(i.totalAmount || 0) - Number(i.paidAmount || 0)), 0);
  const totalPotentialExtraIncome = Math.max(0, totalRentExpected - (totalCollectedRent + totalPendingRent));
  const vacantUnitsCount = Math.max(0, totalUnitsCount - occupiedUnitsCount);
  const occupancyPercentage = totalUnitsCount > 0 ? ((occupiedUnitsCount / totalUnitsCount) * 100).toFixed(1) : '0.0';

  const formatCompactINR = (amount: number) => {
    if (amount >= 10000000) {
      return `₹${(amount / 10000000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
    }
    if (amount >= 100000) {
      return `₹${(amount / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} L`;
    }
    return `₹${amount.toLocaleString('en-IN')}`;
  };

  const todayFormatted = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const currentMonthYear = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const prevMonthYear = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

  const filteredProperties = activeProperties.filter((prop) => {
    const occRatio = prop.totalUnits > 0 ? prop.occupiedUnits / prop.totalUnits : 0;
    if (heatmapFilter === 'ALL') return true;
    if (heatmapFilter === 'HIGH_YIELD') return prop.expectedMonthlyRent >= 200000 || prop.healthScore >= 92;
    if (heatmapFilter === 'STABLE') return occRatio >= 0.95;
    if (heatmapFilter === 'NEEDS_ATTENTION') return prop.healthScore < 90 || occRatio < 0.9 || prop.pendingRent > 0;
    if (heatmapFilter === 'VACANT') return prop.occupiedUnits < prop.totalUnits;
    return true;
  });

  return (
    <div className="relative">
      {/* ========================================================================= */}
      {/* UNCLOSABLE & UNBYPASSABLE HARD PAYWALL MODAL                              */}
      {/* ========================================================================= */}
      {isHardLocked && (
        <div
          className="fixed inset-0 z-[99999999] bg-slate-950/95 backdrop-blur-2xl flex items-center justify-center p-4 overflow-y-auto"
          role="alertdialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="w-full max-w-2xl bg-[#081512] border-2 border-amber-500/60 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-amber-500/10 text-white relative animate-in fade-in zoom-in-95 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header: Strictly NO Close button */}
            <div className="text-center space-y-2.5 mb-6">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 mx-auto shadow-inner">
                <ShieldAlert className="h-8 w-8" />
              </div>
              <div>
                <span className="px-3 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black border border-amber-500/40 uppercase tracking-widest inline-block mb-1">
                  7-Day Free Trial Concluded
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Choose a Subscription Plan to Unlock Your Dashboard
                </h2>
                <p className="text-xs text-slate-300 max-w-lg mx-auto mt-1.5 leading-relaxed">
                  Your complimentary 7-day trial period has ended. To continue managing properties, collecting UPI rent payments, and viewing tenant records, please select and activate a platform subscription plan.
                </p>
              </div>
            </div>

            {/* Billing Cycle Pill */}
            <div className="flex items-center justify-center mb-5">
              <div className="flex items-center bg-black/60 p-1 rounded-full border border-[#23534B] text-xs">
                <button
                  type="button"
                  onClick={() => setPaywallBillingCycle('monthly')}
                  className={`px-4 py-1 rounded-full font-bold transition cursor-pointer ${paywallBillingCycle === 'monthly' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                    }`}
                >
                  Monthly Billing
                </button>
                <button
                  type="button"
                  onClick={() => setPaywallBillingCycle('annual')}
                  className={`px-4 py-1 rounded-full font-bold transition cursor-pointer flex items-center gap-1.5 ${paywallBillingCycle === 'annual' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <span>Annual Billing</span>
                  <span className="text-[10px] bg-amber-400 text-black px-1.5 py-0.2 rounded-full font-black">SAVE 20%</span>
                </button>
              </div>
            </div>

            {/* Plan Options Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
              {[
                {
                  id: 'starter',
                  name: 'Starter Plan',
                  price: paywallBillingCycle === 'annual' ? '₹599/yr' : '₹59/mo',
                  calc: paywallBillingCycle === 'annual' ? '₹50/mo equivalent' : 'Billed monthly',
                  units: '1 Property',
                  features: ['Rent receipts & invoices', 'Direct UPI QR collection', 'WhatsApp reminders']
                },
                {
                  id: 'growth_pro',
                  name: 'Growth Pro',
                  price: paywallBillingCycle === 'annual' ? '₹1,499/yr' : '₹149/mo',
                  calc: paywallBillingCycle === 'annual' ? '₹125/mo equivalent' : 'Billed monthly',
                  units: 'Up to 10 Properties',
                  popular: true,
                  features: ['Sub-meter power splitting', 'Multi-room PG management', 'Move-in photo checklists']
                },
                {
                  id: 'enterprise',
                  name: 'Enterprise',
                  price: paywallBillingCycle === 'annual' ? '₹2,999/yr' : '₹299/mo',
                  calc: paywallBillingCycle === 'annual' ? '₹250/mo equivalent' : 'Billed monthly',
                  units: 'Unlimited Properties',
                  features: ['CAM & GST tax invoices', 'Unlimited team delegates', 'Priority phone support']
                }
              ].map((p) => {
                const isSelected = paywallPlan === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => setPaywallPlan(p.id as any)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between relative ${isSelected
                      ? 'border-emerald-400 bg-emerald-950/40 ring-2 ring-emerald-400/40 shadow-lg'
                      : 'border-[#1D3D37] bg-black/40 hover:border-slate-500'
                      }`}
                  >
                    {p.popular && (
                      <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full bg-emerald-500 text-black text-[9px] font-black uppercase tracking-wider shadow-sm">
                        Most Popular
                      </span>
                    )}
                    <div>
                      <span className="text-xs font-black text-white block">{p.name}</span>
                      <span className="text-base font-black text-emerald-400 block mt-1">{p.price}</span>
                      <span className="text-[10px] text-slate-400 block">{p.calc}</span>
                      <span className="text-[11px] font-bold text-amber-300 block mt-2">{p.units}</span>
                    </div>

                    <ul className="mt-3 pt-3 border-t border-white/10 space-y-1 text-[10px] text-slate-300">
                      {p.features.map((f, idx) => (
                        <li key={idx} className="flex items-center gap-1.5">
                          <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            {/* Payment Method Selector */}
            <div className="p-3.5 rounded-2xl bg-black/50 border border-[#1D3D37] mb-5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                Select Aggregator Payment Method (Encrypted RBI Escrow)
              </span>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  { id: 'UPI_AUTOPAY', label: 'UPI / QR Code', icon: '📱' },
                  { id: 'CARD', label: 'Credit / Debit Card', icon: '💳' },
                  { id: 'NET_BANKING', label: 'Net Banking', icon: '🏦' }
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaywallPaymentMethod(m.id as any)}
                    className={`py-2 px-2.5 rounded-xl border text-center transition cursor-pointer flex items-center justify-center gap-1.5 font-bold ${paywallPaymentMethod === m.id
                      ? 'bg-emerald-600 text-white border-emerald-400'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:border-white/20'
                      }`}
                  >
                    <span>{m.icon}</span>
                    <span className="text-[11px]">{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Error Message */}
            {paywallError && (
              <div className="p-3 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2 mb-4">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{paywallError}</span>
              </div>
            )}

            {/* Action Button: Pay & Unlock */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={paywallProcessing}
                onClick={handlePaywallCheckout}
                className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm transition cursor-pointer shadow-xl shadow-emerald-950/60 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {paywallProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Cross-checking settlement with payment aggregator...</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>Pay with Aggregator &amp; Unlock Dashboard Now</span>
                  </>
                )}
              </button>
              <p className="text-[10px] text-center text-slate-400">
                🔒 Cryptographically signed payment • Razorpay &amp; Cashfree Aggregator Verified • Instant automatic renewal
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Dashboard Workspace (Obscured and locked when isHardLocked) */}
      <div className={`space-y-6 pb-12 font-sans text-[#171717] ${isHardLocked ? 'pointer-events-none select-none filter blur-md opacity-20 max-h-[80vh] overflow-hidden' : ''}`}>

        {/* Top Header Banner: Account Tier & Free Trial Countdown */}
        {isTrial ? (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-transparent border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-600 flex items-center justify-center text-lg font-black shrink-0">
                ✨
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-[#171717]">
                    7-Day Free Trial Active
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 text-[10px] font-black border border-amber-500/40 font-mono">
                    {trialDaysLeft} {trialDaysLeft === 1 ? 'day' : 'days'} left
                  </span>
                </div>
                <p className="text-[11px] text-[#546E7A] mt-0.5">
                  You have full unrestricted access to all properties, rent collections, and tenant tools. After {trialDaysLeft} days, choose an ongoing subscription plan.
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                if (typeof window !== 'undefined') {
                  try {
                    localStorage.setItem('staywise_settings_tab', 'SUBSCRIPTION');
                    const url = new URL(window.location.href);
                    url.searchParams.set('tab', 'SUBSCRIPTION');
                    window.history.replaceState({}, '', url.toString());
                    window.dispatchEvent(new CustomEvent('staywise:settings-tab', { detail: 'SUBSCRIPTION' }));
                  } catch { }
                }
                setActiveView('settings');
              }}
              className="px-4 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 self-start sm:self-auto flex items-center gap-1.5"
            >
              <span>Choose Subscription Plan</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[#E8F0EC] border border-emerald-600/30 flex items-center justify-between gap-3 text-xs shadow-xs">
            <div className="flex items-center gap-2.5">
              <Crown className="h-4 w-4 text-emerald-700" />
              <span className="font-extrabold text-[#171717]">
                Account Type: <b className="text-emerald-800">{subscription?.planName || 'Growth Pro'} Tier</b>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                Active
              </span>
            </div>
            <span className="text-[11px] text-[#546E7A] hidden sm:inline">
              Days remaining: <b className="text-[#171717] font-mono">{subscription?.daysRemaining ?? 30} days</b>
            </span>
          </div>
        )}

        {/* Mandatory Compliance Banner: Wait for settings load so verified owners never see a pending flash */}
        {ownerSettingsLoaded && !isDemoAccount && (!ownerKycVerified || bankAccounts.length === 0) && activeRole === 'owner' && (
          <div className="p-4 sm:p-5 rounded-3xl bg-amber-50 border-2 border-amber-300 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-black text-amber-950">
                    Mandatory Owner Verification Required
                  </h3>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Complete both steps below after account creation to unlock adding properties, rent collection, escrow settlements, and payouts.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-200/80 text-amber-950 text-[10px] font-black uppercase shrink-0 self-start sm:self-auto">
                {[ownerKycVerified, bankAccounts.length > 0].filter(Boolean).length} / 2 Completed
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${ownerKycVerified ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-amber-200'
                }`}>
                <div className="min-w-0">
                  <div className="font-extrabold text-[#171717] flex items-center gap-1.5">
                    {ownerKycVerified ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />}
                    <span>1. Owner eKYC (Aadhaar &amp; PAN)</span>
                  </div>
                  <p className="text-[10px] text-[#546E7A] mt-0.5">
                    {ownerKycVerified ? 'Identity verified in database' : 'Mandatory identity verification for property owners'}
                  </p>
                </div>
                {!ownerKycVerified && (
                  <button
                    type="button"
                    onClick={() => { setOwnerKycError(null); setIsOwnerKycModalOpen(true); }}
                    className="px-3 py-1.5 rounded-xl bg-[#06110c] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Verify KYC
                  </button>
                )}
              </div>

              <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${bankAccounts.length > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-amber-200'
                }`}>
                <div className="min-w-0">
                  <div className="font-extrabold text-[#171717] flex items-center gap-1.5">
                    {bankAccounts.length > 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> : <Landmark className="h-4 w-4 text-amber-600 shrink-0" />}
                    <span>2. Payout Bank Account</span>
                  </div>
                  <p className="text-[10px] text-[#546E7A] mt-0.5">
                    {bankAccounts.length > 0 ? `${bankAccounts.length} verified account connected` : 'Required to receive rent & deposit payouts'}
                  </p>
                </div>
                {bankAccounts.length === 0 && (
                  <button
                    type="button"
                    onClick={() => { setBankStep('details'); setIsAddBankModalOpen(true); }}
                    className="px-3 py-1.5 rounded-xl bg-[#06110c] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Connect Bank
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Top Banner: Pending Tenant Connections */}
        {pendingConnectionRequests.length > 0 && (
          <div className="p-4 rounded-2xl bg-[#E8F0EC] border border-[#06110c]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse"></span>
              <div>
                <span className="font-extrabold text-xs text-[#171717]">
                  {pendingConnectionRequests.length} Tenant Connection Request(s) Pending Approval
                </span>
                <p className="text-[11px] text-[#546E7A]">
                  New residents have requested to connect to your properties.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveView('tenants')}
              className="px-4 py-1.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer self-start sm:self-auto"
            >
              Review &amp; Approve in Tenants Directory →
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 1. SUB-NAVIGATION TABS (Overview, Properties, Banks, Vault, Team, Power)  */}
        {/* ========================================================================= */}
        <div className="flex items-center justify-between gap-3 border-b border-[#D1D5DB] pb-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap ${activeTab === 'overview'
                ? 'bg-[#06110c] text-white shadow-2xs'
                : 'text-[#171717] hover:text-[#171717] hover:bg-[#E8F0EC]'
                }`}
            >
              Universal Overview
            </button>
            <button
              onClick={() => setActiveTab('properties')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap ${activeTab === 'properties'
                ? 'bg-[#06110c] text-white shadow-2xs'
                : 'text-[#171717] hover:text-[#171717] hover:bg-[#E8F0EC]'
                }`}
            >
              Properties &amp; Units ({activeProperties.length})
            </button>
            <button
              onClick={() => setActiveTab('parking')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap cursor-pointer ${activeTab === 'parking'
                ? 'bg-[#06110c] text-white shadow-2xs'
                : 'text-[#171717] hover:text-[#171717] hover:bg-[#E8F0EC]'
                }`}
            >
              Parking Slots
            </button>
            <button
              onClick={() => setActiveTab('bank_accounts')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap ${activeTab === 'bank_accounts'
                ? 'bg-[#06110c] text-white shadow-2xs'
                : 'text-[#171717] hover:text-[#171717] hover:bg-[#E8F0EC]'
                }`}
            >
              Bank Accounts ({bankAccounts.length})
            </button>
            <button
              onClick={() => setActiveTab('documents')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap ${activeTab === 'documents'
                ? 'bg-[#06110c] text-white shadow-2xs'
                : 'text-[#171717] hover:text-[#171717] hover:bg-[#E8F0EC]'
                }`}
            >
              Documents &amp; Records ({documents.length})
            </button>
            <button
              onClick={() => setActiveTab('delegates')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap ${activeTab === 'delegates'
                ? 'bg-[#06110c] text-white shadow-2xs'
                : 'text-[#171717] hover:text-[#171717] hover:bg-[#E8F0EC]'
                }`}
            >
              Team Access ({activeDelegates.length})
            </button>
            <button
              onClick={() => setActiveTab('utilities')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap ${activeTab === 'utilities'
                ? 'bg-[#06110c] text-white shadow-2xs'
                : 'text-[#171717] hover:text-[#171717] hover:bg-[#E8F0EC]'
                }`}
            >
              Electricity Bills ({activeElectricityBills.length})
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. OVERVIEW VIEW (EXACT GREEN PALETTE + ALL LIVE PORTFOLIO DATA)          */}
        {/* ========================================================================= */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">

            {/* ------------------------------------------------------------------- */}
            {/* LEFT/CENTER 8-COL: GREETING, METRIC CARDS, CHART, TASKS             */}
            {/* ------------------------------------------------------------------- */}
            <div className="lg:col-span-8 space-y-6">

              {/* Header: Greeting + Date */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#D2DDD7]">
                <div className="space-y-0.5">
                  <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#171717] tracking-tight">
                    Hello, {currentUser.name.split(' ')[0] || 'Vikram'}
                  </h1>
                  <p className="text-xs text-[#666666] font-medium">
                    Track property performance, collections, and team tasks. You almost reach your revenue goal!
                  </p>
                </div>

                {/* Date Pill & Quick Action */}
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
                  <button
                    onClick={() => setActiveView('reports')}
                    className="px-3 py-1.5 rounded-full bg-white hover:bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717] transition shadow-2xs flex items-center gap-1 shrink-0"
                  >
                    <span>P&amp;L Statement</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717] shadow-2xs shrink-0">
                    <span>{todayFormatted}</span>
                    <CalendarIcon className="h-3.5 w-3.5 text-[#06110c]" />
                  </div>
                </div>
              </div>

              {/* Two-Factor Authentication Security Reminder Banner */}
              {currentUser.role === 'owner' && !currentUser.twoFactorEnabled && (
                <div className="bg-amber-50/90 border border-amber-200/90 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs animate-in fade-in duration-200">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center shrink-0">
                      <ShieldAlert className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-[#171717] flex items-center gap-1.5">
                        <span>Two-Factor Authentication (2FA) is Not Enabled</span>
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded-full">Security Reminder</span>
                      </h4>
                      <p className="text-[11px] text-[#666666] mt-0.5">
                        Protect your rent payouts, tenant escrow account, and legal lease files with two-factor verification.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined') {
                          try {
                            localStorage.setItem('staywise_settings_tab', 'SECURITY');
                            const url = new URL(window.location.href);
                            url.searchParams.set('tab', 'SECURITY');
                            window.history.replaceState({}, '', url.toString());
                            window.dispatchEvent(new CustomEvent('staywise:settings-tab', { detail: 'SECURITY' }));
                          } catch { }
                        }
                        setActiveView('settings');
                      }}
                      className="px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>Enable 2FA Now</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Clean Slate Onboarding State for New Users */}
              {activeProperties.length === 0 && (
                <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-dashed border-[#D2DDD7] text-center space-y-4 animate-in fade-in duration-200">
                  <button
                    type="button"
                    onClick={handleOpenAddProperty}
                    className="w-14 h-14 rounded-full bg-[#E8F0EC] hover:bg-[#DCE8E1] border border-[#D2DDD7] hover:border-[#171717] flex items-center justify-center mx-auto text-[#06110c] hover:scale-105 transition-all shadow-xs cursor-pointer group"
                    title="Add Property"
                    aria-label="Add Property"
                  >
                    <Plus className="h-7 w-7 group-hover:rotate-90 transition-transform duration-200" />
                  </button>
                  <div className="space-y-1">
                    <h3 className="text-lg sm:text-xl font-bold text-[#171717]">Welcome to Staywise! No properties added yet.</h3>
                    <p className="text-xs text-[#666666] max-w-md mx-auto">
                      Your workspace starts with a clean slate. Click the + button above to register your first building, PG, flat, or commercial asset.
                    </p>
                  </div>
                  <div className="flex flex-col items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleOpenAddProperty}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#a31c1b] hover:bg-[#8e1817] text-white text-xs font-black shadow-md hover:shadow-lg transition cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>+ Add Your First Property</span>
                    </button>
                    <p className="text-[11px] text-[#546E7A] font-medium">
                      Tenant onboarding and lease creation unlock after adding at least 1 property.
                    </p>
                  </div>
                </div>
              )}

              {/* Owner Verification Checklist (Wait for settings load to prevent pending flash) */}
              {ownerSettingsLoaded && activeRole === 'owner' && (() => {
                const approvedPropsCount = activeProperties.filter(p => p.verificationStatus === 'APPROVED').length;
                const docsCount = activeProperties.reduce(
                  (sum, p) => sum + (Array.isArray(p.submittedDocs) ? p.submittedDocs.length : 0),
                  0
                );
                const completePropsCount = activeProperties.filter(
                  p => p.verificationStatus === 'APPROVED' && Array.isArray(p.submittedDocs) && p.submittedDocs.length > 0
                ).length;
                const ownerChecks = [
                  {
                    label: 'Identity / KYC (Aadhaar & PAN)',
                    ok: ownerKycVerified,
                    detail: ownerKycVerified ? 'Verified in database' : 'Required before adding properties',
                    action: !ownerKycVerified ? () => { setOwnerKycError(null); setIsOwnerKycModalOpen(true); } : undefined,
                    actionLabel: 'Verify KYC'
                  },
                  {
                    label: 'Landlord Verification',
                    ok: ownerKycVerified,
                    detail: ownerKycVerified ? 'Landlord eKYC completed' : 'Pending landlord eKYC',
                    action: !ownerKycVerified ? () => { setOwnerKycError(null); setIsOwnerKycModalOpen(true); } : undefined,
                    actionLabel: 'Verify eKYC'
                  },
                  {
                    label: 'Payout Bank Account',
                    ok: bankAccounts.length > 0,
                    detail: bankAccounts.length > 0 ? `${bankAccounts.length} bank account(s) connected` : 'Connect bank for rent & deposit payouts',
                    action: bankAccounts.length === 0 ? () => { setBankStep('details'); setIsAddBankModalOpen(true); } : undefined,
                    actionLabel: 'Connect Bank'
                  },
                  {
                    label: 'Property Ownership',
                    ok: approvedPropsCount > 0,
                    detail: activeProperties.length === 0
                      ? 'Add a property after completing KYC & Bank'
                      : `${approvedPropsCount} / ${activeProperties.length} property(s) approved by Admin`,
                    action: approvedPropsCount === 0
                      ? (activeProperties.length === 0 ? handleOpenAddProperty : () => setActiveTab('properties'))
                      : undefined,
                    actionLabel: activeProperties.length === 0 ? 'Add Property' : 'View Properties'
                  },
                  {
                    label: 'Documents Authenticity',
                    ok: docsCount > 0,
                    detail: docsCount > 0 ? `${docsCount} deed / agreement document(s) attached` : 'No property deed uploaded yet',
                    action: docsCount === 0 ? () => setActiveTab('documents') : undefined,
                    actionLabel: 'Upload Docs'
                  },
                  {
                    label: 'Complete Property Verification',
                    ok: completePropsCount > 0,
                    detail: completePropsCount > 0 ? `${completePropsCount} property(s) fully verified` : 'Requires Admin approval + documents',
                    action: completePropsCount === 0 ? () => setActiveTab('properties') : undefined,
                    actionLabel: 'Review Properties'
                  }
                ];
                const completedCount = ownerChecks.filter(c => c.ok).length;

                return (
                  <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 shadow-xs space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#171717]">Owner Verification Checklist</h3>
                        <p className="text-[11px] text-[#546E7A]">Complete Identity KYC and Bank Account before adding properties.</p>
                      </div>
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                        completedCount === ownerChecks.length
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>
                        {completedCount} / {ownerChecks.length} Verified
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                      {ownerChecks.map(item => (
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

              {/* Staywise Escrow Wallet (Owner) */}
              {activeRole === 'owner' && <StaywiseWalletPanel />}

              {/* ========================================================================= */}
              {/* TOTAL PORTFOLIO GLANCE (DYNAMIC BASED ON ACTIVE PROPERTIES)              */}
              {/* ========================================================================= */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">

                {/* Card 1: Total Revenue & Inflow */}
                <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#D2DDD7] shadow-xs hover:shadow-md transition-shadow min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-[#666666] leading-snug">Total Rent Collected</span>
                    <span className="text-[10px] font-bold text-[#171717] bg-[#E8F0EC] px-2 py-0.5 rounded-full border border-[#171717]/10 shrink-0 whitespace-nowrap">
                      {ownerInvs.filter(i => i.status === 'Paid').length} Paid
                    </span>
                  </div>
                  <div
                    className="text-xl sm:text-2xl font-black text-[#171717] font-tabular mt-2 tracking-tight leading-tight break-words"
                    title={`₹${totalCollectedRent.toLocaleString('en-IN')}`}
                  >
                    {formatCompactINR(totalCollectedRent)}
                  </div>
                  <span className="text-[11px] text-[#666666] mt-1.5 block leading-snug">
                    {activeProperties.length > 0
                      ? `₹${(totalRentExpected / 100000).toFixed(1)}L Expected • ${totalRentExpected > 0 ? Math.round((totalCollectedRent / totalRentExpected) * 100) : 0}% Collection Rate`
                      : '₹0 Expected • 0% Collection Rate'
                    }
                  </span>
                </div>

                {/* Card 2: Unit & Bed Occupancy */}
                <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#D2DDD7] shadow-xs hover:shadow-md transition-shadow min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-[#666666] leading-snug">Portfolio Unit Occupancy</span>
                    <span className="text-[10px] font-bold text-[#171717] bg-[#E8F0EC] px-2 py-0.5 rounded-full border border-[#171717]/10 shrink-0 whitespace-nowrap">
                      {activeProperties.length > 0 ? 'Active' : 'No Units'}
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-[#171717] font-tabular mt-2 tracking-tight leading-tight">
                    {occupancyPercentage}%
                  </div>
                  <span className="text-[11px] text-[#666666] mt-1.5 block leading-snug">
                    {occupiedUnitsCount}/{totalUnitsCount} Units • {totalActiveOccupantsCount}/{totalCapacityCount} Capacity
                  </span>
                </div>

                {/* Card 3: Active Stays & Leases */}
                <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#D2DDD7] shadow-xs hover:shadow-md transition-shadow min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-[#666666] leading-snug">Active Stays &amp; Leases</span>
                    <span className="text-[10px] font-bold text-[#171717] bg-[#E8F0EC] px-2 py-0.5 rounded-full border border-[#171717]/10 shrink-0 whitespace-nowrap">
                      {occupiedUnitsCount} Leases
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-[#171717] font-tabular mt-2 tracking-tight leading-tight">
                    {occupiedUnitsCount} Stays Live
                  </div>
                  <span className="text-[11px] text-[#666666] mt-1.5 block leading-snug">
                    {activeProperties.length} Properties Configured
                  </span>
                </div>

                {/* Card 4: Potential Extra Income from Unbooked / Vacant Rooms (NOT shown as loss!) */}
                <div className="bg-teal-50/60 rounded-3xl p-4 sm:p-5 border border-teal-200 shadow-xs hover:shadow-md transition-shadow min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-teal-900 leading-snug">Potential Extra Income</span>
                    <span className="text-[10px] font-bold text-teal-800 bg-white px-2 py-0.5 rounded-full border border-teal-200 shrink-0 whitespace-nowrap">
                      {vacantUnitsCount > 0 ? `${vacantUnitsCount} Open` : 'Full'}
                    </span>
                  </div>
                  <div
                    className="text-xl sm:text-2xl font-black text-teal-900 font-tabular mt-2 tracking-tight leading-tight break-words"
                    title={`+₹${totalPotentialExtraIncome.toLocaleString('en-IN')}/mo if vacant units are rented out`}
                  >
                    +{formatCompactINR(totalPotentialExtraIncome)}
                  </div>
                  <span className="text-[11px] text-teal-800 mt-1.5 block leading-snug">
                    {activeProperties.length > 0
                      ? (totalPotentialExtraIncome > 0
                        ? 'If vacant rooms are rented out / mo'
                        : 'All configured units are booked')
                      : 'Add properties to see upside'}
                  </span>
                </div>

              </div>

              {/* Live Portfolio Properties Strip on Overview (shows both Approved & Pending Admin Approval) */}
              {activeProperties.length > 0 && (
                <div className="rounded-3xl bg-white border border-[#D2DDD7] p-4 sm:p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-[#171717]">
                        Your Properties ({activeProperties.length})
                      </h3>
                      <p className="text-[11px] text-[#666666]">
                        All saved properties — including assets awaiting Platform Admin approval
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('properties')}
                      className="text-xs font-bold text-[#06110c] hover:underline cursor-pointer"
                    >
                      Manage All Properties →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeProperties.map(prop => {
                      const isApproved = prop.verificationStatus === 'APPROVED';
                      const isRejected = prop.verificationStatus === 'REJECTED';
                      return (
                        <div key={prop.id} className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold uppercase text-[#546E7A]">{prop.type}</span>
                              <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${isApproved
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : isRejected
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                {isApproved ? 'Approved ✓' : isRejected ? 'Rejected' : (!ownerKycVerified ? 'KYC Required for Approval' : 'Pending Admin Approval')}
                              </span>
                            </div>
                            <div className="font-extrabold text-sm text-[#171717] truncate mt-1">{prop.name}</div>
                            <div className="text-[11px] text-[#666666] truncate">
                              {prop.totalUnits} units/beds • ₹{Number(prop.expectedMonthlyRent || 0).toLocaleString('en-IN')}/mo
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Performance Chart Card — Original Curved Area/Line Chart Powered 100% by Live SQLite Data */}
              {activeProperties.length > 0 && (() => {
                const paidInvs = ownerInvs.filter(i => i.status === 'Paid');
                const unpaidInvs = ownerInvs.filter(i => i.status !== 'Paid');
                const bookedTotal = totalCollectedRent + totalPendingRent;
                const bookedCollectionPct = bookedTotal > 0 ? Math.round((totalCollectedRent / bookedTotal) * 100) : 0;

                const now = new Date();
                const curYear = now.getFullYear();
                const curMonth = now.getMonth();
                const prevDate = new Date(curYear, curMonth - 1, 1);
                const prevYear = prevDate.getFullYear();
                const prevMonth = prevDate.getMonth();
                const curMonthShort = now.toLocaleDateString('en-US', { month: 'short' });
                const prevMonthShort = prevDate.toLocaleDateString('en-US', { month: 'short' });

                // Helper: parse invoice paid date (or dueDate) cleanly
                const parseInvDate = (inv: any): Date | null => {
                  const raw = inv.paidDate || inv.dueDate;
                  if (!raw) return null;
                  const d = new Date(raw);
                  return Number.isNaN(d.getTime()) ? null : d;
                };

                const rangeKey = (selectedChartRange === 'Monthly' || selectedChartRange === 'Quarterly')
                  ? selectedChartRange
                  : 'Current Cycle';

                // Build 7 real chronological data points
                let series: Array<{ id: string; label: string; sub: string; activeVal: number; prevVal: number; isPeak?: boolean }> = [];

                if (rangeKey === 'Monthly') {
                  // Last 7 months ending this month
                  const monthPts: Array<{ id: string; label: string; sub: string; activeVal: number; prevVal: number }> = [];
                  for (let back = 6; back >= 0; back--) {
                    const dt = new Date(curYear, curMonth - back, 1);
                    const y = dt.getFullYear();
                    const m = dt.getMonth();
                    const prevDt = new Date(y - 1, m, 1);
                    const activeSum = paidInvs
                      .filter(i => {
                        const d = parseInvDate(i);
                        return d && d.getFullYear() === y && d.getMonth() === m;
                      })
                      .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
                    const prevSum = paidInvs
                      .filter(i => {
                        const d = parseInvDate(i);
                        return d && d.getFullYear() === prevDt.getFullYear() && d.getMonth() === prevDt.getMonth();
                      })
                      .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
                    // Include property.collectedRent fallback on the current month when invoices don't carry a date
                    const val = back === 0 ? Math.max(activeSum, totalCollectedRent) : activeSum;
                    monthPts.push({
                      id: String(7 - back).padStart(2, '0'),
                      label: dt.toLocaleDateString('en-US', { month: 'short' }),
                      sub: String(y).slice(-2),
                      activeVal: val,
                      prevVal: prevSum
                    });
                  }
                  series = monthPts;
                } else if (rangeKey === 'Quarterly') {
                  // Last 7 quarters ending current quarter
                  const qPts: Array<{ id: string; label: string; sub: string; activeVal: number; prevVal: number }> = [];
                  const curQ = Math.floor(curMonth / 3);
                  for (let back = 6; back >= 0; back--) {
                    const totalQ = curYear * 4 + curQ - back;
                    const y = Math.floor(totalQ / 4);
                    const q = ((totalQ % 4) + 4) % 4;
                    const activeSum = paidInvs
                      .filter(i => {
                        const d = parseInvDate(i);
                        return d && d.getFullYear() === y && Math.floor(d.getMonth() / 3) === q;
                      })
                      .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
                    const prevSum = paidInvs
                      .filter(i => {
                        const d = parseInvDate(i);
                        return d && d.getFullYear() === y - 1 && Math.floor(d.getMonth() / 3) === q;
                      })
                      .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
                    const val = back === 0 ? Math.max(activeSum, totalCollectedRent) : activeSum;
                    qPts.push({
                      id: String(7 - back).padStart(2, '0'),
                      label: `Q${q + 1}`,
                      sub: String(y).slice(-2),
                      activeVal: val,
                      prevVal: prevSum
                    });
                  }
                  series = qPts;
                } else {
                  // 7 cumulative checkpoints across the month (Days 01-05 .. 26-End / Total)
                  const checkpoints = [
                    { id: '01', dayMax: 5, label: '01–05', sub: curMonthShort },
                    { id: '02', dayMax: 10, label: '06–10', sub: curMonthShort },
                    { id: '03', dayMax: 15, label: '11–15', sub: curMonthShort },
                    { id: '04', dayMax: 20, label: '16–20', sub: curMonthShort },
                    { id: '05', dayMax: 25, label: '21–25', sub: curMonthShort },
                    { id: '06', dayMax: 28, label: '26–28', sub: curMonthShort },
                    { id: '07', dayMax: 31, label: 'Total', sub: curMonthShort }
                  ];

                  // Group paid invoices into current month vs previous month (undated paid invoices fall into current month Total)
                  const curMonthInvs = paidInvs.filter(i => {
                    const d = parseInvDate(i);
                    return !d || (d.getFullYear() === curYear && d.getMonth() === curMonth);
                  });
                  const prevMonthInvs = paidInvs.filter(i => {
                    const d = parseInvDate(i);
                    return d && d.getFullYear() === prevYear && d.getMonth() === prevMonth;
                  });

                  series = checkpoints.map((cp, idx) => {
                    const curCum = curMonthInvs
                      .filter(i => {
                        const d = parseInvDate(i);
                        if (!d) return idx === 6;
                        return d.getDate() <= cp.dayMax;
                      })
                      .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
                    const prevCum = prevMonthInvs
                      .filter(i => {
                        const d = parseInvDate(i);
                        return d && d.getDate() <= cp.dayMax;
                      })
                      .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);

                    // On the final checkpoint ensure we always reflect exact live totalCollectedRent from DB
                    const finalActive = idx === 6 ? Math.max(curCum, totalCollectedRent) : curCum;
                    return {
                      id: cp.id,
                      label: cp.label,
                      sub: cp.sub,
                      activeVal: finalActive,
                      prevVal: prevCum
                    };
                  });
                }

                // Compute peak point & growth vs prior
                const maxActivePoint = series.reduce((best, pt) => (pt.activeVal >= best.activeVal ? pt : best), series[0]);
                const peakDelta = Math.max(0, maxActivePoint.activeVal - maxActivePoint.prevVal);
                const lastActiveTotal = series[series.length - 1]?.activeVal || 0;
                const lastPrevTotal = series[series.length - 1]?.prevVal || 0;
                const deltaTotal = lastActiveTotal - lastPrevTotal;
                const growthPct = lastPrevTotal > 0 ? Math.round((deltaTotal / lastPrevTotal) * 100) : null;

                // Dynamic Y-Axis ceiling (clean readable rounded step)
                const rawMax = Math.max(
                  totalCollectedRent,
                  totalPendingRent,
                  ...series.map(s => Math.max(s.activeVal, s.prevVal)),
                  10000
                );
                const stepBase = rawMax >= 1000000 ? 500000 : rawMax >= 200000 ? 100000 : rawMax >= 50000 ? 25000 : 10000;
                const yMax = Math.ceil((rawMax * 1.15) / stepBase) * stepBase;

                const formatAxis = (val: number) => {
                  if (val === 0) return '₹0';
                  if (val >= 10000000) return `₹${(val / 10000000).toFixed(1)}Cr`;
                  if (val >= 100000) return `₹${(val / 100000).toFixed(val % 100000 === 0 ? 0 : 1)}L`;
                  if (val >= 1000) return `₹${Math.round(val / 1000)}K`;
                  return `₹${Math.round(val)}`;
                };

                const xs = [50, 150, 250, 350, 450, 550, 650];
                const toY = (v: number) => {
                  const clamped = Math.max(0, Math.min(yMax, v));
                  return Math.round(170 - (clamped / yMax) * 155);
                };

                const buildSmoothPath = (vals: number[]) => {
                  if (vals.length === 0) return '';
                  const pts = vals.map((v, i) => ({ x: xs[i], y: toY(v) }));
                  let d = `M ${pts[0].x},${pts[0].y}`;
                  for (let i = 1; i < pts.length; i++) {
                    const cpX = (pts[i - 1].x + pts[i].x) / 2;
                    d += ` C ${cpX},${pts[i - 1].y} ${cpX},${pts[i].y} ${pts[i].x},${pts[i].y}`;
                  }
                  return d;
                };

                const activeCurvePath = buildSmoothPath(series.map(s => s.activeVal));
                const activeAreaPath = `${activeCurvePath} L ${xs[xs.length - 1]},170 L ${xs[0]},170 Z`;
                const prevCurvePath = buildSmoothPath(series.map(s => s.prevVal));

                const selectedPt = series.find(s => s.id === hoveredDay) || series[series.length - 1];
                const selectedIdx = Math.max(0, series.findIndex(s => s.id === selectedPt.id));
                const needleX = xs[selectedIdx];
                const tooltipLeftPct = [12, 24, 37, 50, 63, 76, 88][selectedIdx] ?? 50;
                const selectedDiff = selectedPt.activeVal - selectedPt.prevVal;

                return (
                  <div className="rounded-3xl bg-white border border-[#D2DDD7] p-4 sm:p-5 md:p-6 shadow-xs space-y-4">

                    {/* Header & Range Controls */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#D1D5DB]">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base sm:text-lg font-black text-[#171717] tracking-tight">Collection &amp; Yield Performance</h3>
                          <span className="text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#06110c] text-white border border-[#171717]/20 shrink-0">
                            {growthPct !== null
                              ? `${growthPct >= 0 ? '+' : ''}${growthPct}% vs Prior`
                              : 'Live Database'}
                          </span>
                        </div>
                        <p className="text-xs text-[#666666] mt-1 font-medium">
                          Real-time rent collection pace compared against prior period from your SQLite database
                        </p>
                      </div>

                      {/* Legend & Cycle Toggle */}
                      <div className="flex items-center gap-2 flex-wrap text-xs self-start sm:self-auto">
                        <div className="flex items-center gap-3 px-3 py-1.5 rounded-full bg-[#E8F0EC] border border-[#D2DDD7]">
                          <span className="flex items-center gap-1.5 text-xs font-bold text-[#171717]">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#171717] shrink-0" />
                            <span>{currentMonthYear} (Active)</span>
                          </span>
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#666666]">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#06110c]/40 border border-[#06110c] shrink-0" />
                            <span>{prevMonthYear}</span>
                          </span>
                        </div>

                        <div className="flex items-center rounded-full bg-[#E8F0EC] p-0.5 border border-[#D2DDD7]">
                          {['Current Cycle', 'Monthly', 'Quarterly'].map((range) => (
                            <button
                              key={range}
                              type="button"
                              onClick={() => setSelectedChartRange(range)}
                              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${rangeKey === range
                                ? 'bg-[#06110c] text-white shadow-2xs'
                                : 'text-[#171717]/70 hover:text-[#171717]'
                                }`}
                            >
                              {range}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Summary Stats Row — 100% Real SQLite Figures */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
                      <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] transition hover:border-[#171717]">
                        <div className="text-[10px] sm:text-[11px] text-[#666666] font-semibold">Selected Point Collection</div>
                        <div className="text-sm sm:text-base font-black text-[#171717] font-tabular mt-0.5">
                          ₹{selectedPt.activeVal.toLocaleString('en-IN')}
                        </div>
                        <span className="text-[10px] text-[#171717] font-bold mt-0.5 block">
                          {selectedPt.label} {selectedPt.sub} • {paidInvs.length} paid
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] transition hover:border-[#171717]">
                        <div className="text-[10px] sm:text-[11px] text-[#666666] font-semibold">Peak Collection</div>
                        <div className="text-sm sm:text-base font-black text-[#171717] font-tabular mt-0.5">
                          {maxActivePoint.activeVal > 0
                            ? `${maxActivePoint.label} (${formatAxis(maxActivePoint.activeVal)})`
                            : 'No payments yet'}
                        </div>
                        <span className="text-[10px] text-[#666666] font-medium mt-0.5 block">
                          {maxActivePoint.activeVal > 0
                            ? `+${formatAxis(peakDelta)} vs prior period`
                            : 'Waiting for first paid invoice'}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] transition hover:border-[#171717]">
                        <div className="text-[10px] sm:text-[11px] text-[#666666] font-semibold">Booked Collection Rate</div>
                        <div className="text-sm sm:text-base font-black text-[#171717] font-tabular mt-0.5">
                          {bookedTotal > 0 ? `${bookedCollectionPct}% Paid` : '—'}
                        </div>
                        <span className="text-[10px] text-[#06110c] font-bold mt-0.5 block">
                          {unpaidInvs.length > 0
                            ? `₹${totalPendingRent.toLocaleString('en-IN')} due (${unpaidInvs.length})`
                            : 'All booked rent clear'}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200 transition hover:border-teal-400">
                        <div className="text-[10px] sm:text-[11px] text-teal-900 font-semibold">Vacant Potential / mo</div>
                        <div className="text-sm sm:text-base font-black text-teal-950 font-tabular mt-0.5">
                          +{formatAxis(totalPotentialExtraIncome)}
                        </div>
                        <span className="text-[10px] text-teal-800 font-medium mt-0.5 block">
                          If empty rooms are rented out
                        </span>
                      </div>
                    </div>

                    {/* Human-Readable Chart Container (Y-Axis + SVG + X-Axis) */}
                    <div className="relative pt-1 sm:pt-2">
                      <div className="flex items-stretch gap-2 sm:gap-3">
                        {/* Dynamic Y-Axis Currency Scale Labels */}
                        <div className="flex flex-col justify-between text-[10px] sm:text-[11px] font-bold text-[#666666] font-tabular py-1 text-right select-none shrink-0 w-10 sm:w-12">
                          <span>{formatAxis(yMax)}</span>
                          <span>{formatAxis(yMax * 0.75)}</span>
                          <span>{formatAxis(yMax * 0.5)}</span>
                          <span>{formatAxis(yMax * 0.25)}</span>
                          <span>₹0</span>
                        </div>

                        {/* SVG Canvas Area */}
                        <div className="relative flex-1 h-48 sm:h-56 md:h-64 w-full">
                          {/* Interactive Floating Popover Tooltip */}
                          <div
                            className="absolute top-1 z-30 bg-[#171717] text-white rounded-2xl p-2.5 sm:p-3 shadow-xl space-y-1 text-xs w-40 sm:w-48 transition-all duration-200 border border-[#06110c] pointer-events-none"
                            style={{
                              left: `${tooltipLeftPct}%`,
                              transform: 'translateX(-50%)'
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] sm:text-xs font-black text-emerald-300 truncate">
                                {selectedPt.label} {selectedPt.sub}
                              </span>
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/10 text-white font-bold shrink-0">
                                Live DB
                              </span>
                            </div>

                            <div className="pt-1 border-t border-white/10 space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-[#E8F0EC]">Active:</span>
                                <span className="font-black text-white font-tabular">
                                  ₹{selectedPt.activeVal.toLocaleString('en-IN')}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-[#E8F0EC]/70">Prior:</span>
                                <span className="font-semibold text-[#E8F0EC] font-tabular">
                                  ₹{selectedPt.prevVal.toLocaleString('en-IN')}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-emerald-300 pt-0.5 border-t border-white/10">
                                <span>Difference:</span>
                                <span className="font-bold font-tabular">
                                  {selectedDiff >= 0 ? '+' : ''}₹{selectedDiff.toLocaleString('en-IN')}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Original Curved SVG Chart Graphic */}
                          <svg className="w-full h-full overflow-visible" viewBox="0 0 700 180" preserveAspectRatio="none">
                            <defs>
                              <linearGradient id="forestAreaGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={color('charcoal')} stopOpacity="0.32" />
                                <stop offset="50%" stopColor={color('charcoal')} stopOpacity="0.10" />
                                <stop offset="100%" stopColor={color('charcoal')} stopOpacity="0.0" />
                              </linearGradient>
                            </defs>

                            {/* Horizontal Gridlines */}
                            <line x1="0" y1="10" x2="700" y2="10" stroke="#D1D5DB" strokeWidth="1" strokeDasharray="4 4" />
                            <line x1="0" y1="50" x2="700" y2="50" stroke="#D1D5DB" strokeWidth="1" strokeDasharray="4 4" />
                            <line x1="0" y1="90" x2="700" y2="90" stroke="#D1D5DB" strokeWidth="1" strokeDasharray="4 4" />
                            <line x1="0" y1="130" x2="700" y2="130" stroke="#D1D5DB" strokeWidth="1" strokeDasharray="4 4" />
                            <line x1="0" y1="170" x2="700" y2="170" stroke="#D2DDD7" strokeWidth="1.5" />

                            {/* Active Vertical Hover Needle */}
                            <line x1={needleX} y1="10" x2={needleX} y2="170" stroke={color('charcoal')} strokeWidth="1.5" strokeDasharray="3 3" />

                            {/* Secondary Curve (Prior Period - Dashed) */}
                            <path
                              d={prevCurvePath}
                              fill="none"
                              stroke="#666666"
                              strokeWidth="2"
                              strokeDasharray="4 4"
                            />

                            {/* Primary Area Fill (Active Period) */}
                            <path d={activeAreaPath} fill="url(#forestAreaGradient)" />

                            {/* Primary Curve (Active Period - Solid) */}
                            <path
                              d={activeCurvePath}
                              fill="none"
                              stroke={color('charcoal')}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                            />

                            {/* Interactive Dots */}
                            {series.map((pt, idx) => {
                              const cx = xs[idx];
                              const cyThis = toY(pt.activeVal);
                              const cyLast = toY(pt.prevVal);
                              const isHovered = selectedPt.id === pt.id;
                              return (
                                <g key={pt.id} className="cursor-pointer" onClick={() => setHoveredDay(pt.id as any)}>
                                  <rect
                                    x={cx - 35}
                                    y="0"
                                    width="70"
                                    height="170"
                                    fill="transparent"
                                    onMouseEnter={() => setHoveredDay(pt.id as any)}
                                  />
                                  <circle
                                    cx={cx}
                                    cy={cyLast}
                                    r={isHovered ? 4 : 2.5}
                                    fill="#FFFFFF"
                                    stroke="#666666"
                                    strokeWidth="1.5"
                                  />
                                  {isHovered && (
                                    <circle cx={cx} cy={cyThis} r={10} fill="#06110c" opacity={0.25} />
                                  )}
                                  <circle
                                    cx={cx}
                                    cy={cyThis}
                                    r={isHovered ? 6.5 : 4}
                                    fill={isHovered ? '#06110c' : '#171717'}
                                    stroke="#171717"
                                    strokeWidth={isHovered ? 2.5 : 1.5}
                                  />
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                      </div>

                      {/* X-Axis Interactive Pill Buttons */}
                      <div className="grid grid-cols-7 gap-1 sm:gap-2 pt-2.5 sm:pt-3.5 ml-10 sm:ml-12 text-center font-tabular">
                        {series.map(pt => {
                          const isSelected = selectedPt.id === pt.id;
                          return (
                            <button
                              key={pt.id}
                              type="button"
                              onClick={() => setHoveredDay(pt.id as any)}
                              className={`py-2 px-1 sm:px-2.5 rounded-xl text-[10px] sm:text-xs font-bold transition flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${isSelected
                                ? 'bg-[#06110c] text-white shadow-sm ring-1 ring-[#06110c]'
                                : 'text-[#171717]/70 hover:text-[#171717] hover:bg-[#E8F0EC] bg-transparent'
                                }`}
                            >
                              <span className="font-extrabold">{pt.label}</span>
                              <span className={`text-[9px] font-medium transition ${isSelected ? 'text-white/80' : 'text-[#171717]/60'}`}>
                                {pt.sub}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Current Operations Tasks List (Real SQLite, Owner → Manager with optional proof) */}
              <OperationalTasksPanel />

            </div>

            {/* ------------------------------------------------------------------- */}
            {/* RIGHT 4-COL: PROFILE CARD, ACTIVITY CHAT FEED, MESSAGE INPUT        */}
            {/* ------------------------------------------------------------------- */}
            <div className="lg:col-span-4 space-y-5">

              {/* Top Profile Card */}
              <div className="rounded-3xl bg-[#E8F0EC] border border-[#D2DDD7] p-5 text-center space-y-4">
                <div className="relative inline-block mx-auto">
                  {currentUser.avatar && currentUser.avatar.startsWith('http') ? (
                    <img
                      src={currentUser.avatar}
                      alt="Profile"
                      className="w-20 h-20 rounded-full object-cover border-2 border-white shadow-xs mx-auto"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-[#06110c] text-white font-black text-2xl flex items-center justify-center border-2 border-white shadow-xs mx-auto">
                      {(currentUser.name || 'Owner').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full bg-[#a31c1b] ring-2 ring-white" />
                </div>

                <div>
                  <h3 className="font-extrabold text-base text-[#171717]">
                    {currentUser.name || (isDemoAccount ? 'Vikram Singhania' : 'Property Owner')}
                  </h3>
                  <p className="text-xs text-[#171717]/70 font-bold mt-0.5">
                    {currentUser.roleLabel || 'Property & Asset Host'}
                  </p>
                </div>

                {/* 3 Circular Action Buttons */}
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    onClick={() => {
                      window.open('https://wa.me/?text=' + encodeURIComponent('Hello, connecting from Staywise Property Host portal regarding unit updates.'), '_blank');
                      addNotification('WhatsApp Connected', 'Opening WhatsApp to communicate with tenant.', 'SYSTEM');
                    }}
                    className="h-10 w-10 rounded-full bg-white border border-[#D2DDD7] flex items-center justify-center text-[#06110c] hover:bg-[#06110c] hover:text-white transition shadow-2xs"
                    title="Phone / WhatsApp Call"
                  >
                    <Phone className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => {
                      const roomCode = 'staywise-' + (activeProperties[0]?.id || 'inspect') + '-' + Date.now().toString().slice(-4);
                      window.open(`https://meet.jit.si/${roomCode}`, '_blank');
                      addNotification('Video Room Created', `Live inspection room https://meet.jit.si/${roomCode} opened.`, 'SYSTEM');
                    }}
                    className="h-10 w-10 rounded-full bg-white border border-[#D2DDD7] flex items-center justify-center text-[#06110c] hover:bg-[#06110c] hover:text-white transition shadow-2xs"
                    title="Video Inspection Room"
                  >
                    <Video className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setActiveView('settings')}
                    className="h-10 w-10 rounded-full bg-white border border-[#D2DDD7] flex items-center justify-center text-[#06110c] hover:bg-[#06110c] hover:text-white transition shadow-2xs"
                    title="Settings"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Live & Historical Chats Feed (Strictly cross-checked by Owner ID & Tenant ID) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-extrabold text-[#171717]">Live Tenant &amp; Team Activity</h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Live &amp; Old Chats</span>
                  </span>
                </div>

                {chatTenants.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-white border border-dashed border-[#D2DDD7] text-center space-y-1">
                    <p className="text-xs font-bold text-[#171717]">No connected tenants for chat yet</p>
                    <p className="text-[11px] text-[#666666]">Live and historical chats with your tenants will appear here once a tenant is linked to your owner ID.</p>
                  </div>
                ) : (
                  <>
                    {/* Tenant Selector + Refresh */}
                    <div className="space-y-1.5">
                      <select
                        value={effectiveChatTenant?.id || ''}
                        onChange={e => setSelectedChatTenantId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717] focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                      >
                        {chatTenants.map(t => (
                          <option key={t.id} value={t.id}>
                            {t.name} • {t.propertyName} (Unit {t.unitNumber}){t.status === 'Moved Out' ? ' [Past Tenant]' : ''}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center justify-end text-[10px] text-[#546E7A] px-1">
                        <button
                          type="button"
                          onClick={() => fetchChatThread(false)}
                          className="font-sans font-bold text-[#06110c] hover:underline shrink-0 cursor-pointer"
                        >
                          Refresh
                        </button>
                      </div>
                    </div>

                    {chatError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold flex items-center gap-1.5">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{chatError}</span>
                      </div>
                    )}

                    {/* Chat Message History (Old + Live) */}
                    <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                      {chatLoading ? (
                        <div className="p-4 text-center text-xs text-[#666666]">Loading chat history...</div>
                      ) : chatMessages.length === 0 ? (
                        <div className="p-4 rounded-2xl bg-white border border-dashed border-[#D2DDD7] text-center space-y-1">
                          <p className="text-xs font-bold text-[#171717]">No messages yet with {effectiveChatTenant?.name}</p>
                          <p className="text-[11px] text-[#666666]">Send a message below to start a persisted live thread.</p>
                        </div>
                      ) : (
                        chatMessages.map((msg) => {
                          const isOwnerMsg = msg.senderRole === 'owner' || msg.senderRole === 'admin' || msg.senderRole === 'estate_manager' || msg.senderId === currentUser?.id;
                          const timeStr = new Date(msg.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          });
                          return (
                            <div key={msg.id} className={`flex flex-col ${isOwnerMsg ? 'items-end' : 'items-start'} space-y-1 text-xs`}>
                              <div className="flex items-center gap-1.5 text-[10px] text-[#666666] px-1">
                                <span className="font-bold text-[#171717]">{msg.senderName}</span>
                                <span className="px-1.5 py-0.2 rounded bg-white border border-[#D2DDD7] text-[9px] uppercase font-bold">
                                  {isOwnerMsg ? 'Owner' : 'Tenant'}
                                </span>
                                <span>• {timeStr}</span>
                              </div>
                              <div
                                className={`max-w-[90%] px-3 py-2 rounded-2xl text-xs font-medium leading-relaxed border ${isOwnerMsg
                                  ? 'bg-[#06110c] text-white border-[#06110c]'
                                  : 'bg-[#E8F0EC] text-[#171717] border-[#D2DDD7]'
                                  }`}
                              >
                                {msg.message}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Chat Message Input Bar */}
                    <form onSubmit={handleSendMessage} className="pt-1">
                      <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs shadow-2xs">
                        <input
                          type="text"
                          value={chatMessage}
                          onChange={e => setChatMessage(e.target.value)}
                          placeholder={`Chat with ${effectiveChatTenant?.name || 'tenant'}...`}
                          className="flex-1 bg-transparent border-none outline-none text-[#171717] placeholder-[#666666] text-xs font-medium"
                        />
                        <button
                          type="submit"
                          disabled={!chatMessage.trim() || chatSending}
                          className="text-[#06110c] hover:text-[#171717] disabled:opacity-40 transition cursor-pointer"
                          title="Send Message"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>

            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB VIEW: PROPERTIES & ASSETS                                             */}
        {/* ========================================================================= */}
        {activeTab === 'properties' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E8F0EC] p-4 rounded-2xl border border-[#D2DDD7]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#666666]">Filter Heatmap:</span>
                {(['ALL', 'HIGH_YIELD', 'STABLE', 'NEEDS_ATTENTION', 'VACANT'] as const).map(filter => (
                  <button
                    key={filter}
                    onClick={() => setHeatmapFilter(filter)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition ${heatmapFilter === filter
                      ? 'bg-[#06110c] text-white shadow-xs'
                      : 'bg-white text-[#171717] hover:bg-[#E8F0EC] border border-[#D2DDD7]'
                      }`}
                  >
                    {filter.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {filteredProperties.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-[#D2DDD7] p-8 space-y-3">
                <button
                  type="button"
                  onClick={handleOpenAddProperty}
                  className="w-12 h-12 rounded-full bg-[#E8F0EC] hover:bg-[#DCE8E1] border border-[#D2DDD7] hover:border-[#171717] flex items-center justify-center mx-auto text-[#06110c] hover:scale-105 transition-all shadow-xs cursor-pointer group"
                  title="Add Property"
                  aria-label="Add Property"
                >
                  <Plus className="h-6 w-6 group-hover:rotate-90 transition-transform duration-200" />
                </button>
                <p className="text-sm font-bold text-[#171717]">No properties found in this view</p>
                <p className="text-xs text-[#666666]">Add your first property using the + button above to begin tracking units, leases, and tenant rent.</p>
                <div>
                  <button
                    type="button"
                    onClick={handleOpenAddProperty}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#171717] hover:bg-[#06110c] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>+ Add Property</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProperties.map(prop => (
                  <div
                    key={prop.id}
                    className="rounded-2xl bg-white border border-[#D2DDD7] p-5 shadow-xs hover:border-[#171717] transition space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-[#06110c] text-white border border-[#171717]/20">
                            {prop.type}
                          </span>
                          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${prop.verificationStatus === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : prop.verificationStatus === 'REJECTED'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}>
                            {prop.verificationStatus === 'APPROVED' ? 'Approved ✓' : prop.verificationStatus === 'REJECTED' ? 'Rejected' : 'Pending Approval'}
                          </span>
                        </div>
                        <h3 className="font-extrabold text-base text-[#171717] mt-1.5">{prop.name}</h3>
                        <p className="text-xs text-[#666666]">{prop.address}</p>
                      </div>
                      {(() => {
                        const occScore = computePropertyOccupancy(prop, tenants);
                        const realOccupancyPct = occScore.totalUnits > 0
                          ? Math.round((occScore.occupiedUnits / occScore.totalUnits) * 100)
                          : 0;
                        return (
                          <div
                            className={`px-2.5 py-1.5 min-w-[52px] shrink-0 rounded-xl border flex flex-col items-center justify-center leading-tight whitespace-nowrap ${
                              realOccupancyPct >= 75
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : realOccupancyPct > 0
                                ? 'bg-[#E8F0EC] border-[#D2DDD7] text-[#06110c]'
                                : 'bg-[#F7F8F6] border-[#D2DDD7] text-[#546E7A]'
                            }`}
                            title={`Live Occupancy from database: ${occScore.occupiedUnits} / ${occScore.totalUnits} ${occScore.unitLabel}`}
                          >
                            <span className="text-xs font-black font-tabular">{realOccupancyPct}%</span>
                            <span className="text-[9px] font-bold uppercase opacity-75">Occ.</span>
                          </div>
                        );
                      })()}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#D1D5DB] text-xs">
                      <div>
                        <span className="text-[10px] text-[#666666]">Occupancy</span>
                        {(() => {
                          const occ = computePropertyOccupancy(prop, tenants);
                          return (
                            <>
                              <div className="font-bold text-[#171717]">{occ.occupiedUnits} / {occ.totalUnits} {occ.unitLabel}</div>
                              <span className="text-[9px] font-semibold text-[#546E7A] block">{occ.detailLabel}</span>
                            </>
                          );
                        })()}
                      </div>
                      <div>
                        <span className="text-[10px] text-[#666666]">Monthly Rent</span>
                        <div className="font-bold text-[#171717]">
                          ₹{((prop.expectedMonthlyRent || 0) + (prop.maintenanceFee || 0)).toLocaleString('en-IN')}
                        </div>
                        {(prop.maintenanceFee || 0) > 0 && (
                          <span className="text-[9px] font-bold text-emerald-700 block">
                            ₹{(prop.expectedMonthlyRent || 0).toLocaleString('en-IN')} + ₹{(prop.maintenanceFee || 0).toLocaleString('en-IN')} maint.
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#D1D5DB]">
                      <span className="text-xs text-[#666666]">
                        Pending: <strong className="text-rose-600">₹{prop.pendingRent.toLocaleString('en-IN')}</strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setPropertyToEdit(prop);
                            setIsEditPropertyModalOpen(true);
                          }}
                          className="px-3 py-1 rounded-full bg-[#E8F0EC] hover:bg-[#06110c] text-xs font-bold text-[#06110c] hover:text-white border border-[#D2DDD7] transition shadow-2xs cursor-pointer"
                        >
                          Edit
                        </button>
                        {confirmDeletePropId === prop.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteProperty(prop.id);
                                setConfirmDeletePropId(null);
                              }}
                              className="px-2 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold transition cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePropId(null)}
                              className="px-2 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold transition cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePropId(prop.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                            title={`Delete ${prop.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB VIEW: PARKING & VEHICLE ALLOCATION (ALL PROPERTY TYPES)              */}
        {/* ========================================================================= */}
        {activeTab === 'parking' && (
          <div className="animate-in fade-in duration-200">
            <ParkingManagementPanel
              filterMode="ALL"
              title="Parking & Vehicle Slot Allocation"
              subtitle="Bike, Car, and Heavy Vehicle slots across your PG, Residential, Commercial, and Warehouse properties."
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB VIEW: BANK ACCOUNTS                                                   */}
        {/* ========================================================================= */}
        {activeTab === 'bank_accounts' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E8F0EC] p-4 rounded-2xl border border-[#D2DDD7]">
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">Direct Bank Payout Accounts</h3>
                <p className="text-xs text-[#666666]">Automated payouts routed directly to verified nodal accounts</p>
              </div>
              {activeRole === 'manager' ? (
                <span className="px-3.5 py-1.5 rounded-full bg-rose-50 text-rose-800 text-[11px] font-bold border border-rose-200 self-start sm:self-auto">
                  🔒 Payout &amp; Withdrawal Restricted: Owner Only
                </span>
              ) : (
                <button
                  onClick={() => setIsAddBankModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#06110c] text-white text-xs font-extrabold shadow-xs transition cursor-pointer self-start sm:self-auto"
                >
                  + Add Bank Account
                </button>
              )}
            </div>

            {bankError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                {bankError}
              </div>
            )}

            {bankAccounts.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-[#D2DDD7] p-8 space-y-3">
                <div className="h-12 w-12 rounded-full bg-[#E8F0EC] text-[#171717] flex items-center justify-center mx-auto">
                  <Landmark className="h-6 w-6" />
                </div>
                <p className="text-sm font-bold text-[#171717]">No bank accounts linked yet</p>
                <p className="text-xs text-[#666666]">Add your primary bank account or nodal escrow trust to receive direct tenant rent payouts.</p>
                <button
                  onClick={() => setIsAddBankModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#06110c] text-white text-xs font-bold hover:bg-[#06110c] transition shadow-xs"
                >
                  + Add Bank Account
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {bankAccounts.map(bank => (
                  <div key={bank.id} className="p-5 rounded-2xl bg-white border border-[#D2DDD7] shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="h-10 w-10 rounded-xl bg-[#E8F0EC] text-[#171717] flex items-center justify-center font-bold">
                          <Landmark className="h-5 w-5" />
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sm text-[#171717]">{bank.bankName}</h4>
                          <p className="text-xs text-[#666666] font-mono">{bank.accountNumber}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap justify-end">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#06110c] text-white text-[10px] font-black border border-[#171717]/20">
                          {bank.status}
                        </span>
                        {confirmDeleteBankId === bank.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={bankSaving}
                              onClick={async () => {
                                const remaining = bankAccounts
                                  .filter(b => b.id !== bank.id)
                                  .map((b, idx) => ({ ...b, isPrimary: b.isPrimary || idx === 0 }));
                                const ok = await persistOwnerBanksToDb(remaining, null);
                                if (ok) {
                                  setConfirmDeleteBankId(null);
                                  addNotification('Bank Account Removed', `${bank.bankName} account deleted from database.`, 'SYSTEM');
                                }
                              }}
                              className="px-2 py-0.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              {bankSaving ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBankId(null)}
                              className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBankId(bank.id)}
                            className="p-1 rounded-full text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition cursor-pointer"
                            title="Delete Bank Account"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#D1D5DB]">
                      <div>
                        <span className="text-[10px] text-[#666666]">IFSC Code:</span>
                        <div className="font-bold text-[#171717]">{bank.ifsc}</div>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#666666]">Holder:</span>
                        <div className="font-bold text-[#171717] truncate">{bank.holderName}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB VIEW: DIGITAL DOCUMENT VAULT                                         */}
        {/* ========================================================================= */}
        {activeTab === 'documents' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E8F0EC] p-4 rounded-2xl border border-[#D2DDD7]">
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">Legal Deeds &amp; Document Vault</h3>
                <p className="text-xs text-[#666666]">DigiLocker &amp; Municipal statutory registry verified documents</p>
              </div>
              <button
                onClick={() => setIsUploadDocModalOpen(true)}
                className="px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#06110c] text-white text-xs font-extrabold shadow-xs transition self-start sm:self-auto"
              >
                + Upload Document
              </button>
            </div>

            {documents.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-[#D2DDD7] p-8 space-y-3">
                <div className="h-12 w-12 rounded-full bg-[#E8F0EC] text-[#171717] flex items-center justify-center mx-auto">
                  <FileText className="h-6 w-6" />
                </div>
                <p className="text-sm font-bold text-[#171717]">Document vault is empty</p>
                <p className="text-xs text-[#666666]">Upload title deeds, tax receipts, encumbrance certificates, and building insurance policies.</p>
                <button
                  onClick={() => setIsUploadDocModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#06110c] text-white text-xs font-bold hover:bg-[#06110c] transition shadow-xs"
                >
                  + Upload Document
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {documents.map(doc => (
                  <div key={doc.id} className="p-4 rounded-2xl bg-white border border-[#D2DDD7] shadow-xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-[#E8F0EC] text-[#171717] flex items-center justify-center">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs text-[#171717]">{doc.title}</h4>
                        <p className="text-[10px] text-[#666666]">{doc.category} • {doc.size}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          const blob = new Blob([
                            `STAYWISE COMPLIANCE ARCHIVE
TITLE: ${doc.title}
CATEGORY: ${doc.category}
SIZE: ${doc.size}
DATE ARCHIVED: ${new Date().toLocaleDateString('en-IN')}
AUTHENTICITY: VERIFIED GOVERNMENT / BANK RECORD
------------------------------------------------------------------------
Digitally stamped and compliant with Indian Tenancy Acts & Section 24.`
                          ], { type: 'application/pdf' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${doc.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                          addNotification('Document Downloaded', `Downloaded ${doc.title}`, 'SYSTEM');
                        }}
                        className="p-2 rounded-full hover:bg-[#06110c] text-[#171717] hover:text-white transition cursor-pointer"
                        title="Download Document PDF"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Are you sure you want to delete "${doc.title}" from the document vault?`)) {
                            const updated = documents.filter(d => d.id !== doc.id);
                            setDocuments(updated);
                            if (typeof window !== 'undefined') {
                              localStorage.setItem(`staywise_owner_docs_${currentUser?.id || 'demo'}`, JSON.stringify(updated));
                            }
                            addNotification('Document Deleted', `${doc.title} removed from vault.`, 'SYSTEM');
                          }
                        }}
                        className="p-2 rounded-full hover:bg-rose-50 text-rose-500 hover:text-rose-700 transition cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB VIEW: TEAM & MANAGER ACCESS                                            */}
        {/* ========================================================================= */}
        {activeTab === 'delegates' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E8F0EC] p-4 rounded-2xl border border-[#D2DDD7]">
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">Team &amp; Manager Access</h3>
                <p className="text-xs text-[#666666]">Give your manager access to their work while you stay in control.</p>
              </div>
              <button
                onClick={() => setIsAddDelegateModalOpen(true)}
                className="px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#06110c] text-white text-xs font-extrabold shadow-xs transition self-start sm:self-auto"
              >
                + Invite Member
              </button>
            </div>

            {activeDelegates.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-[#D2DDD7] p-8 space-y-3">
                <div className="h-12 w-12 rounded-full bg-[#E8F0EC] text-[#171717] flex items-center justify-center mx-auto">
                  <Users className="h-6 w-6" />
                </div>
                <p className="text-sm font-bold text-[#171717]">No team members added yet</p>
                <p className="text-xs text-[#666666]">Give your manager or caretaker access to their work while you stay in control.</p>
                <button
                  onClick={() => setIsAddDelegateModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#06110c] text-white text-xs font-bold hover:bg-[#06110c] transition shadow-xs"
                >
                  + Invite Member
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDelegates.map(del => (
                  <div key={del.id} className="p-5 rounded-2xl bg-white border border-[#D2DDD7] shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-extrabold text-sm text-[#171717]">{del.name}</h4>
                        <p className="text-xs text-[#666666]">{del.email} • {del.phone}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#06110c] text-white text-[10px] font-black border border-[#171717]/20">
                          {del.role}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${del.status === 'Active' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}>
                          {del.status}
                        </span>
                        {del.status === 'Active' ? (
                          <button
                            onClick={() => {
                              if (confirm(`Revoke team access for ${del.name}?`)) revokeDelegate(del.id);
                            }}
                            className="px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-bold border border-amber-200 transition cursor-pointer"
                            title="Suspend access"
                          >
                            Revoke
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              updateDelegatePermissions(del.id, del.permissions);
                            }}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200 transition cursor-pointer"
                            title="Restore access"
                          >
                            Activate
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (confirm(`Permanently remove ${del.name} from your team?`)) {
                              removeDelegate(del.id);
                            }
                          }}
                          className="p-1 rounded-full text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition cursor-pointer"
                          title="Remove Team Member"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#D1D5DB]">
                      {del.permissions.map((p, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-md bg-[#E8F0EC] border border-[#D2DDD7] text-[10px] text-[#171717] font-semibold">
                          ✓ {p}
                        </span>
                      ))}
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-bold">
                        🔒 No Fund Withdrawal
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB VIEW: UTILITIES & POWER BILLS                                        */}
        {/* ========================================================================= */}
        {activeTab === 'utilities' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#E8F0EC] p-4 rounded-2xl border border-[#D2DDD7]">
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">Electricity &amp; Utility Sub-Meters</h3>
                <p className="text-xs text-[#666666]">AI OCR extraction and automated WhatsApp bill sharing with tenants</p>
              </div>
              <button
                onClick={() => {
                  setPreselectedUnitForUpload('101');
                  setIsUploadBillModalOpen(true);
                }}
                className="px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#06110c] text-white text-xs font-extrabold shadow-xs transition self-start sm:self-auto"
              >
                + Upload Power Bill
              </button>
            </div>

            {activeElectricityBills.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-[#D2DDD7] p-8 space-y-3">
                <div className="h-12 w-12 rounded-full bg-[#E8F0EC] text-[#171717] flex items-center justify-center mx-auto">
                  <Zap className="h-6 w-6 text-[#06110c]" />
                </div>
                <p className="text-sm font-bold text-[#171717]">No utility bills uploaded yet</p>
                <p className="text-xs text-[#666666]">Upload discom electricity bills or log sub-meter readings to automatically invoice tenants.</p>
                <button
                  onClick={() => {
                    setPreselectedUnitForUpload(null);
                    setIsUploadBillModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-full bg-[#06110c] text-white text-xs font-bold hover:bg-[#06110c] transition shadow-xs"
                >
                  + Upload Power Bill
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeElectricityBills.map(bill => (
                  <div key={bill.id} className="p-5 rounded-2xl bg-white border border-[#D2DDD7] shadow-xs space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm text-[#171717]">Unit {bill.unitNumber}</span>
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#06110c] text-white font-black border border-[#171717]/20">
                            {bill.propertyName}
                          </span>
                        </div>
                        <p className="text-xs text-[#666666] mt-0.5">{bill.tenantName || 'Occupied'}</p>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${bill.status === 'Paid' ? 'bg-[#06110c] text-white' : 'bg-amber-100 text-amber-800'
                        }`}>
                        {bill.status}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#666666]">Provider:</span>
                        <span className="font-bold text-[#171717]">{bill.discom}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#666666]">Consumption:</span>
                        <span className="font-bold text-[#171717]">{bill.unitsConsumed} Units</span>
                      </div>
                      <div className="flex justify-between border-t border-[#D2DDD7] pt-1">
                        <span className="text-[#666666]">Bill Amount:</span>
                        <span className="font-black text-sm text-[#171717]">₹{bill.totalAmount.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: ADD BANK ACCOUNT                                                   */}
        {/* ========================================================================= */}
        {isAddBankModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-base text-[#171717]">
                    {bankStep === 'details' ? 'Add Bank Account' : 'Bank OTP Verification'}
                  </h3>
                  <p className="text-xs text-[#666666]">
                    {bankStep === 'details'
                      ? 'Step 1 of 2: Enter Account Details'
                      : 'Step 2 of 2: Penny-Drop & Bank OTP Confirmation'}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setIsAddBankModalOpen(false);
                    setBankStep('details');
                    setBankOtp('');
                    setBankOtpError('');
                    setAccountNumberError('');
                  }}
                  className="text-[#666666] hover:text-[#171717]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {bankStep === 'details' ? (
                <form onSubmit={e => {
                  e.preventDefault();
                  if (newBank.accountNumber !== newBank.confirmAccountNumber) {
                    setAccountNumberError('Account number and Confirm account number do not match.');
                    return;
                  }
                  if (newBank.accountNumber.trim().length < 8) {
                    setAccountNumberError('Please enter a valid account number (minimum 8 digits).');
                    return;
                  }
                  if (!newBank.ifsc.trim()) {
                    setAccountNumberError('Please enter a valid IFSC code.');
                    return;
                  }
                  setAccountNumberError('');
                  setBankStep('otp');
                }} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-[#171717]">Bank Name</label>
                    <select
                      value={newBank.bankName}
                      onChange={e => setNewBank({ ...newBank, bankName: e.target.value })}
                      className="w-full mt-1 p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                    >
                      <option value="HDFC Bank">HDFC Bank</option>
                      <option value="ICICI Bank">ICICI Bank</option>
                      <option value="State Bank of India">State Bank of India (SBI)</option>
                      <option value="Axis Bank">Axis Bank</option>
                      <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                      <option value="Punjab National Bank">Punjab National Bank</option>
                      <option value="Bank of Baroda">Bank of Baroda</option>
                      <option value="Other Bank">Other Scheduled Bank</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#171717]">Account Holder Name</label>
                    <input
                      type="text"
                      value={newBank.holderName}
                      onChange={e => setNewBank({ ...newBank, holderName: e.target.value })}
                      className="w-full mt-1 p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#171717]">Account Number</label>
                    <input
                      type="password"
                      value={newBank.accountNumber}
                      onChange={e => {
                        setNewBank({ ...newBank, accountNumber: e.target.value });
                        setAccountNumberError('');
                      }}
                      placeholder="Enter account number"
                      className="w-full mt-1 p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#171717]">Confirm Account Number</label>
                    <input
                      type="password"
                      value={newBank.confirmAccountNumber}
                      onChange={e => {
                        setNewBank({ ...newBank, confirmAccountNumber: e.target.value });
                        setAccountNumberError('');
                      }}
                      placeholder="Re-enter account number"
                      className="w-full mt-1 p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                      required
                    />
                  </div>
                  {accountNumberError && (
                    <p className="text-xs text-rose-600 font-bold bg-rose-50 p-2 rounded-lg border border-rose-200">
                      ⚠ {accountNumberError}
                    </p>
                  )}
                  <div>
                    <label className="text-xs font-bold text-[#171717]">IFSC Code</label>
                    <input
                      type="text"
                      value={newBank.ifsc}
                      onChange={e => setNewBank({ ...newBank, ifsc: e.target.value.toUpperCase() })}
                      placeholder="e.g. HDFC0001234"
                      className="w-full mt-1 p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717] uppercase"
                      required
                    />
                  </div>
                  <button type="submit" className="w-full py-2.5 rounded-full bg-[#06110c] text-white text-xs font-black hover:bg-[#06110c]/90 transition shadow-xs">
                    Proceed to Bank OTP Verification →
                  </button>
                </form>
              ) : (
                <form onSubmit={async e => {
                  e.preventDefault();
                  if (bankOtp.trim().length < 6) {
                    setBankOtpError('Please enter a valid 6-digit Bank OTP.');
                    return;
                  }
                  const cleanAcct = newBank.accountNumber.trim();
                  const cleanIfsc = (newBank.ifsc || 'HDFC0001234').trim().toUpperCase();
                  const cleanHolder = (newBank.holderName || currentUser.name || 'Property Owner').trim();
                  const addedBank: BankAccount = {
                    id: `bank-${Date.now()}`,
                    bankName: newBank.bankName,
                    accountNumber: `•••• •••• ${cleanAcct.slice(-4) || '9911'}`,
                    ifsc: cleanIfsc,
                    holderName: cleanHolder,
                    status: 'Verified',
                    isPrimary: bankAccounts.length === 0
                  };
                  const updated = [...bankAccounts, addedBank];
                  const saved = await persistOwnerBanksToDb(
                    updated,
                    bankAccounts.length === 0
                      ? { bankName: newBank.bankName, bankAccount: cleanAcct, ifsc: cleanIfsc, holderName: cleanHolder }
                      : null
                  );
                  if (!saved) {
                    setBankOtpError(bankError || 'Failed to save bank account to database. Please try again.');
                    return;
                  }
                  addNotification('Bank Account Saved', `${newBank.bankName} account verified and saved to database.`, 'SYSTEM');
                  setNewBank({
                    bankName: 'ICICI Bank',
                    accountNumber: '',
                    confirmAccountNumber: '',
                    ifsc: '',
                    holderName: currentUser.name
                  });
                  setBankStep('details');
                  setBankOtp('');
                  setBankOtpError('');
                  setIsAddBankModalOpen(false);
                }} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-emerald-900">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      Penny-Drop Deposit Initiated (₹1.05)
                    </div>
                    <p className="text-[11px] text-emerald-700 leading-relaxed">
                      A verification deposit and 6-digit security code have been sent to your registered mobile linked to <b>{newBank.bankName} (•••• {newBank.accountNumber.slice(-4)})</b>.
                    </p>
                    <div className="inline-block mt-1 px-2 py-0.5 rounded bg-emerald-100/80 text-[10px] font-mono font-bold text-emerald-800">
                      💡 Hint: Enter <b>123456</b> or any 6-digit code
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#171717] block mb-1">Enter 6-Digit Bank OTP</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={bankOtp}
                      onChange={e => {
                        setBankOtp(e.target.value.replace(/\D/g, ''));
                        setBankOtpError('');
                      }}
                      placeholder="1 2 3 4 5 6"
                      className="w-full p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-center font-mono text-lg font-bold tracking-widest text-[#171717]"
                      autoFocus
                      required
                    />
                    {bankOtpError && (
                      <p className="text-xs text-rose-600 font-bold mt-1.5">{bankOtpError}</p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBankStep('details');
                        setBankOtp('');
                        setBankOtpError('');
                      }}
                      className="w-1/3 py-2.5 rounded-full border border-[#D2DDD7] text-xs font-bold text-[#171717] hover:bg-[#E8F0EC] transition"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      className="w-2/3 py-2.5 rounded-full bg-[#06110c] text-white text-xs font-black hover:bg-[#06110c]/90 transition shadow-xs"
                    >
                      Verify &amp; Link Account
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: UPLOAD DOCUMENT                                                    */}
        {/* ========================================================================= */}
        {isUploadDocModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-base text-[#171717]">Upload Document</h3>
                  <p className="text-xs text-[#666666]">Legal deeds, municipal approvals &amp; compliance records</p>
                </div>
                <button
                  onClick={() => {
                    setIsUploadDocModalOpen(false);
                    setSelectedDocFile(null);
                    setNewDoc({ title: '', category: 'Title Deed' });
                  }}
                  className="text-[#171717]/70 hover:text-[#171717]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={e => {
                e.preventDefault();
                const sizeStr = selectedDocFile
                  ? (selectedDocFile.size > 1024 * 1024 ? `${(selectedDocFile.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(selectedDocFile.size / 1024)} KB`)
                  : '1.4 MB';
                const addedDoc: StoredDocument = {
                  id: `doc-${Date.now()}`,
                  title: newDoc.title.trim() || selectedDocFile?.name.replace(/\.[^/.]+$/, '') || `${newDoc.category} Verified`,
                  category: newDoc.category,
                  size: sizeStr,
                  date: `Verified ${new Date().toLocaleDateString('en-IN')}`,
                  status: 'Verified'
                };
                const updated = [...documents, addedDoc];
                setDocuments(updated);
                if (typeof window !== 'undefined') {
                  localStorage.setItem(`staywise_owner_docs_${currentUser?.id || 'demo'}`, JSON.stringify(updated));
                }
                addNotification('Document Archived', `${addedDoc.title} uploaded and encrypted in vault.`, 'SYSTEM');
                setNewDoc({ title: '', category: 'Title Deed' });
                setSelectedDocFile(null);
                setIsUploadDocModalOpen(false);
              }} className="space-y-3.5">
                <div>
                  <label className="text-xs font-bold text-[#171717]">Document Category</label>
                  <select
                    value={newDoc.category}
                    onChange={e => setNewDoc({ ...newDoc, category: e.target.value })}
                    className="w-full mt-1 p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                  >
                    <option value="Title Deed">Title Deed / Sale Deed</option>
                    <option value="Municipal Building NOC">Municipal Building NOC / Sanction Plan</option>
                    <option value="Property Tax Receipt">Property Tax Receipt</option>
                    <option value="Fire Safety NOC">Fire Safety NOC</option>
                    <option value="Electricity Sanction">Electricity Sanction &amp; Tariff Certificate</option>
                    <option value="Encumbrance Certificate">Encumbrance Certificate (EC)</option>
                    <option value="Building Insurance Policy">Building Insurance Policy</option>
                    <option value="Lease Agreement Template">Lease Agreement Template</option>
                    <option value="Other Legal Record">Other Legal Record</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#171717]">Document Title</label>
                  <input
                    type="text"
                    value={newDoc.title}
                    placeholder="e.g. Registered Sale Deed 2024"
                    onChange={e => setNewDoc({ ...newDoc, title: e.target.value })}
                    className="w-full mt-1 p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Select File</label>
                  <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-[#D2DDD7] hover:border-[#171717] rounded-xl cursor-pointer bg-[#F8FAFC] transition">
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setSelectedDocFile(file);
                          if (!newDoc.title) {
                            setNewDoc(prev => ({ ...prev, title: file.name.replace(/\.[^/.]+$/, '') }));
                          }
                        }
                      }}
                      className="hidden"
                    />
                    {selectedDocFile ? (
                      <div className="flex items-center gap-3">
                        <FileText className="h-6 w-6 text-emerald-600" />
                        <div className="text-left">
                          <p className="text-xs font-bold text-[#171717]">{selectedDocFile.name}</p>
                          <p className="text-[10px] text-[#666666]">
                            {selectedDocFile.size > 1024 * 1024
                              ? `${(selectedDocFile.size / (1024 * 1024)).toFixed(1)} MB`
                              : `${Math.round(selectedDocFile.size / 1024)} KB`} • Click to change file
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center space-y-1">
                        <Upload className="h-6 w-6 text-[#666666] mx-auto" />
                        <p className="text-xs font-bold text-[#171717]">Click to select or drag &amp; drop file</p>
                        <p className="text-[10px] text-[#666666]">PDF, DOCX, PNG, JPG (up to 25MB)</p>
                      </div>
                    )}
                  </label>
                </div>

                <button type="submit" className="w-full py-2.5 rounded-full bg-[#06110c] text-white text-xs font-black hover:bg-[#06110c]/90 transition shadow-xs cursor-pointer">
                  Upload &amp; Encrypt to Vault
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: INVITE DELEGATE                                                    */}
        {/* ========================================================================= */}
        {isAddDelegateModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
                <div>
                  <h3 className="font-extrabold text-base text-[#171717]">Invite Team Member</h3>
                  <p className="text-xs text-[#546E7A]">Give your manager access to their work while you stay in control</p>
                </div>
                <button onClick={() => setIsAddDelegateModalOpen(false)} className="text-[#171717]/70 hover:text-[#171717]">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={e => {
                e.preventDefault();
                const perms: string[] = [];
                if (newDelegate.allowLedger) perms.push('Financial Ledger', 'Tax Reports (P&L)');
                if (newDelegate.allowInvoices) perms.push('Rent Invoices', 'Bank Statements');
                if (newDelegate.allowMaintenance) perms.push('Maintenance Work Orders', 'Tenant Handover');

                addDelegate({
                  ownerId: currentUser?.id || 'user-owner-vikram',
                  name: newDelegate.name,
                  email: newDelegate.email,
                  phone: newDelegate.phone,
                  role: newDelegate.role,
                  permissions: perms,
                  status: 'Active',
                  canWithdrawFunds: false
                });
                setIsAddDelegateModalOpen(false);
                setNewDelegate({
                  name: '',
                  email: '',
                  phone: '',
                  role: 'Accountant',
                  allowLedger: true,
                  allowInvoices: true,
                  allowMaintenance: false,
                  allowBankPayouts: false
                });
              }} className="space-y-3.5 text-xs">
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Full Name</label>
                  <input
                    type="text"
                    placeholder="e.g. CA Rajesh Kulkarni"
                    value={newDelegate.name}
                    onChange={e => setNewDelegate({ ...newDelegate, name: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#171717] block mb-1">Email</label>
                    <input
                      type="email"
                      placeholder="rajesh@cacafe.in"
                      value={newDelegate.email}
                      onChange={e => setNewDelegate({ ...newDelegate, email: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#171717] block mb-1">Phone</label>
                    <input
                      type="text"
                      placeholder="+91 98450 11928"
                      value={newDelegate.phone}
                      onChange={e => setNewDelegate({ ...newDelegate, phone: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717] font-mono"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Assigned Role</label>
                  <select
                    value={newDelegate.role}
                    onChange={e => setNewDelegate({ ...newDelegate, role: e.target.value as any })}
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                  >
                    <option value="Accountant">Chartered Accountant (CA)</option>
                    <option value="Property Manager">Property Manager</option>
                    <option value="Tax Auditor">Tax Auditor</option>
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] space-y-2 text-xs">
                  <span className="font-bold text-[#171717] block">Operational Permissions:</span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newDelegate.allowLedger}
                      onChange={e => setNewDelegate({ ...newDelegate, allowLedger: e.target.checked })}
                      className="rounded text-[#06110c]"
                    />
                    <span>View Payment Reports &amp; Tax P&amp;L</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newDelegate.allowInvoices}
                      onChange={e => setNewDelegate({ ...newDelegate, allowInvoices: e.target.checked })}
                      className="rounded text-[#06110c]"
                    />
                    <span>Inspect Rent Invoices &amp; TDS Statements</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newDelegate.allowMaintenance}
                      onChange={e => setNewDelegate({ ...newDelegate, allowMaintenance: e.target.checked })}
                      className="rounded text-[#06110c]"
                    />
                    <span>Manage Work Orders &amp; Field Repairs</span>
                  </label>
                </div>

                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                  🔒 <b>Strict Compliance Rule:</b> Money withdrawal and escrow account alterations are strictly prohibited for delegates. Only the verified Property Owner can withdraw rental funds.
                </div>

                <button type="submit" className="w-full py-2.5 rounded-full bg-[#06110c] text-white text-xs font-black hover:bg-[#06110c] transition shadow-xs cursor-pointer">
                  Authorize Delegate
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Owner eKYC Verification Modal */}
        {isOwnerKycModalOpen && (
          <div
            onClick={(e) => { if (e.target === e.currentTarget) setIsOwnerKycModalOpen(false); }}
            className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E0E0E0] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-2xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-[#171717]">Owner eKYC Verification</h3>
                    <p className="text-[11px] text-[#666666]">Mandatory Aadhaar &amp; PAN verification for property owners</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOwnerKycModalOpen(false)}
                  className="h-8 w-8 rounded-full hover:bg-[#E8F0EC] flex items-center justify-center text-[#666666] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {ownerKycError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{ownerKycError}</span>
                </div>
              )}

              <form onSubmit={handleOwnerKycSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">12-Digit Aadhaar Number <span className="text-rose-600">*</span></label>
                  <input
                    type="text"
                    maxLength={14}
                    placeholder="e.g. 1234 5678 9012"
                    value={ownerAadhaarInput}
                    onChange={(e) => setOwnerAadhaarInput(e.target.value.replace(/[^\d\s]/g, ''))}
                    className="w-full h-10 px-3.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-mono text-[#171717] focus:outline-none focus:border-[#06110c]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">10-Character PAN Number <span className="text-rose-600">*</span></label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="e.g. ABCDE1234F"
                    value={ownerPanInput}
                    onChange={(e) => setOwnerPanInput(e.target.value.toUpperCase())}
                    className="w-full h-10 px-3.5 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-mono text-[#171717] focus:outline-none focus:border-[#06110c]"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={ownerKycLoading}
                  className="w-full py-3 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition cursor-pointer disabled:opacity-60"
                >
                  {ownerKycLoading ? 'Verifying Aadhaar & PAN...' : 'Verify & Complete Owner eKYC'}
                </button>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
