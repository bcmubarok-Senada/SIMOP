import React, { useState, useEffect } from 'react';
import { ShiftMeta } from '../../types';
import { storageService } from '../../services/storage';
import { Modal } from '../ui/Modal';
import { Check, Trash2, AlertTriangle, Palette, Clock } from 'lucide-react';

export const SHIFT_COLOR_PRESETS = [
  { name: 'Cyan Terang', hexBg: '#00FFFF', hexText: '#0f172a', bgClass: 'bg-[#00FFFF]', textClass: 'text-slate-900', borderClass: 'border-[#00e0e0]' },
  { name: 'Azure Lembut', hexBg: '#F0FFFF', hexText: '#0f172a', bgClass: 'bg-[#F0FFFF]', textClass: 'text-slate-900', borderClass: 'border-[#c5e6e6]' },
  { name: 'Krem Cokelat', hexBg: '#DEB887', hexText: '#1c1917', bgClass: 'bg-[#DEB887]', textClass: 'text-stone-900', borderClass: 'border-[#c49b67]' },
  { name: 'Coral / Jingga', hexBg: '#FF7F50', hexText: '#ffffff', bgClass: 'bg-[#FF7F50]', textClass: 'text-white', borderClass: 'border-[#e06638]' },
  { name: 'Ungu / Violet', hexBg: '#8A2BE2', hexText: '#ffffff', bgClass: 'bg-[#8A2BE2]', textClass: 'text-white', borderClass: 'border-[#731ec5]' },
  { name: 'Biru Langit (WFA)', hexBg: '#e0f2fe', hexText: '#0369a1', bgClass: 'bg-sky-100', textClass: 'text-sky-900', borderClass: 'border-sky-300' },
  { name: 'Hijau Emerald', hexBg: '#10b981', hexText: '#ffffff', bgClass: 'bg-emerald-500', textClass: 'text-white', borderClass: 'border-emerald-600' },
  { name: 'Hijau Forest', hexBg: '#228B22', hexText: '#ffffff', bgClass: 'bg-[#228B22]', textClass: 'text-white', borderClass: 'border-[#1a6e1a]' },
  { name: 'Kuning Amber', hexBg: '#fef3c7', hexText: '#92400e', bgClass: 'bg-amber-100', textClass: 'text-amber-900', borderClass: 'border-amber-300' },
  { name: 'Merah Crimson', hexBg: '#DC143C', hexText: '#ffffff', bgClass: 'bg-[#DC143C]', textClass: 'text-white', borderClass: 'border-[#b80e30]' },
  { name: 'Fuchsia / Pink', hexBg: '#fae8ff', hexText: '#86198f', bgClass: 'bg-fuchsia-100', textClass: 'text-fuchsia-800', borderClass: 'border-fuchsia-300' },
  { name: 'Abu Netral', hexBg: '#e2e8f0', hexText: '#334155', bgClass: 'bg-slate-200', textClass: 'text-slate-700', borderClass: 'border-slate-300' },
  { name: 'Indigo Gelap', hexBg: '#4f46e5', hexText: '#ffffff', bgClass: 'bg-indigo-600', textClass: 'text-white', borderClass: 'border-indigo-700' },
  { name: 'Teal Modern', hexBg: '#14b8a6', hexText: '#ffffff', bgClass: 'bg-teal-500', textClass: 'text-white', borderClass: 'border-teal-600' },
];

interface ShiftReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'add' | 'edit';
  initialShift?: ShiftMeta | null;
  actorName?: string;
  actorRole?: string;
  onSaved: (shiftCode: string, action: 'add' | 'edit' | 'delete') => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ShiftReferenceModal: React.FC<ShiftReferenceModalProps> = ({
  isOpen,
  onClose,
  mode,
  initialShift,
  actorName,
  actorRole,
  onSaved,
  onNotify,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'Shift' | 'WFA' | 'Status' | 'Custom'>('Shift');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('17:00');
  const [description, setDescription] = useState('');
  const [hexBg, setHexBg] = useState('#00FFFF');
  const [hexText, setHexText] = useState('#0f172a');
  const [colorBg, setColorBg] = useState('bg-[#00FFFF]');
  const [colorText, setColorText] = useState('text-slate-900');
  const [colorBorder, setColorBorder] = useState('border-[#00e0e0]');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    if (mode === 'edit' && initialShift) {
      setCode(initialShift.code);
      setName(initialShift.name);
      setCategory(initialShift.category);
      setStartTime(initialShift.startTime || '');
      setEndTime(initialShift.endTime || '');
      setDescription(initialShift.description || '');
      setHexBg(initialShift.hexBg || '#e2e8f0');
      setHexText(initialShift.hexText || '#0f172a');
      setColorBg(initialShift.colorBg || 'bg-slate-200');
      setColorText(initialShift.colorText || 'text-slate-900');
      setColorBorder(initialShift.colorBorder || 'border-slate-300');
    } else {
      setCode('');
      setName('');
      setCategory('Shift');
      setStartTime('08:00');
      setEndTime('17:00');
      setDescription('');
      setHexBg('#10b981');
      setHexText('#ffffff');
      setColorBg('bg-emerald-500');
      setColorText('text-white');
      setColorBorder('border-emerald-600');
    }
  }, [isOpen, mode, initialShift]);

  const applyPreset = (preset: (typeof SHIFT_COLOR_PRESETS)[number]) => {
    setHexBg(preset.hexBg);
    setHexText(preset.hexText);
    setColorBg(preset.bgClass);
    setColorText(preset.textClass);
    setColorBorder(preset.borderClass);
  };

  const handleBgChange = (hex: string) => {
    setHexBg(hex);
    setColorBg(`bg-[${hex}]`);
    setColorBorder('border-slate-300');
  };

  const handleTextChange = (hex: string) => {
    setHexText(hex);
    setColorText(`text-[${hex}]`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      onNotify('Kode shift wajib diisi.', 'error');
      return;
    }
    if (!name.trim()) {
      onNotify('Nama / keterangan shift wajib diisi.', 'error');
      return;
    }

    if (mode === 'add') {
      const res = storageService.addShiftDefinition(
        {
          code: cleanCode,
          name: name.trim(),
          category,
          startTime: startTime.trim() || undefined,
          endTime: endTime.trim() || undefined,
          description: description.trim() || undefined,
          colorBg,
          colorText,
          colorBorder,
          hexBg,
          hexText,
        },
        actorName,
        actorRole
      );
      if (!res.success) {
        onNotify(res.message || 'Gagal menambahkan kode shift.', 'error');
        return;
      }
      onNotify(`Referensi shift [${cleanCode}] berhasil ditambahkan!`, 'success');
      onSaved(cleanCode, 'add');
      onClose();
    } else if (initialShift) {
      const res = storageService.updateShiftDefinition(
        initialShift.code,
        {
          name: name.trim(),
          category,
          startTime: startTime.trim() || undefined,
          endTime: endTime.trim() || undefined,
          description: description.trim() || undefined,
          colorBg,
          colorText,
          colorBorder,
          hexBg,
          hexText,
        },
        actorName,
        actorRole
      );
      if (!res.success) {
        onNotify(res.message || 'Gagal memperbarui referensi shift.', 'error');
        return;
      }
      onNotify(`Referensi shift & warna [${initialShift.code}] berhasil diperbarui!`, 'success');
      onSaved(initialShift.code, 'edit');
      onClose();
    }
  };

  const handleDelete = () => {
    if (!initialShift) return;
    const res = storageService.deleteShiftDefinition(initialShift.code, actorName, actorRole);
    if (!res.success) {
      onNotify(res.message || 'Gagal menghapus shift.', 'error');
      return;
    }
    onNotify(`Referensi shift [${initialShift.code}] berhasil dihapus.`, 'info');
    onSaved(initialShift.code, 'delete');
    onClose();
  };

  const isProtectedX = mode === 'edit' && initialShift?.code === 'X';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        mode === 'add'
          ? 'Tambah Referensi Kode Shift & Jam Kerja'
          : `Edit Referensi & Warna Shift [${initialShift?.code}]`
      }
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Live Preview */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
              Pratinjau Tampilan di Roster &amp; Legend
            </span>
            <div className="flex items-center gap-3">
              <span
                className="min-w-[48px] h-9 px-2.5 rounded-lg flex items-center justify-center font-black text-sm border shadow-xs shrink-0"
                style={{
                  backgroundColor: hexBg,
                  color: hexText,
                  borderColor: `${hexBg}aa`,
                }}
              >
                {code.trim().toUpperCase() || 'KODE'}
              </span>
              <div className="min-w-0">
                <div className="font-bold text-slate-800 text-xs truncate">
                  {name.trim() || 'Nama Shift / Jam Kerja'}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>{startTime && endTime ? `${startTime} - ${endTime}` : 'Jam Fleksibel / Non-Shift'}</span>
                  <span>&bull;</span>
                  <span className="font-semibold">{category}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Code & Category */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Kode Shift <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              maxLength={8}
              disabled={mode === 'edit'}
              placeholder="Contoh: P6, S3, CS1"
              value={code}
              onChange={e => setCode(e.target.value.toUpperCase())}
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-bold uppercase disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Kategori <span className="text-rose-500">*</span>
            </label>
            <select
              value={category}
              onChange={e => setCategory(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="Shift">Shift Kantor / WFO</option>
              <option value="WFA">WFA / Remote</option>
              <option value="Status">Status / Izin / Libur</option>
              <option value="Custom">Custom / Khusus</option>
            </select>
          </div>
        </div>

        {/* Name */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            Nama / Keterangan Shift <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            placeholder="Contoh: Pagi 3 (07.00 - 16.00)"
            value={name}
            onChange={e => setName(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {/* Working Hours */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jam Mulai Dinas</label>
            <input
              type="text"
              placeholder="07:00"
              value={startTime}
              onChange={e => setStartTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jam Selesai Dinas</label>
            <input
              type="text"
              placeholder="16:00"
              value={endTime}
              onChange={e => setEndTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Color Presets */}
        <div>
          <label className="block font-bold text-slate-700 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-indigo-600" />
              <span>Pilihan Palet Warna Preset</span>
            </span>
            <span className="text-[10px] text-slate-400 font-normal">Klik warna untuk menerapkan</span>
          </label>
          <div className="grid grid-cols-7 gap-2">
            {SHIFT_COLOR_PRESETS.map((preset, idx) => {
              const selected = hexBg.toLowerCase() === preset.hexBg.toLowerCase();
              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => applyPreset(preset)}
                  title={preset.name}
                  className={`h-7 rounded-lg border flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ${
                    selected ? 'ring-2 ring-indigo-600 ring-offset-1 scale-105' : 'border-slate-300/70'
                  }`}
                  style={{ backgroundColor: preset.hexBg, color: preset.hexText }}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Hex Pickers */}
        <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Warna Latar (Background)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(hexBg) ? hexBg : '#e2e8f0'}
                onChange={e => handleBgChange(e.target.value)}
                className="w-9 h-8 rounded-lg cursor-pointer border border-slate-300 p-0.5 shrink-0"
              />
              <input
                type="text"
                value={hexBg}
                onChange={e => handleBgChange(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-mono uppercase bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Warna Teks (Font)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(hexText) ? hexText : '#0f172a'}
                onChange={e => handleTextChange(e.target.value)}
                className="w-9 h-8 rounded-lg cursor-pointer border border-slate-300 p-0.5 shrink-0"
              />
              <input
                type="text"
                value={hexText}
                onChange={e => handleTextChange(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-mono uppercase bg-white"
              />
            </div>
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">Catatan Tambahan (Opsional)</label>
          <textarea
            rows={2}
            placeholder="Keterangan tambahan mengenai shift atau jam kerja..."
            value={description}
            onChange={e => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        {/* Delete confirmation inside edit modal */}
        {mode === 'edit' && confirmDelete && !isProtectedX && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px]">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Yakin ingin menghapus kode shift <strong>{initialShift?.code}</strong>?</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div>
            {mode === 'edit' && !isProtectedX && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 font-semibold transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Shift</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium transition"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-sm transition"
            >
              {mode === 'add' ? 'Tambah Shift' : 'Simpan Warna & Perubahan'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
