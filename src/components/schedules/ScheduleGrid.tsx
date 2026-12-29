import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { storageService } from '../../services/storage';
import {
  ScheduleEntry, BaselineScheduleEntry, User, ShiftRequirement,
  ScheduleCategory, ShiftCode, ShiftMeta
} from '../../types';
import {
  SHIFT_DEFINITIONS, MONTH_NAMES_ID, DAY_NAMES_ID,
  isAdminRole, canEditShiftRequirements
} from '../../utils/constants';
import {
  exportSchedulesToExcel, downloadScheduleTemplate, parseScheduleExcel,
  downloadShiftRequirementsTemplate, parseShiftRequirementsExcel,
  DailyShiftRequirementsImportResult
} from '../../services/excel';
import {
  Calendar, ChevronLeft, ChevronRight, Download, Upload,
  Printer, Copy, FileText, Check, AlertTriangle, Layers,
  Search, SlidersHorizontal, RefreshCw, Plus, Trash2, Eye,
  History, KeyRound, Edit2, Loader2, Lock,
  Maximize2, Minimize2, ZoomIn, ZoomOut, Scan
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { ScheduleHistoryModal } from './ScheduleHistoryModal';
import { AdminLoginModal } from '../auth/AdminLoginModal';
import { ShiftReferenceModal } from '../settings/ShiftReferenceModal';

export const ScheduleGrid: React.FC = () => {
  const { currentUser, addToast, refreshData, dataVersion } = useAuth();
  const isAdmin = currentUser ? isAdminRole(currentUser.role) : false;
  const canEditReq = currentUser ? canEditShiftRequirements(currentUser.role) : false;
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isAdminLoginModalOpen, setIsAdminLoginModalOpen] = useState(false);

  // Fullscreen crisp responsive grid state (real DOM sizing — no blurry CSS transform scaling)
  const [isGridFullscreen, setIsGridFullscreen] = useState(false);
  const [showQuotaInFullscreen, setShowQuotaInFullscreen] = useState(true);
  const [densityScale, setDensityScale] = useState<number | null>(null); // null = Auto Pas Layar
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const fullscreenViewportRef = useRef<HTMLDivElement | null>(null);
  const scheduleTableRef = useRef<HTMLTableElement | null>(null);

  // Selected schedule category tab: PETUGAS, TL, QA
  const [scheduleCategory, setScheduleCategory] = useState<ScheduleCategory>(() => {
    if (currentUser?.role === 'QA') return 'QA';
    if (currentUser?.role === 'TL') return 'TL';
    return 'PETUGAS';
  });

  // Schedule View Mode: 'ACTIVE' (Jadwal Aktif) vs 'BASELINE' (Jadwal Awal)
  const [viewMode, setViewMode] = useState<'ACTIVE' | 'BASELINE'>('ACTIVE');

  // Month & Year state
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed

  // Filters
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('ALL');
  const [searchEmployee, setSearchEmployee] = useState('');
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>('ALL');

  // Cell Dropdown Edit state
  const [activeCell, setActiveCell] = useState<{ userId: string; date: string } | null>(null);

  // Bulk input modal state
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkUserId, setBulkUserId] = useState('');
  const [bulkStartDay, setBulkStartDay] = useState(1);
  const [bulkEndDay, setBulkEndDay] = useState(30);
  const [bulkShiftCode, setBulkShiftCode] = useState('P1');

  // Shift Requirement settings modal state (Default Global)
  const [isRequirementModalOpen, setIsRequirementModalOpen] = useState(false);
  const [requirementsState, setRequirementsState] = useState<ShiftRequirement[]>(() =>
    storageService.getShiftRequirements()
  );
  useEffect(() => {
    setRequirementsState(storageService.getShiftRequirements());
  }, [dataVersion]);

  // Per-Date Shift Requirement modal state & selected day for detail panel
  const [selectedQuotaDate, setSelectedQuotaDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [quotaModalDate, setQuotaModalDate] = useState<string | null>(null);
  const [quotaModalCounts, setQuotaModalCounts] = useState<Record<string, number>>({});

  // Daily Shift Requirements Excel Upload Modal state
  const [isQuotaImportModalOpen, setIsQuotaImportModalOpen] = useState(false);
  const [quotaImportFile, setQuotaImportFile] = useState<File | null>(null);
  const [quotaImportPreview, setQuotaImportPreview] = useState<DailyShiftRequirementsImportResult | null>(null);
  const [isParsingQuotaExcel, setIsParsingQuotaExcel] = useState(false);
  const [isImportingQuota, setIsImportingQuota] = useState(false);

  // Shift Reference add/edit modal state
  const [shiftModalState, setShiftModalState] = useState<{
    isOpen: boolean;
    mode: 'add' | 'edit';
    shift: ShiftMeta | null;
    applyToActiveCell?: boolean;
  }>({
    isOpen: false,
    mode: 'add',
    shift: null,
    applyToActiveCell: false,
  });

  // Confirmation modals & async loading flags (no native window.confirm, non-blocking UI)
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isResettingMonth, setIsResettingMonth] = useState(false);
  const [isRestoreBaselineModalOpen, setIsRestoreBaselineModalOpen] = useState(false);
  const [isRestoringBaseline, setIsRestoringBaseline] = useState(false);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);

  // Excel Import modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<any | null>(null);
  const [isParsingExcel, setIsParsingExcel] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  // Data from storage (live synced via dataVersion)
  const allUsers = useMemo(() => storageService.getUsers(), [dataVersion]);
  const allTeams = useMemo(() => storageService.getTeams(), [dataVersion]);
  const schedules = useMemo(() => storageService.getSchedules(), [dataVersion]);
  const baselineSchedules = useMemo(() => storageService.getBaselineSchedules(), [dataVersion]);
  const shiftDefinitions = useMemo(() => storageService.getShiftDefinitions(), [dataVersion]);

  // O(1) lookup maps to prevent O(users * days * schedules) render lag
  const scheduleMap = useMemo(() => {
    const map = new Map<string, ScheduleEntry>();
    schedules.forEach(s => map.set(`${s.userId}__${s.date}`, s));
    return map;
  }, [schedules]);

  const baselineMap = useMemo(() => {
    const map = new Map<string, BaselineScheduleEntry>();
    baselineSchedules.forEach(b => map.set(`${b.userId}__${b.date}`, b));
    return map;
  }, [baselineSchedules]);

  const userByNppMap = useMemo(() => {
    const map = new Map<string, User>();
    allUsers.forEach(u => map.set(u.npp.toLowerCase(), u));
    return map;
  }, [allUsers]);

  // Days in selected month
  const daysInMonth = useMemo(() => {
    return new Date(year, month + 1, 0).getDate();
  }, [year, month]);

  const daysArray = useMemo(() => {
    return Array.from({ length: daysInMonth }, (_, i) => i + 1);
  }, [daysInMonth]);

  // Filter users by schedule type (Petugas, TL, QA)
  const categoryUsers = useMemo(() => {
    return allUsers.filter(u => {
      if (u.status !== 'Aktif') return false;
      if (scheduleCategory === 'PETUGAS') return u.role === 'PETUGAS';
      if (scheduleCategory === 'TL') return u.role === 'TL' || u.role === 'KOORDINATOR';
      if (scheduleCategory === 'QA') return u.role === 'QA';
      return false;
    });
  }, [allUsers, scheduleCategory]);

  // Apply UI filters (Team, search name/NPP)
  const displayUsers = useMemo(() => {
    return categoryUsers.filter(u => {
      const matchTeam = selectedTeamFilter === 'ALL' || u.teamId === selectedTeamFilter;
      const matchSearch =
        searchEmployee === '' ||
        u.name.toLowerCase().includes(searchEmployee.toLowerCase()) ||
        u.npp.toLowerCase().includes(searchEmployee.toLowerCase());
      return matchTeam && matchSearch;
    });
  }, [categoryUsers, selectedTeamFilter, searchEmployee]);

  // Close fullscreen on Escape (only if no inner popup/modal is open) and lock body scroll
  useEffect(() => {
    if (!isGridFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const hasOpenOverlay =
          Boolean(activeCell) ||
          Boolean(quotaModalDate) ||
          isRequirementModalOpen ||
          isQuotaImportModalOpen ||
          isBulkModalOpen ||
          isImportModalOpen ||
          isResetModalOpen ||
          isRestoreBaselineModalOpen ||
          isHistoryModalOpen ||
          isAdminLoginModalOpen ||
          shiftModalState.isOpen;
        if (!hasOpenOverlay) {
          setIsGridFullscreen(false);
          setDensityScale(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    isGridFullscreen,
    activeCell,
    quotaModalDate,
    isRequirementModalOpen,
    isQuotaImportModalOpen,
    isBulkModalOpen,
    isImportModalOpen,
    isResetModalOpen,
    isRestoreBaselineModalOpen,
    isHistoryModalOpen,
    isAdminLoginModalOpen,
    shiftModalState.isOpen,
  ]);

  // Track real fullscreen viewport size via ResizeObserver for crisp edge-to-edge DOM layout
  useEffect(() => {
    if (!isGridFullscreen) return;

    const measure = () => {
      const vp = fullscreenViewportRef.current;
      if (!vp) return;
      const w = vp.clientWidth;
      const h = vp.clientHeight;
      if (w > 0 && h > 0) {
        setViewportSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };

    const rafId = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    if (fullscreenViewportRef.current) ro.observe(fullscreenViewportRef.current);
    window.addEventListener('resize', measure);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isGridFullscreen]);

  // Smooth Ctrl/Cmd + Wheel zoom adjusts real row/font density instead of blurring
  const handleFullscreenWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isGridFullscreen || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setDensityScale(prev => {
      const base = prev ?? 1;
      return Math.max(0.75, Math.min(1.6, Number((base + delta).toFixed(2))));
    });
  };

  const activeZoomPct = Math.round((densityScale ?? 1) * 100);

  // Navigation handlers
  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };
  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };
  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Helper to format date string YYYY-MM-DD
  const getDateStr = (day: number) => {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  // Cell shift code getter based on viewMode (O(1) Map lookup)
  const getCellShift = (userId: string, day: number): string => {
    const dateStr = getDateStr(day);
    const key = `${userId}__${dateStr}`;
    if (viewMode === 'BASELINE') {
      const base = baselineMap.get(key);
      return base ? base.shiftCode : 'X';
    }
    const act = scheduleMap.get(key);
    return act ? act.shiftCode : 'X';
  };

  // Check if a cell is modified compared to baseline (O(1) Map lookup)
  const isCellModified = (userId: string, day: number): boolean => {
    const dateStr = getDateStr(day);
    const key = `${userId}__${dateStr}`;
    const act = scheduleMap.get(key);
    const base = baselineMap.get(key);
    if (!act || !base) return false;
    return act.shiftCode !== base.shiftCode;
  };

  // Cell click edit - only Admin status can edit
  const handleCellClick = (userId: string, day: number) => {
    if (viewMode === 'BASELINE') return;
    if (!isAdmin) {
      addToast(
        'Perubahan jadwal langsung hanya dapat dilakukan oleh akun berstatus Admin. Silakan masuk sebagai Admin atau gunakan Pengajuan Perubahan Jadwal.',
        'warning'
      );
      setIsAdminLoginModalOpen(true);
      return;
    }
    const dateStr = getDateStr(day);
    setActiveCell({ userId, date: dateStr });
  };

  // Set shift for cell
  const handleSetShift = (shiftCode: string) => {
    if (!activeCell || !currentUser) return;
    const user = allUsers.find(u => u.id === activeCell.userId);
    if (!user || user.status === 'Nonaktif') {
      addToast('Pengguna nonaktif tidak dapat diberikan jadwal.', 'error');
      return;
    }

    const previousShift = getCellShift(activeCell.userId, parseInt(activeCell.date.split('-')[2], 10));

    storageService.updateScheduleCell(
      activeCell.userId,
      activeCell.date,
      shiftCode,
      scheduleCategory,
      currentUser.id
    );

    // Audit log
    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'Ubah Jadwal Petugas',
      module: 'Sistem Jadwal',
      dataBefore: `User: ${user.name}, Tgl: ${activeCell.date}, Shift: ${previousShift}`,
      dataAfter: `Shift: ${shiftCode}`,
      notes: `${currentUser.role} ${currentUser.name} mengubah jadwal ${user.name} pada ${activeCell.date} dari ${previousShift} menjadi ${shiftCode}`,
    });

    // Synchronize Senada if user is PETUGAS
    if (user.role === 'PETUGAS') {
      const senadaList = storageService.getSenadaAssignments();
      const existingSenadaIdx = senadaList.findIndex(
        s => s.userId === activeCell.userId && s.date === activeCell.date
      );
      if (['X', 'C', 'I', 'S'].includes(shiftCode)) {
        // If changed to off/leave, remove Senada assignment
        if (existingSenadaIdx >= 0) {
          senadaList.splice(existingSenadaIdx, 1);
          storageService.saveSenadaAssignments(senadaList);
        }
      } else if (existingSenadaIdx >= 0) {
        senadaList[existingSenadaIdx].shiftCode = shiftCode;
        storageService.saveSenadaAssignments(senadaList);
      } else {
        // Create default PM assignment
        senadaList.push({
          id: `sen-${user.id}-${activeCell.date}`,
          userId: user.id,
          npp: user.npp,
          userName: user.name,
          teamId: user.teamId,
          date: activeCell.date,
          shiftCode,
          category: 'PM',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        storageService.saveSenadaAssignments(senadaList);
      }
    }

    setActiveCell(null);
    refreshData();
    addToast('Jadwal berhasil diperbarui!', 'success');
  };

  // Bulk input execute (single batched write, non-blocking)
  const handleBulkInput = async () => {
    if (!bulkUserId || !currentUser || isBulkSubmitting) return;
    const targetUser = allUsers.find(u => u.id === bulkUserId);
    if (!targetUser) return;

    const startDay = Math.max(1, Math.min(bulkStartDay, bulkEndDay));
    const endDay = Math.min(daysInMonth, Math.max(bulkStartDay, bulkEndDay));

    setIsBulkSubmitting(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 0));

      const updates: Array<{ userId: string; date: string; shiftCode: string; scheduleType: ScheduleCategory }> = [];
      for (let d = startDay; d <= endDay; d++) {
        updates.push({
          userId: targetUser.id,
          date: getDateStr(d),
          shiftCode: bulkShiftCode,
          scheduleType: scheduleCategory,
        });
      }

      const { changedCount } = storageService.batchUpdateSchedules(updates, currentUser.id, {
        type: 'BULK_ADMIN',
        title: 'Bulk Input Jadwal Dinas',
        message: `Jadwal ${targetUser.name} tanggal ${startDay}-${endDay} (${MONTH_NAMES_ID[month]} ${year}) diubah menjadi [${bulkShiftCode}].`,
        notes: `Pengisian masal jadwal ${targetUser.name} tgl ${startDay}-${endDay} menjadi ${bulkShiftCode}`,
        syncSenada: scheduleCategory === 'PETUGAS',
      });

      storageService.addAuditLog({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Bulk Input Jadwal',
        module: 'Sistem Jadwal',
        notes: `Pengisian masal jadwal ${targetUser.name} tgl ${startDay}-${endDay} menjadi ${bulkShiftCode} (${changedCount} sel diperbarui)`,
      });

      setIsBulkModalOpen(false);
      refreshData();
      addToast(`Berhasil menerapkan jadwal masal (${changedCount} sel diperbarui) untuk ${targetUser.name}!`, 'success');
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  // Clear month schedule for selected category (single batched write via React confirmation modal)
  const handleClearSchedules = () => {
    if (!currentUser) return;
    setIsResetModalOpen(true);
  };

  const handleConfirmResetMonth = async () => {
    if (!currentUser || isResettingMonth) return;
    setIsResettingMonth(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 0));

      const updates: Array<{ userId: string; date: string; shiftCode: string; scheduleType: ScheduleCategory }> = [];
      for (let i = 0; i < categoryUsers.length; i++) {
        const u = categoryUsers[i];
        for (let d = 1; d <= daysInMonth; d++) {
          updates.push({
            userId: u.id,
            date: getDateStr(d),
            shiftCode: 'X',
            scheduleType: scheduleCategory,
          });
        }
      }

      const { changedCount } = storageService.batchUpdateSchedules(updates, currentUser.id, {
        type: 'BULK_ADMIN',
        title: 'Reset Jadwal Bulanan',
        message: `Jadwal ${scheduleCategory} bulan ${MONTH_NAMES_ID[month]} ${year} direset ke Libur (X) sebanyak {count} sel.`,
        notes: `Reset jadwal ${scheduleCategory} ${MONTH_NAMES_ID[month]} ${year} ke Libur (X) ({count} sel berubah)`,
        syncSenada: scheduleCategory === 'PETUGAS',
      });

      storageService.addAuditLog({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Reset Jadwal Bulan Ini',
        module: 'Sistem Jadwal',
        notes: `Reset ${scheduleCategory} bulan ${MONTH_NAMES_ID[month]} ${year} ke Libur (X): ${changedCount} sel diperbarui.`,
      });

      setIsResetModalOpen(false);
      refreshData();
      addToast(
        changedCount > 0
          ? `Jadwal bulan ini berhasil direset ke Libur (X) (${changedCount} sel diperbarui).`
          : 'Semua jadwal bulan ini sudah berstatus Libur (X).',
        'info'
      );
    } finally {
      setIsResettingMonth(false);
    }
  };

  // Duplicate baseline to active (O(N) using Map + React confirmation modal)
  const handleRestoreFromBaseline = () => {
    setIsRestoreBaselineModalOpen(true);
  };

  const handleConfirmRestoreBaseline = async () => {
    if (!currentUser || isRestoringBaseline) return;
    setIsRestoringBaseline(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 0));

      const baseList = storageService.getBaselineSchedules();
      const updates: Array<{ userId: string; date: string; shiftCode: string; scheduleType: ScheduleCategory }> =
        baseList.map(base => ({
          userId: base.userId,
          date: base.date,
          shiftCode: base.shiftCode,
          scheduleType: base.scheduleType,
        }));

      const { changedCount } = storageService.batchUpdateSchedules(updates, currentUser.id, {
        type: 'BULK_ADMIN',
        title: 'Pemulihan Baseline Jadwal',
        message: 'Jadwal aktif disinkronkan kembali dengan Jadwal Awal ({count} sel berubah).',
        notes: 'Restore jadwal dari baseline ({count} sel diperbarui)',
        syncSenada: true,
      });

      setIsRestoreBaselineModalOpen(false);
      refreshData();
      addToast(
        changedCount > 0
          ? `Jadwal Aktif berhasil disinkronkan kembali dengan Jadwal Awal (${changedCount} sel berubah).`
          : 'Jadwal Aktif sudah sesuai dengan Jadwal Awal.',
        'success'
      );
    } finally {
      setIsRestoringBaseline(false);
    }
  };

  // Shift requirements calculation per day (supports per-date overrides + global fallback)
  const shiftRequirements = useMemo(() => storageService.getShiftRequirements(), [dataVersion]);
  const dailyShiftReqs = useMemo(() => storageService.getDailyShiftRequirements(), [dataVersion]);
  const coreShifts = useMemo(() => {
    const base = ['P1', 'P2', 'P3', 'P4', 'P5'];
    const extras = shiftRequirements
      .map(r => r.shiftCode)
      .filter(code => !base.includes(code));
    return [...base, ...extras];
  }, [shiftRequirements]);

  // Compute real, razor-sharp pixel dimensions for the fluid fullscreen table
  const fullscreenLayout = useMemo(() => {
    const padX = 16;
    const padY = 12;
    const availW = Math.max(viewportSize.width - padX, 320);
    const availH = Math.max(viewportSize.height - padY, 240);
    const scaleFactor = densityScale ?? 1;

    // Name column stays readable and scales gently with screen width
    const baseNameW = viewportSize.width < 900 ? 128 : viewportSize.width < 1280 ? 156 : 184;
    const nameColW = Math.round(baseNameW * (scaleFactor > 1 ? 1 + (scaleFactor - 1) * 0.45 : 1));
    const dayColW = Math.max(22, (availW - nameColW) / Math.max(daysInMonth, 1)) * (scaleFactor > 1 ? scaleFactor : 1);

    const headerH = 34;
    const quotaRowCount = scheduleCategory === 'PETUGAS' && showQuotaInFullscreen ? coreShifts.length + 2 : 0; // hdr + shifts + total
    const quotaRowH = quotaRowCount > 0 ? Math.max(18, Math.min(23, Math.floor((availH * 0.27) / quotaRowCount))) : 0;
    const footerH = quotaRowCount * quotaRowH;
    const bodyAvailH = Math.max(availH - headerH - footerH, 120);
    const userCount = Math.max(displayUsers.length, 1);

    const autoRowH = Math.floor(bodyAvailH / userCount);
    const clampedAutoRowH = Math.max(19, Math.min(autoRowH, 40));
    const rowH = Math.round(clampedAutoRowH * scaleFactor);

    const showSecondaryMeta = rowH >= 31;
    const shiftFontSize = dayColW < 27 ? 8.5 : dayColW < 34 || rowH < 24 ? 9.5 : rowH < 30 ? 10.5 : 11;
    const nameFontSize = rowH < 23 ? 9.5 : rowH < 29 ? 10.5 : 11.5;
    const quotaFontSize = dayColW < 28 ? 8 : dayColW < 35 ? 9 : 10;
    const needsHorizontalScroll = scaleFactor > 1.02 && nameColW + dayColW * daysInMonth > availW + 2;

    return {
      nameColW,
      dayColW,
      rowH,
      quotaRowH,
      headerH,
      showSecondaryMeta,
      shiftFontSize,
      nameFontSize,
      quotaFontSize,
      needsHorizontalScroll,
      showQuotaFooter: scheduleCategory === 'PETUGAS' && showQuotaInFullscreen,
    };
  }, [viewportSize, densityScale, daysInMonth, displayUsers.length, scheduleCategory, showQuotaInFullscreen, coreShifts.length]);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;

  // Single-pass O(schedules) monthly actual counts by date & shiftCode
  const monthlyActualCountsByDate = useMemo(() => {
    const byDate = new Map<string, Map<string, number>>();
    for (let i = 0; i < schedules.length; i++) {
      const s = schedules[i];
      if (!s.date.startsWith(monthPrefix) && s.date !== selectedQuotaDate) continue;
      let dateCounts = byDate.get(s.date);
      if (!dateCounts) {
        dateCounts = new Map<string, number>();
        byDate.set(s.date, dateCounts);
      }
      dateCounts.set(s.shiftCode, (dateCounts.get(s.shiftCode) || 0) + 1);
    }
    return byDate;
  }, [schedules, monthPrefix, selectedQuotaDate]);

  const getActualForDateShift = (dateStr: string, code: string): number => {
    const dateCounts = monthlyActualCountsByDate.get(dateStr);
    if (!dateCounts) return 0;
    return (dateCounts.get(code) || 0) + (dateCounts.get(`${code}A`) || 0);
  };

  // Detailed stats for the currently selected date (used in the breakdown card below grid)
  const todayDateStr = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();

  const selectedDateShiftStats = useMemo(() => {
    return coreShifts.map(code => {
      const req = storageService.getRequiredCountForDate(
        selectedQuotaDate,
        code,
        dailyShiftReqs,
        shiftRequirements
      );
      const actual = getActualForDateShift(selectedQuotaDate, code);
      const diff = actual - req;
      let status: 'Terpenuhi' | 'Kurang' | 'Lebih' = 'Terpenuhi';
      if (diff < 0) status = 'Kurang';
      else if (diff > 0) status = 'Lebih';
      const hasOverride = typeof dailyShiftReqs[selectedQuotaDate]?.[code] === 'number';
      return { code, req, actual, diff, status, hasOverride };
    });
  }, [coreShifts, selectedQuotaDate, dailyShiftReqs, shiftRequirements, monthlyActualCountsByDate]);

  const openQuotaModal = (dateStr: string) => {
    if (!canEditReq) return;
    const initial: Record<string, number> = {};
    coreShifts.forEach(code => {
      initial[code] = storageService.getRequiredCountForDate(
        dateStr,
        code,
        dailyShiftReqs,
        shiftRequirements
      );
    });
    setQuotaModalCounts(initial);
    setQuotaModalDate(dateStr);
  };

  const handleShiftSelectedQuotaDate = (deltaDays: number) => {
    const [y, m, d] = selectedQuotaDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    const nextStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    setSelectedQuotaDate(nextStr);
    if (dt.getMonth() !== month || dt.getFullYear() !== year) {
      setCurrentDate(new Date(dt.getFullYear(), dt.getMonth(), 1));
    }
  };

  const handleSaveQuotaSingleDate = () => {
    if (!quotaModalDate || !canEditReq || !currentUser) return;
    storageService.setDailyShiftRequirementsForDate(quotaModalDate, quotaModalCounts);
    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'Atur Kuota Shift Harian',
      module: 'Sistem Jadwal',
      notes: `Kuota shift tanggal ${quotaModalDate} diperbarui: ${Object.entries(quotaModalCounts).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    });
    setSelectedQuotaDate(quotaModalDate);
    setQuotaModalDate(null);
    refreshData();
    addToast(`Kuota kebutuhan shift tanggal ${quotaModalDate} berhasil disimpan!`, 'success');
  };

  const handleApplyQuotaToMonth = () => {
    if (!quotaModalDate || !canEditReq || !currentUser) return;
    const allMonthDates = daysArray.map(day => getDateStr(day));
    storageService.applyDailyShiftRequirementsToDates(allMonthDates, quotaModalCounts);
    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'Terapkan Kuota Shift Sebulan',
      module: 'Sistem Jadwal',
      notes: `Kuota shift diterapkan ke seluruh ${allMonthDates.length} hari di ${MONTH_NAMES_ID[month]} ${year}: ${Object.entries(quotaModalCounts).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    });
    setQuotaModalDate(null);
    refreshData();
    addToast(`Kuota shift berhasil diterapkan untuk seluruh hari di ${MONTH_NAMES_ID[month]} ${year}!`, 'success');
  };

  const handleSaveQuotaAsGlobalDefault = () => {
    if (!canEditReq || !currentUser) return;
    const nextGlobal: ShiftRequirement[] = coreShifts.map(code => ({
      shiftCode: code as ShiftCode,
      requiredCount: quotaModalCounts[code] ?? 1,
    }));
    storageService.saveShiftRequirements(nextGlobal);
    setRequirementsState(nextGlobal);
    storageService.addAuditLog({
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'Atur Default Global Kuota Shift',
      module: 'Sistem Jadwal',
      notes: `Default global kuota shift diperbarui: ${nextGlobal.map(r => `${r.shiftCode}=${r.requiredCount}`).join(', ')}`,
    });
    setQuotaModalDate(null);
    refreshData();
    addToast('Kuota default global berhasil diperbarui!', 'success');
  };

  // Daily Shift Requirements Excel Import Handlers
  const handleQuotaFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQuotaImportFile(file);
    setQuotaImportPreview(null);
    setIsParsingQuotaExcel(true);

    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      const validShifts = new Set([
        ...coreShifts.map(c => c.toUpperCase()),
        ...Object.keys(shiftDefinitions).map(c => c.toUpperCase()),
      ]);
      const result = await parseShiftRequirementsExcel(file, validShifts, year, month);
      setQuotaImportPreview(result);
    } catch (err: any) {
      addToast(`Gagal membaca file Excel kebutuhan shift: ${err?.message || 'Format berkas tidak valid'}`, 'error');
      setQuotaImportFile(null);
    } finally {
      setIsParsingQuotaExcel(false);
    }
  };

  const handleConfirmQuotaImport = async () => {
    if (!quotaImportPreview || !canEditReq || !currentUser || isImportingQuota) return;
    if (quotaImportPreview.validDaysCount === 0) return;

    setIsImportingQuota(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      const currentMap = storageService.getDailyShiftRequirements();
      const mergedMap = { ...currentMap };
      Object.entries(quotaImportPreview.dailyOverrides).forEach(([dateStr, counts]) => {
        mergedMap[dateStr] = { ...(mergedMap[dateStr] || {}), ...counts };
      });
      storageService.saveDailyShiftRequirements(mergedMap);

      storageService.addAuditLog({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Import Excel Kebutuhan Shift Harian',
        module: 'Sistem Jadwal',
        notes: `Import kebutuhan shift dari ${quotaImportFile?.name || 'Excel'}: ${quotaImportPreview.validDaysCount} tanggal, ${quotaImportPreview.totalCells} nilai diperbarui.`,
      });

      const daysUpdated = quotaImportPreview.validDaysCount;
      const cellsUpdated = quotaImportPreview.totalCells;
      setIsQuotaImportModalOpen(false);
      setQuotaImportFile(null);
      setQuotaImportPreview(null);
      refreshData();
      addToast(`Berhasil mengimpor kebutuhan shift harian (${daysUpdated} tanggal, ${cellsUpdated} nilai)!`, 'success');
    } finally {
      setIsImportingQuota(false);
    }
  };

  // Excel Export Handler
  const handleExportExcel = () => {
    exportSchedulesToExcel(
      schedules,
      categoryUsers,
      year,
      month,
      `Jadwal_${scheduleCategory}_${year}_${month + 1}.xlsx`
    );
    addToast('File Excel jadwal berhasil diunduh.', 'success');
  };

  // Excel Import Handler (with parsing spinner and O(N) batched save)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFile(file);
    setImportPreview(null);
    setIsParsingExcel(true);

    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      const validNpps = new Set(allUsers.filter(u => u.status === 'Aktif').map(u => u.npp.toLowerCase()));
      const validShifts = new Set(Object.keys(shiftDefinitions));

      const result = await parseScheduleExcel(file, validNpps, validShifts, year, month);
      setImportPreview(result);
    } catch (err: any) {
      addToast(`Gagal membaca file Excel: ${err?.message || 'Format berkas tidak valid'}`, 'error');
      setImportFile(null);
    } finally {
      setIsParsingExcel(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || !currentUser || isImporting) return;
    setIsImporting(true);

    try {
      await new Promise(resolve => setTimeout(resolve, 0));

      const validEntries = importPreview.importedEntries as Array<{ npp: string; date: string; shiftCode: string }>;
      const updates: Array<{ userId: string; date: string; shiftCode: string; scheduleType: ScheduleCategory }> = [];

      for (let i = 0; i < validEntries.length; i++) {
        const entry = validEntries[i];
        const targetUser = userByNppMap.get(entry.npp.toLowerCase());
        if (targetUser) {
          updates.push({
            userId: targetUser.id,
            date: entry.date,
            shiftCode: entry.shiftCode,
            scheduleType: scheduleCategory,
          });
        }
      }

      const { changedCount } = storageService.batchUpdateSchedules(updates, currentUser.id, {
        type: 'BULK_ADMIN',
        title: 'Import Jadwal dari Excel',
        message: `Import jadwal ${scheduleCategory} bulan ${MONTH_NAMES_ID[month]} ${year} selesai ({count} sel diperbarui dari ${updates.length} entri).`,
        notes: `Import Excel ${importFile?.name || ''}: {count} sel berubah dari ${updates.length} entri valid.`,
        syncSenada: scheduleCategory === 'PETUGAS',
      });

      storageService.addAuditLog({
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        action: 'Import Excel Jadwal',
        module: 'Sistem Jadwal',
        notes: `Import berhasil: ${updates.length} entri valid (${changedCount} sel diperbarui).`,
      });

      const totalCount = updates.length;
      setIsImportModalOpen(false);
      setImportFile(null);
      setImportPreview(null);
      refreshData();
      addToast(`Berhasil mengimpor ${totalCount} entri jadwal (${changedCount} sel diperbarui)!`, 'success');
    } finally {
      setIsImporting(false);
    }
  };

  // Print Handler
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Print-only Header (Visible only when printed in Landscape) */}
      <div className="hidden print:block mb-4 text-center">
        <h1 className="text-xl font-bold uppercase">Sistem Operasional &amp; Jadwal Petugas</h1>
        <h2 className="text-base font-semibold">
          Jadwal Dinas {scheduleCategory} &bull; Periode: {MONTH_NAMES_ID[month]} {year}
        </h2>
        <p className="text-xs text-slate-500">Dicetak pada: {new Date().toLocaleString('id-ID')}</p>
      </div>

      {/* Screen Controls Header */}
      <div className="print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-semibold mb-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Sistem Kalender &amp; Penjadwalan Kerja</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
            Manajemen Jadwal Operasional
          </h2>
          <p className="text-xs text-slate-500">
            Plotting shift dinas aktif untuk Petugas, Team Leader (TL), dan Quality Assurance (QA).
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Riwayat Perubahan Jadwal (Visible to all users) */}
          <button
            type="button"
            onClick={() => setIsHistoryModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold transition shadow-2xs"
            title="Lihat catatan kronologis semua perubahan dan pertukaran jadwal"
          >
            <History className="w-3.5 h-3.5 text-amber-600" />
            <span>Riwayat Perubahan Jadwal</span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-bold transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Bulk Input</span>
              </button>

              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
              >
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>Import Excel</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
          >
            <Printer className="w-3.5 h-3.5 text-purple-600" />
            <span>Cetak (Landscape)</span>
          </button>
        </div>
      </div>

      {/* Category Tabs (Petugas 6 Tim / TL / QA) & Mode Toggle (Jadwal Aktif vs Jadwal Awal) */}
      <div className="print:hidden bg-white p-4 rounded-2xl border border-slate-100 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* 3 Categories: Petugas, TL, QA */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl max-w-md">
            <button
              type="button"
              onClick={() => setScheduleCategory('PETUGAS')}
              className={`flex-1 py-1.5 px-4 text-xs font-bold rounded-lg transition ${
                scheduleCategory === 'PETUGAS'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Jadwal Petugas (6 Tim)
            </button>
            <button
              type="button"
              onClick={() => setScheduleCategory('TL')}
              className={`flex-1 py-1.5 px-4 text-xs font-bold rounded-lg transition ${
                scheduleCategory === 'TL'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Jadwal Team Leader (TL)
            </button>
            <button
              type="button"
              onClick={() => setScheduleCategory('QA')}
              className={`flex-1 py-1.5 px-4 text-xs font-bold rounded-lg transition ${
                scheduleCategory === 'QA'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Jadwal QA
            </button>
          </div>

          {/* Mode Tampilan: Hanya Jadwal Aktif */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">Mode Tampilan:</span>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Jadwal Aktif</span>
            </div>
          </div>
        </div>

        {/* Date Navigator & Filters Bar */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
          {/* Month Navigator */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevMonth}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
              title="Bulan Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 text-center font-bold text-slate-800 text-sm py-1.5 px-3 bg-slate-50 rounded-xl border border-slate-100">
              {MONTH_NAMES_ID[month]} {year}
            </div>
            <button
              onClick={handleNextMonth}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
              title="Bulan Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={handleToday}
              className="px-2.5 py-2 text-xs font-bold bg-indigo-50 text-indigo-700 rounded-xl border border-indigo-100 hover:bg-indigo-100 transition"
            >
              Hari Ini
            </button>
          </div>

          {/* Team Filter (Specifically for Petugas Team 1-6) */}
          {scheduleCategory === 'PETUGAS' && (
            <div>
              <select
                value={selectedTeamFilter}
                onChange={e => setSelectedTeamFilter(e.target.value)}
                className="w-full py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="ALL">Semua Team Petugas (Team 1-6)</option>
                {allTeams.filter(t => t.type === 'PETUGAS').map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Employee Search */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              value={searchEmployee}
              onChange={e => setSearchEmployee(e.target.value)}
              placeholder="Cari personil atau NPP..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* Clear & Reset Shortcut for Admin */}
          {isAdmin && viewMode === 'ACTIVE' && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleRestoreFromBaseline}
                className="px-3 py-2 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition"
              >
                Kembalikan Baseline
              </button>
              <button
                type="button"
                onClick={handleClearSchedules}
                className="px-3 py-2 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition"
              >
                Reset Bulan Ini
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Legend Badges */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs">
        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span>Keterangan Kode Sift &amp; Status (Legend):</span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-normal text-slate-500 normal-case">
              {isAdmin && viewMode === 'ACTIVE'
                ? 'Klik badge untuk ubah warna/jam shift, klik sel jadwal untuk mengganti kode.'
                : ''}
            </span>
            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  setShiftModalState({ isOpen: true, mode: 'add', shift: null, applyToActiveCell: false })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[10px] font-bold normal-case transition"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah Kode Shift</span>
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(shiftDefinitions).map(([code, meta]) =>
            isAdmin ? (
              <button
                key={code}
                type="button"
                onClick={() =>
                  setShiftModalState({ isOpen: true, mode: 'edit', shift: meta, applyToActiveCell: false })
                }
                title={`Klik untuk mengedit nama, jam kerja, atau warna shift ${code}`}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium shadow-2xs transition hover:scale-[1.03] hover:ring-2 hover:ring-indigo-400/50 cursor-pointer"
                style={{
                  backgroundColor: meta.hexBg || undefined,
                  color: meta.hexText || undefined,
                  borderColor: meta.hexBg ? `${meta.hexBg}99` : '#cbd5e1',
                }}
              >
                <span className="font-extrabold">{code}</span>
                <span className="text-[11px] opacity-90">= {meta.name}</span>
                {meta.startTime && meta.endTime && (
                  <span className="text-[10px] opacity-75 font-mono">
                    ({meta.startTime}-{meta.endTime})
                  </span>
                )}
                <Edit2 className="w-3 h-3 opacity-0 group-hover:opacity-80 transition-opacity ml-0.5" />
              </button>
            ) : (
              <div
                key={code}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium shadow-2xs"
                style={{
                  backgroundColor: meta.hexBg || undefined,
                  color: meta.hexText || undefined,
                  borderColor: meta.hexBg ? `${meta.hexBg}99` : '#cbd5e1',
                }}
              >
                <span className="font-extrabold">{code}</span>
                <span className="text-[11px] opacity-90">= {meta.name}</span>
                {meta.startTime && meta.endTime && (
                  <span className="text-[10px] opacity-75 font-mono">
                    ({meta.startTime}-{meta.endTime})
                  </span>
                )}
              </div>
            )
          )}
        </div>
      </div>

      {/* Schedule Grid Table — Normal scrollable view & Native crisp edge-to-edge Fullscreen */}
      <div
        className={
          isGridFullscreen
            ? 'fixed inset-0 z-[45] bg-white flex flex-col animate-in fade-in duration-150'
            : 'bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden'
        }
      >
        {/* Top bar of the schedule box: title + Fullscreen / Smooth Density controls */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-200 print:hidden ${
            isGridFullscreen ? 'bg-white shrink-0' : 'bg-slate-50/70'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
            {isGridFullscreen ? (
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-1 py-0.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1 rounded hover:bg-white text-slate-600 transition"
                  title="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-bold text-slate-800 px-1.5 whitespace-nowrap">
                  {MONTH_NAMES_ID[month]} {year}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1 rounded hover:bg-white text-slate-600 transition"
                  title="Bulan berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-xs font-bold text-slate-800 truncate">
                Jadwal {scheduleCategory} &bull; {MONTH_NAMES_ID[month]} {year}
              </span>
            )}
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
              {displayUsers.length} personil &bull; {daysInMonth} hari
            </span>
            {isGridFullscreen && scheduleCategory === 'PETUGAS' && (
              <>
                <select
                  value={selectedTeamFilter}
                  onChange={e => setSelectedTeamFilter(e.target.value)}
                  className="py-1 px-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="ALL">Semua Team (1-6)</option>
                  {allTeams.filter(t => t.type === 'PETUGAS').map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowQuotaInFullscreen(prev => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                    showQuotaInFullscreen
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="Tampilkan atau sembunyikan baris Aktual/Kebutuhan agar baris personil lebih lega"
                >
                  <Layers className="w-3 h-3" />
                  <span>Kuota</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isGridFullscreen && (
              <>
                <div
                  className="hidden sm:flex items-center gap-1.5 bg-slate-100 rounded-xl px-2 py-1 border border-slate-200"
                  title="Geser untuk memperbesar/memperkecil ukuran baris & teks secara halus (atau gunakan Ctrl + Scroll)"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setDensityScale(prev => Math.max(0.75, Number(((prev ?? 1) - 0.1).toFixed(2))))
                    }
                    className="p-0.5 rounded hover:bg-white text-slate-700 transition"
                    title="Lebih padat"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={75}
                    max={150}
                    step={5}
                    value={activeZoomPct}
                    onChange={e => setDensityScale(Number(e.target.value) / 100)}
                    className="w-20 accent-indigo-600 cursor-pointer"
                    aria-label="Kepadatan tampilan jadwal"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDensityScale(prev => Math.min(1.5, Number(((prev ?? 1) + 0.1).toFixed(2))))
                    }
                    className="p-0.5 rounded hover:bg-white text-slate-700 transition"
                    title="Lebih lega"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[10px] font-mono font-bold text-slate-700 w-9 text-right">
                    {activeZoomPct}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setDensityScale(null)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    densityScale === null
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="Pas otomatis memenuhi layar secara tajam"
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Pas Layar</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                if (isGridFullscreen) {
                  setIsGridFullscreen(false);
                  setDensityScale(null);
                  setHoveredRowId(null);
                  setHoveredDay(null);
                } else {
                  setDensityScale(null);
                  setIsGridFullscreen(true);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition shadow-2xs ${
                isGridFullscreen
                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700'
              }`}
              title={
                isGridFullscreen
                  ? 'Keluar dari tampilan fullscreen (Esc)'
                  : 'Perluas jadwal memenuhi layar secara tajam'
              }
            >
              {isGridFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Fullscreen</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div
          ref={fullscreenViewportRef}
          onWheel={handleFullscreenWheel}
          className={
            isGridFullscreen
              ? `flex-1 min-h-0 px-2 py-1.5 overflow-y-auto ${
                  fullscreenLayout.needsHorizontalScroll ? 'overflow-x-auto' : 'overflow-x-hidden'
                } bg-white`
              : 'overflow-x-auto max-h-[600px] relative'
          }
        >
          <table
            ref={scheduleTableRef}
            className={`${
              isGridFullscreen ? 'table-fixed w-full' : 'w-full'
            } text-xs border-collapse`}
            style={
              isGridFullscreen && fullscreenLayout.needsHorizontalScroll
                ? {
                    width: `${Math.ceil(
                      fullscreenLayout.nameColW + fullscreenLayout.dayColW * daysInMonth
                    )}px`,
                  }
                : undefined
            }
          >
            {isGridFullscreen && (
              <colgroup>
                <col style={{ width: `${fullscreenLayout.nameColW}px` }} />
                {daysArray.map(day => (
                  <col
                    key={`col-${day}`}
                    style={
                      fullscreenLayout.needsHorizontalScroll
                        ? { width: `${fullscreenLayout.dayColW}px` }
                        : undefined
                    }
                  />
                ))}
              </colgroup>
            )}

            {/* Sticky Header */}
            <thead className="sticky top-0 z-20 bg-slate-100 border-b border-slate-200 shadow-2xs">
              <tr>
                <th
                  className={`sticky left-0 z-30 bg-slate-100 text-left font-bold text-slate-800 border-r border-slate-200 ${
                    isGridFullscreen ? 'px-2 py-1' : 'p-3 min-w-[200px]'
                  }`}
                  style={isGridFullscreen ? { height: `${fullscreenLayout.headerH}px` } : undefined}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={isGridFullscreen ? 'text-[11px] truncate' : ''}>
                      Personil / Team
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (isGridFullscreen) {
                          setIsGridFullscreen(false);
                          setDensityScale(null);
                          setHoveredRowId(null);
                          setHoveredDay(null);
                        } else {
                          setDensityScale(null);
                          setIsGridFullscreen(true);
                        }
                      }}
                      title={
                        isGridFullscreen
                          ? 'Keluar dari mode fullscreen (Esc)'
                          : 'Perluas jadwal memenuhi layar secara tajam'
                      }
                      className="print:hidden p-1 rounded-lg bg-white hover:bg-indigo-50 text-indigo-600 border border-slate-200 hover:border-indigo-300 shadow-2xs transition shrink-0"
                    >
                      {isGridFullscreen ? (
                        <Minimize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </th>
                {daysArray.map(day => {
                  const dateStr = getDateStr(day);
                  const dayDate = new Date(year, month, day);
                  const dayOfWeek = dayDate.getDay(); // 0 = Sun
                  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                  const isCurrentDay =
                    day === new Date().getDate() &&
                    month === new Date().getMonth() &&
                    year === new Date().getFullYear();
                  const isSelectedDay = dateStr === selectedQuotaDate;
                  const isColHovered = isGridFullscreen && hoveredDay === day;

                  return (
                    <th
                      key={day}
                      onMouseEnter={isGridFullscreen ? () => setHoveredDay(day) : undefined}
                      onMouseLeave={isGridFullscreen ? () => setHoveredDay(null) : undefined}
                      onClick={() => {
                        if (scheduleCategory === 'PETUGAS') {
                          setSelectedQuotaDate(dateStr);
                        }
                      }}
                      title={
                        scheduleCategory === 'PETUGAS'
                          ? canEditReq
                            ? `Pilih tanggal ${dateStr} untuk lihat detail kuota (klik sel di bawah tabel untuk ubah kuota)`
                            : `Lihat detail Kebutuhan vs Aktual tanggal ${dateStr}`
                          : undefined
                      }
                      className={`text-center border-r border-slate-200/60 font-semibold transition-colors ${
                        isGridFullscreen ? 'py-0.5 px-0' : 'py-2 px-1 min-w-[44px]'
                      } ${
                        scheduleCategory === 'PETUGAS' ? 'cursor-pointer hover:bg-indigo-50' : ''
                      } ${
                        isSelectedDay && scheduleCategory === 'PETUGAS'
                          ? 'bg-indigo-600 text-white font-black'
                          : isColHovered
                          ? 'bg-indigo-100 text-indigo-900 font-bold'
                          : isCurrentDay
                          ? 'bg-indigo-100/90 text-indigo-900 font-black'
                          : isWeekend
                          ? 'bg-slate-200/75 text-slate-700'
                          : 'text-slate-600'
                      }`}
                    >
                      <div
                        className={`opacity-85 leading-none ${
                          isGridFullscreen ? 'text-[8px]' : 'text-[10px]'
                        }`}
                      >
                        {isGridFullscreen
                          ? DAY_NAMES_ID[dayOfWeek].slice(0, 2)
                          : DAY_NAMES_ID[dayOfWeek]}
                      </div>
                      <div className={`leading-tight ${isGridFullscreen ? 'text-[10px] font-bold' : 'text-xs'}`}>
                        {day}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200/70 text-slate-700">
              {displayUsers.length === 0 ? (
                <tr>
                  <td colSpan={daysInMonth + 1} className="py-12 text-center text-slate-400">
                    Tidak ada personil yang sesuai pada kategori jadwal ini.
                  </td>
                </tr>
              ) : (
                displayUsers.map(user => {
                  const isRowHovered = isGridFullscreen && hoveredRowId === user.id;
                  return (
                    <tr
                      key={user.id}
                      onMouseEnter={isGridFullscreen ? () => setHoveredRowId(user.id) : undefined}
                      onMouseLeave={isGridFullscreen ? () => setHoveredRowId(null) : undefined}
                      className={`transition-colors ${
                        isRowHovered ? 'bg-indigo-50/70' : 'hover:bg-slate-50/70'
                      }`}
                      style={isGridFullscreen ? { height: `${fullscreenLayout.rowH}px` } : undefined}
                    >
                      {/* Sticky Employee Name & Team column */}
                      <td
                        title={`${user.name} (${user.npp} • ${user.teamId} • ${user.jabatan})`}
                        className={`sticky left-0 z-10 border-r border-slate-200 transition-colors ${
                          isRowHovered ? 'bg-indigo-50' : 'bg-white'
                        } ${isGridFullscreen ? 'px-2 py-0' : 'p-2.5 shadow-xs'}`}
                      >
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <div className="truncate min-w-0">
                            <div
                              className="font-bold text-slate-800 truncate leading-tight"
                              style={
                                isGridFullscreen
                                  ? { fontSize: `${fullscreenLayout.nameFontSize}px` }
                                  : undefined
                              }
                            >
                              {user.name}
                            </div>
                            {(!isGridFullscreen || fullscreenLayout.showSecondaryMeta) && (
                              <div className="text-[10px] text-slate-400 font-mono truncate leading-tight">
                                {user.npp} &bull; {user.teamId}
                              </div>
                            )}
                          </div>
                          {!isGridFullscreen && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium shrink-0">
                              {user.jabatan.split(' ')[0]}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Day Cells */}
                      {daysArray.map(day => {
                        const shiftCode = getCellShift(user.id, day);
                        const shiftMeta = shiftDefinitions[shiftCode] || storageService.getShiftMeta(shiftCode);

                        const isModified = isCellModified(user.id, day);
                        const isCellActive =
                          activeCell?.userId === user.id &&
                          activeCell?.date === getDateStr(day);
                        const isColHovered = isGridFullscreen && hoveredDay === day;

                        return (
                          <td
                            key={day}
                            onMouseEnter={isGridFullscreen ? () => setHoveredDay(day) : undefined}
                            onClick={() => handleCellClick(user.id, day)}
                            title={`${user.name} • ${getDateStr(day)}: ${shiftCode}${shiftMeta?.name ? ` (${shiftMeta.name})` : ''}`}
                            className={`text-center border-r border-slate-100 relative select-none transition-colors ${
                              isGridFullscreen ? 'p-[1.5px]' : 'p-1'
                            } ${isColHovered ? 'bg-indigo-50/60' : ''} ${
                              isAdmin && viewMode === 'ACTIVE'
                                ? 'cursor-pointer hover:brightness-95'
                                : ''
                            }`}
                          >
                            <div
                              className={`w-full flex items-center justify-center rounded text-center font-bold border transition-all ${
                                isGridFullscreen ? 'h-full leading-none px-0.5' : 'py-1 text-[11px]'
                              } ${isCellActive ? 'ring-2 ring-indigo-600 scale-105 z-10' : ''}`}
                              style={{
                                backgroundColor: shiftMeta.hexBg || undefined,
                                color: shiftMeta.hexText || undefined,
                                borderColor: shiftMeta.hexBg ? `${shiftMeta.hexBg}99` : undefined,
                                fontSize: isGridFullscreen
                                  ? `${fullscreenLayout.shiftFontSize}px`
                                  : undefined,
                                minHeight: isGridFullscreen
                                  ? `${Math.max(15, fullscreenLayout.rowH - 4)}px`
                                  : undefined,
                              }}
                            >
                              <span className="truncate">{shiftCode}</span>
                              {/* Marker dot if modified from baseline */}
                              {isModified && viewMode === 'ACTIVE' && (
                                <span
                                  title="Jadwal telah berubah dari jadwal awal (misal akibat approval cuti/tukar)"
                                  className={`absolute rounded-full bg-amber-500 ${
                                    isGridFullscreen
                                      ? 'top-[2px] right-[2px] w-1 h-1'
                                      : 'top-1 right-1 w-1.5 h-1.5'
                                  }`}
                                />
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Unified Kebutuhan Per Shift vs Aktual inside the daily schedule grid (Visible to ALL users) */}
            {scheduleCategory === 'PETUGAS' && (!isGridFullscreen || fullscreenLayout.showQuotaFooter) && (
              <tfoot
                className={`${
                  isGridFullscreen ? 'sticky bottom-0 z-20' : ''
                } bg-slate-50 border-t-2 border-indigo-200 text-[10px] shadow-[0_-1px_4px_rgba(15,23,42,0.06)]`}
              >
                <tr
                  className="bg-indigo-50 border-b border-indigo-200"
                  style={isGridFullscreen ? { height: `${fullscreenLayout.quotaRowH}px` } : undefined}
                >
                  <td
                    className={`sticky left-0 z-10 bg-indigo-50 border-r border-indigo-200 font-bold text-indigo-900 ${
                      isGridFullscreen ? 'px-2 py-0' : 'px-2.5 py-1.5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <span className="flex items-center gap-1 truncate">
                        <Layers className="w-3 h-3 text-indigo-600 shrink-0" />
                        <span className={isGridFullscreen ? 'text-[9.5px]' : ''}>
                          Aktual / Butuh
                        </span>
                      </span>
                      {!isGridFullscreen && (canEditReq ? (
                        <span className="text-[9px] font-semibold text-indigo-700 bg-white px-1.5 py-0.5 rounded border border-indigo-200">
                          Klik utk Edit
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-slate-500 bg-white/80 px-1.5 py-0.5 rounded border border-slate-200">
                          <Lock className="w-2.5 h-2.5" />
                          <span>Lihat</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  {daysArray.map(day => {
                    const dateStr = getDateStr(day);
                    const hasCustom = !!dailyShiftReqs[dateStr];
                    return (
                      <td
                        key={`hdr-${day}`}
                        onClick={() => {
                          setSelectedQuotaDate(dateStr);
                          if (canEditReq) openQuotaModal(dateStr);
                        }}
                        title={
                          canEditReq
                            ? `Klik untuk mengatur kuota shift tanggal ${dateStr}`
                            : `Kuota shift tanggal ${dateStr}`
                        }
                        className={`text-center border-r border-indigo-100 font-bold text-indigo-700 leading-none ${
                          isGridFullscreen ? 'p-0 text-[8.5px]' : 'px-0.5 py-1 text-[9px]'
                        } ${canEditReq ? 'cursor-pointer hover:bg-indigo-100' : ''} ${
                          dateStr === selectedQuotaDate ? 'bg-indigo-200/70' : ''
                        }`}
                      >
                        {hasCustom ? '★' : `${day}`}
                      </td>
                    );
                  })}
                </tr>

                {coreShifts.map(code => {
                  const meta = shiftDefinitions[code];
                  return (
                    <tr
                      key={`quota-${code}`}
                      className="border-b border-slate-200/70 bg-slate-50"
                      style={isGridFullscreen ? { height: `${fullscreenLayout.quotaRowH}px` } : undefined}
                    >
                      <td
                        className={`sticky left-0 z-10 bg-slate-50 border-r border-slate-200 font-bold text-slate-700 ${
                          isGridFullscreen ? 'px-2 py-0' : 'px-2.5 py-1'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span
                            className={`inline-flex items-center justify-center rounded font-extrabold border shrink-0 leading-none ${
                              isGridFullscreen ? 'px-1 py-0.5 text-[8.5px]' : 'px-1.5 py-0.5 text-[10px]'
                            }`}
                            style={{
                              backgroundColor: meta?.hexBg || '#f1f5f9',
                              color: meta?.hexText || '#334155',
                              borderColor: meta?.hexBg ? `${meta.hexBg}99` : '#cbd5e1',
                            }}
                          >
                            {code}
                          </span>
                          <span
                            className={`text-slate-500 font-medium truncate ${
                              isGridFullscreen ? 'text-[9px]' : 'text-[10px]'
                            }`}
                          >
                            {meta?.name || code}
                          </span>
                        </div>
                      </td>
                      {daysArray.map(day => {
                        const dateStr = getDateStr(day);
                        const req = storageService.getRequiredCountForDate(
                          dateStr,
                          code,
                          dailyShiftReqs,
                          shiftRequirements
                        );
                        const actual = getActualForDateShift(dateStr, code);
                        const diff = actual - req;
                        const cellTone =
                          diff < 0
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : diff > 0
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                        const isSelected = dateStr === selectedQuotaDate;

                        return (
                          <td
                            key={`q-${code}-${day}`}
                            onClick={() => {
                              setSelectedQuotaDate(dateStr);
                              if (canEditReq) openQuotaModal(dateStr);
                            }}
                            title={
                              canEditReq
                                ? `${code} (${dateStr}): Aktual ${actual} / Butuh ${req}. Klik untuk ubah kuota.`
                                : `${code} (${dateStr}): Aktual ${actual} / Butuh ${req}`
                            }
                            className={`text-center border-r border-slate-100 select-none ${
                              isGridFullscreen ? 'p-[1px]' : 'p-0.5'
                            } ${canEditReq ? 'cursor-pointer hover:opacity-80' : 'cursor-default'} ${
                              isSelected ? 'ring-1 ring-inset ring-indigo-500' : ''
                            }`}
                          >
                            <div
                              className={`flex items-center justify-center rounded border font-bold leading-none ${
                                isGridFullscreen ? 'h-full py-[1px]' : 'py-0.5 px-0.5 text-[10px]'
                              } ${cellTone}`}
                              style={
                                isGridFullscreen
                                  ? { fontSize: `${fullscreenLayout.quotaFontSize}px` }
                                  : undefined
                              }
                            >
                              {actual}/{req}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {/* Total Aktual / Total Kebutuhan Row */}
                <tr
                  className="bg-slate-100 font-extrabold text-slate-800"
                  style={isGridFullscreen ? { height: `${fullscreenLayout.quotaRowH}px` } : undefined}
                >
                  <td
                    className={`sticky left-0 z-10 bg-slate-100 border-r border-slate-200 truncate ${
                      isGridFullscreen ? 'px-2 py-0 text-[9.5px]' : 'px-2.5 py-1.5'
                    }`}
                  >
                    {isGridFullscreen ? 'Total Aktual/Butuh' : 'Total Harian (Aktual / Butuh)'}
                  </td>
                  {daysArray.map(day => {
                    const dateStr = getDateStr(day);
                    let totReq = 0;
                    let totAct = 0;
                    coreShifts.forEach(code => {
                      totReq += storageService.getRequiredCountForDate(
                        dateStr,
                        code,
                        dailyShiftReqs,
                        shiftRequirements
                      );
                      totAct += getActualForDateShift(dateStr, code);
                    });
                    const tone =
                      totAct < totReq
                        ? 'text-rose-700'
                        : totAct > totReq
                        ? 'text-blue-700'
                        : 'text-emerald-700';

                    return (
                      <td
                        key={`tot-${day}`}
                        onClick={() => {
                          setSelectedQuotaDate(dateStr);
                          if (canEditReq) openQuotaModal(dateStr);
                        }}
                        className={`text-center border-r border-slate-200 leading-none ${tone} ${
                          isGridFullscreen ? 'p-0' : 'px-0.5 py-1.5 text-[10px]'
                        } ${canEditReq ? 'cursor-pointer hover:bg-indigo-50' : ''} ${
                          dateStr === selectedQuotaDate ? 'bg-indigo-100/70' : ''
                        }`}
                        style={
                          isGridFullscreen
                            ? { fontSize: `${fullscreenLayout.quotaFontSize}px` }
                            : undefined
                        }
                      >
                        {totAct}/{totReq}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Cell Quick Dropdown Picker Popover */}
      {activeCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-800">Ubah Sift Jadwal</h4>
                <p className="text-xs text-slate-500">
                  Tanggal: {activeCell.date} &bull; Personil:{' '}
                  {allUsers.find(u => u.id === activeCell.userId)?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveCell(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 text-xs"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {Object.values(shiftDefinitions).filter(s => s.category === 'Shift').length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Shift Kantor (WFO):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.values(shiftDefinitions).filter(s => s.category === 'Shift').map(s => (
                      <button
                        key={s.code}
                        onClick={() => handleSetShift(s.code)}
                        style={{ backgroundColor: s.hexBg, color: s.hexText }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition hover:scale-105 shadow-2xs"
                        title={s.name}
                      >
                        {s.code}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {Object.values(shiftDefinitions).filter(s => s.category === 'WFA').length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    WFA (Work From Anywhere):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.values(shiftDefinitions).filter(s => s.category === 'WFA').map(s => (
                      <button
                        key={s.code}
                        onClick={() => handleSetShift(s.code)}
                        style={{ backgroundColor: s.hexBg, color: s.hexText }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition hover:scale-105 shadow-2xs"
                        title={s.name}
                      >
                        {s.code}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {Object.values(shiftDefinitions).filter(s => s.category === 'Status').length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Status &amp; Izin:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.values(shiftDefinitions).filter(s => s.category === 'Status').map(s => (
                      <button
                        key={s.code}
                        onClick={() => handleSetShift(s.code)}
                        style={{ backgroundColor: s.hexBg, color: s.hexText }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition hover:scale-105 shadow-2xs"
                        title={s.name}
                      >
                        {s.code}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {Object.values(shiftDefinitions).filter(s => s.category === 'Custom').length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Shift Khusus / Kustom:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.values(shiftDefinitions).filter(s => s.category === 'Custom').map(s => (
                      <button
                        key={s.code}
                        onClick={() => handleSetShift(s.code)}
                        style={{ backgroundColor: s.hexBg, color: s.hexText }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition hover:scale-105 shadow-2xs"
                        title={s.name}
                      >
                        {s.code}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() =>
                    setShiftModalState({ isOpen: true, mode: 'add', shift: null, applyToActiveCell: true })
                  }
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
                >
                  + Kode Custom...
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCell(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 8: Detail Kebutuhan Per Sift vs Aktual (Visible to ALL users; Editable ONLY by Master, Koordinator, TL) */}
      {scheduleCategory === 'PETUGAS' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600" />
                <span>Kebutuhan Per Sift vs Aktual ({selectedQuotaDate})</span>
              </h3>
              <p className="text-xs text-slate-500">
                Terintegrasi dengan tabel jadwal harian di atas &bull; Klik tanggal di header jadwal untuk mengganti hari.
                {canEditReq ? ' Klik sel Aktual/Kebutuhan di tabel untuk mengubah kuota per hari.' : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => handleShiftSelectedQuotaDate(-1)}
                  className="p-1 rounded-lg hover:bg-white text-slate-600 transition"
                  title="Hari sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <input
                  type="date"
                  value={selectedQuotaDate}
                  onChange={e => {
                    if (!e.target.value) return;
                    setSelectedQuotaDate(e.target.value);
                    const [yy, mm] = e.target.value.split('-').map(Number);
                    if (yy && mm && (yy !== year || mm - 1 !== month)) {
                      setCurrentDate(new Date(yy, mm - 1, 1));
                    }
                  }}
                  className="bg-transparent text-xs font-bold text-slate-700 px-1 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleShiftSelectedQuotaDate(1)}
                  className="p-1 rounded-lg hover:bg-white text-slate-600 transition"
                  title="Hari berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedQuotaDate(todayDateStr);
                  const now = new Date();
                  if (now.getMonth() !== month || now.getFullYear() !== year) {
                    setCurrentDate(now);
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-100 text-xs font-bold transition"
              >
                Hari Ini
              </button>

              {canEditReq ? (
                <>
                  <button
                    type="button"
                    onClick={() => openQuotaModal(selectedQuotaDate)}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Atur Kuota Tanggal Ini</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuotaImportFile(null);
                      setQuotaImportPreview(null);
                      setIsQuotaImportModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5 transition"
                    title="Upload Excel kebutuhan shift harian"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Upload Excel Kuota</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRequirementModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Default Global</span>
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" />
                  <span>Hanya Lihat</span>
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider">
                  <th className="py-2.5 px-3">Sift</th>
                  <th className="py-2.5 px-3 text-center">Kebutuhan</th>
                  <th className="py-2.5 px-3 text-center">Aktual</th>
                  <th className="py-2.5 px-3 text-center">Selisih</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3">Grafik Pemenuhan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedDateShiftStats.map(item => {
                  let badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
                  if (item.status === 'Kurang') badgeClass = 'bg-rose-100 text-rose-800 border-rose-300';
                  if (item.status === 'Lebih') badgeClass = 'bg-blue-100 text-blue-800 border-blue-300';

                  const pct = item.req > 0 ? Math.min(Math.round((item.actual / item.req) * 100), 150) : 100;

                  return (
                    <tr key={item.code} className="hover:bg-slate-50/70 transition">
                      <td className="py-2.5 px-3 font-bold text-slate-800">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-6 h-6 rounded flex items-center justify-center font-bold text-xs border"
                            style={{
                              backgroundColor: shiftDefinitions[item.code]?.hexBg || '#f1f5f9',
                              color: shiftDefinitions[item.code]?.hexText || '#334155',
                              borderColor: shiftDefinitions[item.code]?.hexBg ? `${shiftDefinitions[item.code].hexBg}99` : '#e2e8f0',
                            }}
                          >
                            {item.code}
                          </span>
                          <span>{shiftDefinitions[item.code]?.name || item.code}</span>
                          {item.hasOverride && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-bold">
                              Khusus Tgl Ini
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-700">
                        {item.req} orang
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                        {item.actual} orang
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold">
                        <span
                          className={
                            item.diff < 0
                              ? 'text-rose-600'
                              : item.diff > 0
                              ? 'text-blue-600'
                              : 'text-emerald-600'
                          }
                        >
                          {item.diff > 0 ? `+${item.diff}` : item.diff}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 min-w-[160px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                item.status === 'Kurang'
                                  ? 'bg-rose-500'
                                  : item.status === 'Lebih'
                                  ? 'bg-blue-500'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(pct, 100)}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-semibold text-slate-500 w-8 text-right">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Bulk Input */}
      <Modal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        title="Input Jadwal Masal (Bulk Input)"
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Pilih Personil *</label>
            <select
              value={bulkUserId}
              onChange={e => setBulkUserId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="">-- Pilih Personil --</option>
              {categoryUsers.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.npp} - {u.teamId})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mulai Tanggal</label>
              <input
                type="number"
                min={1}
                max={daysInMonth}
                value={bulkStartDay}
                onChange={e => setBulkStartDay(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sampai Tanggal</label>
              <input
                type="number"
                min={1}
                max={daysInMonth}
                value={bulkEndDay}
                onChange={e => setBulkEndDay(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Kode Sift / Status</label>
            <select
              value={bulkShiftCode}
              onChange={e => setBulkShiftCode(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
            >
              {Object.keys(shiftDefinitions).map(code => (
                <option key={code} value={code}>
                  {code} - {shiftDefinitions[code]?.name || code}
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
              onClick={handleBulkInput}
              disabled={!bulkUserId || isBulkSubmitting}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isBulkSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isBulkSubmitting ? 'Menerapkan...' : 'Terapkan Jadwal Masal'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Atur Kebutuhan Sift Default Global */}
      <Modal
        isOpen={isRequirementModalOpen && canEditReq}
        onClose={() => setIsRequirementModalOpen(false)}
        title="Default Global Kebutuhan Personil Per Sift"
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-800 text-[11px] leading-snug">
            Pengaturan ini berlaku sebagai <strong>Default Global</strong> untuk semua tanggal yang belum diatur secara khusus. Untuk mengatur tanggal tertentu saja, klik sel <strong>Aktual / Kebutuhan</strong> di bagian bawah tabel jadwal.
          </div>

          <div className="space-y-2.5">
            {requirementsState.map((req, idx) => (
              <div key={req.shiftCode} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                <span className="font-bold text-slate-800">
                  {req.shiftCode} - {shiftDefinitions[req.shiftCode]?.name || req.shiftCode}
                </span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={req.requiredCount}
                  onChange={e => {
                    const next = [...requirementsState];
                    next[idx] = { ...next[idx], requiredCount: Math.max(0, parseInt(e.target.value, 10) || 0) };
                    setRequirementsState(next);
                  }}
                  className="w-20 px-2 py-1 bg-white border border-slate-200 rounded-lg text-center font-bold text-xs"
                />
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsRequirementModalOpen(false)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                storageService.saveShiftRequirements(requirementsState);
                setIsRequirementModalOpen(false);
                refreshData();
                addToast('Default global kebutuhan shift berhasil disimpan!', 'success');
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-sm"
            >
              Simpan Default Global
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Atur Kebutuhan Sift Per Tanggal (Khusus Master, Koordinator, TL) */}
      <Modal
        isOpen={Boolean(quotaModalDate) && canEditReq}
        onClose={() => setQuotaModalDate(null)}
        title={`Atur Kebutuhan Shift (${quotaModalDate || ''})`}
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600">
            Tentukan jumlah kebutuhan personil per shift untuk tanggal <strong>{quotaModalDate}</strong>. Hanya dapat diubah oleh Master, Koordinator, dan Team Leader (TL).
          </p>

          <div className="space-y-2">
            {coreShifts.map(code => {
              const meta = shiftDefinitions[code];
              const actual = quotaModalDate ? getActualForDateShift(quotaModalDate, code) : 0;
              return (
                <div
                  key={`modal-q-${code}`}
                  className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded font-extrabold text-[11px] border"
                      style={{
                        backgroundColor: meta?.hexBg || '#f1f5f9',
                        color: meta?.hexText || '#334155',
                        borderColor: meta?.hexBg ? `${meta.hexBg}99` : '#cbd5e1',
                      }}
                    >
                      {code}
                    </span>
                    <div>
                      <div className="font-bold text-slate-800">{meta?.name || code}</div>
                      <div className="text-[10px] text-slate-500">Aktual saat ini: {actual} orang</div>
                    </div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={quotaModalCounts[code] ?? 0}
                    onChange={e => {
                      const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                      setQuotaModalCounts(prev => ({ ...prev, [code]: val }));
                    }}
                    className="w-20 px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-center font-bold text-xs"
                  />
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleSaveQuotaSingleDate}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-sm transition"
            >
              Simpan Tanggal Ini ({quotaModalDate})
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleApplyQuotaToMonth}
                className="py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-[11px] transition"
              >
                Terapkan ke Bulan Ini
              </button>
              <button
                type="button"
                onClick={handleSaveQuotaAsGlobalDefault}
                className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl font-bold text-[11px] transition"
              >
                Simpan Default Global
              </button>
            </div>
            <button
              type="button"
              onClick={() => setQuotaModalDate(null)}
              className="w-full py-1.5 text-slate-500 hover:text-slate-800 font-medium"
            >
              Batal
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Upload Excel Kebutuhan Per Shift Harian (Master, Koordinator, TL) */}
      <Modal
        isOpen={isQuotaImportModalOpen && canEditReq}
        onClose={() => {
          if (!isImportingQuota && !isParsingQuotaExcel) {
            setIsQuotaImportModalOpen(false);
          }
        }}
        title="Upload Excel Kebutuhan Shift Harian"
        maxWidth="lg"
      >
        <div className="space-y-4 text-xs">
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="font-bold text-emerald-900 block">
                Download Template Kebutuhan ({MONTH_NAMES_ID[month]} {year})
              </span>
              <span className="text-emerald-700 text-[11px] block mt-0.5">
                Mendukung format matriks resmi (baris = Shift, kolom = Tgl_1..Tgl_{daysInMonth}) atau format per tanggal (kolom Tanggal + P1..P5).
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                downloadShiftRequirementsTemplate(
                  year,
                  month,
                  coreShifts,
                  shiftDefinitions,
                  dailyShiftReqs,
                  shiftRequirements
                );
                addToast('Template Excel kebutuhan shift berhasil diunduh.', 'success');
              }}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-2xs shrink-0 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template</span>
            </button>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">
              Pilih Berkas Excel Kebutuhan Harian (.xlsx / .xls / .csv)
            </label>
            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              disabled={isParsingQuotaExcel || isImportingQuota}
              onChange={handleQuotaFileChange}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          {isParsingQuotaExcel && (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center gap-2 text-indigo-700 font-semibold">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Membaca dan memvalidasi berkas kebutuhan harian...</span>
            </div>
          )}

          {quotaImportPreview && !isParsingQuotaExcel && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-indigo-50 border border-indigo-100">
                <span className="font-bold text-indigo-900">
                  Siap Disimpan: {quotaImportPreview.validDaysCount} tanggal ({quotaImportPreview.totalCells} nilai shift)
                </span>
                <span className="text-[11px] font-semibold text-indigo-700">
                  {quotaImportPreview.errors.length} kesalahan ditemukan
                </span>
              </div>

              {quotaImportPreview.validDaysCount > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 max-h-40 overflow-y-auto">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Pratinjau Data Valid (maks. 8 tanggal pertama):
                  </div>
                  {Object.entries(quotaImportPreview.dailyOverrides)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .slice(0, 8)
                    .map(([dateStr, counts]) => (
                      <div key={dateStr} className="text-[11px] flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-0 last:pb-0">
                        <span className="font-mono font-bold text-slate-700">{dateStr}</span>
                        <span className="text-slate-600">
                          {Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' • ')}
                        </span>
                      </div>
                    ))}
                </div>
              )}

              {quotaImportPreview.errors.length > 0 && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 space-y-1 max-h-36 overflow-y-auto">
                  <div className="font-bold text-xs flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Catatan Kesalahan:</span>
                  </div>
                  {quotaImportPreview.errors.slice(0, 50).map((err, i) => (
                    <div key={i} className="text-[11px]">
                      Baris {err.row} ({err.label}): {err.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="text-[11px] text-slate-500">
            Catatan: Hanya tanggal dan shift yang terisi pada file Excel yang akan diperbarui; kuota lain tetap dipertahankan.
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              disabled={isImportingQuota || isParsingQuotaExcel}
              onClick={() => setIsQuotaImportModalOpen(false)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                !quotaImportPreview ||
                quotaImportPreview.validDaysCount === 0 ||
                isImportingQuota ||
                isParsingQuotaExcel
              }
              onClick={handleConfirmQuotaImport}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isImportingQuota && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isImportingQuota ? 'Menyimpan...' : 'Konfirmasi & Simpan Kuota Harian'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Import Excel */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => {
          if (!isImporting && !isParsingExcel) setIsImportModalOpen(false);
        }}
        title="Import Jadwal dari Excel (.xlsx)"
        maxWidth="lg"
      >
        <div className="space-y-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
            <div>
              <span className="font-bold text-slate-800 block">Download Template Excel Resmi</span>
              <span className="text-slate-500 text-[11px]">
                Gunakan template standar agar format tanggal dan NPP sesuai.
              </span>
            </div>
            <button
              type="button"
              onClick={() => downloadScheduleTemplate(year, month)}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template</span>
            </button>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">
              Pilih Berkas Excel (.xlsx / .csv)
            </label>
            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              disabled={isParsingExcel || isImporting}
              onChange={handleFileChange}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          {isParsingExcel && (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center gap-2 text-indigo-700 font-semibold">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Membaca dan memvalidasi berkas Excel...</span>
            </div>
          )}

          {/* Validation & Preview Result */}
          {importPreview && !isParsingExcel && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-100">
                <span className="font-bold text-indigo-900">
                  Total Entri Valid Siap Disimpan: {importPreview.validCount}
                </span>
                <span className="text-[11px] text-indigo-700">
                  {importPreview.errors.length} Kesalahan Ditemukan
                </span>
              </div>

              {importPreview.errors.length > 0 && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 space-y-1 max-h-40 overflow-y-auto">
                  <div className="font-bold text-xs flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Daftar Kesalahan Baris:</span>
                  </div>
                  {importPreview.errors.slice(0, 100).map((err: any, i: number) => (
                    <div key={i} className="text-[11px]">
                      Baris {err.row} (NPP: {err.npp}): {err.message}
                    </div>
                  ))}
                  {importPreview.errors.length > 100 && (
                    <div className="text-[11px] font-bold pt-1 border-t border-rose-200">
                      ...dan {importPreview.errors.length - 100} kesalahan lainnya.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              disabled={isImporting || isParsingExcel}
              onClick={() => setIsImportModalOpen(false)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!importPreview || importPreview.validCount === 0 || isImporting || isParsingExcel}
              onClick={handleConfirmImport}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isImporting ? 'Menyimpan...' : 'Konfirmasi & Simpan Jadwal'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Konfirmasi Reset Bulan Ini */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => {
          if (!isResettingMonth) setIsResetModalOpen(false);
        }}
        title="Konfirmasi Reset Jadwal Bulan Ini"
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold mb-1">
                Reset seluruh jadwal {scheduleCategory} periode {MONTH_NAMES_ID[month]} {year}?
              </div>
              <p className="text-[11px] leading-relaxed">
                Seluruh {categoryUsers.length} personil akan diatur menjadi <strong>Libur (X)</strong> selama {daysInMonth} hari pada bulan ini. Proses dilakukan sekaligus sehingga cepat dan tidak membuat browser macet.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              disabled={isResettingMonth}
              onClick={() => setIsResetModalOpen(false)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isResettingMonth}
              onClick={handleConfirmResetMonth}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isResettingMonth && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isResettingMonth ? 'Mereset...' : 'Ya, Reset ke Libur (X)'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Konfirmasi Kembalikan Baseline */}
      <Modal
        isOpen={isRestoreBaselineModalOpen}
        onClose={() => {
          if (!isRestoringBaseline) setIsRestoreBaselineModalOpen(false);
        }}
        title="Konfirmasi Kembalikan Baseline"
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold mb-1">Kembalikan Jadwal Aktif sesuai JADWAL AWAL?</div>
              <p className="text-[11px] leading-relaxed">
                Seluruh jadwal aktif yang berbeda dari baseline akan disinkronkan kembali secara massal dalam satu proses.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              disabled={isRestoringBaseline}
              onClick={() => setIsRestoreBaselineModalOpen(false)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isRestoringBaseline}
              onClick={handleConfirmRestoreBaseline}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isRestoringBaseline && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isRestoringBaseline ? 'Memulihkan...' : 'Ya, Kembalikan Baseline'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Tambah / Edit Referensi Kode Shift & Warna */}
      <ShiftReferenceModal
        isOpen={shiftModalState.isOpen}
        onClose={() => setShiftModalState(prev => ({ ...prev, isOpen: false }))}
        mode={shiftModalState.mode}
        initialShift={shiftModalState.shift}
        actorName={currentUser?.name}
        actorRole={currentUser?.role}
        onSaved={(savedCode, action) => {
          if (action === 'add' && shiftModalState.applyToActiveCell && activeCell) {
            handleSetShift(savedCode);
          } else {
            refreshData();
          }
        }}
        onNotify={(msg, type) => addToast(msg, type)}
      />

      {/* Schedule History Modal */}
      <ScheduleHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
      />

      {/* Admin Authentication Modal */}
      <AdminLoginModal
        isOpen={isAdminLoginModalOpen}
        onClose={() => setIsAdminLoginModalOpen(false)}
      />
    </div>
  );
};
