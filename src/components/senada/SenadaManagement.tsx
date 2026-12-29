import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { storageService } from '../../services/storage';
import { ScheduleEntry, SenadaAssignment, SenadaCategory, SenadaCategoryMeta, User } from '../../types';
import {
  isAdminRole, MONTH_NAMES_ID, DAY_NAMES_ID
} from '../../utils/constants';
import {
  exportSenadaToExcel, exportSenadaMatrixToExcel, parseSenadaExcel, downloadSenadaTemplate
} from '../../services/excel';
import {
  Layers, Calendar, ChevronLeft, ChevronRight, Download,
  Filter, Search, UserCheck, RefreshCw, CheckCircle2,
  PieChart, BarChart3, Users, Upload, FileSpreadsheet,
  Grid, List, Sparkles, Check, AlertCircle, X, ShieldAlert, Plus, Edit2, Trash2,
  RotateCcw, AlertTriangle
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { AdminLoginModal } from '../auth/AdminLoginModal';

export const SenadaManagement: React.FC = () => {
  const { currentUser, addToast, refreshData, dataVersion } = useAuth();
  const isAdmin = currentUser ? isAdminRole(currentUser.role) : false;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isAdminLoginModalOpen, setIsAdminLoginModalOpen] = useState(false);

  // View Mode: 'MATRIX' (Tampilan Jadwal Per Tanggal 1..31) vs 'DAILY' (Evaluasi & Plotting Harian)
  const [viewMode, setViewMode] = useState<'MATRIX' | 'DAILY'>('MATRIX');

  // Month & Year state
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed

  // Daily Detail Date Picker
  const [selectedDailyDate, setSelectedDailyDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  // Filters
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('ALL');
  const [searchEmployee, setSearchEmployee] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');

  // Single Cell Edit Modal
  const [cellEditModal, setCellEditModal] = useState<{
    user: User;
    date: string;
    dayNumber: number;
    shiftCode: string;
    currentCategory: SenadaCategory | null;
  } | null>(null);

  // Bulk Assign Modal state
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkDate, setBulkDate] = useState(() => selectedDailyDate);
  const [bulkTeamId, setBulkTeamId] = useState('ALL');
  const [bulkTargetCategory, setBulkTargetCategory] = useState<SenadaCategory>('PM');

  // Reset Harian / Bulanan Modal state
  const [resetModalState, setResetModalState] = useState<{
    isOpen: boolean;
    mode: 'DAILY' | 'MONTHLY';
  }>({ isOpen: false, mode: 'DAILY' });
  const [resetTargetDate, setResetTargetDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [resetTeamScope, setResetTeamScope] = useState<string>('ALL');

  // Dynamic Senada Categories state & modal
  const [senadaCategories, setSenadaCategories] = useState<SenadaCategoryMeta[]>(() =>
    storageService.getSenadaCategories()
  );
  const [categoryModalState, setCategoryModalState] = useState<{
    isOpen: boolean;
    mode: 'add' | 'edit';
    editingCode?: string;
  }>({ isOpen: false, mode: 'add' });
  const [catCodeInput, setCatCodeInput] = useState('');
  const [catNameInput, setCatNameInput] = useState('');
  const [catDescInput, setCatDescInput] = useState('');
  const [catHexBg, setCatHexBg] = useState('#e0e7ff');
  const [catHexText, setCatHexText] = useState('#3730a3');
  const [catFormError, setCatFormError] = useState('');

  const CAT_COLOR_PRESETS = [
    { bg: '#d1fae5', text: '#065f46', label: 'Hijau' },
    { bg: '#dbeafe', text: '#1e40af', label: 'Biru' },
    { bg: '#fef3c7', text: '#92400e', label: 'Kuning' },
    { bg: '#e0e7ff', text: '#3730a3', label: 'Indigo' },
    { bg: '#fce7f3', text: '#9d174d', label: 'Pink' },
    { bg: '#ede9fe', text: '#5b21b6', label: 'Ungu' },
    { bg: '#cffafe', text: '#155e75', label: 'Cyan' },
    { bg: '#fee2e2', text: '#991b1b', label: 'Merah' },
  ];

  // Storage Data (synced live via dataVersion)
  const allUsers = useMemo(
    () => storageService.getUsers().filter(u => u.role === 'PETUGAS' && u.status === 'Aktif'),
    [dataVersion]
  );
  const allTeams = useMemo(
    () => storageService.getTeams().filter(t => t.type === 'PETUGAS'),
    [dataVersion]
  );
  const schedules = useMemo(() => storageService.getSchedules(), [dataVersion]);
  const [assignments, setAssignments] = useState<SenadaAssignment[]>(() =>
    storageService.getSenadaAssignments()
  );

  useEffect(() => {
    setAssignments(storageService.getSenadaAssignments());
    setSenadaCategories(storageService.getSenadaCategories());
  }, [dataVersion]);

  const categoryMetaMap = useMemo(() => {
    const map = new Map<string, SenadaCategoryMeta>();
    senadaCategories.forEach(c => map.set(c.code, c));
    return map;
  }, [senadaCategories]);

  // O(1) lookup maps for fast matrix rendering, tallies, and stats
  const scheduleMap = useMemo(() => {
    const map = new Map<string, ScheduleEntry>();
    schedules.forEach(s => map.set(`${s.userId}__${s.date}`, s));
    return map;
  }, [schedules]);

  const senadaMap = useMemo(() => {
    const map = new Map<string, SenadaAssignment>();
    assignments.forEach(a => map.set(`${a.userId}__${a.date}`, a));
    return map;
  }, [assignments]);

  const reloadData = () => {
    setAssignments(storageService.getSenadaAssignments());
    setSenadaCategories(storageService.getSenadaCategories());
    refreshData();
  };

  const openAddCategoryModal = () => {
    setCategoryModalState({ isOpen: true, mode: 'add' });
    setCatCodeInput('');
    setCatNameInput('');
    setCatDescInput('');
    setCatHexBg('#e0e7ff');
    setCatHexText('#3730a3');
    setCatFormError('');
  };

  const openEditCategoryModal = (cat: SenadaCategoryMeta) => {
    setCategoryModalState({ isOpen: true, mode: 'edit', editingCode: cat.code });
    setCatCodeInput(cat.code);
    setCatNameInput(cat.name);
    setCatDescInput(cat.description || '');
    setCatHexBg(cat.hexBg || '#e0e7ff');
    setCatHexText(cat.hexText || '#3730a3');
    setCatFormError('');
  };

  const handleSaveCategoryForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setCatFormError('');

    if (categoryModalState.mode === 'add') {
      const res = storageService.addSenadaCategory({
        code: catCodeInput,
        name: catNameInput,
        description: catDescInput,
        hexBg: catHexBg,
        hexText: catHexText,
      });
      if (!res.success) {
        setCatFormError(res.message || 'Gagal menambahkan kategori.');
        return;
      }
      storageService.addAuditLog({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Tambah Kategori Senada',
        module: 'Kategori Senada',
        notes: `Menambahkan kategori baru ${catCodeInput.toUpperCase()} (${catNameInput}).`,
      });
      addToast(`Kategori ${catCodeInput.toUpperCase()} berhasil ditambahkan!`, 'success');
    } else if (categoryModalState.editingCode) {
      const res = storageService.updateSenadaCategory(categoryModalState.editingCode, {
        name: catNameInput,
        description: catDescInput,
        hexBg: catHexBg,
        hexText: catHexText,
      });
      if (!res.success) {
        setCatFormError(res.message || 'Gagal memperbarui kategori.');
        return;
      }
      storageService.addAuditLog({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Edit Kategori Senada',
        module: 'Kategori Senada',
        notes: `Memperbarui kategori ${categoryModalState.editingCode} (${catNameInput}).`,
      });
      addToast(`Kategori ${categoryModalState.editingCode} berhasil diperbarui!`, 'success');
    }

    setCategoryModalState({ isOpen: false, mode: 'add' });
    reloadData();
  };

  const handleDeleteCategory = (code: string) => {
    if (!currentUser) return;
    const res = storageService.deleteSenadaCategory(code);
    if (!res.success) {
      addToast(res.message || 'Gagal menghapus kategori.', 'warning');
      return;
    }
    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'Hapus Kategori Senada',
      module: 'Kategori Senada',
      notes: `Menghapus kategori kustom ${code}.`,
    });
    setCategoryModalState({ isOpen: false, mode: 'add' });
    reloadData();
    addToast(`Kategori ${code} berhasil dihapus.`, 'info');
  };

  // Month navigation
  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };
  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };
  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Helper date string
  const getDateStr = (day: number) => {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  // Days in selected month
  const daysInMonth = useMemo(() => {
    return new Date(year, month + 1, 0).getDate();
  }, [year, month]);

  const daysArray = useMemo(() => {
    return Array.from({ length: daysInMonth }, (_, i) => i + 1);
  }, [daysInMonth]);

  // Filtered Users List
  const displayOfficers = useMemo(() => {
    return allUsers.filter(user => {
      const matchTeam = selectedTeamFilter === 'ALL' || user.teamId === selectedTeamFilter;
      const matchSearch =
        searchEmployee === '' ||
        user.name.toLowerCase().includes(searchEmployee.toLowerCase()) ||
        user.npp.toLowerCase().includes(searchEmployee.toLowerCase());
      return matchTeam && matchSearch;
    });
  }, [allUsers, selectedTeamFilter, searchEmployee]);

  // Monthly stats for Kategori Senada (dynamic categories, O(1) Map lookups)
  const monthlyStats = useMemo(() => {
    const countsByCat: Record<string, number> = {};
    senadaCategories.forEach(c => { countsByCat[c.code] = 0; });
    let totalAssigned = 0;
    let totalWorkingSlots = 0;

    daysArray.forEach(d => {
      const dateStr = getDateStr(d);
      allUsers.forEach(u => {
        const key = `${u.id}__${dateStr}`;
        const sched = scheduleMap.get(key);
        const shiftCode = sched ? sched.shiftCode : 'X';
        const isOff = ['X', 'C', 'I', 'S'].includes(shiftCode);
        if (!isOff) {
          totalWorkingSlots++;
          const senada = senadaMap.get(key);
          if (senada) {
            totalAssigned++;
            countsByCat[senada.category] = (countsByCat[senada.category] || 0) + 1;
          }
        }
      });
    });

    const coveragePct = totalWorkingSlots > 0 ? Math.round((totalAssigned / totalWorkingSlots) * 100) : 0;

    return {
      countsByCat,
      totalAssigned,
      totalWorkingSlots,
      unassignedSlots: totalWorkingSlots - totalAssigned,
      coveragePct,
    };
  }, [daysArray, allUsers, scheduleMap, senadaMap, senadaCategories, year, month]);

  // Daily tallies for each day in the month (dynamic categories, O(1) Map lookups)
  const dailyTallies = useMemo(() => {
    const map: Record<number, { counts: Record<string, number>; unassigned: number; totalWorking: number }> = {};
    daysArray.forEach(day => {
      const dateStr = getDateStr(day);
      const counts: Record<string, number> = {};
      senadaCategories.forEach(c => { counts[c.code] = 0; });
      let totalWorking = 0;
      let assigned = 0;

      allUsers.forEach(u => {
        const key = `${u.id}__${dateStr}`;
        const sched = scheduleMap.get(key);
        const shiftCode = sched ? sched.shiftCode : 'X';
        const isOff = ['X', 'C', 'I', 'S'].includes(shiftCode);
        if (!isOff) {
          totalWorking++;
          const senada = senadaMap.get(key);
          if (senada?.category) {
            counts[senada.category] = (counts[senada.category] || 0) + 1;
            assigned++;
          }
        }
      });

      map[day] = {
        counts,
        unassigned: totalWorking - assigned,
        totalWorking,
      };
    });
    return map;
  }, [daysArray, allUsers, scheduleMap, senadaMap, senadaCategories, year, month]);

  // Click handler on matrix cell
  const handleCellClick = (user: User, day: number) => {
    const dateStr = getDateStr(day);
    const key = `${user.id}__${dateStr}`;
    const sched = scheduleMap.get(key);
    const shiftCode = sched ? sched.shiftCode : 'X';
    const isOff = ['X', 'C', 'I', 'S'].includes(shiftCode);

    if (isOff) {
      addToast(`${user.name} berstatus Libur / Cuti (${shiftCode}) pada tanggal ${day}. Kategori hanya melekat pada jadwal dinas aktif.`, 'info');
      return;
    }

    if (!isAdmin) {
      addToast('Plotting dan perubahan Kategori Senada hanya dapat dilakukan oleh akun berstatus Administrator.', 'warning');
      setIsAdminLoginModalOpen(true);
      return;
    }

    const senada = senadaMap.get(key);
    setCellEditModal({
      user,
      date: dateStr,
      dayNumber: day,
      shiftCode,
      currentCategory: senada ? senada.category : null,
    });
  };

  // Direct helper for setting category on any user/date cell
  const applyCategoryDirectly = (
    user: User,
    date: string,
    shiftCode: string,
    category: SenadaCategory | 'REMOVE',
    dayLabel?: number
  ) => {
    if (!currentUser) return;
    const currentList = storageService.getSenadaAssignments();
    const existingIdx = currentList.findIndex(a => a.userId === user.id && a.date === date);

    if (category === 'REMOVE') {
      if (existingIdx >= 0) {
        currentList.splice(existingIdx, 1);
        storageService.saveSenadaAssignments(currentList);
        storageService.addAuditLog({
          userId: currentUser.id,
          userName: currentUser.name,
          userRole: currentUser.role,
          action: 'Hapus Plotting Kategori Senada',
          module: 'Kategori Senada',
          notes: `Plotting Senada ${user.name} pada ${date} dihapus.`,
        });
        addToast(`Plotting kategori ${user.name} berhasil dihapus.`, 'info');
      }
    } else {
      const nowIso = new Date().toISOString();
      if (existingIdx >= 0) {
        currentList[existingIdx] = {
          ...currentList[existingIdx],
          category,
          shiftCode,
          updatedAt: nowIso,
        };
      } else {
        currentList.push({
          id: `sen-${user.id}-${date}`,
          userId: user.id,
          npp: user.npp,
          userName: user.name,
          teamId: user.teamId,
          date,
          shiftCode,
          category,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      storageService.saveSenadaAssignments(currentList);

      storageService.addAuditLog({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Update Kategori Senada',
        module: 'Kategori Senada',
        notes: `Kategori ${user.name} pada ${date} (Shift ${shiftCode}) diatur ke ${category}.`,
      });
      const label = dayLabel ?? parseInt(date.split('-')[2], 10);
      addToast(`Kategori ${user.name} tgl ${label} diatur ke ${category}!`, 'success');
    }

    setCellEditModal(null);
    reloadData();
  };

  // Set individual cell category from modal
  const handleSaveCellCategory = (category: SenadaCategory | 'REMOVE') => {
    if (!cellEditModal) return;
    applyCategoryDirectly(
      cellEditModal.user,
      cellEditModal.date,
      cellEditModal.shiftCode,
      category,
      cellEditModal.dayNumber
    );
  };

  // Auto-Distribute Categories proportionally for a selected date (O(N) with Map)
  const handleAutoDistribute = (targetDate: string) => {
    if (!isAdmin || !currentUser) return;

    const workingOfficers = allUsers.filter(user => {
      const s = scheduleMap.get(`${user.id}__${targetDate}`);
      const code = s ? s.shiftCode : 'X';
      return !['X', 'C', 'I', 'S'].includes(code);
    });

    if (workingOfficers.length === 0) {
      addToast(`Tidak ada petugas dinas aktif pada tanggal ${targetDate}.`, 'warning');
      return;
    }

    const nowIso = new Date().toISOString();
    const currentList = storageService.getSenadaAssignments();
    const indexMap = new Map<string, number>();
    currentList.forEach((a, idx) => indexMap.set(`${a.userId}__${a.date}`, idx));

    const categoriesPattern: SenadaCategory[] =
      senadaCategories.length > 0 ? senadaCategories.map(c => c.code) : ['PM', 'IP', 'IM'];

    workingOfficers.forEach((user, idx) => {
      const key = `${user.id}__${targetDate}`;
      const sched = scheduleMap.get(key);
      const shiftCode = sched ? sched.shiftCode : 'P1';
      const assignedCat = categoriesPattern[idx % categoriesPattern.length];

      const existingIdx = indexMap.get(key);
      if (existingIdx !== undefined) {
        currentList[existingIdx] = {
          ...currentList[existingIdx],
          category: assignedCat,
          shiftCode,
          updatedAt: nowIso,
        };
      } else {
        indexMap.set(key, currentList.length);
        currentList.push({
          id: `sen-${user.id}-${targetDate}`,
          userId: user.id,
          npp: user.npp,
          userName: user.name,
          teamId: user.teamId,
          date: targetDate,
          shiftCode,
          category: assignedCat,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    });

    storageService.saveSenadaAssignments(currentList);
    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'Auto-Distribusi Kategori Senada',
      module: 'Kategori Senada',
      notes: `Auto-distribusi cerdas ${workingOfficers.length} petugas dinas pada tanggal ${targetDate}.`,
    });

    reloadData();
    addToast(`Berhasil mendistribusikan kategori untuk ${workingOfficers.length} petugas aktif pada tanggal ${targetDate}!`, 'success');
  };

  // Bulk assign per team (O(N) with Map)
  const handleBulkAssign = () => {
    if (!isAdmin || !currentUser) return;

    const workingOfficers = allUsers.filter(user => {
      const matchTeam = bulkTeamId === 'ALL' || user.teamId === bulkTeamId;
      if (!matchTeam) return false;
      const s = scheduleMap.get(`${user.id}__${bulkDate}`);
      const code = s ? s.shiftCode : 'X';
      return !['X', 'C', 'I', 'S'].includes(code);
    });

    if (workingOfficers.length === 0) {
      addToast(`Tidak ada petugas aktif pada tim terpilih di tanggal ${bulkDate}.`, 'warning');
      return;
    }

    const nowIso = new Date().toISOString();
    const currentList = storageService.getSenadaAssignments();
    const indexMap = new Map<string, number>();
    currentList.forEach((a, idx) => indexMap.set(`${a.userId}__${a.date}`, idx));

    workingOfficers.forEach(w => {
      const key = `${w.id}__${bulkDate}`;
      const sched = scheduleMap.get(key);
      const shiftCode = sched ? sched.shiftCode : 'P1';

      const existingIdx = indexMap.get(key);
      if (existingIdx !== undefined) {
        currentList[existingIdx] = {
          ...currentList[existingIdx],
          category: bulkTargetCategory,
          shiftCode,
          updatedAt: nowIso,
        };
      } else {
        indexMap.set(key, currentList.length);
        currentList.push({
          id: `sen-${w.id}-${bulkDate}`,
          userId: w.id,
          npp: w.npp,
          userName: w.name,
          teamId: w.teamId,
          date: bulkDate,
          shiftCode,
          category: bulkTargetCategory,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    });

    storageService.saveSenadaAssignments(currentList);

    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'Bulk Plotting Kategori Senada',
      module: 'Kategori Senada',
      notes: `Plotting masal ${workingOfficers.length} petugas ke kategori ${bulkTargetCategory} pada tanggal ${bulkDate}`,
    });

    setIsBulkModalOpen(false);
    reloadData();
    addToast(`Berhasil memplotkan ${workingOfficers.length} petugas ke ${bulkTargetCategory}!`, 'success');
  };

  // Import from Excel (O(N) with Map)
  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      const result = await parseSenadaExcel(
        file,
        allUsers,
        senadaCategories.map(c => c.code)
      );
      if (result.assignments.length === 0) {
        addToast('Tidak ada data penugasan Senada yang valid di file Excel.', 'error');
        return;
      }

      const nowIso = new Date().toISOString();
      const currentList = storageService.getSenadaAssignments();
      const indexMap = new Map<string, number>();
      currentList.forEach((a, idx) => indexMap.set(`${a.userId}__${a.date}`, idx));

      result.assignments.forEach((newItem: SenadaAssignment) => {
        const key = `${newItem.userId}__${newItem.date}`;
        const existingIdx = indexMap.get(key);
        if (existingIdx !== undefined) {
          currentList[existingIdx] = {
            ...currentList[existingIdx],
            category: newItem.category,
            updatedAt: nowIso,
          };
        } else {
          indexMap.set(key, currentList.length);
          currentList.push(newItem);
        }
      });

      storageService.saveSenadaAssignments(currentList);

      storageService.addAuditLog({
        userId: currentUser?.id || 'admin',
        userName: currentUser?.name || 'Administrator',
        userRole: currentUser?.role || 'KOORDINATOR',
        action: 'Import Kategori Senada',
        module: 'Kategori Senada',
        notes: `Berhasil mengimpor ${result.assignments.length} penugasan kategori Senada dari file ${file.name}`,
      });

      addToast(`Berhasil mengimpor ${result.assignments.length} plotting kategori Senada!`, 'success');
      reloadData();
    } catch (err: any) {
      addToast(`Gagal mengimpor Excel: ${err?.message || 'Format tidak sesuai'}`, 'error');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Count how many plotting slots will be affected by Reset Harian / Bulanan
  const resetTargetMonthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const resetAffectedCount = useMemo(() => {
    if (!resetModalState.isOpen) return 0;
    return assignments.filter(a => {
      const matchTeam = resetTeamScope === 'ALL' || a.teamId === resetTeamScope;
      if (!matchTeam) return false;
      if (resetModalState.mode === 'DAILY') {
        return a.date === resetTargetDate;
      }
      return a.date.startsWith(resetTargetMonthPrefix);
    }).length;
  }, [assignments, resetModalState.isOpen, resetModalState.mode, resetTargetDate, resetTargetMonthPrefix, resetTeamScope]);

  const openResetDailyModal = (preferredDate?: string) => {
    if (!isAdmin) return;
    setResetTargetDate(preferredDate || selectedDailyDate);
    setResetTeamScope('ALL');
    setResetModalState({ isOpen: true, mode: 'DAILY' });
  };

  const openResetMonthlyModal = () => {
    if (!isAdmin) return;
    setResetTeamScope('ALL');
    setResetModalState({ isOpen: true, mode: 'MONTHLY' });
  };

  const handleConfirmResetSenada = () => {
    if (!isAdmin || !currentUser) return;
    const currentList = storageService.getSenadaAssignments();
    const remaining = currentList.filter(a => {
      const matchTeam = resetTeamScope === 'ALL' || a.teamId === resetTeamScope;
      if (!matchTeam) return true;
      if (resetModalState.mode === 'DAILY') {
        return a.date !== resetTargetDate;
      }
      return !a.date.startsWith(resetTargetMonthPrefix);
    });

    const removedCount = currentList.length - remaining.length;
    storageService.saveSenadaAssignments(remaining);

    const scopeLabel = resetTeamScope === 'ALL' ? 'Semua Team' : resetTeamScope;
    const periodLabel =
      resetModalState.mode === 'DAILY'
        ? `tanggal ${resetTargetDate}`
        : `bulan ${MONTH_NAMES_ID[month]} ${year}`;

    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: resetModalState.mode === 'DAILY' ? 'Reset Harian Kategori Senada' : 'Reset Bulanan Kategori Senada',
      module: 'Kategori Senada',
      notes: `Mereset ${removedCount} plotting kategori Senada (${scopeLabel}) pada ${periodLabel}.`,
    });

    setResetModalState(prev => ({ ...prev, isOpen: false }));
    reloadData();
    addToast(
      removedCount > 0
        ? `Berhasil mereset ${removedCount} plotting Kategori Senada (${scopeLabel}) pada ${periodLabel}.`
        : `Tidak ada plotting Kategori Senada (${scopeLabel}) pada ${periodLabel}.`,
      'info'
    );
  };

  // Export to Excel (Full monthly schedule matrix)
  const handleExport = () => {
    exportSenadaMatrixToExcel(
      assignments,
      schedules,
      displayOfficers,
      year,
      month,
      `Jadwal_Kategori_Senada_${year}_${month + 1}.xlsx`
    );
    addToast('File matriks jadwal Kategori Senada berhasil diunduh.', 'success');
  };

  // Active working officers for selected daily date (for Daily View, O(1) Map lookup)
  const workingOfficersDaily = useMemo(() => {
    return displayOfficers.map(user => {
      const key = `${user.id}__${selectedDailyDate}`;
      const schedule = scheduleMap.get(key);
      const shiftCode = schedule ? schedule.shiftCode : 'X';
      const isOffOrLeave = ['X', 'C', 'I', 'S'].includes(shiftCode);
      const senadaItem = senadaMap.get(key);

      return {
        user,
        shiftCode,
        isOffOrLeave,
        senadaCategory: senadaItem ? senadaItem.category : null,
      };
    });
  }, [displayOfficers, scheduleMap, senadaMap, selectedDailyDate]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Hidden File Input for Excel Import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportExcel}
        accept=".xlsx, .xls"
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-100 text-teal-700 text-xs font-semibold mb-1">
            <Layers className="w-3.5 h-3.5" />
            <span>Manajemen Kanal &amp; Layanan Senada</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
            Kategori Senada
          </h2>
          <p className="text-xs text-slate-500">
            Penugasan kanal layanan (PM, IP, IM) berformat jadwal per tanggal yang melekat langsung pada jadwal masuk petugas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={openAddCategoryModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
                title="Tambah kategori layanan Senada baru"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Kategori</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBulkDate(getDateStr(new Date().getDate()));
                  setIsBulkModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Plotting Masal</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isImporting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-bold shadow-2xs transition"
                title="Import data plotting Kategori Senada dari file Excel (.xlsx)"
              >
                <Upload className="w-3.5 h-3.5 text-indigo-600" />
                <span>{isImporting ? 'Mengimpor...' : 'Import Excel'}</span>
              </button>

              <button
                type="button"
                onClick={downloadSenadaTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold shadow-2xs transition"
                title="Download format template Excel untuk import Kategori Senada"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Template Excel</span>
              </button>

              <button
                type="button"
                onClick={() => openResetDailyModal(viewMode === 'DAILY' ? selectedDailyDate : undefined)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold shadow-2xs transition"
                title="Reset plotting Kategori Senada untuk satu tanggal tertentu"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                <span>Reset Harian</span>
              </button>

              <button
                type="button"
                onClick={openResetMonthlyModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold shadow-2xs transition"
                title="Reset seluruh plotting Kategori Senada pada bulan yang sedang dipilih"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Reset Bulanan</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold shadow-2xs transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Matriks Excel</span>
          </button>
        </div>
      </div>

      {/* Metric Cards of Monthly Distribution */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {senadaCategories.map(cat => (
          <div
            key={cat.code}
            className="p-4 rounded-2xl bg-white border border-slate-100 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 truncate">
                {cat.code} ({cat.name})
              </span>
              <span
                className="w-3 h-3 rounded-full shrink-0 border"
                style={{ backgroundColor: cat.hexBg, borderColor: cat.hexText }}
              />
            </div>
            <div className="text-2xl font-black mt-2" style={{ color: cat.hexText }}>
              {monthlyStats.countsByCat[cat.code] || 0} Slot
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Bulan {MONTH_NAMES_ID[month]} {year}
            </div>
          </div>
        ))}

        <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">Cakupan Plotting Bulanan</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-800 mt-2">{monthlyStats.coveragePct}%</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {monthlyStats.unassignedSlots > 0
              ? `${monthlyStats.unassignedSlots} slot dinas belum diplot`
              : 'Semua jadwal masuk terploting'}
          </div>
        </div>
      </div>

      {/* Navigation, View Toggle & Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* View Mode Toggle: Matriks Per Tanggal vs Detail Harian */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl max-w-sm">
            <button
              type="button"
              onClick={() => setViewMode('MATRIX')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-bold rounded-lg transition ${
                viewMode === 'MATRIX'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Jadwal Per Tanggal (1-{daysInMonth})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('DAILY')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-bold rounded-lg transition ${
                viewMode === 'DAILY'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Evaluasi Harian</span>
            </button>
          </div>

          {/* Month Navigator (for Matrix Mode) or Date Picker (for Daily Mode) */}
          {viewMode === 'MATRIX' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
                title="Bulan sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1 px-4 py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 min-w-[170px] justify-center">
                <Calendar className="w-4 h-4 text-teal-600" />
                <span>
                  {MONTH_NAMES_ID[month]} {year}
                </span>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
                title="Bulan berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="px-3 py-2 text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition"
              >
                Bulan Ini
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-500">Tanggal:</label>
              <input
                type="date"
                value={selectedDailyDate}
                onChange={e => setSelectedDailyDate(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
              />
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleAutoDistribute(selectedDailyDate)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-700 rounded-xl text-xs font-bold transition"
                  title="Auto-ploting cerdas proporsional PM / IP / IM untuk petugas aktif di tanggal ini"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  <span>Auto-Distribusi</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Filter Bar */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          {/* Team Filter */}
          <div>
            <select
              value={selectedTeamFilter}
              onChange={e => setSelectedTeamFilter(e.target.value)}
              className="w-full py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
            >
              <option value="ALL">Semua Team Petugas (Team 1-6)</option>
              {allTeams.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Search Petugas / NPP */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              value={searchEmployee}
              onChange={e => setSearchEmployee(e.target.value)}
              placeholder="Cari nama personil atau NPP..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 placeholder-slate-400"
            />
          </div>

          {/* Quick Info & Notice */}
          <div className="text-[11px] text-slate-500 flex items-center justify-end gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Kategori otomatis melekat saat petugas berdinas.</span>
          </div>
        </div>
      </div>

      {/* Legend Badges */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-100 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Keterangan Kategori:
          </span>
          {senadaCategories.map(cat =>
            isAdmin ? (
              <button
                key={cat.code}
                type="button"
                onClick={() => openEditCategoryModal(cat)}
                title={`Klik untuk mengedit kategori ${cat.code}`}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold transition hover:scale-[1.03] cursor-pointer"
                style={{
                  backgroundColor: cat.hexBg,
                  color: cat.hexText,
                  borderColor: `${cat.hexText}33`,
                }}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.hexText }} />
                <span>{cat.code}</span>
                <span className="font-normal text-[11px] opacity-90">= {cat.name}</span>
                <Edit2 className="w-3 h-3 opacity-0 group-hover:opacity-80 transition-opacity" />
              </button>
            ) : (
              <div
                key={cat.code}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold"
                style={{
                  backgroundColor: cat.hexBg,
                  color: cat.hexText,
                  borderColor: `${cat.hexText}33`,
                }}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.hexText }} />
                <span>{cat.code}</span>
                <span className="font-normal text-[11px] opacity-90">= {cat.name}</span>
              </div>
            )
          )}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
            <span>X / Cuti</span>
            <span className="font-normal text-[11px] text-slate-500">= Libur / Lepas Piket</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold border-dashed">
            <span>?</span>
            <span className="font-normal text-[11px] text-rose-600">= Dinas Belum Diploting</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={openAddCategoryModal}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[10px] font-bold transition"
            >
              <Plus className="w-3 h-3" />
              <span>Tambah Kategori</span>
            </button>
          )}
          <span className="text-[10px] text-slate-400">
            {isAdmin ? 'Klik kategori untuk edit, klik sel untuk ubah plotting' : 'Tampilan baca saja (Read-Only)'}
          </span>
        </div>
      </div>

      {/* VIEW MODE 1: MATRIX JADWAL PER TANGGAL (1..31) */}
      {viewMode === 'MATRIX' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto max-h-[620px] relative">
            <table className="w-full text-xs border-collapse">
              {/* Sticky Table Header */}
              <thead className="sticky top-0 z-20 bg-slate-100 border-b border-slate-200 shadow-xs">
                <tr>
                  <th className="sticky left-0 z-30 bg-slate-100 p-3 min-w-[210px] text-left font-bold text-slate-800 border-r border-slate-200">
                    Petugas / NPP / Tim
                  </th>
                  {daysArray.map(day => {
                    const dayDate = new Date(year, month, day);
                    const dayOfWeek = dayDate.getDay(); // 0 = Sun
                    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                    const isCurrentDay =
                      day === new Date().getDate() &&
                      month === new Date().getMonth() &&
                      year === new Date().getFullYear();

                    return (
                      <th
                        key={day}
                        className={`py-2 px-1 min-w-[46px] text-center border-r border-slate-200/60 font-semibold ${
                          isCurrentDay
                            ? 'bg-teal-100 text-teal-900 font-black ring-1 ring-teal-400 ring-inset'
                            : isWeekend
                            ? 'bg-slate-200/70 text-slate-700'
                            : 'text-slate-600'
                        }`}
                      >
                        <div className="text-[10px] opacity-80">{DAY_NAMES_ID[dayOfWeek]}</div>
                        <div className="text-xs">{day}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              {/* Table Body */}
              <tbody className="divide-y divide-slate-200/70 text-slate-700">
                {displayOfficers.length === 0 ? (
                  <tr>
                    <td colSpan={daysInMonth + 1} className="py-12 text-center text-slate-400">
                      Tidak ada data petugas yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  displayOfficers.map(user => (
                    <tr key={user.id} className="hover:bg-slate-50/70 transition">
                      {/* Sticky Left Identity Column */}
                      <td className="sticky left-0 z-10 bg-white p-2.5 border-r border-slate-200 flex items-center justify-between gap-2 shadow-xs">
                        <div className="truncate">
                          <div className="font-bold text-slate-800 truncate">{user.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {user.npp} &bull; {user.teamId}
                          </div>
                        </div>
                      </td>

                      {/* Day Cells 1..daysInMonth */}
                      {daysArray.map(day => {
                        const dateStr = getDateStr(day);
                        const key = `${user.id}__${dateStr}`;
                        const sched = scheduleMap.get(key);
                        const shiftCode = sched ? sched.shiftCode : 'X';
                        const isOffOrLeave = ['X', 'C', 'I', 'S'].includes(shiftCode);
                        const senada = senadaMap.get(key);
                        const category = senada?.category;

                        return (
                          <td
                            key={day}
                            onClick={() => handleCellClick(user, day)}
                            className={`p-1 text-center border-r border-slate-100 select-none ${
                              !isOffOrLeave && isAdmin ? 'cursor-pointer hover:scale-105 transition-transform' : ''
                            }`}
                          >
                            {isOffOrLeave ? (
                              <div
                                title={`Libur / Lepas Dinas (${shiftCode})`}
                                className="w-full py-1.5 rounded text-center text-[10px] font-bold bg-slate-100 text-slate-400 border border-slate-200/60"
                              >
                                {shiftCode}
                              </div>
                            ) : category ? (
                              (() => {
                                const cMeta = categoryMetaMap.get(category);
                                return (
                                  <div
                                    title={`Kategori: ${category} | Sift: ${shiftCode} - Klik untuk mengubah`}
                                    className="w-full py-1 rounded text-center border font-bold shadow-2xs"
                                    style={{
                                      backgroundColor: cMeta?.hexBg || '#e0e7ff',
                                      color: cMeta?.hexText || '#3730a3',
                                      borderColor: cMeta ? `${cMeta.hexText}33` : '#a5b4fc',
                                    }}
                                  >
                                    <div className="text-[11px] leading-tight font-black">{category}</div>
                                    <div className="text-[8px] opacity-75 leading-none font-mono font-medium">
                                      {shiftCode}
                                    </div>
                                  </div>
                                );
                              })()
                            ) : (
                              <div
                                title={`Dinas Aktif (${shiftCode}) - Belum Diplot Kategori Senada! Klik untuk memplot.`}
                                className="w-full py-1 rounded text-center border border-dashed border-rose-300 bg-rose-50 text-rose-600 font-bold"
                              >
                                <div className="text-[11px] leading-tight font-black">?</div>
                                <div className="text-[8px] opacity-75 leading-none font-mono font-medium">
                                  {shiftCode}
                                </div>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>

              {/* Table Footer: Daily Tallies (Rekapitulasi Harian) */}
              <tfoot className="sticky bottom-0 z-20 bg-slate-100 border-t-2 border-slate-300 shadow-md">
                <tr>
                  <td className="sticky left-0 z-30 bg-slate-100 p-2.5 font-bold text-slate-800 border-r border-slate-200">
                    <div className="text-xs font-bold text-slate-800">Rekap Plotting Harian</div>
                    <div className="text-[10px] text-slate-500 font-normal">Total Petugas / Kategori</div>
                  </td>
                  {daysArray.map(day => {
                    const tally = dailyTallies[day];
                    return (
                      <td key={day} className="p-1 text-center border-r border-slate-200 bg-slate-100/95">
                        <div className="space-y-0.5">
                          {senadaCategories.map(cat => (
                            <div
                              key={cat.code}
                              className="text-[9px] font-bold leading-tight"
                              style={{ color: cat.hexText }}
                              title={`${cat.code}: ${tally.counts[cat.code] || 0} Petugas`}
                            >
                              {cat.code}:{tally.counts[cat.code] || 0}
                            </div>
                          ))}
                          <div className="text-[8px] text-slate-400 font-mono border-t border-slate-200 pt-0.5">
                            {tally.totalWorking} org
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: DETAIL EVALUASI HARIAN */}
      {viewMode === 'DAILY' && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">
                Detail Petugas Bertugas Pada Tanggal {selectedDailyDate}
              </h3>
              <p className="text-xs text-slate-500">
                Plotting kanal layanan per individu untuk evaluasi harian.
              </p>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAutoDistribute(selectedDailyDate)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Distribusi Tanggal Ini</span>
                </button>
                <button
                  type="button"
                  onClick={() => openResetDailyModal(selectedDailyDate)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold transition"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                  <span>Reset Tanggal Ini</span>
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="py-3 px-4 w-12 text-center">No</th>
                  <th className="py-3 px-4">Nama Petugas</th>
                  <th className="py-3 px-4">NPP</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4 text-center">Shift Dinas</th>
                  <th className="py-3 px-4 text-center">Kategori Senada</th>
                  <th className="py-3 px-4 text-center">Aksi Mapping</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {workingOfficersDaily.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Tidak ada data petugas yang sesuai filter pada tanggal ini.
                    </td>
                  </tr>
                ) : (
                  workingOfficersDaily.map((item, idx) => (
                    <tr key={item.user.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 text-center text-slate-400 font-medium">{idx + 1}</td>
                      <td className="py-3 px-4 font-bold text-slate-800">{item.user.name}</td>
                      <td className="py-3 px-4 font-mono">{item.user.npp}</td>
                      <td className="py-3 px-4">{item.user.teamId}</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-extrabold border ${
                            item.isOffOrLeave
                              ? 'bg-slate-100 text-slate-500 border-slate-200'
                              : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          }`}
                        >
                          {item.shiftCode}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {item.isOffOrLeave ? (
                          <span className="text-[10px] text-slate-400 italic">Libur / Cuti ({item.shiftCode})</span>
                        ) : item.senadaCategory ? (
                          (() => {
                            const cMeta = categoryMetaMap.get(item.senadaCategory);
                            return (
                              <span
                                className="inline-block px-3 py-1 rounded-lg text-xs font-black border"
                                style={{
                                  backgroundColor: cMeta?.hexBg || '#e0e7ff',
                                  color: cMeta?.hexText || '#3730a3',
                                  borderColor: cMeta ? `${cMeta.hexText}33` : '#a5b4fc',
                                }}
                              >
                                {item.senadaCategory} &bull; {cMeta?.name || item.senadaCategory}
                              </span>
                            );
                          })()
                        ) : (
                          <span className="px-2.5 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold">
                            Belum Diplot
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isAdmin && !item.isOffOrLeave ? (
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            {senadaCategories.map(cat => (
                              <button
                                key={cat.code}
                                type="button"
                                onClick={() => {
                                  applyCategoryDirectly(
                                    item.user,
                                    selectedDailyDate,
                                    item.shiftCode,
                                    cat.code,
                                    parseInt(selectedDailyDate.split('-')[2], 10)
                                  );
                                }}
                                className={`px-2 py-1 rounded text-xs font-bold transition border ${
                                  item.senadaCategory === cat.code
                                    ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {cat.code}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10px]">-</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Single Cell Edit Category */}
      {cellEditModal && (
        <Modal
          isOpen={!!cellEditModal}
          onClose={() => setCellEditModal(null)}
          title="Atur Kategori Senada Petugas"
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
              <div className="font-bold text-slate-800 text-sm">{cellEditModal.user.name}</div>
              <div className="text-slate-500 font-mono">
                NPP: {cellEditModal.user.npp} &bull; {cellEditModal.user.teamId}
              </div>
              <div className="text-slate-600 pt-1 border-t border-slate-200/60 mt-1 flex items-center justify-between">
                <span>Tanggal: <strong>{cellEditModal.date}</strong></span>
                <span>Shift Masuk: <strong className="text-teal-700">{cellEditModal.shiftCode}</strong></span>
              </div>
            </div>

            <p className="text-slate-600">
              Pilih kanal layanan Senada untuk petugas ini pada tanggal <strong>{cellEditModal.date}</strong>. Kategori ini akan melekat langsung pada jadwal masuk petugas.
            </p>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {senadaCategories.map(cat => {
                const isSelected = cellEditModal.currentCategory === cat.code;
                return (
                  <button
                    key={cat.code}
                    type="button"
                    onClick={() => handleSaveCellCategory(cat.code)}
                    className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition ${
                      isSelected ? 'ring-2 ring-indigo-500/30 shadow-xs' : 'hover:opacity-90'
                    }`}
                    style={{
                      backgroundColor: isSelected ? cat.hexBg : '#ffffff',
                      borderColor: isSelected ? cat.hexText : '#e2e8f0',
                    }}
                  >
                    <div>
                      <div className="font-bold flex items-center gap-1.5" style={{ color: cat.hexText }}>
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: cat.hexText }}
                        />
                        <span>{cat.code} - {cat.name}</span>
                      </div>
                      {cat.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{cat.description}</div>
                      )}
                    </div>
                    {isSelected && <Check className="w-5 h-5 shrink-0" style={{ color: cat.hexText }} />}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              {cellEditModal.currentCategory && (
                <button
                  type="button"
                  onClick={() => handleSaveCellCategory('REMOVE')}
                  className="px-3 py-2 text-rose-600 hover:bg-rose-50 rounded-xl font-bold transition"
                >
                  Hapus Plotting
                </button>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setCellEditModal(null)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Bulk Assign */}
      <Modal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        title="Plotting Masal Kategori Senada"
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600">
            Pilih target tanggal, team, dan kategori Senada yang ingin diterapkan untuk seluruh petugas yang berdinas aktif.
          </p>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tanggal Dinas *</label>
            <input
              type="date"
              value={bulkDate}
              onChange={e => setBulkDate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Target Team *</label>
            <select
              value={bulkTeamId}
              onChange={e => setBulkTeamId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="ALL">Semua Petugas Aktif Dinas</option>
              {allTeams.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Kategori Senada *</label>
            <select
              value={bulkTargetCategory}
              onChange={e => setBulkTargetCategory(e.target.value as SenadaCategory)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
            >
              {senadaCategories.map(cat => (
                <option key={cat.code} value={cat.code}>
                  {cat.code} - {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsBulkModalOpen(false)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleBulkAssign}
              className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-sm"
            >
              Terapkan Plotting Masal
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Tambah / Edit Kategori Senada */}
      <Modal
        isOpen={categoryModalState.isOpen}
        onClose={() => setCategoryModalState({ isOpen: false, mode: 'add' })}
        title={categoryModalState.mode === 'add' ? 'Tambah Kategori Senada Baru' : `Edit Kategori ${categoryModalState.editingCode}`}
        maxWidth="md"
      >
        <form onSubmit={handleSaveCategoryForm} className="space-y-4 text-xs">
          {catFormError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
              {catFormError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kode *</label>
              <input
                type="text"
                maxLength={8}
                disabled={categoryModalState.mode === 'edit'}
                value={catCodeInput}
                onChange={e => setCatCodeInput(e.target.value.toUpperCase())}
                placeholder="Mis: SK"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold uppercase disabled:opacity-60"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Nama Kategori *</label>
              <input
                type="text"
                value={catNameInput}
                onChange={e => setCatNameInput(e.target.value)}
                placeholder="Mis: Survei Kepuasan"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                required
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Deskripsi</label>
            <input
              type="text"
              value={catDescInput}
              onChange={e => setCatDescInput(e.target.value)}
              placeholder="Tugas singkat untuk kategori ini..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="space-y-2">
            <label className="block font-semibold text-slate-700">Warna Tampilan</label>
            <div className="flex flex-wrap gap-2">
              {CAT_COLOR_PRESETS.map(p => (
                <button
                  key={p.bg}
                  type="button"
                  onClick={() => {
                    setCatHexBg(p.bg);
                    setCatHexText(p.text);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                    catHexBg === p.bg ? 'ring-2 ring-indigo-500 scale-105' : ''
                  }`}
                  style={{ backgroundColor: p.bg, color: p.text, borderColor: `${p.text}44` }}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] font-semibold text-slate-600">Warna Latar</span>
                <input
                  type="color"
                  value={catHexBg}
                  onChange={e => setCatHexBg(e.target.value)}
                  className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] font-semibold text-slate-600">Warna Teks</span>
                <input
                  type="color"
                  value={catHexText}
                  onChange={e => setCatHexText(e.target.value)}
                  className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
                />
              </label>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">Pratinjau Badge:</span>
              <span
                className="px-3 py-1 rounded-lg border font-black text-xs"
                style={{ backgroundColor: catHexBg, color: catHexText, borderColor: `${catHexText}44` }}
              >
                {catCodeInput || 'KODE'} &bull; {catNameInput || 'Nama Kategori'}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            {categoryModalState.mode === 'edit' &&
            categoryModalState.editingCode &&
            !categoryMetaMap.get(categoryModalState.editingCode)?.isSystemDefault ? (
              <button
                type="button"
                onClick={() => handleDeleteCategory(categoryModalState.editingCode!)}
                className="inline-flex items-center gap-1 px-3 py-2 text-rose-600 hover:bg-rose-50 rounded-xl font-bold transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            ) : <div />}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setCategoryModalState({ isOpen: false, mode: 'add' })}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-sm"
              >
                Simpan Kategori
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: Konfirmasi Reset Harian / Bulanan Kategori Senada */}
      <Modal
        isOpen={resetModalState.isOpen && isAdmin}
        onClose={() => setResetModalState(prev => ({ ...prev, isOpen: false }))}
        title={
          resetModalState.mode === 'DAILY'
            ? 'Reset Harian Kategori Senada'
            : `Reset Bulanan Kategori Senada (${MONTH_NAMES_ID[month]} ${year})`
        }
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold mb-1">
                {resetModalState.mode === 'DAILY'
                  ? 'Hapus plotting kategori untuk satu tanggal?'
                  : `Hapus seluruh plotting kategori bulan ${MONTH_NAMES_ID[month]} ${year}?`}
              </div>
              <p className="text-[11px] leading-relaxed">
                Tindakan ini hanya mengosongkan penugasan <strong>Kategori Senada</strong> agar dapat diplot ulang. Jadwal shift kerja petugas <strong>tidak berubah</strong>.
              </p>
            </div>
          </div>

          {resetModalState.mode === 'DAILY' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pilih Tanggal yang Direset *</label>
              <input
                type="date"
                value={resetTargetDate}
                onChange={e => setResetTargetDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800"
              />
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Cakupan Team</label>
            <select
              value={resetTeamScope}
              onChange={e => setResetTeamScope(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
            >
              <option value="ALL">Semua Team Petugas (Team 1-6)</option>
              {allTeams.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="text-slate-600">Plotting yang akan direset:</span>
            <span className={`font-black ${resetAffectedCount > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
              {resetAffectedCount} slot
            </span>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetModalState(prev => ({ ...prev, isOpen: false }))}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={resetAffectedCount === 0}
              onClick={handleConfirmResetSenada}
              className={`px-4 py-2 text-white rounded-xl font-bold shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5 transition ${
                resetModalState.mode === 'DAILY'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {resetModalState.mode === 'DAILY' ? 'Ya, Reset Harian' : 'Ya, Reset Bulanan'}
              </span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Admin Login Modal for unauthorized edits */}
      <AdminLoginModal
        isOpen={isAdminLoginModalOpen}
        onClose={() => setIsAdminLoginModalOpen(false)}
        onSuccess={() => {
          setIsAdminLoginModalOpen(false);
          reloadData();
        }}
      />
    </div>
  );
};
