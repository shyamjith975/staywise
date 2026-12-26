'use client';

import React, { useState } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { 
  X, 
  Wrench, 
  Camera, 
  Send, 
  CheckCircle,
  AlertTriangle
} from 'lucide-react';

export default function CreateTicketModal() {
  const { 
    isCreateTicketOpen, 
    setIsCreateTicketOpen, 
    createMaintenanceTicket,
    currentUser,
    tenants,
    properties
  } = useAppState();

  const isDemo = currentUser?.email === 'tenant@staywise.com';
  const myTenancy = tenants.find(t =>
    t.status !== 'Moved Out' && (
      (currentUser?.id && (t.userId === currentUser.id || t.id === currentUser.id)) ||
      (currentUser?.email && t.email.toLowerCase() === currentUser.email.toLowerCase())
    )
  );
  const myProperty = myTenancy ? properties.find(p => p.id === myTenancy.propertyId) : null;
  const propertyId = myTenancy?.propertyId || (isDemo ? 'prop-beach-road' : '');
  const unitNumber = myTenancy?.unitNumber || (isDemo ? '302' : 'General');
  const propertyName = myProperty?.name || myTenancy?.propertyName || (isDemo ? 'Beach Road Luxury Apartments' : 'My Residence');
  const tenantName = myTenancy?.name || currentUser?.name || 'Resident';

  const [formData, setFormData] = useState({
    title: '',
    category: 'AC' as 'Electrical' | 'Plumbing' | 'AC' | 'Appliance' | 'Cleaning' | 'Structural' | 'Other',
    customCategory: '',
    priority: 'Medium' as 'Emergency' | 'High' | 'Medium' | 'Low',
    description: '',
    photoAttached: false
  });

  if (!isCreateTicketOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory = formData.category === 'Other' && formData.customCategory.trim()
      ? (`Other: ${formData.customCategory.trim()}` as any)
      : formData.category;
    createMaintenanceTicket({
      propertyId,
      title: formData.title,
      category: finalCategory,
      priority: formData.priority,
      description: formData.description,
      estimatedCost: 0,
      unitNumber,
      propertyName,
      tenantName
    });
    setFormData({
      title: '',
      category: 'AC',
      customCategory: '',
      priority: 'Medium',
      description: '',
      photoAttached: false
    });
    setIsCreateTicketOpen(false);
  };

  return (
    <div 
      onClick={(e) => { if (e.target === e.currentTarget) setIsCreateTicketOpen(false); }}
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 font-sans overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-white border border-[#D2DDD7] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto text-[#171717]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D2DDD7] bg-white">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-2xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center border border-[#D2DDD7]">
              <Wrench className="h-4 w-4 text-[#06110c]" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#171717]">Raise Maintenance Request</h2>
              <p className="text-[11px] text-[#171717]/70">{propertyName} {unitNumber ? `• Unit ${unitNumber}` : ''} • Instant Vendor Dispatch</p>
            </div>
          </div>
          <button 
            type="button"
            onClick={() => setIsCreateTicketOpen(false)} 
            className="h-8 w-8 rounded-full flex items-center justify-center text-[#171717]/60 hover:text-[#171717] hover:bg-[#E8F0EC] transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs overflow-y-auto">
          <div>
            <label className="block text-[#171717] font-semibold mb-1">Issue Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Master Bedroom AC cooling efficiency drop"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#E8F0EC]/50 border border-[#D2DDD7] text-[#171717] placeholder-[#171717]/50 focus:outline-none focus:border-[#06110c] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#171717] font-semibold mb-1">Category</label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#E8F0EC]/50 border border-[#D2DDD7] text-[#171717] focus:outline-none focus:border-[#06110c]"
              >
                <option value="AC">AC &amp; HVAC</option>
                <option value="Plumbing">Plumbing &amp; Seepage</option>
                <option value="Electrical">Electrical &amp; MCB</option>
                <option value="Appliance">Appliances</option>
                <option value="Cleaning">Deep Cleaning</option>
                <option value="Structural">Structural / Carpentry</option>
                <option value="Other">Other (Custom Complaint)</option>
              </select>
            </div>

            <div>
              <label className="block text-[#171717] font-semibold mb-1">Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#E8F0EC]/50 border border-[#D2DDD7] text-[#171717] focus:outline-none focus:border-[#06110c]"
              >
                <option value="Low">Low (Within 72h)</option>
                <option value="Medium">Medium (Within 24h)</option>
                <option value="High">High (Within 6h)</option>
                <option value="Emergency">Emergency (Immediate)</option>
              </select>
            </div>
          </div>

          {formData.category === 'Other' && (
            <div>
              <label className="block text-[#171717] font-semibold mb-1">Specify Complaint Type *</label>
              <input
                type="text"
                required
                placeholder="e.g. Pest control, Intercom, Lift door, Security gate"
                value={formData.customCategory}
                onChange={(e) => setFormData({ ...formData, customCategory: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#E8F0EC]/50 border border-[#D2DDD7] text-[#171717] focus:outline-none focus:border-[#06110c] focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-[#171717] font-semibold mb-1">Detailed Description</label>
            <textarea
              rows={3}
              required
              placeholder="Describe the exact location and symptoms of the issue..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#E8F0EC]/50 border border-[#D2DDD7] text-[#171717] placeholder-[#171717]/50 focus:outline-none focus:border-[#06110c] focus:bg-white resize-none"
            />
          </div>

          {/* Photo attachment simulation */}
          <div>
            <label className="block text-[#171717] font-semibold mb-1">Proof Photo (Optional)</label>
            <div
              onClick={() => setFormData({ ...formData, photoAttached: !formData.photoAttached })}
              className={`p-3.5 rounded-2xl border border-dashed cursor-pointer transition flex items-center justify-center gap-2 ${
                formData.photoAttached
                  ? 'border-[#06110c] bg-[#E8F0EC] text-[#06110c] font-bold'
                  : 'border-[#D2DDD7] bg-[#E8F0EC]/40 text-[#171717]/70 hover:bg-white'
              }`}
            >
              <Camera className="h-4 w-4" />
              <span>{formData.photoAttached ? '1 Photo Attached (ac_leak.jpg)' : 'Tap to attach or take photo'}</span>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-[#06110c] hover:bg-[#06110c] text-white font-bold text-xs shadow-xl shadow-[#06110c]/20 transition flex items-center justify-center gap-2"
            >
              <Send className="h-4 w-4" />
              <span>Submit Service Request</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
