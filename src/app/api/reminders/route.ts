import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';

export interface ReminderRuleConfig {
  id: string;
  phase: 'PRE_DUE' | 'OVERDUE';
  offsetDays: number;
  label: string;
  enabled: boolean;
  channels: {
    whatsapp: boolean;
    sms: boolean;
    email: boolean;
    inApp: boolean;
  };
  template: string;
}

export interface ReminderLogItem {
  id: string;
  sentAt: string;
  invoiceId: string;
  ruleId: string;
  ruleLabel: string;
  tenantName: string;
  tenantPhone?: string;
  propertyName: string;
  unitNumber: string;
  amount: number;
  dueDate: string;
  channels: string[];
  messageId?: string;
  whatsappUrl?: string;
}

const DEFAULT_RULES: ReminderRuleConfig[] = [
  {
    id: 'pre_7d',
    phase: 'PRE_DUE',
    offsetDays: 7,
    label: '7 days before due date',
    enabled: true,
    channels: { whatsapp: true, sms: false, email: true, inApp: true },
    template: 'Friendly reminder: your rent of ₹{amount} for {property} (Unit {unit}) is due on {dueDate}.'
  },
  {
    id: 'pre_3d',
    phase: 'PRE_DUE',
    offsetDays: 3,
    label: '3 days before due date',
    enabled: true,
    channels: { whatsapp: true, sms: true, email: false, inApp: true },
    template: 'Upcoming rent alert: ₹{amount} for {property} (Unit {unit}) is due in 3 days ({dueDate}).'
  },
  {
    id: 'pre_1d',
    phase: 'PRE_DUE',
    offsetDays: 1,
    label: '1 day before due date',
    enabled: true,
    channels: { whatsapp: true, sms: false, email: false, inApp: true },
    template: 'Rent due tomorrow: please settle ₹{amount} for {property} (Unit {unit}) by {dueDate}.'
  },
  {
    id: 'due_0d',
    phase: 'PRE_DUE',
    offsetDays: 0,
    label: 'Due Date Morning (09:00 AM)',
    enabled: true,
    channels: { whatsapp: true, sms: true, email: true, inApp: true },
    template: 'Today is rent due date! Kindly pay ₹{amount} for {property} (Unit {unit}) via Staywise to avoid late fees.'
  },
  {
    id: 'over_1d',
    phase: 'OVERDUE',
    offsetDays: 1,
    label: '1 day overdue',
    enabled: true,
    channels: { whatsapp: true, sms: false, email: false, inApp: true },
    template: 'Polite reminder: your rent of ₹{amount} for {property} (Unit {unit}) was due on {dueDate} and is now 1 day overdue.'
  },
  {
    id: 'over_3d',
    phase: 'OVERDUE',
    offsetDays: 3,
    label: '3 days overdue',
    enabled: true,
    channels: { whatsapp: true, sms: true, email: true, inApp: true },
    template: 'Action required: ₹{amount} rent for {property} (Unit {unit}) is 3 days overdue. Please pay immediately.'
  },
  {
    id: 'over_7d',
    phase: 'OVERDUE',
    offsetDays: 7,
    label: '7 days overdue',
    enabled: true,
    channels: { whatsapp: true, sms: true, email: true, inApp: true },
    template: 'Formal overdue notice: rent of ₹{amount} for {property} (Unit {unit}, due {dueDate}) is 7+ days overdue.'
  }
];

function fillTemplate(tpl: string, vars: { amount: number; property: string; unit: string; dueDate: string; tenant: string }) {
  return tpl
    .replace(/\{amount\}/g, vars.amount.toLocaleString('en-IN'))
    .replace(/\{property\}/g, vars.property)
    .replace(/\{unit\}/g, vars.unit)
    .replace(/\{dueDate\}/g, vars.dueDate)
    .replace(/\{tenant\}/g, vars.tenant);
}

function daysUntilDue(dueDateStr: string): number | null {
  const d = new Date(dueDateStr);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Only owners/managers/admins can manage reminders.' }, { status: 403 });
    }

    const [settings, allProps, allInvoices] = await Promise.all([
      db.settings.getForUser(auth.user.id),
      db.properties.findMany(),
      db.invoices.findMany()
    ]);

    const rules: ReminderRuleConfig[] = Array.isArray(settings?.preferences?.rentReminderRules)
      ? settings!.preferences.rentReminderRules
      : DEFAULT_RULES;
    const history: ReminderLogItem[] = Array.isArray(settings?.preferences?.rentReminderHistory)
      ? settings!.preferences.rentReminderHistory
      : [];

    const scopedPropIds = auth.user.role === 'admin'
      ? allProps.map(p => p.id)
      : allProps.filter(p => p.ownerId === auth.user.id).map(p => p.id);

    const eligibleInvoices = allInvoices.filter(
      inv => (inv.status === 'Due' || inv.status === 'Overdue') && scopedPropIds.includes(inv.propertyId)
    );

    return NextResponse.json({
      success: true,
      rules,
      history: history.slice(0, 30),
      eligibleCount: eligibleInvoices.length,
      eligibleInvoices: eligibleInvoices.map(i => ({
        id: i.id,
        tenantId: i.tenantId,
        tenantName: i.tenantName,
        propertyId: i.propertyId,
        propertyName: i.propertyName,
        unitNumber: i.unitNumber,
        totalAmount: i.totalAmount,
        dueDate: i.dueDate,
        status: i.status
      }))
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/reminders] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load reminder schedule.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized to update reminders.' }, { status: 403 });
    }

    const body = await req.json();
    const rules = Array.isArray(body.rules) ? body.rules : null;
    if (!rules) {
      return NextResponse.json({ success: false, error: 'Invalid reminder rules payload.' }, { status: 400 });
    }

    await db.settings.save({
      userId: auth.user.id,
      preferences: {
        rentReminderRules: rules
      }
    });

    return NextResponse.json({ success: true, message: 'Reminder schedule saved to database.', rules });
  } catch (error) {
    console.error('[API PATCH /api/reminders] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to save reminder schedule.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized to send reminders.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const targetInvoiceId = body.invoiceId ? String(body.invoiceId).trim() : null;
    const requestedRuleId = body.ruleId ? String(body.ruleId).trim() : null;

    const [settings, allProps, allInvoices, allTenants] = await Promise.all([
      db.settings.getForUser(auth.user.id),
      db.properties.findMany(),
      db.invoices.findMany(),
      db.tenants.findMany()
    ]);

    const rules: ReminderRuleConfig[] = Array.isArray(settings?.preferences?.rentReminderRules)
      ? settings!.preferences.rentReminderRules
      : DEFAULT_RULES;
    const prevHistory: ReminderLogItem[] = Array.isArray(settings?.preferences?.rentReminderHistory)
      ? settings!.preferences.rentReminderHistory
      : [];

    const scopedPropIds = auth.user.role === 'admin'
      ? allProps.map(p => p.id)
      : allProps.filter(p => p.ownerId === auth.user.id).map(p => p.id);

    const eligibleInvoices = allInvoices.filter(inv => {
      if (inv.status !== 'Due' && inv.status !== 'Overdue') return false;
      if (!scopedPropIds.includes(inv.propertyId)) return false;
      if (targetInvoiceId && inv.id !== targetInvoiceId) return false;
      return true;
    });

    if (eligibleInvoices.length === 0) {
      return NextResponse.json({
        success: true,
        dispatchedCount: 0,
        dispatched: [],
        history: prevHistory.slice(0, 30),
        message: 'No pending or overdue invoices found to remind right now.'
      });
    }

    const enabledRules = rules.filter(r => r.enabled);
    if (enabledRules.length === 0 && !requestedRuleId) {
      return NextResponse.json(
        { success: false, error: 'All reminder rules are currently paused. Enable at least one rule first.' },
        { status: 400 }
      );
    }

    const dispatched: ReminderLogItem[] = [];
    const nowIso = new Date().toISOString();

    for (const inv of eligibleInvoices) {
      const diff = daysUntilDue(inv.dueDate);
      let rule: ReminderRuleConfig | undefined;
      if (requestedRuleId) {
        rule = rules.find(r => r.id === requestedRuleId);
      }
      if (!rule) {
        if (inv.status === 'Overdue' || (diff !== null && diff < 0)) {
          const overdueDays = diff !== null ? Math.abs(diff) : 1;
          rule = enabledRules
            .filter(r => r.phase === 'OVERDUE')
            .sort((a, b) => Math.abs(a.offsetDays - overdueDays) - Math.abs(b.offsetDays - overdueDays))[0]
            || enabledRules[0];
        } else {
          const dueIn = diff !== null ? diff : 0;
          rule = enabledRules
            .filter(r => r.phase === 'PRE_DUE')
            .sort((a, b) => Math.abs(a.offsetDays - dueIn) - Math.abs(b.offsetDays - dueIn))[0]
            || enabledRules[0];
        }
      }
      if (!rule) continue;

      const tenant = allTenants.find(t => t.id === inv.tenantId || t.userId === inv.tenantId)
        || allTenants.find(t => t.propertyId === inv.propertyId && (t.unitNumber || '').trim().toLowerCase() === (inv.unitNumber || '').trim().toLowerCase());
      const prop = allProps.find(p => p.id === inv.propertyId);
      const ownerId = prop?.ownerId || auth.user.id;
      const messageText = fillTemplate(rule.template, {
        amount: inv.totalAmount,
        property: inv.propertyName || prop?.name || 'your property',
        unit: inv.unitNumber,
        dueDate: inv.dueDate,
        tenant: inv.tenantName || tenant?.name || 'Resident'
      });

      const activeChannels: string[] = [];
      if (rule.channels.inApp) activeChannels.push('In-App Notification');
      if (rule.channels.whatsapp) activeChannels.push('WhatsApp');
      if (rule.channels.sms) activeChannels.push('SMS');
      if (rule.channels.email) activeChannels.push('Email');
      if (activeChannels.length === 0) activeChannels.push('In-App Notification');

      // Persist REAL reminder message directly into Staywise SQLite chat thread so the tenant sees it
      let messageId: string | undefined;
      const targetTenantId = tenant?.id || inv.tenantId;
      if (targetTenantId) {
        messageId = `chat-rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await db.chats.create({
          id: messageId,
          ownerId,
          tenantId: targetTenantId,
          propertyId: inv.propertyId,
          senderId: auth.user.id,
          senderRole: auth.user.role,
          senderName: auth.user.name || 'Property Owner',
          message: `[Rent Reminder • ${rule.label}] ${messageText}`,
          createdAt: nowIso
        });
      }

      const rawPhone = String(tenant?.phone || '').replace(/[^\d]/g, '');
      const waPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
      const whatsappUrl = rule.channels.whatsapp
        ? `https://api.whatsapp.com/send?${waPhone ? `phone=${waPhone}&` : ''}text=${encodeURIComponent(messageText)}`
        : undefined;

      dispatched.push({
        id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sentAt: nowIso,
        invoiceId: inv.id,
        ruleId: rule.id,
        ruleLabel: rule.label,
        tenantName: inv.tenantName || tenant?.name || 'Tenant',
        tenantPhone: tenant?.phone || undefined,
        propertyName: inv.propertyName || prop?.name || '',
        unitNumber: inv.unitNumber,
        amount: inv.totalAmount,
        dueDate: inv.dueDate,
        channels: activeChannels,
        messageId,
        whatsappUrl
      });
    }

    const updatedHistory = [...dispatched, ...prevHistory].slice(0, 50);
    await db.settings.save({
      userId: auth.user.id,
      preferences: {
        rentReminderRules: rules,
        rentReminderHistory: updatedHistory
      }
    });

    return NextResponse.json({
      success: true,
      dispatchedCount: dispatched.length,
      dispatched,
      history: updatedHistory.slice(0, 30),
      message: `Sent ${dispatched.length} rent reminder${dispatched.length === 1 ? '' : 's'} to tenant portal messages.`
    });
  } catch (error) {
    console.error('[API POST /api/reminders] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to dispatch reminders.' }, { status: 500 });
  }
}
