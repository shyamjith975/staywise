'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { Plus, CheckCircle2, Clock, Trash2, X, Paperclip, Eye } from 'lucide-react';

interface OperationalTask {
  id: string;
  ownerId: string;
  propertyId?: string;
  propertyName?: string;
  title: string;
  notes?: string;
  assignedToName?: string;
  assignedToEmail?: string;
  dueDate?: string;
  priority: string;
  status: string;
  proofNote?: string;
  proofFileName?: string;
  proofFileData?: string;
  completedByName?: string;
  completedAt?: string;
  createdAt: string;
}

export default function OperationalTasksPanel() {
  const { currentUser, activeRole, properties, addNotification } = useAppState();
  const [tasks, setTasks] = useState<OperationalTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [assignedToName, setAssignedToName] = useState('');
  const [assignedToEmail, setAssignedToEmail] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Complete task with optional proof
  const [completingTask, setCompletingTask] = useState<OperationalTask | null>(null);
  const [proofNote, setProofNote] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [proofFileData, setProofFileData] = useState('');
  const [viewingProof, setViewingProof] = useState<OperationalTask | null>(null);

  const getToken = () =>
    typeof window !== 'undefined'
      ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
      : null;

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const token = getToken();
      const res = await fetch('/api/tasks', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: 'no-store'
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && Array.isArray(json.data)) {
        setTasks(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const ownerProps = activeRole === 'admin' ? properties : properties.filter(p => p.ownerId === currentUser?.id);
  const doneCount = tasks.filter(t => t.status === 'Completed').length;
  const donePct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) return;
    setSaving(true);
    try {
      const token = getToken();
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          title: title.trim(),
          propertyId: propertyId || undefined,
          assignedToName: assignedToName.trim() || undefined,
          assignedToEmail: assignedToEmail.trim() || undefined,
          dueDate: dueDate || undefined,
          priority,
          notes: notes.trim() || undefined
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || 'Failed to save task.');
        return;
      }
      addNotification('Task Assigned', `"${title.trim()}" added to Operational Tasks.`, 'SYSTEM');
      setIsAddOpen(false);
      setTitle('');
      setNotes('');
      setDueDate('');
      await loadTasks();
    } finally {
      setSaving(false);
    }
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('Proof file must be under 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setProofFileName(file.name);
      setProofFileData(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleMarkCompleted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingTask) return;
    setSaving(true);
    try {
      const token = getToken();
      const res = await fetch('/api/tasks', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          id: completingTask.id,
          status: 'Completed',
          proofNote: proofNote.trim() || undefined,
          proofFileName: proofFileName || undefined,
          proofFileData: proofFileData || undefined
        })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        addNotification('Task Completed', `"${completingTask.title}" marked Completed.`, 'SYSTEM');
        setCompletingTask(null);
        setProofNote('');
        setProofFileName('');
        setProofFileData('');
        await loadTasks();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async (id: string) => {
    const token = getToken();
    const res = await fetch(`/api/tasks?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined
    });
    if (res.ok) {
      setTasks(prev => prev.filter(t => t.id !== id));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-extrabold text-[#171717]">Current Operational Tasks</h3>
          <span className="text-[11px] text-white font-extrabold bg-[#06110c] px-2.5 py-0.5 rounded-full whitespace-nowrap">
            Done {donePct}%
          </span>
        </div>

        {activeRole !== 'manager' && (
          <button
            type="button"
            onClick={() => { setError(''); setIsAddOpen(true); }}
            className="px-3.5 py-1.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[#546E7A] bg-white rounded-2xl border border-[#D2DDD7]">
          Loading tasks...
        </div>
      ) : tasks.length === 0 ? (
        <div className="p-6 rounded-2xl bg-white border border-dashed border-[#D2DDD7] text-center space-y-1">
          <p className="text-xs font-bold text-[#171717]">No operational tasks yet</p>
          <p className="text-[11px] text-[#666666]">
            {activeRole === 'manager'
              ? 'Tasks assigned by your property owner will appear here.'
              : 'Click "Add Task" to assign work to your property manager with optional proof verification.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {tasks.map(task => {
            const isDone = task.status === 'Completed';
            return (
              <div
                key={task.id}
                className={`p-3.5 sm:p-4 rounded-2xl bg-white border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition ${
                  isDone ? 'border-emerald-200 bg-emerald-50/20' : 'border-[#D2DDD7]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#171717]">{task.title}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      task.priority === 'High'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-[#E8F0EC] text-[#06110c]'
                    }`}>
                      {task.priority}
                    </span>
                    {isDone && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Completed
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#546E7A] flex flex-wrap gap-x-2">
                    {task.propertyName && <span>{task.propertyName}</span>}
                    {task.assignedToName && <span>• Assigned: <b className="text-[#171717]">{task.assignedToName}</b></span>}
                    {task.dueDate && <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />Due {task.dueDate}</span>}
                  </div>
                  {task.notes && <p className="text-[11px] text-[#666666]">{task.notes}</p>}
                  {isDone && task.completedByName && (
                    <div className="text-[10px] text-emerald-700 font-semibold">
                      Completed by {task.completedByName}{task.proofNote ? ` — "${task.proofNote}"` : ''}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {(task.proofFileData || task.proofNote) && (
                    <button
                      type="button"
                      onClick={() => setViewingProof(task)}
                      className="px-2.5 py-1.5 rounded-xl bg-[#E8F0EC] text-[#06110c] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Proof</span>
                    </button>
                  )}

                  {!isDone && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompletingTask(task);
                        setProofNote('');
                        setProofFileName('');
                        setProofFileData('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Mark Complete</span>
                    </button>
                  )}

                  {activeRole !== 'manager' && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteTask(task.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete Task"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Task Modal (Owner) */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setIsAddOpen(false); }}>
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E0E0E0]">
              <h3 className="font-extrabold text-base text-[#171717]">Assign Operational Task</h3>
              <button onClick={() => setIsAddOpen(false)} className="text-[#546E7A] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            {error && <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">{error}</div>}
            <form onSubmit={handleAddTask} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#171717] mb-1">Task Title *</label>
                <input required value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Inspect water tank & send photo" className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Property</label>
                  <select value={propertyId} onChange={e => setPropertyId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]">
                    <option value="">All / General</option>
                    {ownerProps.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Priority</label>
                  <select value={priority} onChange={e => setPriority(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]">
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Manager Name</label>
                  <input value={assignedToName} onChange={e => setAssignedToName(e.target.value)} placeholder="e.g. Rajesh" className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]" />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Manager Email</label>
                  <input type="email" value={assignedToEmail} onChange={e => setAssignedToEmail(e.target.value)} placeholder="manager@email.com" className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#171717] mb-1">Due Date</label>
                <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]" />
              </div>
              <div>
                <label className="block font-bold text-[#171717] mb-1">Instructions / Notes</label>
                <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]" />
              </div>
              <button type="submit" disabled={saving} className="w-full py-2.5 rounded-full bg-[#06110c] text-white font-bold cursor-pointer disabled:opacity-50">
                {saving ? 'Saving...' : 'Save'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Mark Complete Modal (with optional Proof) */}
      {completingTask && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setCompletingTask(null); }}>
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E0E0E0]">
              <h3 className="font-extrabold text-base text-[#171717]">Mark Task Completed</h3>
              <button onClick={() => setCompletingTask(null)} className="text-[#546E7A] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs font-bold text-[#171717]">{completingTask.title}</p>
            <form onSubmit={handleMarkCompleted} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#171717] mb-1">Completion Proof Note (Optional)</label>
                <textarea rows={2} value={proofNote} onChange={e => setProofNote(e.target.value)} placeholder="Describe what was completed..." className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7]" />
              </div>
              <div>
                <label className="block font-bold text-[#171717] mb-1">Attach Proof Photo / File (Optional)</label>
                <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#D2DDD7] bg-[#F7F8F6] cursor-pointer">
                  <Paperclip className="h-4 w-4 text-[#06110c]" />
                  <span className="truncate">{proofFileName || 'Choose photo or PDF (Max 3 MB)'}</span>
                  <input type="file" accept="image/*,.pdf" onChange={handleProofFileChange} className="hidden" />
                </label>
              </div>
              <button type="submit" disabled={saving} className="w-full py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50">
                {saving ? 'Saving...' : 'Confirm Completed'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Proof Preview Modal */}
      {viewingProof && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setViewingProof(null); }}>
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-[#E0E0E0] pb-2">
              <h3 className="font-extrabold text-sm text-[#171717]">Completion Proof</h3>
              <button onClick={() => setViewingProof(null)} className="text-[#546E7A] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="text-xs font-bold text-[#171717]">{viewingProof.title}</div>
            {viewingProof.proofNote && <p className="text-xs text-[#546E7A] bg-[#F7F8F6] p-3 rounded-xl border border-[#D2DDD7]">{viewingProof.proofNote}</p>}
            {viewingProof.proofFileData && viewingProof.proofFileData.startsWith('data:image/') && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={viewingProof.proofFileData} alt="Task proof" className="w-full max-h-72 object-contain rounded-xl border border-[#D2DDD7]" />
            )}
            {viewingProof.proofFileData && !viewingProof.proofFileData.startsWith('data:image/') && (
              <a href={viewingProof.proofFileData} download={viewingProof.proofFileName || 'proof.pdf'} className="inline-block px-4 py-2 rounded-xl bg-[#06110c] text-white text-xs font-bold">
                Download {viewingProof.proofFileName || 'Proof'}
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
