// Teacher Section JavaScript
import { 
  db, 
  collection, 
  collectionGroup,
  getDocs, 
  getDoc,
  doc, 
  query, 
  where, 
  orderBy,
  limit,
  setDoc,
  updateDoc,
  writeBatch,
  deleteDoc,
  deleteField,
  serverTimestamp,
  Timestamp,
  onSnapshot
} from '../firebase-config.js';

import { quranSurahs } from './quran-data.js';
import { formatHijriDate, gregorianToHijriDisplay, getTodayForStorage, getStudyDaysInCurrentHijriMonth, getCurrentHijriDate, getStudyDaysForHijriMonth as getStudyDaysForHijriMonthFromCalendar, hijriToGregorian, gregorianToHijri, getHijriDayName, isTodayAStudyDay } from './hijri-date.js';
import { isLastLessonInJuz, getJuzDetails, isLastLessonInJuzDabt, getJuzDetailsDabt } from './juz-data.js';
import { accurateHijriDates, getTodayAccurateHijri, formatAccurateHijriDate, gregorianToAccurateHijri } from './accurate-hijri-dates.js';
import { getMonthlyReport, countStudyDays, getAllWorkingDaysInMonth, getDayInfo, isWeekend, isOfficialHoliday } from './study-days-calendar.js';
import { getTodayPrayerTimes, getPrayerTimesLocal } from './prayer-times-local.js';
import { calculateAbsencePenalty } from './attendance-calculator.js';
import { getLearningPath, LESSON_AMOUNT_OPTIONS, LESSON_STATUS, getVerseOptions, getSurah, isValidVerseRange, getNooraniPath } from '../config/learning-paths.js';
import { openEnrollmentPdf } from './enrollment-forms.js';

// ✅ نظام Cache بسيط لتقليل القراءات من Firestore
const firestoreCache = {
  data: {},
  timestamps: {},
  CACHE_DURATION: 5 * 60 * 1000, // 5 دقائق
  
  set(key, value) {
    this.data[key] = value;
    this.timestamps[key] = Date.now();
  },
  
  get(key) {
    if (!this.data[key]) return null;
    const age = Date.now() - this.timestamps[key];
    if (age > this.CACHE_DURATION) {
      delete this.data[key];
      delete this.timestamps[key];
      return null;
    }
    return this.data[key];
  },

  delete(key) {
    delete this.data[key];
    delete this.timestamps[key];
  },
  
  clear() {
    this.data = {};
    this.timestamps = {};
  }
};

window.clearStaffSettingsCache = function(staffId) {
  firestoreCache.delete(`staffSettings_${staffId}`);
};

// DOM Elements
const teacherStudentSelect = document.getElementById('teacherStudentSelect');
const teacherStudentActions = document.getElementById('teacherStudentActions');
// selectedTeacherStudentSpan removed - element no longer exists in HTML

// ============================================
// Get Staff Settings from Firestore
// ============================================
async function getStaffSettings(staffId) {
  // Check cache first
  const cacheKey = `staffSettings_${staffId}`;
  const cached = firestoreCache.get(cacheKey);
  if (cached) {
    console.log('✅ Using cached settings for:', staffId);
    return cached;
  }
  
  try {
    const settingsRef = doc(db, 'staffSettings', staffId);
    const settingsDoc = await getDoc(settingsRef);
    
    if (settingsDoc.exists()) {
      const settings = settingsDoc.data();
      console.log('✅ Loaded settings from Firestore for:', staffId);
      console.log('📋 Settings structure:', JSON.stringify(settings, null, 2));
      
      // Cache the settings
      firestoreCache.set(cacheKey, settings);
      
      return settings;
    } else {
      console.log('⚠️ No settings found for:', staffId, '- using defaults');
      
      // Return default settings (matching Firestore structure)
      const defaults = {
        salary: {
          monthlySalary: 3000,
          currency: 'SAR'
        },
        workSchedule: {
          minutesAfterAsr: 15,
          minutesAfterIsha: 5,
          followsPrayerTimes: true,
          fixedStartTime: null,
          fixedEndTime: null,
          gracePeriod: 0
        },
        penalties: {
          latePenalty: {
            enabled: true,
            amount: 5,
            intervalMinutes: 30,
            graceMinutes: 0,
            maxDailyPenalty: null,
            roundingMethod: 'ceil'
          },
          earlyLeavePenalty: {
            enabled: true,
            amount: 5,
            intervalMinutes: 30,
            graceMinutes: 5,
            maxDailyPenalty: 15,
            roundingMethod: 'ceil'
          },
          absencePenalty: {
            enabled: true,
            calculationMethod: 'salary_divided_by_30',
            customAmount: null,
            allowExcusedAbsence: true,
            excusedAbsenceDeduction: 0
          }
        },
        vacationDays: {
          annual: 6,
          used: 0,
          remaining: 6
        }
      };
      
      // Cache the defaults
      firestoreCache.set(cacheKey, defaults);
      
      return defaults;
    }
  } catch (error) {
    console.error('❌ Error loading staff settings:', error);
    
    // Return defaults on error
    return {
      workSchedule: {
        minutesAfterAsr: 15,
        minutesAfterIsha: 5,
        workDays: [0, 1, 2, 3, 4]
      },
      salary: {
        monthlySalary: 3000
      },
      penalties: {
        latePenalty: { enabled: true, amount: 5, intervalMinutes: 30, maxDailyPenalty: 20 },
        earlyLeavePenalty: { enabled: true, amount: 5, intervalMinutes: 30 },
        absencePenalty: { enabled: true, calculationMethod: 'salary_divided_by_30' }
      }
    };
  }
}

function getShiftSalary(settings, shiftId) {
  const salary = settings.salary;
  const legacySalary = typeof salary === 'number'
    ? salary
    : Number(salary?.monthlySalary) || 3000;
  const configuredSalary = salary?.shiftSalaries?.[shiftId];
  if (configuredSalary !== undefined && configuredSalary !== null && Number.isFinite(Number(configuredSalary))) {
    return Number(configuredSalary);
  }

  if (settings.workSchedule?.shiftMode === 'dual') {
    return shiftId === 'asr' ? legacySalary : 0;
  }
  if (settings.workSchedule?.shiftMode === 'morning') {
    return shiftId === 'morning' ? legacySalary : 0;
  }
  return legacySalary;
}

function getConfiguredBaseSalary(settings) {
  if (settings.workSchedule?.shiftMode === 'dual') {
    return getShiftSalary(settings, 'morning') + getShiftSalary(settings, 'asr');
  }
  if (settings.workSchedule?.shiftMode === 'morning') {
    return getShiftSalary(settings, 'morning');
  }
  const salary = settings.salary;
  return typeof salary === 'number' ? salary : Number(salary?.monthlySalary) || 3000;
}

// ============================================
// Get Teacher Incentives for a Specific Month
// ============================================
async function getTeacherIncentivesForMonth(teacherId, year, month) {
  try {
    // Format month as YYYY-MM (e.g., "2026-06")
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    
    console.log('🎁 Fetching incentives for teacher:', teacherId, 'Month:', monthKey);
    
    // Query teacherIncentives collection
    // Note: Removed orderBy to avoid requiring a composite index
    // We'll sort the results in code instead
    const incentivesRef = collection(db, 'teacherIncentives');
    const q = query(
      incentivesRef,
      where('teacherId', '==', teacherId),
      where('month', '==', monthKey)
    );
    
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      console.log('ℹ️ No incentives found for this month');
      return {
        total: 0,
        count: 0,
        incentives: [],
        automatic: { count: 0, total: 0 },
        manual: { count: 0, total: 0 }
      };
    }
    
    let totalAmount = 0;
    let automaticCount = 0;
    let automaticTotal = 0;
    let manualCount = 0;
    let manualTotal = 0;
    const incentives = [];
    
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      const amount = typeof data.amount === 'number' ? data.amount : parseFloat(data.amount) || 0;
      
      totalAmount += amount;
      
      if (data.type === 'automatic') {
        automaticCount++;
        automaticTotal += amount;
      } else if (data.type === 'manual') {
        manualCount++;
        manualTotal += amount;
      }
      
      incentives.push({
        id: docSnap.id,
        ...data,
        amount: amount
      });
    });
    
    // Sort incentives by createdAt (newest first) in code
    incentives.sort((a, b) => {
      const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return timeB - timeA; // Descending order (newest first)
    });
    
    console.log('✅ Incentives loaded:', {
      total: totalAmount,
      count: incentives.length,
      automatic: { count: automaticCount, total: automaticTotal },
      manual: { count: manualCount, total: manualTotal }
    });
    
    return {
      total: totalAmount,
      count: incentives.length,
      incentives: incentives,
      automatic: { count: automaticCount, total: automaticTotal },
      manual: { count: manualCount, total: manualTotal }
    };
  } catch (error) {
    console.error('❌ Error fetching incentives:', error);
    return {
      total: 0,
      count: 0,
      incentives: [],
      automatic: { count: 0, total: 0 },
      manual: { count: 0, total: 0 }
    };
  }
}

// ============================================
// Get Monthly Penalties (Deductions)
// ============================================
function getPenaltyEntriesForAttendance(data, shiftMode = 'legacy') {
  if (!data.shifts || typeof data.shifts !== 'object') {
    const hasLegacyAttendance = data.checkInTime || data.checkOutTime || data.status === 'present' || data.status === 'absent' || data.isAnnualVacation;
    return shiftMode === 'dual' && hasLegacyAttendance ? [{ ...data, shiftId: 'asr' }] : [data];
  }
  return Object.entries(data.shifts).map(([shiftId, shift]) => ({ ...shift, shiftId }));
}

async function getMonthlyPenalties(teacherId, year, month, shiftMode = 'legacy') {
  try {
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;
    console.log('💰 Fetching penalties for teacher:', teacherId, 'Month:', monthStr);
    
    // ✅ جلب السجلات بناءً على document IDs بدلاً من query لتجنب composite index
    const daysInMonth = new Date(year, month, 0).getDate();
    const fetchPromises = [];
    
    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = String(day).padStart(2, '0');
      const date = `${monthStr}-${dayStr}`;
      const docId = `${teacherId}_${date}`;
      fetchPromises.push(
        getDoc(doc(db, 'teacherAttendance', docId)).catch(() => null)
      );
    }
    
    const docSnapshots = await Promise.all(fetchPromises);
    
    let totalPenalties = 0;
    let lateCount = 0;
    let latePenalties = 0;
    let earlyLeaveCount = 0;
    let earlyLeavePenalties = 0;
    let absentCount = 0;
    let absentPenalties = 0;
    const byShift = {
      morning: { late: 0, earlyLeave: 0, absence: 0, total: 0 },
      asr: { late: 0, earlyLeave: 0, absence: 0, total: 0 }
    };
    
    const details = [];

    const addPenalty = (entry, date, type, amount) => {
      if (entry.shiftId && byShift[entry.shiftId]) {
        const key = type === 'late' ? 'late' : type === 'earlyLeave' ? 'earlyLeave' : 'absence';
        byShift[entry.shiftId][key] += amount;
        byShift[entry.shiftId].total += amount;
      }
      details.push({ date, type, amount, ...(entry.shiftId ? { shiftId: entry.shiftId } : {}) });
    };
    
    docSnapshots.forEach((docSnap) => {
      if (!docSnap || !docSnap.exists()) return;
      const data = docSnap.data();
      getPenaltyEntriesForAttendance(data, shiftMode).forEach(entry => {
        if (entry.lateDeduction > 0 && entry.lateApprovalStatus !== 'pardoned') {
          lateCount++;
          latePenalties += entry.lateDeduction;
          totalPenalties += entry.lateDeduction;
          addPenalty(entry, data.date, 'late', entry.lateDeduction);
        }
        if (entry.earlyLeaveDeduction > 0 && entry.earlyLeaveApprovalStatus !== 'pardoned') {
          earlyLeaveCount++;
          earlyLeavePenalties += entry.earlyLeaveDeduction;
          totalPenalties += entry.earlyLeaveDeduction;
          addPenalty(entry, data.date, 'earlyLeave', entry.earlyLeaveDeduction);
        }
        const isAnnualVacation = entry.isAnnualVacation || entry.status === 'annual-vacation';
        if (entry.absenceDeduction > 0 && !isAnnualVacation && entry.absenceApprovalStatus !== 'pardoned') {
          absentCount++;
          absentPenalties += entry.absenceDeduction;
          totalPenalties += entry.absenceDeduction;
          addPenalty(entry, data.date, 'absent', entry.absenceDeduction);
        }
      });
    });
    
    console.log('✅ Penalties loaded:', {
      total: totalPenalties,
      late: { count: lateCount, total: latePenalties },
      earlyLeave: { count: earlyLeaveCount, total: earlyLeavePenalties },
      absent: { count: absentCount, total: absentPenalties }
    });
    
    return {
      total: totalPenalties,
      late: { count: lateCount, total: latePenalties },
      earlyLeave: { count: earlyLeaveCount, total: earlyLeavePenalties },
      absent: { count: absentCount, total: absentPenalties },
      byShift,
      shiftMode,
      details: details
    };
  } catch (error) {
    console.error('❌ Error fetching penalties:', error);
    return {
      total: 0,
      late: { count: 0, total: 0 },
      earlyLeave: { count: 0, total: 0 },
      absent: { count: 0, total: 0 },
      shiftMode,
      byShift: {
        morning: { late: 0, earlyLeave: 0, absence: 0, total: 0 },
        asr: { late: 0, earlyLeave: 0, absence: 0, total: 0 }
      },
      details: []
    };
  }
}

// ============================================
// Setup real-time listener for penalties
// ============================================
async function setupPenaltiesListener(teacherId) {
  console.log('👂 Setting up penalties listener for:', teacherId);
  const settings = await getStaffSettings(teacherId);
  const shiftMode = settings.workSchedule?.shiftMode || 'legacy';
  
  // ✅ إيقاف الـ listener القديم إذا كان موجود قبل إنشاء واحد جديد
  if (typeof unsubscribePenalties === 'function') {
    console.log('  ↳ Stopping old penalties listener first');
    unsubscribePenalties();
    unsubscribePenalties = null;
  }
  
  // ✅ استخدام listener على collection مع startAt/endAt بدلاً من where
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const monthStr = `${year}-${String(month).padStart(2, '0')}`;
  
  // استخدام document ID pattern للفلترة
  const startDocId = `${teacherId}_${monthStr}-01`;
  const endDocId = `${teacherId}_${monthStr}-31\uf8ff`;
  
  // Query باستخدام document ID range
  const attendanceQuery = query(
    collection(db, 'teacherAttendance'),
    where('__name__', '>=', startDocId),
    where('__name__', '<=', endDocId)
  );
  
  // Real-time listener
  unsubscribePenalties = onSnapshot(attendanceQuery, (snapshot) => {
    console.log('🔔 Penalties data changed! Snapshot size:', snapshot.size);
    
    // Recalculate penalties from snapshot (excluding pardoned penalties)
    let totalPenalties = 0;
    let lateCount = 0;
    let latePenalties = 0;
    let earlyLeaveCount = 0;
    let earlyLeavePenalties = 0;
    let absentCount = 0;
    let absentPenalties = 0;
    const byShift = {
      morning: { late: 0, earlyLeave: 0, absence: 0, total: 0 },
      asr: { late: 0, earlyLeave: 0, absence: 0, total: 0 }
    };
    
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      
      // ✅ تحقق من أن السجل يخص هذا المعلم (لأن __name__ query قد تُرجع سجلات أخرى)
      if (data.teacherId !== teacherId) return;
      
      getPenaltyEntriesForAttendance(data, shiftMode).forEach(entry => {
        if (entry.lateDeduction > 0 && entry.lateApprovalStatus !== 'pardoned') {
          lateCount++;
          latePenalties += entry.lateDeduction;
          totalPenalties += entry.lateDeduction;
          if (entry.shiftId && byShift[entry.shiftId]) {
            byShift[entry.shiftId].late += entry.lateDeduction;
            byShift[entry.shiftId].total += entry.lateDeduction;
          }
        }
        if (entry.earlyLeaveDeduction > 0 && entry.earlyLeaveApprovalStatus !== 'pardoned') {
          earlyLeaveCount++;
          earlyLeavePenalties += entry.earlyLeaveDeduction;
          totalPenalties += entry.earlyLeaveDeduction;
          if (entry.shiftId && byShift[entry.shiftId]) {
            byShift[entry.shiftId].earlyLeave += entry.earlyLeaveDeduction;
            byShift[entry.shiftId].total += entry.earlyLeaveDeduction;
          }
        }
        const isAnnualVacation = entry.isAnnualVacation || entry.status === 'annual-vacation';
        if (entry.absenceDeduction > 0 && !isAnnualVacation && entry.absenceApprovalStatus !== 'pardoned') {
          absentCount++;
          absentPenalties += entry.absenceDeduction;
          totalPenalties += entry.absenceDeduction;
          if (entry.shiftId && byShift[entry.shiftId]) {
            byShift[entry.shiftId].absence += entry.absenceDeduction;
            byShift[entry.shiftId].total += entry.absenceDeduction;
          }
        }
      });
    });
    
    const penaltiesData = {
      total: totalPenalties,
      late: { count: lateCount, total: latePenalties },
      earlyLeave: { count: earlyLeaveCount, total: earlyLeavePenalties },
      absent: { count: absentCount, total: absentPenalties },
      byShift,
      shiftMode
    };
    
    console.log('✅ Penalties recalculated:', penaltiesData);
    
    // Store data globally for when card becomes available
    window.currentPenaltiesData = penaltiesData;
    
    // Update UI if card exists
    updatePenaltiesCard(penaltiesData);
  }, (error) => {
    console.error('❌ Error in penalties listener:', error);
  });
  
  console.log('✅ Penalties listener active');
}

// ============================================
// Update penalties card in UI
// ============================================
function updatePenaltiesCard(penaltiesData) {
  console.log('🔄 Updating penalties card with:', penaltiesData);
  
  // Find penalties card
  const deductionsCard = document.querySelector('.salary-item.deductions');
  if (!deductionsCard) {
    console.warn('⚠️ Penalties card not found in DOM - will update when available');
    return;
  }
  
  console.log('✅ Found penalties card, updating...');
  
  // Update total amount
  const amountElement = deductionsCard.querySelector('.salary-amount.deduction-amount');
  if (amountElement) {
    amountElement.textContent = `${penaltiesData.total.toLocaleString('ar-SA')} ريال`;
  }
  
  // Update metadata
  const metaElement = deductionsCard.querySelector('.salary-meta');
  if (metaElement) {
    if (penaltiesData.total > 0) {
      const parts = [];
      if (penaltiesData.late.count > 0) parts.push(`${penaltiesData.late.count} تأخير`);
      if (penaltiesData.earlyLeave.count > 0) parts.push(`${penaltiesData.earlyLeave.count} خروج مبكر`);
      if (penaltiesData.absent.count > 0) parts.push(`${penaltiesData.absent.count} غياب`);
      metaElement.innerHTML = parts.join(' • ');
      
      // Make clickable
      deductionsCard.classList.add('clickable');
      if (!deductionsCard.querySelector('.salary-arrow')) {
        deductionsCard.innerHTML += '<span class="salary-arrow">◀</span>';
      }
    } else {
      metaElement.textContent = 'لا توجد خصومات';
      deductionsCard.classList.remove('clickable');
      const arrow = deductionsCard.querySelector('.salary-arrow');
      if (arrow) arrow.remove();
    }
  }
  
  // Update expected salary
  const expectedAmountElement = document.querySelector('.salary-amount.expected-amount');
  if (expectedAmountElement) {
    // Get base salary and incentives
    const baseSalaryElement = document.querySelector('.salary-item.base-salary .salary-amount');
    const baseSalary = baseSalaryElement ? parseFloat(baseSalaryElement.getAttribute('data-value') || baseSalaryElement.textContent.replace(/[^0-9.-]+/g, '')) : 0;
    
    const incentivesElement = document.querySelector('.salary-item.incentives .incentives-amount');
    const incentivesAmount = incentivesElement ? parseFloat(incentivesElement.textContent.replace(/[^0-9.-]+/g, '')) : 0;
    
    const expectedSalary = baseSalary - penaltiesData.total + incentivesAmount;
    
    // Update only the visible span, not the entire element
    const expectedSalaryVisible = expectedAmountElement.querySelector('.salary-visible');
    if (expectedSalaryVisible) {
      expectedSalaryVisible.textContent = `${expectedSalary.toLocaleString('ar-SA')} ريال`;
    }
    // Update data-value attribute for reference
    expectedAmountElement.setAttribute('data-value', expectedSalary);
  }

  document.querySelectorAll('.shift-salary-summary-card').forEach(card => {
    const shiftId = card.dataset.shiftSalary;
    const shiftSalary = Number(card.dataset.baseSalary) || 0;
    const shiftDeductions = Number(penaltiesData.byShift?.[shiftId]?.total) || 0;
    const deductionsElement = card.querySelector('.shift-salary-deductions');
    const expectedElement = card.querySelector('.shift-salary-expected');
    if (deductionsElement) deductionsElement.textContent = `${shiftDeductions.toLocaleString('ar-SA')} ريال`;
    if (expectedElement) {
      const expected = shiftSalary - shiftDeductions;
      const visible = expectedElement.querySelector('.salary-visible');
      if (visible) visible.textContent = `${expected.toLocaleString('ar-SA')} ريال`;
      expectedElement.dataset.value = expected;
    }
  });
  
  console.log('✅ Penalties card updated successfully with', penaltiesData.total, 'SAR');
}

let currentTeacherStudentId = null;
let currentTeacherStudentName = null;
let currentTeacherStudentData = null; // Store full student data including level
let currentTeacherClassId = null;

// Convert Hijri date ID to Gregorian Date
function hijriDateToGregorian(dateId) {
  // dateId format: YYYY-MM-DD (Hijri)
  const [year, month, day] = dateId.split('-').map(Number);
  
  // استخدام التقويم الدقيق
  const gregorianDate = hijriToGregorian(year, month, day);
  if (gregorianDate) {
    return gregorianDate;
  }
  
  return new Date(); // Fallback
}

// Get study days for a specific Hijri month (YYYY-MM format)
function getStudyDaysForHijriMonth(monthKey) {
  // استخدام التقويم الدقيق من hijri-date.js
  return getStudyDaysForHijriMonthFromCalendar(monthKey);
}

let notificationsListener = null; // For real-time notifications
let unsubscribePenalties = null; // For real-time penalties updates

// Score values
let scores = {
  asrPrayer: 5,
  lesson: 5,
  lessonSide: 5,
  revision: 5,
  reading: 5,
  behavior: 5
};

// Initialize teacher section with specific class
export function initTeacher(teacherClassId) {
  currentTeacherClassId = teacherClassId;
  
  // ✅ Get teacher ID from session storage for penalties listener
  const teacherId = sessionStorage.getItem('loggedInTeacher');
  
  loadTeacherStudents(teacherClassId);
  setupEventListeners();
  loadTodayStrugglingStudents(teacherClassId);
  loadMonthlyScores(teacherClassId);
  startNotificationsListener(teacherClassId); // Start listening for notifications
  
  // ✅ Use teacherId (not teacherClassId) for penalties listener
  if (teacherId) {
    setupPenaltiesListener(teacherId); // ✅ Start listening for penalties across all tabs
    console.log('✅ Penalties listener initialized for teacher:', teacherId);
  } else {
    console.warn('⚠️ No teacherId found in session storage - penalties listener not started');
  }
  
  startNotAssessedScheduler(); // Start scheduler for checking not-assessed students at 9 PM
  updateTeacherNotificationBadge(); // Update notification badge
}

// Load students for specific teacher's class
async function loadTeacherStudents(classId) {
  const startTime = performance.now();
  const studentsGridContainer = document.getElementById('studentsGridContainer');
  studentsGridContainer.innerHTML = '<p style="text-align: center; color: #666; padding: 20px;">⏳ جاري تحميل الطلاب...</p>';
  
  // Check if today is a study day
  const isStudyDay = isTodayAStudyDay();
  
  try {
    // Get today's Hijri date for checking assessments
    const todayHijri = getCurrentHijriDate();
    const todayHijriId = todayHijri?.hijri || getTodayForStorage();
    
    console.log('📅 Today Hijri:', todayHijri);
    console.log('📅 Today Hijri ID:', todayHijriId);
    
    const queryStartTime = performance.now();
    // Get students who belong to this teacher's class
    let q = query(
      collection(db, 'users'), 
      where('role', '==', 'student'),
      where('classId', '==', classId)
    );
    let snap = await getDocs(q);
    const queryEndTime = performance.now();
    console.log(`⏱️ استعلام الطلاب: ${(queryEndTime - queryStartTime).toFixed(0)}ms`);
    
    if (snap.empty) {
      studentsGridContainer.innerHTML = '<p style="text-align: center; color: #999; padding: 40px; font-size: 18px;">😔 لا يوجد طلاب في حلقتك</p>';
      return;
    }
    
    // Get all student IDs first
    const studentIds = snap.docs.map(d => d.id);
    
    // Fetch all today's assessments in ONE query using collectionGroup
    const assessmentQueryStart = performance.now();
    const assessedStudentsSet = new Set();
    try {
      // ✅ تحسين: فلترة بتاريخ اليوم فقط لتقليل القراءات
      const reportsQuery = query(
        collectionGroup(db, 'dailyReports'),
        limit(200)  // حد أقصى للأمان
      );
      const reportsSnap = await getDocs(reportsQuery);
      const assessmentQueryEnd = performance.now();
      console.log(`⏱️ استعلام التقييمات الكلي: ${(assessmentQueryEnd - assessmentQueryStart).toFixed(0)}ms - عدد كل التقييمات: ${reportsSnap.size}`);
      
      // Extract student IDs from the paths for today's date
      let todayReportsCount = 0;
      reportsSnap.forEach(doc => {
        // Check if document ID matches today's date
        if (doc.id === todayHijriId) {
          const pathParts = doc.ref.path.split('/');
          // Path format: studentProgress/{studentId}/dailyReports/{dateId}
          // Index 0: studentProgress, Index 1: studentId, Index 2: dailyReports, Index 3: dateId
          if (pathParts.length >= 4 && pathParts[0] === 'studentProgress') {
            const studentId = pathParts[1];
            // Only add if student belongs to this class
            if (studentIds.includes(studentId)) {
              assessedStudentsSet.add(studentId);
              todayReportsCount++;
            }
          }
        }
      });
      console.log(`✅ عدد التقييمات اليوم: ${todayReportsCount} من ${studentIds.length} طالب`);
    } catch (err) {
      console.warn('⚠️ خطأ في جلب التقييمات:', err);
    }
    
    // Build students array with assessment status
    const students = snap.docs.map(d => {
      const dt = d.data();
      const studentId = d.id;
      
      return { 
        id: studentId, 
        name: dt.name || '(بدون اسم)',
        monthlyScore: dt.monthlyScore || 0,
        rank: dt.rank || 0,
        assessedToday: assessedStudentsSet.has(studentId)
      };
    });
    
    students.sort((a, b) => a.id.localeCompare(b.id));
    
    // Clear container
    studentsGridContainer.innerHTML = '';
    
    // Show weekend notice if not a study day
    if (!isStudyDay) {
      const weekendNotice = document.createElement('div');
      weekendNotice.style.cssText = 'background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; border-radius: 12px; text-align: center; margin-bottom: 20px; box-shadow: 0 4px 15px rgba(102, 126, 234, 0.3);';
      weekendNotice.innerHTML = `
        <div style="font-size: 48px; margin-bottom: 10px;">🌙</div>
        <h3 style="margin: 10px 0; font-size: 22px;">اليوم عطلة نهاية الأسبوع</h3>
        <p style="margin: 5px 0; font-size: 16px;">الجمعة والسبت - لا يمكن إضافة تقييمات جديدة</p>
        <p style="margin: 10px 0; font-size: 14px; opacity: 0.9;">يمكنك مراجعة التقييمات السابقة والتقارير</p>
      `;
      studentsGridContainer.appendChild(weekendNotice);
    }
    
    // Add student count header
    const countHeader = document.createElement('div');
    countHeader.style.cssText = 'background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 20px; border-radius: 12px; margin-bottom: 20px; text-align: center; box-shadow: 0 4px 15px rgba(102, 126, 234, 0.3);';
    countHeader.innerHTML = `
      <div style="font-size: 28px; font-weight: bold; margin-bottom: 5px;">${students.length}</div>
      <div style="font-size: 14px; opacity: 0.95;">إجمالي عدد الطلاب</div>
    `;
    studentsGridContainer.appendChild(countHeader);
    
    // Create compact student cards with numbering
    students.forEach((student, index) => {
      const card = document.createElement('div');
      card.className = 'student-card-compact';
      
      // Add indicator if not assessed today
      const notAssessedBadge = !student.assessedToday 
        ? '<span class="not-assessed-indicator" title="لم يتم التقييم اليوم">⚠️</span>' 
        : '<span style="color: #28a745; font-size: 14px;" title="تم التقييم اليوم">✓</span>';
      
      // Disable assessment button on weekends
      const assessmentBtnDisabled = !isStudyDay ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : '';
      const assessmentBtnTitle = !isStudyDay ? 'title="لا يمكن التقييم في أيام الإجازة"' : '';
      
      card.innerHTML = `
        <div class="compact-card-content">
          <div class="student-number">${index + 1}</div>
          <div class="student-info-compact">
            <div class="student-name-compact">${student.name}</div>
            <div class="student-id-compact">${student.id}</div>
          </div>
          <div class="student-status-compact">${notAssessedBadge}</div>
          <button class="three-dots-btn-compact" onclick="toggleStudentMenu('${student.id}')">⋮</button>
          <div id="menu-${student.id}" class="student-menu-compact">
            <button class="menu-item assessment" ${assessmentBtnDisabled} ${assessmentBtnTitle} onclick="selectStudentAndShowAssessment('${student.id}', '${student.name}')">
              ➕ تقييم جديد
            </button>
            <button class="menu-item reports" onclick="selectStudentAndShowReports('${student.id}', '${student.name}')">
              📋 التقييمات السابقة
            </button>
            <button class="menu-item exam" onclick="selectStudentAndShowExam('${student.id}', '${student.name}')">
              📝 الاختبار الشهري
            </button>
            <button class="menu-item attendance" onclick="selectStudentAndShowAttendance('${student.id}', '${student.id}')">
              📅 حضور الطالب
            </button>
            <button class="menu-item struggles" onclick="selectStudentAndShowStruggles('${student.id}', '${student.name}')">
              ⚠️ التعثرات
            </button>
            <button class="menu-item info" onclick="selectStudentAndShowInfo('${student.id}', '${student.name}')">
              ℹ️ معلومات الطالب
            </button>
          </div>
        </div>
      `;
      studentsGridContainer.appendChild(card);
    });
    
    const endTime = performance.now();
    const totalTime = (endTime - startTime).toFixed(0);
    console.log(`✅ تم تحميل ${students.length} طالب في ${totalTime}ms (${(totalTime/1000).toFixed(2)} ثانية)`);
    
  } catch (error) {
    console.error('Error loading students:', error);
    studentsGridContainer.innerHTML = '<p style="text-align: center; color: #dc3545; padding: 20px;">❌ حدث خطأ في تحميل الطلاب</p>';
  }
}

// Toggle student menu (three dots)
window.toggleStudentMenu = function(studentId) {
  const menu = document.getElementById(`menu-${studentId}`);
  const allMenus = document.querySelectorAll('.student-menu-compact');
  
  // Close all other menus
  allMenus.forEach(m => {
    if (m.id !== `menu-${studentId}`) {
      m.classList.remove('show');
    }
  });
  
  // Toggle current menu
  menu.classList.toggle('show');
};

// Close menus when clicking outside
document.addEventListener('click', function(event) {
  if (!event.target.closest('.three-dots-btn-compact') && !event.target.closest('.student-menu-compact')) {
    const allMenus = document.querySelectorAll('.student-menu-compact');
    allMenus.forEach(m => m.classList.remove('show'));
  }
});

// Helper function to close all menus
function closeAllStudentMenus() {
  const allMenus = document.querySelectorAll('.student-menu-compact');
  allMenus.forEach(m => m.classList.remove('show'));
}

// Helper functions to select student and show specific section
window.selectStudentAndShowInfo = function(studentId, studentName) {
  closeAllStudentMenus();
  showStudentInfoModal(studentId, studentName);
};

window.selectStudentAndShowAssessment = async function(studentId, studentName) {
  closeAllStudentMenus();
  
  // Check if today is a study day
  if (!isTodayAStudyDay()) {
    alert('⚠️ لا يمكن إضافة تقييمات جديدة في أيام الإجازة (الجمعة والسبت)\nيمكنك مراجعة التقييمات السابقة والتقارير');
    return;
  }
  
  await selectStudent(studentId, studentName);
  showNewAssessment();
};

window.selectStudentAndShowReports = async function(studentId, studentName) {
  closeAllStudentMenus();
  await selectStudent(studentId, studentName);
  
  setTimeout(() => {
    showPastReports();
  }, 100);
};

window.selectStudentAndShowExam = async function(studentId, studentName) {
  closeAllStudentMenus();
  await selectStudent(studentId, studentName);
  
  setTimeout(() => {
    showMonthlyExam();
  }, 100);
};

window.selectStudentAndShowAttendance = async function(studentId, studentName) {
  closeAllStudentMenus();
  await selectStudent(studentId, studentName);
  
  setTimeout(() => {
    showStudentAttendanceReport();
  }, 100);
};

window.selectStudentAndShowStruggles = async function(studentId, studentName) {
  closeAllStudentMenus();
  await selectStudent(studentId, studentName);
  
  setTimeout(() => {
    showStruggles();
  }, 100);
};

// Close all sections and hide close button
window.closeAllSections = function() {
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('dabtAssessmentForm').style.display = 'none';
  document.getElementById('nooraniAssessmentForm').style.display = 'none';
  document.getElementById('pastReportsSection').style.display = 'none';
  document.getElementById('strugglesSection').style.display = 'none';
  document.getElementById('monthlyExamSection').style.display = 'none';
  document.getElementById('attendanceReportSection').style.display = 'none';
  
  // Hide close button
  const closeBtn = document.getElementById('closeSectionBtn');
  if (closeBtn) closeBtn.style.display = 'none';
  
  // Scroll back to student selection
  document.getElementById('teacherStudentActions').scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// Select student function
async function selectStudent(studentId, studentName) {
  currentTeacherStudentId = studentId;
  currentTeacherStudentName = studentName;
  
  // Reset assessment form for new student
  resetAssessmentForm();
  
  // Load full student data including level
  try {
    const studentDoc = await getDoc(doc(db, 'users', studentId));
    if (studentDoc.exists()) {
      currentTeacherStudentData = studentDoc.data();
      console.log('📋 Student Level:', currentTeacherStudentData.level);
    }
  } catch (error) {
    console.error('Error loading student data:', error);
    currentTeacherStudentData = null;
  }
  
  // Show student actions section
  document.getElementById('teacherStudentActions').style.display = 'block';
  
  // Student name and scores now shown in individual sections (like past reports card)
  
  // Load student data
  loadStudentMonthlyScore(studentId);
  
  // Scroll to actions
  document.getElementById('teacherStudentActions').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Show student info modal
async function showStudentInfoModal(studentId, studentName) {
  try {
    // Get student data
    const studentDoc = await getDoc(doc(db, 'users', studentId));
    
    if (!studentDoc.exists()) {
      alert('لم يتم العثور على بيانات الطالب');
      return;
    }
    
    const studentData = studentDoc.data();
    
    // Level badge
    let levelText = '';
    let levelColor = '';
    if (studentData.level === 'hifz') {
      levelText = '📚 حفظ';
      levelColor = '#667eea';
    } else if (studentData.level === 'dabt') {
      levelText = '✨ ضبط';
      levelColor = '#f5576c';
    } else if (studentData.level === 'noorani') {
      levelText = '🌟 القاعدة النورانية';
      levelColor = '#feca57';
    } else {
      levelText = studentData.level || 'غير محدد';
      levelColor = '#999';
    }
    
    // Format birth date
    let birthDateFormatted = 'غير محدد';
    if (studentData.birthDate) {
      const birthDate = new Date(studentData.birthDate);
      birthDateFormatted = birthDate.toLocaleDateString('ar-SA');
    }
    
    // Create modal
    const modal = document.createElement('div');
    modal.id = 'studentInfoModal';
    modal.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 10000; padding: 20px; overflow-y: auto;';
    
    modal.innerHTML = `
      <div style="background: white; border-radius: 20px; max-width: 600px; width: 100%; max-height: 90vh; overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 25px; border-radius: 20px 20px 0 0; position: sticky; top: 0; z-index: 1;">
          <h3 style="margin: 0; font-size: 22px; display: flex; align-items: center; gap: 10px;">
            ℹ️ معلومات الطالب
          </h3>
        </div>
        
        <div style="padding: 30px;">
          <!-- Student Name & ID -->
          <div style="text-align: center; margin-bottom: 25px; padding-bottom: 20px; border-bottom: 2px solid #f0f0f0;">
            <h2 style="margin: 0 0 10px 0; color: #333; font-size: 24px;">${studentData.name || 'غير محدد'}</h2>
            <span style="background: #f0f0f0; padding: 6px 15px; border-radius: 15px; color: #666; font-size: 14px; font-weight: bold;">${studentId}</span>
          </div>
          
          <!-- Info Grid -->
          <div style="display: grid; gap: 18px;">
            <!-- Level -->
            <div class="info-row">
              <div style="display: flex; align-items: center; justify-content: space-between; padding: 15px; background: #f8f9fa; border-radius: 12px;">
                <span style="color: #666; font-weight: bold; font-size: 15px;">📖 المستوى</span>
                <span style="background: ${levelColor}; color: white; padding: 6px 15px; border-radius: 15px; font-size: 14px; font-weight: bold;">${levelText}</span>
              </div>
            </div>
            
            <!-- Birth Date -->
            <div class="info-row">
              <div style="display: flex; align-items: center; justify-content: space-between; padding: 15px; background: #f8f9fa; border-radius: 12px;">
                <span style="color: #666; font-weight: bold; font-size: 15px;">🎂 تاريخ الميلاد</span>
                <span style="color: #333; font-size: 15px;">${birthDateFormatted}</span>
              </div>
            </div>
            
            <!-- Age -->
            <div class="info-row">
              <div style="display: flex; align-items: center; justify-content: space-between; padding: 15px; background: #f8f9fa; border-radius: 12px;">
                <span style="color: #666; font-weight: bold; font-size: 15px;">👤 العمر</span>
                <span style="color: #333; font-size: 15px; font-weight: bold;">${studentData.age || '-'} سنة</span>
              </div>
            </div>
            
            <!-- National ID -->
            ${studentData.nationalId ? `
            <div class="info-row">
              <div style="display: flex; align-items: center; justify-content: space-between; padding: 15px; background: #f8f9fa; border-radius: 12px;">
                <span style="color: #666; font-weight: bold; font-size: 15px;">🆔 رقم الهوية</span>
                <span style="color: #333; font-size: 15px;">${studentData.nationalId}</span>
              </div>
            </div>
            ` : ''}
            
            <!-- Student Phone -->
            ${studentData.studentPhone ? `
            <div class="info-row">
              <div style="padding: 15px; background: #f8f9fa; border-radius: 12px;">
                <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                  <span style="color: #666; font-weight: bold; font-size: 15px;">📱 جوال الطالب</span>
                  <span style="color: #333; font-size: 15px; font-weight: bold;">${studentData.studentPhone}</span>
                </div>
                <div style="display: flex; gap: 10px;">
                  <a href="tel:${studentData.studentPhone}" style="flex: 1; text-align: center; padding: 10px; background: #25D366; color: white; text-decoration: none; border-radius: 8px; font-size: 14px; font-weight: bold; display: flex; align-items: center; justify-content: center; gap: 5px;">
                    📞 اتصال
                  </a>
                  <a href="https://wa.me/966${studentData.studentPhone.replace(/^0/, '')}" target="_blank" style="flex: 1; text-align: center; padding: 10px; background: #25D366; color: white; text-decoration: none; border-radius: 8px; font-size: 14px; font-weight: bold; display: flex; align-items: center; justify-content: center; gap: 5px;">
                    💬 واتساب
                  </a>
                </div>
              </div>
            </div>
            ` : ''}
            
            <!-- Guardian Phone -->
            <div class="info-row">
              <div style="padding: 15px; background: #f8f9fa; border-radius: 12px;">
                <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                  <span style="color: #666; font-weight: bold; font-size: 15px;">📞 جوال ولي الأمر</span>
                  <span style="color: #333; font-size: 15px; font-weight: bold;">${studentData.guardianPhone || 'غير محدد'}</span>
                </div>
                ${studentData.guardianPhone ? `
                <div style="display: flex; gap: 10px;">
                  <a href="tel:${studentData.guardianPhone}" style="flex: 1; text-align: center; padding: 10px; background: #007bff; color: white; text-decoration: none; border-radius: 8px; font-size: 14px; font-weight: bold; display: flex; align-items: center; justify-content: center; gap: 5px;">
                    📞 اتصال
                  </a>
                  <a href="https://wa.me/966${studentData.guardianPhone.replace(/^0/, '')}" target="_blank" style="flex: 1; text-align: center; padding: 10px; background: #25D366; color: white; text-decoration: none; border-radius: 8px; font-size: 14px; font-weight: bold; display: flex; align-items: center; justify-content: center; gap: 5px;">
                    💬 واتساب
                  </a>
                </div>
                ` : ''}
              </div>
            </div>
            
            <!-- Registration Date -->
            ${studentData.registrationDateHijri ? `
            <div class="info-row">
              <div style="display: flex; align-items: center; justify-content: space-between; padding: 15px; background: #f8f9fa; border-radius: 12px;">
                <span style="color: #666; font-weight: bold; font-size: 15px;">📅 تاريخ التسجيل</span>
                <span style="color: #333; font-size: 14px;">${studentData.registrationDateHijri}</span>
              </div>
            </div>
            ` : ''}
            
            <!-- Monthly Score & Rank -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-top: 10px;">
              <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #51cf66 0%, #2d7a44 100%); border-radius: 12px; color: white;">
                <div style="font-size: 14px; opacity: 0.9; margin-bottom: 8px;">الدرجة الشهرية</div>
                <div style="font-size: 28px; font-weight: bold;">${studentData.monthlyScore || 0}</div>
              </div>
              <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #ffd43b 0%, #fab005 100%); border-radius: 12px; color: white;">
                <div style="font-size: 14px; opacity: 0.9; margin-bottom: 8px;">الترتيب</div>
                <div style="font-size: 28px; font-weight: bold;">#${studentData.rank || '-'}</div>
              </div>
            </div>
          </div>
          
          <!-- Close Button -->
          <div style="text-align: center; margin-top: 30px;">
            <button onclick="closeStudentInfoModal()" 
              style="background: #6c757d; color: white; padding: 12px 40px; border: none; border-radius: 10px; font-size: 16px; font-weight: bold; cursor: pointer; font-family: inherit;">
              إغلاق
            </button>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Add to history for back button
    window.pushModalToHistory('studentInfoModal');
    
  } catch (error) {
    console.error('Error loading student info:', error);
    alert('حدث خطأ في تحميل معلومات الطالب');
  }
}

// Close student info modal
window.closeStudentInfoModal = function() {
  const modal = document.getElementById('studentInfoModal');
  if (modal) {
    modal.remove();
  }
  
  // Go back in history if modal was in stack
  if (window.modalStack && window.modalStack.includes('studentInfoModal')) {
    history.back();
  }
};

// Toggle absent mode
window.toggleAbsentMode = function() {
  const studentStatus = document.querySelector('input[name="studentStatus"]:checked').value;
  const fieldsContainer = document.getElementById('assessmentFieldsContainer');
  const excuseTypeContainer = document.getElementById('excuseTypeContainer');
  const recitationTypeContainer = document.getElementById('recitationTypeContainer');
  
  if (studentStatus === 'absent') {
    fieldsContainer.style.display = 'none';
    excuseTypeContainer.style.display = 'block';
    if (recitationTypeContainer) {
      recitationTypeContainer.style.display = 'none';
    }
    // Reset excuse type selection to default (withExcuse)
    const withExcuseRadio = document.querySelector('input[name="excuseType"][value="withExcuse"]');
    if (withExcuseRadio) {
      withExcuseRadio.checked = true;
      updateExcuseTypeSelection();
    }
  } else {
    fieldsContainer.style.display = 'block';
    excuseTypeContainer.style.display = 'none';
    if (recitationTypeContainer) {
      recitationTypeContainer.style.display = 'block';
    }
  }
};

// Update excuse type selection appearance
window.updateExcuseTypeSelection = function() {
  const selectedValue = document.querySelector('input[name="excuseType"]:checked')?.value;
  const withExcuseLabel = document.getElementById('withExcuseLabel');
  const withoutExcuseLabel = document.getElementById('withoutExcuseLabel');
  
  if (!withExcuseLabel || !withoutExcuseLabel) return;
  
  if (selectedValue === 'withExcuse') {
    // بعذر محدد - خلفية خضراء
    withExcuseLabel.style.background = '#28a745';
    withExcuseLabel.querySelector('span').style.color = 'white';
    
    // بدون عذر غير محدد - خلفية بيضاء
    withoutExcuseLabel.style.background = 'white';
    withoutExcuseLabel.querySelector('span').style.color = '#dc3545';
  } else {
    // بدون عذر محدد - خلفية حمراء
    withoutExcuseLabel.style.background = '#dc3545';
    withoutExcuseLabel.querySelector('span').style.color = 'white';
    
    // بعذر غير محدد - خلفية بيضاء
    withExcuseLabel.style.background = 'white';
    withExcuseLabel.querySelector('span').style.color = '#dc3545';
  }
};

// Show new assessment form
window.showNewAssessment = async function() {
  // Check if today is Friday (5) or Saturday (6) - Weekend days
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0=Sunday, 5=Friday, 6=Saturday
  
  if (dayOfWeek === 5 || dayOfWeek === 6) {
    const dayName = dayOfWeek === 5 ? 'الجمعة' : 'السبت';
    alert(`⚠️ تنبيه\n\nاليوم ${dayName} وهو يوم إجازة.\n\nأيام الدراسة من الأحد إلى الخميس فقط.\n\nلا يمكن إضافة تقييمات في أيام الإجازة.`);
    return; // Stop execution
  }
  
  // Check student level and show appropriate form
  const studentLevel = currentTeacherStudentData?.level || 'hifz'; // Default to hifz if not set
  
  console.log('🎯 Opening assessment form for level:', studentLevel);
  
  // Hide all forms first
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('dabtAssessmentForm').style.display = 'none';
  document.getElementById('nooraniAssessmentForm').style.display = 'none';
  document.getElementById('pastReportsSection').style.display = 'none';
  document.getElementById('strugglesSection').style.display = 'none';
  document.getElementById('monthlyExamSection').style.display = 'none';
  document.getElementById('attendanceReportSection').style.display = 'none';
  
  // Show the appropriate form based on student level
  if (studentLevel === 'hifz') {
    // Show Hifz form (current default form)
    document.getElementById('newAssessmentForm').style.display = 'block';
    
    // Reset scores for hifz form
    scores = {
      asrPrayer: 5,
      lesson: 5,
      lessonSide: 5,
      revision: 5,
      reading: 5,
      behavior: 5
    };
    
    updateScoreDisplays();
    populateSurahSelects();
    
    // Restore last form data for this student (with await since it's async now)
    await restoreStudentFormData();
    
    // 🎯 Load smart revision tracking data
    await loadSmartRevisionTracking();
    
    // 🔒 Check and apply lesson field lock if needed
    await checkAndApplyLessonLock();
    
    document.getElementById('teacherStatus').textContent = '';
    updateStruggleIndicator();
    
  } else if (studentLevel === 'dabt') {
    // Show Dabt form (will be created later)
    const dabtForm = document.getElementById('dabtAssessmentForm');
    if (dabtForm) {
      dabtForm.style.display = 'block';
      // Initialize dabt form (will add this later)
      console.log('📝 Dabt form opened');
    } else {
      alert('⚠️ نموذج الضبط قيد التطوير\nسيتم إضافته قريباً');
      document.getElementById('newAssessmentForm').style.display = 'block';
    }
    
  } else if (studentLevel === 'noorani') {
    // Show Noorani form (will be created later)
    const nooraniForm = document.getElementById('nooraniAssessmentForm');
    if (nooraniForm) {
      nooraniForm.style.display = 'block';
      // Initialize noorani form (will add this later)
      console.log('📝 Noorani form opened');
    } else {
      alert('⚠️ نموذج القاعدة النورانية قيد التطوير\nسيتم إضافته قريباً');
      document.getElementById('newAssessmentForm').style.display = 'block';
    }
    
  } else {
    // Unknown level - default to hifz
    console.warn('⚠️ Unknown student level:', studentLevel);
    document.getElementById('newAssessmentForm').style.display = 'block';
    
    scores = {
      asrPrayer: 5,
      lesson: 5,
      lessonSide: 5,
      revision: 5,
      reading: 5,
      behavior: 5
    };
    
    updateScoreDisplays();
    populateSurahSelects();
    document.getElementById('teacherLessonSideText').value = '';
    document.getElementById('teacherStatus').textContent = '';
    updateStruggleIndicator();
  }
};

// Populate Surah dropdowns
function populateSurahSelects() {
  const selects = [
    'lessonSurahFrom', 'revisionSurahFrom', 'lessonSurahTo', 'revisionSurahTo'
  ];
  
  selects.forEach(selectId => {
    const select = document.getElementById(selectId);
    if (select) {
      select.innerHTML = '<option value="">-- اختر السورة --</option>';
      quranSurahs.forEach(surah => {
        const opt = document.createElement('option');
        opt.value = surah.number;
        opt.textContent = `${surah.number}. ${surah.name}`;
        opt.dataset.verses = surah.verses;
        select.appendChild(opt);
      });
    }
  });
}

// Update verse options based on selected surah
window.updateVerseOptions = function(surahSelectId, verseSelectId) {
  const surahSelect = document.getElementById(surahSelectId);
  const verseSelect = document.getElementById(verseSelectId);
  
  if (!surahSelect || !verseSelect) return;
  
  const selectedOption = surahSelect.options[surahSelect.selectedIndex];
  const maxVerses = parseInt(selectedOption.dataset.verses) || 0;
  
  verseSelect.innerHTML = '<option value="">-- رقم الآية --</option>';
  
  for (let i = 1; i <= maxVerses; i++) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = i;
    verseSelect.appendChild(opt);
  }
};

// Storage for each student's last form data (persistent in localStorage)
const studentFormDataCache = {};

// Load student's last assessment data from database
async function loadLastAssessmentData(studentId) {
  try {
    // Get the most recent assessment for this student
    const reportsRef = collection(db, 'studentProgress', studentId, 'dailyReports');
    const q = query(reportsRef, orderBy('date', 'desc'), limit(1));
    const querySnapshot = await getDocs(q);
    
    if (!querySnapshot.empty) {
      const lastReport = querySnapshot.docs[0].data();
      console.log('📖 Last assessment found:', lastReport);
      
      // Extract the data we need
      return {
        // Lesson data
        lessonSurahFrom: lastReport.lessonSurahFrom,
        lessonVerseFrom: lastReport.lessonVerseFrom,
        lessonSurahTo: lastReport.lessonSurahTo,
        lessonVerseTo: lastReport.lessonVerseTo,
        lessonSurahFromName: lastReport.lessonSurahFromName,
        lessonSurahToName: lastReport.lessonSurahToName,
        
        // Revision data
        revisionSurahFrom: lastReport.revisionSurahFrom,
        revisionVerseFrom: lastReport.revisionVerseFrom,
        revisionSurahTo: lastReport.revisionSurahTo,
        revisionVerseTo: lastReport.revisionVerseTo,
        revisionSurahFromName: lastReport.revisionSurahFromName,
        revisionSurahToName: lastReport.revisionSurahToName,
        
        // Lesson side
        lessonSideText: lastReport.lessonSideText,
        
        // Reading data
        readingSurahFrom: lastReport.readingSurahFrom,
        readingVerseFrom: lastReport.readingVerseFrom,
        readingSurahTo: lastReport.readingSurahTo,
        readingVerseTo: lastReport.readingVerseTo,
        readingSurahFromName: lastReport.readingSurahFromName,
        readingSurahToName: lastReport.readingSurahToName,
        
        // Date of last assessment
        lastAssessmentDate: lastReport.gregorianDate || lastReport.dateId
      };
    }
    
    return null;
  } catch (error) {
    console.error('❌ Error loading last assessment:', error);
    return null;
  }
}

// Restore form data for current student
async function restoreStudentFormData() {
  if (!currentTeacherStudentId) return;
  
  // First, try to get from cache (in-session data)
  let cachedData = studentFormDataCache[currentTeacherStudentId];
  
  // If not in cache, try localStorage
  if (!cachedData) {
    const storageKey = `lastAssessment_${currentTeacherStudentId}`;
    const storedData = localStorage.getItem(storageKey);
    if (storedData) {
      try {
        cachedData = JSON.parse(storedData);
        console.log('💾 Loaded from localStorage:', cachedData);
      } catch (e) {
        console.error('❌ Error parsing localStorage data:', e);
      }
    }
  }
  
  // If still no data, load from database
  if (!cachedData) {
    cachedData = await loadLastAssessmentData(currentTeacherStudentId);
    if (cachedData) {
      // Save to localStorage for faster access next time
      const storageKey = `lastAssessment_${currentTeacherStudentId}`;
      localStorage.setItem(storageKey, JSON.stringify(cachedData));
      console.log('📥 Loaded from database and saved to localStorage');
    }
  }
  
  if (cachedData) {
    console.log('✅ Restoring cached data for student:', currentTeacherStudentId, cachedData);
    
    // Show last assessment info if available
    if (cachedData.lastAssessmentDate) {
      const lastDateElement = document.getElementById('lastAssessmentInfo');
      if (lastDateElement) {
        // Convert Gregorian date to Hijri
        const dateObj = new Date(cachedData.lastAssessmentDate);
        const year = dateObj.getFullYear();
        const month = dateObj.getMonth() + 1;
        const day = dateObj.getDate();
        
        // Get Hijri date using the accurate conversion function
        const hijriDate = gregorianToHijri(year, month, day);
        let formattedHijriDate = '';
        
        if (hijriDate) {
          formattedHijriDate = formatHijriDate(hijriDate.year, hijriDate.month, hijriDate.day);
        } else {
          // Fallback to Gregorian if Hijri conversion fails
          formattedHijriDate = dateObj.toLocaleDateString('ar-SA');
        }
        
        lastDateElement.textContent = `📅 آخر تقييم: ${formattedHijriDate}`;
        lastDateElement.style.display = 'block';
        lastDateElement.style.color = '#666';
        lastDateElement.style.fontSize = '13px';
        lastDateElement.style.marginTop = '10px';
        lastDateElement.style.padding = '8px';
        lastDateElement.style.background = '#f0f7ff';
        lastDateElement.style.borderRadius = '6px';
        lastDateElement.style.border = '1px solid #b3d9ff';
      }
    }
    
    // Use setTimeout to ensure dropdowns are populated first
    setTimeout(() => {
      // Restore lesson surah and verse
      if (cachedData.lessonSurahFrom) {
        document.getElementById('lessonSurahFrom').value = cachedData.lessonSurahFrom;
        updateVerseOptions('lessonSurahFrom', 'lessonVerseFrom');
        
        // Wait for verses to populate
        setTimeout(() => {
          if (cachedData.lessonVerseFrom) {
            document.getElementById('lessonVerseFrom').value = cachedData.lessonVerseFrom;
          }
        }, 50);
      }
      
      if (cachedData.lessonSurahTo) {
        document.getElementById('lessonSurahTo').value = cachedData.lessonSurahTo;
        updateVerseOptions('lessonSurahTo', 'lessonVerseTo');
        
        setTimeout(() => {
          if (cachedData.lessonVerseTo) {
            document.getElementById('lessonVerseTo').value = cachedData.lessonVerseTo;
          }
        }, 50);
      }
      
      // Restore revision surah and verse
      if (cachedData.revisionSurahFrom) {
        document.getElementById('revisionSurahFrom').value = cachedData.revisionSurahFrom;
        updateVerseOptions('revisionSurahFrom', 'revisionVerseFrom');
        
        setTimeout(() => {
          if (cachedData.revisionVerseFrom) {
            document.getElementById('revisionVerseFrom').value = cachedData.revisionVerseFrom;
          }
        }, 50);
      }
      
      if (cachedData.revisionSurahTo) {
        document.getElementById('revisionSurahTo').value = cachedData.revisionSurahTo;
        updateVerseOptions('revisionSurahTo', 'revisionVerseTo');
        
        setTimeout(() => {
          if (cachedData.revisionVerseTo) {
            document.getElementById('revisionVerseTo').value = cachedData.revisionVerseTo;
          }
        }, 50);
      }
      
      // Restore lesson side text
      if (cachedData.lessonSideText) {
        document.getElementById('teacherLessonSideText').value = cachedData.lessonSideText;
      }
      
      // Restore reading data if exists
      if (cachedData.readingSurahFrom) {
        const readingSurahFromEl = document.getElementById('readingSurahFrom');
        if (readingSurahFromEl) {
          readingSurahFromEl.value = cachedData.readingSurahFrom;
          updateVerseOptions('readingSurahFrom', 'readingVerseFrom');
          
          setTimeout(() => {
            if (cachedData.readingVerseFrom) {
              document.getElementById('readingVerseFrom').value = cachedData.readingVerseFrom;
            }
          }, 50);
        }
      }
      
      if (cachedData.readingSurahTo) {
        const readingSurahToEl = document.getElementById('readingSurahTo');
        if (readingSurahToEl) {
          readingSurahToEl.value = cachedData.readingSurahTo;
          updateVerseOptions('readingSurahTo', 'readingVerseTo');
          
          setTimeout(() => {
            if (cachedData.readingVerseTo) {
              document.getElementById('readingVerseTo').value = cachedData.readingVerseTo;
            }
          }, 50);
        }
      }
    }, 100);
  } else {
    // Clear form if no cached data for this student
    console.log('🆕 No cached data for student:', currentTeacherStudentId);
    
    // Hide last assessment info
    const lastDateElement = document.getElementById('lastAssessmentInfo');
    if (lastDateElement) {
      lastDateElement.style.display = 'none';
    }
    
    document.getElementById('lessonSurahFrom').value = '';
    document.getElementById('lessonVerseFrom').innerHTML = '<option value="">-- رقم الآية --</option>';
    document.getElementById('lessonSurahTo').value = '';
    document.getElementById('lessonVerseTo').innerHTML = '<option value="">-- رقم الآية --</option>';
    document.getElementById('revisionSurahFrom').value = '';
    document.getElementById('revisionVerseFrom').innerHTML = '<option value="">-- رقم الآية --</option>';
    document.getElementById('revisionSurahTo').value = '';
    document.getElementById('revisionVerseTo').innerHTML = '<option value="">-- رقم الآية --</option>';
    document.getElementById('teacherLessonSideText').value = '';
  }
}

// Save current form data for this student (both in memory and localStorage)
window.saveStudentFormData = function() {
  if (!currentTeacherStudentId) return;
  
  const today = new Date();
  const formData = {
    lessonSurahFrom: document.getElementById('lessonSurahFrom').value,
    lessonVerseFrom: document.getElementById('lessonVerseFrom').value,
    lessonSurahTo: document.getElementById('lessonSurahTo').value,
    lessonVerseTo: document.getElementById('lessonVerseTo').value,
    revisionSurahFrom: document.getElementById('revisionSurahFrom').value,
    revisionVerseFrom: document.getElementById('revisionVerseFrom').value,
    revisionSurahTo: document.getElementById('revisionSurahTo').value,
    revisionVerseTo: document.getElementById('revisionVerseTo').value,
    lessonSideText: document.getElementById('teacherLessonSideText').value,
    lastAssessmentDate: today.toISOString().split('T')[0] // Save current date
  };
  
  // Save in session cache
  studentFormDataCache[currentTeacherStudentId] = formData;
  
  // Save in localStorage for persistence
  const storageKey = `lastAssessment_${currentTeacherStudentId}`;
  localStorage.setItem(storageKey, JSON.stringify(formData));
  
  console.log('💾 Saved form data for student:', currentTeacherStudentId, formData);
};

// ==========================================
// نظام تتبع المراجعة الذكي (Smart Revision Tracking System)
// ==========================================

/**
 * حساب نطاق المراجعة بناءً على درس الطالب الحالي ومستواه
 * @param {number} lessonSurahNumber - رقم سورة الدرس الحالي
 * @param {string} studentLevel - مستوى الطالب ('hifz' أو 'dabt')
 * @returns {object} نطاق المراجعة {start, end, totalSurahs}
 */
function calculateRevisionRange(lessonSurahNumber, studentLevel = 'hifz') {
  if (studentLevel === 'hifz') {
    // حفظ عكسي: من الدرس → الناس (نزولاً)
    return {
      start: lessonSurahNumber,
      end: 114, // الناس
      totalSurahs: (114 - lessonSurahNumber + 1),
      direction: 'reverse' // عكسي
    };
  } else {
    // ضبط ترتيبي: من الفاتحة → الدرس (صعوداً)
    return {
      start: 1, // الفاتحة
      end: lessonSurahNumber,
      totalSurahs: lessonSurahNumber,
      direction: 'forward' // ترتيبي
    };
  }
}

/**
 * حساب السور المكتملة من نقطة بداية لنقطة نهاية
 * @param {number} fromSurah - السورة البداية
 * @param {number} fromAyah - الآية البداية
 * @param {number} toSurah - السورة النهاية
 * @param {number} toAyah - الآية النهاية
 * @returns {array} قائمة أرقام السور المكتملة
 */
function getCompletedSurahs(fromSurah, fromAyah, toSurah, toAyah) {
  const completedSurahs = [];
  
  // إذا كانت نفس السورة
  if (fromSurah === toSurah) {
    const surahData = quranSurahs.find(s => s.number === fromSurah);
    if (surahData && fromAyah === 1 && toAyah === surahData.verses) {
      completedSurahs.push(fromSurah);
    }
    return completedSurahs;
  }
  
  // السورة الأولى
  const firstSurahData = quranSurahs.find(s => s.number === fromSurah);
  if (firstSurahData && fromAyah === 1) {
    completedSurahs.push(fromSurah);
  }
  
  // السور بينهما
  for (let i = fromSurah + 1; i < toSurah; i++) {
    completedSurahs.push(i);
  }
  
  // السورة الأخيرة
  const lastSurahData = quranSurahs.find(s => s.number === toSurah);
  if (lastSurahData && toAyah === lastSurahData.verses) {
    completedSurahs.push(toSurah);
  }
  
  return completedSurahs;
}

/**
 * جمع كل السور المراجعة من تقارير متعددة
 * @param {array} reports - قائمة التقارير اليومية
 * @returns {Set} مجموعة فريدة من أرقام السور المكتملة
 */
function aggregateCompletedSurahs(reports) {
  const allCompletedSurahs = new Set();
  
  for (const report of reports) {
    if (report.revisionCompletedSurahs && Array.isArray(report.revisionCompletedSurahs)) {
      report.revisionCompletedSurahs.forEach(s => allCompletedSurahs.add(s));
    }
  }
  
  return allCompletedSurahs;
}

/**
 * حساب نسبة التقدم في المراجعة
 * @param {Set} completedSurahs - السور المكتملة
 * @param {object} revisionRange - نطاق المراجعة
 * @returns {number} النسبة المئوية (0-100)
 */
function calculateRevisionProgress(completedSurahs, revisionRange) {
  const completedCount = completedSurahs.size;
  const totalRequired = revisionRange.totalSurahs;
  
  if (totalRequired === 0) return 100; // لا يوجد مراجعة مطلوبة
  
  return Math.round((completedCount / totalRequired) * 100);
}

/**
 * جلب اللفات المكتملة يدوياً من Firebase
 * @param {string} studentId - معرف الطالب
 * @returns {Promise<Array>} قائمة اللفات المكتملة يدوياً
 */
async function getManualLoopCompletions(studentId) {
  if (!studentId) return [];
  
  try {
    const completionsRef = collection(db, 'studentProgress', studentId, 'loopCompletions');
    const completionsSnap = await getDocs(completionsRef);
    
    const completions = [];
    completionsSnap.forEach(doc => {
      completions.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    return completions.sort((a, b) => a.loopNumber - b.loopNumber);
  } catch (error) {
    console.error('❌ Error fetching manual loop completions:', error);
    return [];
  }
}

/**
 * كشف ما إذا بدأت لفة جديدة وتتبع تاريخ اللفات
 * @param {array} reports - التقارير مرتبة حسب التاريخ (من الأحدث للأقدم)
 * @param {object} initialRevisionRange - نطاق المراجعة الأولي
 * @param {string} studentLevel - مستوى الطالب
 * @returns {Promise<number>} رقم اللفة الحالية
 */
async function detectRevisionLoop(reports, initialRevisionRange, studentLevel) {
  if (!reports || reports.length === 0 || !initialRevisionRange) return 1;
  
  let currentLoop = 1;
  const completedInLoop = new Set();
  const loopsHistory = []; // تاريخ اللفات
  
  // التحقق من اللفات المكتملة يدوياً
  const manualCompletions = await getManualLoopCompletions(currentTeacherStudentId);
  console.log('🔍 Manual loop completions found:', manualCompletions);
  
  // إذا كانت هناك لفات مكتملة يدوياً، نبدأ من اللفة التالية
  if (manualCompletions.length > 0) {
    const maxManualLoop = Math.max(...manualCompletions.map(c => c.loopNumber));
    currentLoop = maxManualLoop + 1;
    console.log(`✅ Starting from loop ${currentLoop} (${maxManualLoop} loops completed manually)`);
    return currentLoop;
  }
  
  // حساب النطاق للفة الأولى من أول مراجعة التي تحتوي على سور مكتملة
  let firstLoopRange = initialRevisionRange;
  let firstRevisionSurah = null;
  
  for (let i = reports.length - 1; i >= 0; i--) {
    const report = reports[i];
    if (report.revisionSurahFrom && 
        report.revisionCompletedSurahs && 
        report.revisionCompletedSurahs.length > 0) {
      firstRevisionSurah = parseInt(report.revisionSurahFrom);
      break;
    }
  }
  
  if (firstRevisionSurah) {
    if (studentLevel === 'hifz') {
      firstLoopRange = {
        start: firstRevisionSurah,
        end: 114,
        totalSurahs: (114 - firstRevisionSurah + 1),
        direction: 'reverse'
      };
    } else {
      firstLoopRange = {
        start: 1,
        end: firstRevisionSurah,
        totalSurahs: firstRevisionSurah,
        direction: 'forward'
      };
    }
  }
  
  // المرور من الأقدم للأحدث
  for (let i = reports.length - 1; i >= 0; i--) {
    const report = reports[i];
    if (!report.revisionCompletedSurahs) continue;
    
    // جمع السور في اللفة الحالية
    report.revisionCompletedSurahs.forEach(s => completedInLoop.add(s));
    
    // اختيار النطاق المناسب (اللفة الأولى من المراجعة، البقية من الدرس)
    const loopRange = currentLoop === 1 ? firstLoopRange : initialRevisionRange;
    
    // إذا اكتملت اللفة (100%)
    if (completedInLoop.size >= loopRange.totalSurahs) {
      loopsHistory.push({
        loopNumber: currentLoop,
        completedDate: report.date,
        totalSurahs: completedInLoop.size
      });
      currentLoop++;
      completedInLoop.clear(); // بداية لفة جديدة
    }
  }
  
  // حفظ تاريخ اللفات في console للمعلم
  if (loopsHistory.length > 0) {
    console.log('📜 تاريخ اللفات المكتملة:', loopsHistory);
    
    // عرض تفصيلي بتواريخ واضحة
    loopsHistory.forEach(loop => {
      const dateStr = loop.completedDate?.toDate?.() 
        ? loop.completedDate.toDate().toLocaleDateString('ar-SA')
        : loop.completedDate;
      console.log(`  ✅ اللفة ${loop.loopNumber}: ${loop.totalSurahs} سورة - تاريخ الإكمال: ${dateStr}`);
    });
  }
  
  return currentLoop;
}

/**
 * 📊 حساب عدد أيام الدراسة (بدون الجمعة والسبت)
 * Calculate business days (excluding Friday and Saturday - weekend in Saudi Arabia)
 * @param {Date} startDate - تاريخ البداية (Gregorian Date object)
 * @param {Date} endDate - تاريخ النهاية (Gregorian Date object)
 * @returns {number} عدد أيام الدراسة فقط
 */
function calculateBusinessDays(startDate, endDate) {
  // Ensure we're working with Date objects
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  // Ensure start is before end
  if (start > end) {
    return calculateBusinessDays(end, start);
  }
  
  let businessDays = 0;
  const currentDate = new Date(start);
  
  // Loop through each day
  while (currentDate <= end) {
    const dayOfWeek = currentDate.getDay();
    
    // Friday = 5, Saturday = 6 (weekend in Saudi Arabia)
    // Sunday = 0, Monday = 1, Tuesday = 2, Wednesday = 3, Thursday = 4 (working days)
    if (dayOfWeek !== 5 && dayOfWeek !== 6) {
      businessDays++;
    }
    
    // Move to next day
    currentDate.setDate(currentDate.getDate() + 1);
  }
  
  return businessDays;
}

/**
 * الحصول على تاريخ جميع اللفات المكتملة للطالب
 * @param {string} studentId - معرف الطالب
 * @returns {Promise<Array>} قائمة اللفات مع تواريخها
 */
async function getStudentLoopsHistory(studentId) {
  try {
    const reportsQuery = query(
      collection(db, 'studentProgress', studentId, 'dailyReports'),
      orderBy('date', 'asc')
    );
    const reportsSnap = await getDocs(reportsQuery);
    
    if (reportsSnap.empty) return [];
    
    const reports = reportsSnap.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(report => report.status !== 'absent');
    
    if (reports.length === 0) return [];
    
    const firstReport = reports[0];
    const lessonSurah = parseInt(firstReport.lessonSurahFrom || firstReport.lessonSurahTo);
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    const revisionRange = calculateRevisionRange(lessonSurah, studentLevel);
    
    // حساب النطاق للفة الأولى من أول مراجعة التي تحتوي على سور مكتملة
    let firstLoopRange = revisionRange;
    let firstRevisionSurah = null;
    
    for (const report of reports) {
      if (report.revisionSurahFrom && 
          report.revisionCompletedSurahs && 
          report.revisionCompletedSurahs.length > 0) {
        firstRevisionSurah = parseInt(report.revisionSurahFrom);
        break;
      }
    }
    
    if (firstRevisionSurah) {
      if (studentLevel === 'hifz') {
        firstLoopRange = {
          start: firstRevisionSurah,
          end: 114,
          totalSurahs: (114 - firstRevisionSurah + 1),
          direction: 'reverse'
        };
      } else {
        firstLoopRange = {
          start: 1,
          end: firstRevisionSurah,
          totalSurahs: firstRevisionSurah,
          direction: 'forward'
        };
      }
    }
    
    let currentLoop = 1;
    const completedInLoop = new Set();
    const loopsHistory = [];
    let loopStartDate = reports[0].date;
    
    for (const report of reports) {
      if (!report.revisionCompletedSurahs) continue;
      
      report.revisionCompletedSurahs.forEach(s => completedInLoop.add(s));
      
      // اختيار النطاق المناسب (اللفة الأولى من المراجعة، البقية من الدرس)
      const loopRange = currentLoop === 1 ? firstLoopRange : revisionRange;
      
      if (completedInLoop.size >= loopRange.totalSurahs) {
        loopsHistory.push({
          loopNumber: currentLoop,
          startDate: loopStartDate,
          completedDate: report.date,
          totalSurahs: completedInLoop.size,
          // ✅ حساب أيام الدراسة فقط (بدون الجمعة والسبت)
          daysCount: calculateBusinessDays(new Date(loopStartDate), new Date(report.date))
        });
        currentLoop++;
        completedInLoop.clear();
        loopStartDate = report.date;
      }
    }
    
    return loopsHistory;
    
  } catch (error) {
    console.error('❌ Error getting loops history:', error);
    return [];
  }
}

/**
 * تحديد آخر نقطة توقف في المراجعة
 * @param {object} lastReport - آخر تقرير مسجل
 * @returns {object} {surah, ayah} أو null
 */
function getLastRevisionPoint(lastReport) {
  if (!lastReport || !lastReport.revisionSurahTo || !lastReport.revisionVerseTo) {
    return null;
  }
  
  return {
    surah: parseInt(lastReport.revisionSurahTo),
    ayah: parseInt(lastReport.revisionVerseTo)
  };
}

/**
 * تحديد النقطة التالية المطلوبة للمراجعة
 * @param {object} lastPoint - آخر نقطة توقف {surah, ayah}
 * @param {string} direction - الاتجاه ('reverse' أو 'forward')
 * @returns {object} {surah, ayah} النقطة التالية
 */
function getNextRevisionPoint(lastPoint, direction) {
  if (!lastPoint) return null;
  
  const surahData = quranSurahs.find(s => s.number === lastPoint.surah);
  if (!surahData) return null;
  
  // إذا انتهت السورة، ننتقل للسورة التالية
  if (lastPoint.ayah === surahData.verses) {
    if (direction === 'reverse') {
      // عكسي: ننزل للسورة التالية (رقم أكبر)
      const nextSurah = lastPoint.surah + 1;
      if (nextSurah > 114) return null; // انتهت المراجعة
      return { surah: nextSurah, ayah: 1 };
    } else {
      // ترتيبي: نصعد للسورة التالية (رقم أصغر)
      const nextSurah = lastPoint.surah - 1;
      if (nextSurah < 1) return null; // انتهت المراجعة
      return { surah: nextSurah, ayah: 1 };
    }
  } else {
    // لم تنته السورة، نكمل في نفس السورة
    return { surah: lastPoint.surah, ayah: lastPoint.ayah + 1 };
  }
}

/**
 * التحقق من شروط فتح الجزء الجديد
 * @param {string} studentId - معرّف الطالب
 * @param {number} completedJuzNumber - رقم الجزء المكتمل
 * @returns {Promise<object>} {canProceed, revisionComplete, displayComplete, revisionProgress, missingDisplay}
 */
async function checkJuzCompletionRequirements(studentId, completedJuzNumber) {
  try {
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    
    // الشرط 1: فحص نسبة المراجعة
    const reportsRef = collection(db, 'studentProgress', studentId, 'dailyReports');
    const reportsQuery = query(reportsRef, orderBy('date', 'desc'), limit(50));
    const reportsSnap = await getDocs(reportsQuery);
    
    const reports = [];
    reportsSnap.forEach(doc => {
      const data = doc.data();
      reports.push(data);
    });
    
    // حساب نطاق المراجعة من آخر تقرير
    let revisionRange = null;
    let allCompletedSurahs = new Set();
    let firstRevisionSurah = null; // أول سورة مراجعة مسجلة
    
    if (reports.length > 0 && reports[0].revisionRange) {
      revisionRange = reports[0].revisionRange;
      
      // تحديد اللفة الحالية أولاً
      const currentLoop = await detectRevisionLoop(reports, revisionRange, studentLevel);
      
      // 🎯 للفة الأولى: نحتاج معرفة أول مراجعة مسجلة التي تحتوي على سور مكتملة
      if (currentLoop === 1) {
        // نبحث عن أول تقرير يحتوي على مراجعة بسور مكتملة
        for (let i = reports.length - 1; i >= 0; i--) {
          const report = reports[i];
          if (report.revisionSurahFrom && 
              report.revisionCompletedSurahs && 
              report.revisionCompletedSurahs.length > 0) {
            firstRevisionSurah = parseInt(report.revisionSurahFrom);
            break;
          }
        }
        
        // إعادة حساب النطاق من أول مراجعة مسجلة
        if (firstRevisionSurah) {
          const lessonSurah = parseInt(reports[0].lessonSurahFrom || reports[0].lessonSurahTo);
          const studentLevel = currentTeacherStudentData?.level || 'hifz';
          
          if (studentLevel === 'hifz') {
            // من أول مراجعة → الناس
            revisionRange = {
              start: firstRevisionSurah,
              end: 114,
              totalSurahs: (114 - firstRevisionSurah + 1),
              direction: 'reverse'
            };
          } else {
            // من الفاتحة → أول مراجعة
            revisionRange = {
              start: 1,
              end: firstRevisionSurah,
              totalSurahs: firstRevisionSurah,
              direction: 'forward'
            };
          }
          
          console.log('🔄 اللفة الأولى - النطاق المعدل:', revisionRange);
        }
      }
      
      // جمع كل السور المكتملة
      for (const report of reports) {
        if (report.revisionCompletedSurahs && Array.isArray(report.revisionCompletedSurahs)) {
          report.revisionCompletedSurahs.forEach(s => allCompletedSurahs.add(s));
        }
        
        // إذا اكتملت اللفة (وصلنا 100%)، نتوقف عن العد
        if (allCompletedSurahs.size >= revisionRange.totalSurahs) {
          break;
        }
      }
    }
    
    const revisionProgress = revisionRange ? 
      calculateRevisionProgress(allCompletedSurahs, revisionRange) : 100;
    
    // تحديد النسبة المطلوبة حسب اللفة (currentLoop تم حسابه أعلاه):
    // اللفة الأولى: 100% (مرونة كاملة)
    // اللفة الثانية وما بعد: 80%
    // currentLoop تم حسابه في السطر 1365، لا حاجة لإعادة الحساب
    const requiredProgress = currentLoop === 1 ? 100 : 80;
    const revisionComplete = revisionProgress >= requiredProgress;
    
    console.log('📊 Revision check:', {
      progress: revisionProgress,
      completed: allCompletedSurahs.size,
      required: revisionRange?.totalSurahs,
      currentLoop: currentLoop,
      requiredProgress: requiredProgress,
      isComplete: revisionComplete
    });
    
    // الشرط 2: فحص تسجيل العارض
    const juzDisplaysQuery = query(
      collection(db, 'juzDisplays'),
      where('studentId', '==', studentId),
      where('juzNumber', '==', completedJuzNumber),
      where('status', '==', 'completed')
    );
    const displaySnap = await getDocs(juzDisplaysQuery);
    
    const displayComplete = !displaySnap.empty && 
      displaySnap.docs[0].data().displayDate !== null;
    
    console.log('👁️ Display check:', {
      found: !displaySnap.empty,
      hasDate: displayComplete
    });
    
    return {
      canProceedToNextJuz: revisionComplete && displayComplete,
      revisionMet: revisionComplete,
      viewerDisplayMet: displayComplete,
      revisionProgress: revisionProgress,
      currentLoop: currentLoop,
      requiredProgress: requiredProgress,
      missingRevision: revisionRange ? (revisionRange.totalSurahs - allCompletedSurahs.size) : 0,
      completedSurahs: Array.from(allCompletedSurahs),
      displayDate: displayComplete ? displaySnap.docs[0].data().displayDate : null
    };
    
  } catch (error) {
    console.error('❌ Error checking juz completion requirements:', error);
    return {
      canProceed: false,
      revisionComplete: false,
      displayComplete: false,
      revisionProgress: 0,
      error: error.message
    };
  }
}

/**
 * تحميل بيانات المراجعة الذكية وتحديد النقطة التالية تلقائياً
 * يتم استدعاؤها عند فتح نموذج التقييم
 */
async function loadSmartRevisionTracking() {
  try {
    console.log('🎯 Loading smart revision tracking...');
    
    if (!currentTeacherStudentId) {
      console.warn('⚠️ No student selected');
      return;
    }
    
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    
    // جلب آخر 10 تقارير
    const reportsQuery = query(
      collection(db, 'studentProgress', currentTeacherStudentId, 'dailyReports'),
      orderBy('date', 'desc'),
      limit(10)
    );
    const reportsSnap = await getDocs(reportsQuery);
    
    if (reportsSnap.empty) {
      console.log('📋 No previous reports - new student');
      return;
    }
    
    // تصفية التقارير: نستبعد الغيابات (status: 'absent')
    const reports = reportsSnap.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(report => report.status !== 'absent'); // تجاهل الغيابات
    
    // إذا لا يوجد تقرير حقيقي (كلها غيابات)
    if (reports.length === 0) {
      console.log('📋 No real reports - only absences');
      return;
    }
    
    // الحصول على آخر تقرير حقيقي
    const lastReport = reports[0];
    console.log('📄 Last report:', lastReport);
    
    // الحصول على نقطة المراجعة الأخيرة
    const lastPoint = getLastRevisionPoint(lastReport);
    
    if (!lastPoint) {
      console.log('⚠️ No revision data in last report');
      return;
    }
    
    console.log('📍 Last revision point:', lastPoint);
    
    // التحقق من اكتمال اللفة بناءً على التقدم الفعلي وليس فقط الوصول للنهاية
    // جلب التقدم الحقيقي
    const lessonSurah = parseInt(lastReport.lessonSurahFrom || lastReport.lessonSurahTo);
    if (lessonSurah) {
      const tempRange = calculateRevisionRange(lessonSurah, studentLevel);
      const currentLoop = await detectRevisionLoop(reports, tempRange, studentLevel);
      
      // حساب النطاق الفعلي للفة الحالية
      let actualRange = tempRange;
      if (currentLoop === 1) {
        // اللفة الأولى: من أول مراجعة التي تحتوي على سور مكتملة
        let firstRevisionSurah = null;
        for (let i = reports.length - 1; i >= 0; i--) {
          const report = reports[i];
          if (report.revisionSurahFrom && 
              report.revisionCompletedSurahs && 
              report.revisionCompletedSurahs.length > 0) {
            firstRevisionSurah = parseInt(report.revisionSurahFrom);
            break;
          }
        }
        
        if (firstRevisionSurah) {
          if (studentLevel === 'hifz') {
            actualRange = {
              start: firstRevisionSurah,
              end: 114,
              totalSurahs: (114 - firstRevisionSurah + 1),
              direction: 'reverse'
            };
          } else {
            actualRange = {
              start: 1,
              end: firstRevisionSurah,
              totalSurahs: firstRevisionSurah,
              direction: 'forward'
            };
          }
        }
      }
      
      // جمع السور المكتملة
      const completedSurahs = new Set();
      for (const report of reports) {
        if (report.revisionCompletedSurahs && Array.isArray(report.revisionCompletedSurahs)) {
          report.revisionCompletedSurahs.forEach(s => completedSurahs.add(s));
        }
      }
      
      const progress = calculateRevisionProgress(completedSurahs, actualRange);
      console.log(`📊 Actual progress: ${progress}% (${completedSurahs.size}/${actualRange.totalSurahs})`);
      
      // اكتملت اللفة إذا وصلت 100%
      if (progress >= 100) {
        console.log('✅ Revision cycle complete! Starting new loop...');
        
        // عرض رسالة توجيهية
        const statusDiv = document.getElementById('teacherStatus');
        if (statusDiv) {
          statusDiv.innerHTML = `
            <div style="background: #d3f9d8; border: 1px solid #51cf66; padding: 12px; border-radius: 8px; margin: 10px 0;">
              <div style="font-weight: bold; color: #2f9e44; margin-bottom: 5px;">🎉 اكتملت اللفة!</div>
              <div style="color: #495057; font-size: 14px;">
                ابدأ لفة جديدة من نطاق المراجعة
              </div>
            </div>
          `;
        }
        
        // عرض شريط التقدم للفة الجديدة
        await displayRevisionProgress();
        return;
      }
    }
    
    // حساب النقطة التالية
    const nextPoint = getNextRevisionPoint(lastPoint, studentLevel === 'hifz' ? 'reverse' : 'forward');
    
    if (!nextPoint) {
      console.log('⚠️ Reached end of Quran but loop not 100% complete - missing surahs in range');
      // لا تعرض رسالة "اكتملت اللفة"، فقط أعرض شريط التقدم
      await displayRevisionProgress();
      return;
    }
    
    console.log('➡️ Next revision point:', nextPoint);
    
    // 🎯 تصفية خيارات السور في قوائم المراجعة بناءً على النطاق
    await filterRevisionSurahOptions(reports);
    
    // تعبئة الحقول تلقائياً
    const revSurahFrom = document.getElementById('revisionSurahFrom');
    const revVerseFrom = document.getElementById('revisionVerseFrom');
    
    if (revSurahFrom && revVerseFrom) {
      revSurahFrom.value = nextPoint.surah;
      updateVerseOptions('revisionSurahFrom', 'revisionVerseFrom');
      
      setTimeout(() => {
        revVerseFrom.value = nextPoint.ayah;
        console.log(`✅ Auto-filled revision start: ${nextPoint.surah}:${nextPoint.ayah}`);
      }, 100);
    }
    
    // عرض رسالة توجيهية
    const statusDiv = document.getElementById('teacherStatus');
    if (statusDiv) {
      statusDiv.innerHTML = `
        <div style="background: #e7f5ff; border: 1px solid #74c0fc; padding: 12px; border-radius: 8px; margin: 10px 0;">
          <div style="font-weight: bold; color: #1971c2; margin-bottom: 5px;">📘 نقطة المراجعة التالية</div>
          <div style="color: #495057; font-size: 14px;">
            ابدأ من: ${quranSurahs[nextPoint.surah - 1].name} آية ${nextPoint.ayah}
          </div>
        </div>
      `;
    }
    
    // 📊 عرض شريط تقدم المراجعة
    await displayRevisionProgress();
    
  } catch (error) {
    console.error('❌ Error loading smart revision tracking:', error);
  }
}

/**
 * تصفية خيارات السور في قوائم المراجعة بناءً على نطاق المراجعة
 * @param {Array} reports - التقارير السابقة
 */
async function filterRevisionSurahOptions(reports) {
  try {
    if (!currentTeacherStudentId || !reports || reports.length === 0) {
      return;
    }
    
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    const lastReport = reports[0];
    
    // حساب نطاق المراجعة
    let revisionRange = lastReport.revisionRange;
    
    // تحديد اللفة الحالية
    const currentLoop = revisionRange ? await detectRevisionLoop(reports, revisionRange, studentLevel) : 1;
    
    if (currentLoop === 1) {
      // اللفة الأولى: من أول مراجعة مسجلة التي تحتوي على سور مكتملة فعلياً
      let firstRevisionSurah = null;
      for (let i = reports.length - 1; i >= 0; i--) {
        const report = reports[i];
        // تحقق من أن التقرير يحتوي على سور مكتملة (ليس فارغاً)
        if (report.revisionSurahFrom && 
            report.revisionCompletedSurahs && 
            report.revisionCompletedSurahs.length > 0) {
          firstRevisionSurah = parseInt(report.revisionSurahFrom);
          break;
        }
      }
      
      if (firstRevisionSurah) {
        if (studentLevel === 'hifz') {
          revisionRange = { start: firstRevisionSurah, end: 114 };
        } else {
          revisionRange = { start: 1, end: firstRevisionSurah };
        }
      }
    } else {
      // اللفة الثانية وما بعد: من الدرس
      const lessonSurah = parseInt(lastReport.lessonSurahFrom || lastReport.lessonSurahTo);
      if (lessonSurah) {
        if (studentLevel === 'hifz') {
          revisionRange = { start: lessonSurah, end: 114 };
        } else {
          revisionRange = { start: 1, end: lessonSurah };
        }
      }
    }
    
    if (!revisionRange) {
      console.log('⚠️ Could not determine revision range');
      return;
    }
    
    console.log('🎯 Filtering revision surahs:', revisionRange);
    
    // تصفية قوائم المراجعة
    const revisionSelects = ['revisionSurahFrom', 'revisionSurahTo'];
    
    revisionSelects.forEach(selectId => {
      const select = document.getElementById(selectId);
      if (select) {
        // حفظ القيمة الحالية
        const currentValue = select.value;
        
        // مسح الخيارات
        select.innerHTML = '<option value="">-- اختر السورة --</option>';
        
        // إضافة السور في النطاق فقط
        quranSurahs.forEach(surah => {
          if (surah.number >= revisionRange.start && surah.number <= revisionRange.end) {
            const opt = document.createElement('option');
            opt.value = surah.number;
            opt.textContent = `${surah.number}. ${surah.name}`;
            opt.dataset.verses = surah.verses;
            select.appendChild(opt);
          }
        });
        
        // استرجاع القيمة إذا كانت في النطاق
        if (currentValue && parseInt(currentValue) >= revisionRange.start && parseInt(currentValue) <= revisionRange.end) {
          select.value = currentValue;
        }
      }
    });
    
    console.log('✅ Revision options filtered');
    
  } catch (error) {
    console.error('❌ Error filtering revision options:', error);
  }
}

/**
 * التحقق من صحة تسلسل المراجعة (منع القفز)
 * @param {number} newSurah - رقم السورة الجديدة
 * @param {number} newAyah - رقم الآية الجديدة
 * @param {string} studentLevel - مستوى الطالب
 * @returns {object} {valid: boolean, message: string}
 */
async function validateRevisionSequence(newSurah, newAyah, studentLevel = 'hifz') {
  try {
    // جلب آخر تقرير
    const reportsQuery = query(
      collection(db, 'studentProgress', currentTeacherStudentId, 'dailyReports'),
      orderBy('date', 'desc'),
      limit(1)
    );
    const reportsSnap = await getDocs(reportsQuery);
    
    if (reportsSnap.empty) {
      // طالب جديد - يمكنه البدء من أي نقطة
      return { valid: true };
    }
    
    const lastReport = reportsSnap.docs[0].data();
    const lastPoint = getLastRevisionPoint(lastReport);
    
    if (!lastPoint) {
      // لا توجد بيانات مراجعة سابقة
      return { valid: true };
    }
    
    console.log('🔍 Validating sequence:', {
      last: lastPoint,
      new: { surah: newSurah, ayah: newAyah },
      level: studentLevel
    });
    
    // حساب النقطة التالية المتوقعة
    const expectedNext = getNextRevisionPoint(lastPoint, studentLevel === 'hifz' ? 'reverse' : 'forward');
    
    if (!expectedNext) {
      // انتهت اللفة - يمكن البدء من البداية
      return { valid: true };
    }
    
    // التحقق من التطابق
    if (newSurah === expectedNext.surah && newAyah === expectedNext.ayah) {
      console.log('✅ Sequence valid - matches expected next point');
      return { valid: true };
    }
    
    // السماح بالتقدم داخل نفس السورة
    if (newSurah === expectedNext.surah && newAyah > expectedNext.ayah) {
      console.log('✅ Sequence valid - advancing within same surah');
      return { valid: true };
    }
    
    // السماح بالانتقال للسورة التالية في الاتجاه الصحيح
    if (studentLevel === 'hifz' && newSurah === expectedNext.surah + 1) {
      console.log('✅ Sequence valid - moving to next surah (hifz)');
      return { valid: true };
    }
    
    if (studentLevel === 'dabt' && newSurah === expectedNext.surah + 1) {
      console.log('✅ Sequence valid - moving to next surah (dabt)');
      return { valid: true };
    }
    
    // قفز غير مسموح
    const surahName = quranSurahs[expectedNext.surah - 1].name;
    return {
      valid: false,
      message: `يجب المتابعة من: ${surahName} آية ${expectedNext.ayah}\n(لا يمكن القفز في المراجعة)`
    };
    
  } catch (error) {
    console.error('❌ Error validating revision sequence:', error);
    // في حالة الخطأ، نسمح بالحفظ
    return { valid: true };
  }
}

/**
 * فحص وتطبيق قفل حقول الدرس بناءً على شروط إتمام الجزء
 * يتم تنفيذها عند فتح نموذج التقييم
 */
async function checkAndApplyLessonLock() {
  try {
    console.log('🔒 Checking lesson lock requirements...');
    
    if (!currentTeacherStudentId) {
      return;
    }
    
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    
    // جلب آخر تقرير للتحقق من رقم الجزء الحالي
    const reportsQuery = query(
      collection(db, 'studentProgress', currentTeacherStudentId, 'dailyReports'),
      orderBy('date', 'desc'),
      limit(1)
    );
    const reportsSnap = await getDocs(reportsQuery);
    
    if (reportsSnap.empty) {
      console.log('📋 New student - no lock needed');
      return;
    }
    
    const lastReport = reportsSnap.docs[0].data();
    
    // إذا آخر تقرير غياب، لا نطبق القفل
    if (lastReport.status === 'absent') {
      console.log('⚠️ Last report is absence - no lock');
      return;
    }
    
    // التحقق من رقم الدرس الأخير
    const lastLessonSurah = parseInt(lastReport.lessonSurahFrom || lastReport.lessonSurahTo);
    
    if (!lastLessonSurah) {
      console.log('⚠️ No lesson data in last report');
      return;
    }
    
    // حساب رقم الجزء الحالي
    let currentJuzNumber = null;
    
    if (studentLevel === 'hifz') {
      // للحفظ العكسي: نحدد الجزء بناءً على السورة الأولى
      for (let i = 0; i < juzData.length; i++) {
        if (lastLessonSurah <= juzData[i].firstSurahNumber) {
          currentJuzNumber = i + 1;
          break;
        }
      }
    } else {
      // للضبط الترتيبي: نحدد الجزء بناءً على السورة الأخيرة
      for (let i = 0; i < juzDataDabt.length; i++) {
        if (lastLessonSurah >= juzDataDabt[i].lastSurahNumber) {
          currentJuzNumber = i + 1;
        }
      }
    }
    
    if (!currentJuzNumber) {
      console.log('⚠️ Could not determine current juz');
      return;
    }
    
    console.log(`📖 Current Juz: ${currentJuzNumber}`);
    
    // التحقق من الشروط
    const requirements = await checkJuzCompletionRequirements(currentTeacherStudentId, currentJuzNumber);
    
    console.log('📊 Lock Requirements:', requirements);
    
    // تطبيق القفل إذا لم تستوف الشروط
    const lessonFields = [
      'lessonSurahFrom',
      'lessonVerseFrom',
      'lessonSurahTo',
      'lessonVerseTo'
    ];
    
    const shouldLock = !requirements.canProceedToNextJuz;
    
    lessonFields.forEach(fieldId => {
      const field = document.getElementById(fieldId);
      if (field) {
        if (shouldLock) {
          field.disabled = true;
          field.style.background = '#f8f9fa';
          field.style.cursor = 'not-allowed';
          field.style.border = '2px solid #dee2e6';
        } else {
          field.disabled = false;
          field.style.background = '';
          field.style.cursor = '';
          field.style.border = '';
        }
      }
    });
    
    // عرض رسالة القفل
    if (shouldLock) {
      const statusDiv = document.getElementById('teacherStatus');
      if (statusDiv) {
        const loopText = requirements.currentLoop === 1 ? 'اللفة الأولى' : `اللفة ${requirements.currentLoop}`;
        
        let lockMessage = `
          <div style="background: #fff3cd; border: 2px solid #ffc107; padding: 15px; border-radius: 8px; margin: 15px 0;">
            <div style="font-weight: bold; color: #856404; margin-bottom: 10px; font-size: 16px;">
              🔒 حقل الدرس مقفل - لم تستوف الشروط
            </div>
            <div style="color: #495057; font-size: 14px; line-height: 1.8;">
              <strong>الشروط المطلوبة للانتقال للجزء التالي (${loopText}):</strong><br>
        `;
        
        if (!requirements.revisionMet) {
          lockMessage += `
              ❌ <strong>المراجعة:</strong> ${requirements.revisionProgress}% 
              (المطلوب ≥${requirements.requiredProgress}% - باقي ${requirements.missingRevision} سورة)<br>
          `;
        } else {
          lockMessage += `
              ✅ <strong>المراجعة:</strong> ${requirements.revisionProgress}% مكتملة<br>
          `;
        }
        
        if (!requirements.viewerDisplayMet) {
          lockMessage += `
              ❌ <strong>العرض:</strong> لم يتم تسجيل العرض من قبل المشرف<br>
          `;
        } else {
          lockMessage += `
              ✅ <strong>العرض:</strong> تم التسجيل بتاريخ ${requirements.displayDate}<br>
          `;
        }
        
        lockMessage += `
            </div>
          </div>
        `;
        
        statusDiv.innerHTML = lockMessage;
      }
    } else {
      console.log('✅ All requirements met - lesson fields unlocked');
    }
    
  } catch (error) {
    console.error('❌ Error checking lesson lock:', error);
    // في حالة الخطأ، لا نطبق القفل
  }
}

/**
 * عرض نافذة منبثقة لإكمال اللفة يدوياً
 */
function showManualLoopCompletionPopup(currentLoop, progress, completedCount, totalCount) {
  // إنشاء overlay
  const overlay = document.createElement('div');
  overlay.id = 'loopCompletionOverlay';
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
    animation: fadeIn 0.2s ease;
  `;
  
  // إنشاء popup
  const popup = document.createElement('div');
  popup.style.cssText = `
    background: white;
    border-radius: 12px;
    padding: 24px;
    max-width: 450px;
    width: 90%;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
    animation: slideUp 0.3s ease;
  `;
  
  popup.innerHTML = `
    <style>
      @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes slideUp {
        from { transform: translateY(20px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
    </style>
    
    <div style="text-align: center; margin-bottom: 20px;">
      <div style="font-size: 48px; margin-bottom: 10px;">🎯</div>
      <h3 style="margin: 0 0 8px 0; color: #1971c2; font-size: 20px;">إكمال اللفة يدوياً</h3>
      <p style="margin: 0; color: #868e96; font-size: 14px;">اللفة ${currentLoop} • التقدم الحالي: ${progress}%</p>
    </div>
    
    <div style="background: #f8f9fa; padding: 16px; border-radius: 8px; margin-bottom: 20px;">
      <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
        <span style="color: #495057;">السور المكتملة:</span>
        <strong style="color: #1971c2;">${completedCount} / ${totalCount}</strong>
      </div>
      <div style="display: flex; justify-content: space-between;">
        <span style="color: #495057;">المتبقي:</span>
        <strong style="color: ${totalCount - completedCount === 0 ? '#51cf66' : '#fa5252'};">${totalCount - completedCount} سورة</strong>
      </div>
    </div>
    
    <div style="background: #fff3bf; border: 1px solid #ffd43b; border-radius: 8px; padding: 12px; margin-bottom: 20px;">
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="font-size: 20px;">⚠️</span>
        <div style="font-size: 13px; color: #856404;">
          <strong>تنبيه:</strong> سيتم اعتبار هذه اللفة مكتملة والانتقال للفة التالية. لا يمكن التراجع عن هذا الإجراء.
        </div>
      </div>
    </div>
    
    <div style="display: flex; gap: 12px;">
      <button id="confirmLoopBtn" style="
        flex: 1;
        background: linear-gradient(135deg, #51cf66, #40c057);
        color: white;
        border: none;
        padding: 12px;
        border-radius: 8px;
        font-size: 15px;
        font-weight: bold;
        cursor: pointer;
        transition: transform 0.2s, box-shadow 0.2s;
      " onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 4px 12px rgba(64, 192, 87, 0.3)'" onmouseout="this.style.transform=''; this.style.boxShadow=''">
        ✓ تأكيد الإكمال
      </button>
      
      <button id="cancelLoopBtn" style="
        flex: 1;
        background: #e9ecef;
        color: #495057;
        border: none;
        padding: 12px;
        border-radius: 8px;
        font-size: 15px;
        font-weight: bold;
        cursor: pointer;
        transition: transform 0.2s, background 0.2s;
      " onmouseover="this.style.background='#dee2e6'; this.style.transform='translateY(-2px)'" onmouseout="this.style.background='#e9ecef'; this.style.transform=''">
        ✕ إلغاء
      </button>
    </div>
  `;
  
  overlay.appendChild(popup);
  document.body.appendChild(overlay);
  
  // زر التأكيد
  document.getElementById('confirmLoopBtn').onclick = async () => {
    await completeLoopManually(currentLoop);
    overlay.remove();
  };
  
  // زر الإلغاء
  document.getElementById('cancelLoopBtn').onclick = () => {
    overlay.remove();
  };
  
  // إغلاق عند الضغط على الخلفية
  overlay.onclick = (e) => {
    if (e.target === overlay) {
      overlay.remove();
    }
  };
}

/**
 * إكمال اللفة يدوياً وحفظ في Firebase
 */
async function completeLoopManually(loopNumber) {
  try {
    if (!currentTeacherStudentId) {
      alert('❌ لم يتم تحديد طالب');
      return;
    }
    
    console.log(`🎯 Manually completing loop ${loopNumber} for student ${currentTeacherStudentId}`);
    
    // الحصول على التاريخ الهجري الدقيق
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const hijriDate = getCurrentHijriDate();
    const hijriDateString = hijriDate?.hijri || getTodayForStorage();
    const gregorianDate = today.toISOString().split('T')[0];
    
    // تنسيق التاريخ الهجري للعرض
    const hijriFormatted = hijriDate ? formatHijriDate(hijriDate) : hijriDateString;
    
    // حفظ سجل إكمال اللفة اليدوي
    const loopCompletionRef = doc(db, 'studentProgress', currentTeacherStudentId, 'loopCompletions', `loop_${loopNumber}`);
    await setDoc(loopCompletionRef, {
      loopNumber: loopNumber,
      completedDateHijri: hijriDateString,  // التاريخ الهجري (YYYY-MM-DD)
      completedDateGregorian: gregorianDate, // التاريخ الميلادي
      completedTimestamp: serverTimestamp(), // Timestamp للترتيب
      completedManually: true,
      completedBy: 'teacher',
      studentId: currentTeacherStudentId,
      studentName: currentTeacherStudentName
    });
    
    // عرض رسالة نجاح مع التاريخ الهجري
    const statusDiv = document.getElementById('teacherStatus');
    if (statusDiv) {
      statusDiv.innerHTML = `
        <div style="background: #d3f9d8; border: 1px solid #51cf66; padding: 12px; border-radius: 8px; margin: 10px 0; animation: slideUp 0.3s ease;">
          <div style="font-weight: bold; color: #2f9e44; margin-bottom: 5px;">✅ تم إكمال اللفة ${loopNumber} بنجاح!</div>
          <div style="color: #495057; font-size: 14px;">
            تاريخ الإكمال: ${hijriFormatted} هـ (${today.toLocaleDateString('ar-SA')})
          </div>
          <div style="color: #495057; font-size: 14px; margin-top: 4px;">
            سيتم الآن البدء في اللفة ${loopNumber + 1}
          </div>
        </div>
      `;
      
      // إخفاء الرسالة بعد 5 ثواني
      setTimeout(() => {
        statusDiv.innerHTML = '';
      }, 5000);
    }
    
    // تحديث شريط التقدم
    await displayRevisionProgress();
    
    console.log(`✅ Loop ${loopNumber} completed manually and saved to Firebase`);
    
  } catch (error) {
    console.error('❌ Error completing loop manually:', error);
    alert('❌ حدث خطأ أثناء حفظ إكمال اللفة: ' + error.message);
  }
}

/**
 * عرض شريط تقدم المراجعة بشكل بصري
 */
async function displayRevisionProgress() {
  try {
    const progressContainer = document.getElementById('revisionProgressContainer');
    const progressBar = document.getElementById('revisionProgressBar');
    const progressPercent = document.getElementById('revisionProgressPercent');
    const progressDetails = document.getElementById('revisionProgressDetails');
    
    if (!progressContainer || !progressBar || !progressPercent || !progressDetails) {
      return;
    }
    
    if (!currentTeacherStudentId) {
      progressContainer.style.display = 'none';
      return;
    }
    
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    
    // جلب آخر 50 تقرير
    const reportsQuery = query(
      collection(db, 'studentProgress', currentTeacherStudentId, 'dailyReports'),
      orderBy('date', 'desc'),
      limit(50)
    );
    const reportsSnap = await getDocs(reportsQuery);
    
    if (reportsSnap.empty) {
      progressContainer.style.display = 'none';
      return;
    }
    
    // تصفية التقارير: نستبعد الغيابات (status: 'absent')
    const reports = reportsSnap.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(report => report.status !== 'absent'); // تجاهل الغيابات
    
    // إذا لا يوجد تقرير حقيقي (كلها غيابات)
    if (reports.length === 0) {
      progressContainer.style.display = 'none';
      return;
    }
    
    const lastReport = reports[0];
    
    // حساب نطاق المراجعة بناءً على اللفة
    const lessonSurahNumber = parseInt(lastReport.lessonSurahFrom || lastReport.lessonSurahTo);
    
    console.log('🔍 Debug displayRevisionProgress:');
    console.log('  - lessonSurahNumber:', lessonSurahNumber);
    console.log('  - studentLevel:', studentLevel);
    console.log('  - reports.length:', reports.length);
    console.log('  - lastReport:', lastReport);
    console.log('  - ALL REPORTS (oldest to newest):');
    for (let i = reports.length - 1; i >= 0; i--) {
      const r = reports[i];
      console.log(`    [${i}] ${r.id}: revisionFrom=${r.revisionSurahFrom}, completedSurahs=${r.revisionCompletedSurahs?.length || 0}`);
    }
    
    if (!lessonSurahNumber) {
      console.warn('⚠️ No lesson surah number found - hiding progress');
      progressContainer.style.display = 'none';
      return;
    }
    
    // تحديد اللفة الحالية
    let tempRevisionRange = calculateRevisionRange(lessonSurahNumber, studentLevel);
    console.log('  - tempRevisionRange:', tempRevisionRange);
    
    const currentLoop = await detectRevisionLoop(reports, tempRevisionRange, studentLevel);
    console.log('  - currentLoop detected:', currentLoop);
    
    // حساب النطاق الفعلي بناءً على اللفة
    let revisionRange;
    
    if (currentLoop === 1) {
      // اللفة الأولى: من أول مراجعة مسجلة التي تحتوي على سور مكتملة فعلياً
      let firstRevisionSurah = null;
      for (let i = reports.length - 1; i >= 0; i--) {
        const report = reports[i];
        // تحقق من أن التقرير يحتوي على سور مكتملة (ليس فارغاً)
        if (report.revisionSurahFrom && 
            report.revisionCompletedSurahs && 
            report.revisionCompletedSurahs.length > 0) {
          firstRevisionSurah = parseInt(report.revisionSurahFrom);
          console.log(`  ✅ Found first revision with completed surahs: ${firstRevisionSurah} (${report.revisionCompletedSurahs.length} surahs)`);
          break;
        }
      }
      
      if (firstRevisionSurah) {
        if (studentLevel === 'hifz') {
          revisionRange = {
            start: firstRevisionSurah,
            end: 114,
            totalSurahs: (114 - firstRevisionSurah + 1),
            direction: 'reverse'
          };
        } else {
          revisionRange = {
            start: 1,
            end: firstRevisionSurah,
            totalSurahs: firstRevisionSurah,
            direction: 'forward'
          };
        }
        console.log('🔄 اللفة الأولى - النطاق من أول مراجعة:', revisionRange);
      } else {
        revisionRange = tempRevisionRange;
      }
    } else {
      // اللفة الثانية وما بعد: من الدرس
      revisionRange = tempRevisionRange;
      console.log(`🔄 اللفة ${currentLoop} - النطاق من الدرس:`, revisionRange);
    }
    
    // تجميع السور المكتملة في اللفة الحالية فقط
    const allCompletedSurahs = new Set();
    let loopCounter = 1;
    const loopCompletedSurahs = new Set();
    
    // حساب النطاق للفة الأولى من أول مراجعة التي تحتوي على سور مكتملة
    let firstLoopRange = tempRevisionRange;
    let firstRevisionSurah = null;
    
    for (let i = reports.length - 1; i >= 0; i--) {
      const report = reports[i];
      if (report.revisionSurahFrom && 
          report.revisionCompletedSurahs && 
          report.revisionCompletedSurahs.length > 0) {
        firstRevisionSurah = parseInt(report.revisionSurahFrom);
        break;
      }
    }
    
    if (firstRevisionSurah) {
      if (studentLevel === 'hifz') {
        firstLoopRange = {
          start: firstRevisionSurah,
          end: 114,
          totalSurahs: (114 - firstRevisionSurah + 1),
          direction: 'reverse'
        };
      } else {
        firstLoopRange = {
          start: 1,
          end: firstRevisionSurah,
          totalSurahs: firstRevisionSurah,
          direction: 'forward'
        };
      }
    }
    
    // المرور من الأقدم للأحدث لتتبع اللفات
    for (let i = reports.length - 1; i >= 0; i--) {
      const report = reports[i];
      
      // إذا وصلنا للفة الحالية، نجمع سورها (قبل التحقق من اكتمال اللفة)
      if (loopCounter === currentLoop) {
        if (report.revisionCompletedSurahs && Array.isArray(report.revisionCompletedSurahs)) {
          report.revisionCompletedSurahs.forEach(s => allCompletedSurahs.add(s));
        }
      }
      
      // إضافة السور للفة الحالية للتحقق من الاكتمال
      if (report.revisionCompletedSurahs && Array.isArray(report.revisionCompletedSurahs)) {
        report.revisionCompletedSurahs.forEach(s => loopCompletedSurahs.add(s));
      }
      
      // اختيار النطاق المناسب (اللفة الأولى من المراجعة، البقية من الدرس)
      const loopRange = loopCounter === 1 ? firstLoopRange : tempRevisionRange;
      
      // إذا اكتملت هذه اللفة، ننتقل للفة التالية
      if (loopCompletedSurahs.size >= loopRange.totalSurahs) {
        loopCounter++;
        loopCompletedSurahs.clear(); // بداية لفة جديدة
      }
    }
    
    // حساب النطاق النهائي للفة الحالية
    revisionRange = currentLoop === 1 ? firstLoopRange : tempRevisionRange;
    
    console.log('  - Final revisionRange:', revisionRange);
    console.log('  - allCompletedSurahs.size:', allCompletedSurahs.size);
    console.log('  - allCompletedSurahs:', Array.from(allCompletedSurahs));
    
    // حساب النسبة
    const progress = calculateRevisionProgress(allCompletedSurahs, revisionRange);
    
    console.log('  - Calculated progress:', progress + '%');
    console.log('✅ Showing progress bar');
    
    // عرض البيانات
    progressContainer.style.display = 'block';
    progressPercent.textContent = `${progress}%`;
    progressBar.style.width = `${progress}%`;
    
    // إضافة قابلية النقر على شريط التقدم لإكمال اللفة يدوياً
    // يعمل مع جميع مستويات التقدم (حتى 0%)
    progressBar.style.cursor = 'pointer';
    progressBar.title = 'اضغط لإكمال اللفة يدوياً';
    progressBar.onclick = () => {
      console.log('🖱️ Progress bar clicked - opening manual completion popup');
      showManualLoopCompletionPopup(currentLoop, progress, completedCount, totalCount);
    };
    
    // إضافة نفس القابلية على progressContainer بأكمله
    progressContainer.style.cursor = 'pointer';
    progressContainer.title = 'اضغط لإكمال اللفة يدوياً';
    progressContainer.onclick = (e) => {
      // تجنب التكرار إذا تم الضغط على progressBar نفسه
      if (e.target !== progressBar) {
        console.log('🖱️ Progress container clicked - opening manual completion popup');
        showManualLoopCompletionPopup(currentLoop, progress, completedCount, totalCount);
      }
    };
    
    // تغيير اللون بناءً على النسبة
    if (progress >= 80) {
      progressBar.style.background = 'linear-gradient(90deg, #51cf66, #40c057)';
    } else if (progress >= 50) {
      progressBar.style.background = 'linear-gradient(90deg, #ffd43b, #fab005)';
    } else {
      progressBar.style.background = 'linear-gradient(90deg, #ff8787, #fa5252)';
    }
    
    // إضافة النص داخل الشريط إذا كان عريضاً بما يكفي
    if (progress >= 15) {
      progressBar.textContent = `${progress}%`;
    } else {
      progressBar.textContent = '';
    }
    
    // تفاصيل إضافية
    const completedCount = allCompletedSurahs.size;
    const totalCount = revisionRange.totalSurahs;
    const remaining = totalCount - completedCount;
    
    let detailsText = `اللفة ${currentLoop} • مكتمل: ${completedCount} من ${totalCount} سورة`;
    if (remaining > 0) {
      detailsText += ` • المتبقي: ${remaining} سورة`;
    } else {
      detailsText += ` • 🎉 اللفة مكتملة!`;
    }
    
    progressDetails.textContent = detailsText;
    
    console.log('📊 Revision Progress Display:', {
      currentLoop,
      progress,
      completed: completedCount,
      total: totalCount,
      range: revisionRange
    });
    
  } catch (error) {
    console.error('❌ Error displaying revision progress:', error);
  }
}

// Update score displays
function updateScoreDisplays() {
  document.getElementById('asrPrayerDisplay').textContent = scores.asrPrayer;
  document.getElementById('lessonDisplay').textContent = scores.lesson;
  document.getElementById('lessonSideDisplay').textContent = scores.lessonSide;
  document.getElementById('revisionDisplay').textContent = scores.revision;
  document.getElementById('readingDisplay').textContent = scores.reading;
  document.getElementById('behaviorDisplay').textContent = scores.behavior;
  updateStruggleIndicator();
}

// Change score
window.changeScore = function(field, delta) {
  if (field === 'behavior') {
    scores[field] = Math.max(0, Math.min(10, scores[field] + delta));
  } else if (field === 'lesson') {
    // Lesson can go up to 25 for extra lessons
    scores[field] = Math.max(0, Math.min(25, scores[field] + delta));
  } else {
    scores[field] = Math.max(0, Math.min(5, scores[field] + delta));
  }
  updateScoreDisplays();
};

// Update struggle indicator
function updateStruggleIndicator() {
  const indicator = document.getElementById('struggleIndicator');
  if (!indicator) return;
  
  const isStruggling = scores.lesson < 5 || scores.lessonSide < 5 || scores.revision < 5;
  
  if (isStruggling) {
    indicator.className = 'struggle-indicator struggle-yes';
    indicator.innerHTML = '⚠️ الطالب متعثر - يحتاج متابعة خاصة';
  } else {
    indicator.className = 'struggle-indicator struggle-no';
    indicator.innerHTML = '✅ الطالب غير متعثر - أداء ممتاز';
  }
};

// Save teacher assessment
window.saveTeacherAssessment = async function(skipWeekendCheck = false) {
  // Check if today is a study day (skip this check when saving for past dates)
  if (!skipWeekendCheck && !isTodayAStudyDay()) {
    alert('⚠️ لا يمكن حفظ التقييمات في أيام الإجازة (الجمعة والسبت)');
    return;
  }
  
  if (!currentTeacherStudentId) {
    alert('الرجاء اختيار طالب');
    return;
  }
  
  const statusDiv = document.getElementById('teacherStatus');
  statusDiv.textContent = 'جاري الحفظ...';
  statusDiv.style.color = 'white';
  
  // Check student status (present or absent)
  const studentStatus = document.querySelector('input[name="studentStatus"]:checked').value;
  
  // If student is absent, save absent record directly (pass skipWeekendCheck parameter)
  if (studentStatus === 'absent') {
    await saveAbsentRecord(skipWeekendCheck);
    return;
  }
  
  // 🎯 التحقق من التسلسل الصحيح للمراجعة (منع القفز)
  const revSurahFrom = document.getElementById('revisionSurahFrom');
  const revVerseFrom = document.getElementById('revisionVerseFrom');
  
  if (revSurahFrom.value && revVerseFrom.value) {
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    const validationResult = await validateRevisionSequence(
      parseInt(revSurahFrom.value),
      parseInt(revVerseFrom.value),
      studentLevel
    );
    
    if (!validationResult.valid) {
      statusDiv.innerHTML = `
        <div style="background: #ffe0e0; border: 1px solid #ff6b6b; padding: 12px; border-radius: 8px;">
          <div style="font-weight: bold; color: #c92a2a; margin-bottom: 5px;">❌ خطأ في تسلسل المراجعة</div>
          <div style="color: #495057; font-size: 14px;">
            ${validationResult.message}
          </div>
        </div>
      `;
      statusDiv.style.color = '#c92a2a';
      return; // إيقاف الحفظ
    }
  }
  
  // Continue with normal assessment for present students
  // Get Surah and Verse data
  const lessonSurahFrom = document.getElementById('lessonSurahFrom');
  const lessonVerseFrom = document.getElementById('lessonVerseFrom');
  const lessonSurahTo = document.getElementById('lessonSurahTo');
  const lessonVerseTo = document.getElementById('lessonVerseTo');
  
  const revisionSurahFrom = document.getElementById('revisionSurahFrom');
  const revisionVerseFrom = document.getElementById('revisionVerseFrom');
  const revisionSurahTo = document.getElementById('revisionSurahTo');
  const revisionVerseTo = document.getElementById('revisionVerseTo');
  
  const lessonFrom = lessonSurahFrom.value && lessonVerseFrom.value 
    ? `${lessonSurahFrom.options[lessonSurahFrom.selectedIndex].text.split('. ')[1]} ${lessonVerseFrom.value}`
    : '';
    
  const lessonTo = lessonSurahTo.value && lessonVerseTo.value 
    ? `${lessonSurahTo.options[lessonSurahTo.selectedIndex].text.split('. ')[1]} ${lessonVerseTo.value}`
    : '';
    
  const revisionFrom = revisionSurahFrom.value && revisionVerseFrom.value 
    ? `${revisionSurahFrom.options[revisionSurahFrom.selectedIndex].text.split('. ')[1]} ${revisionVerseFrom.value}`
    : '';
    
  const revisionTo = revisionSurahTo.value && revisionVerseTo.value 
    ? `${revisionSurahTo.options[revisionSurahTo.selectedIndex].text.split('. ')[1]} ${revisionVerseTo.value}`
    : '';
  
  // Get Surah names
  const lessonSurahFromName = lessonSurahFrom.value 
    ? lessonSurahFrom.options[lessonSurahFrom.selectedIndex].text.split('. ')[1] 
    : '';
  const lessonSurahToName = lessonSurahTo.value 
    ? lessonSurahTo.options[lessonSurahTo.selectedIndex].text.split('. ')[1] 
    : '';
  const revisionSurahFromName = revisionSurahFrom.value 
    ? revisionSurahFrom.options[revisionSurahFrom.selectedIndex].text.split('. ')[1] 
    : '';
  const revisionSurahToName = revisionSurahTo.value 
    ? revisionSurahTo.options[revisionSurahTo.selectedIndex].text.split('. ')[1] 
    : '';
  
  const data = {
    studentId: currentTeacherStudentId,
    studentName: currentTeacherStudentName,
    asrPrayerScore: scores.asrPrayer,
    lessonScore: scores.lesson,
    lessonFrom: lessonFrom,
    lessonTo: lessonTo,
    lessonSurahFrom: lessonSurahFrom.value || '',
    lessonSurahFromName: lessonSurahFromName,
    lessonVerseFrom: lessonVerseFrom.value || '',
    lessonSurahTo: lessonSurahTo.value || '',
    lessonSurahToName: lessonSurahToName,
    lessonVerseTo: lessonVerseTo.value || '',
    lessonSideScore: scores.lessonSide,
    lessonSideText: (document.getElementById('teacherLessonSideText').value || '').trim(),
    revisionScore: scores.revision,
    revisionFrom: revisionFrom,
    revisionTo: revisionTo,
    revisionSurahFrom: revisionSurahFrom.value || '',
    revisionSurahFromName: revisionSurahFromName,
    revisionVerseFrom: revisionVerseFrom.value || '',
    revisionSurahTo: revisionSurahTo.value || '',
    revisionSurahToName: revisionSurahToName,
    revisionVerseTo: revisionVerseTo.value || '',
    readingScore: scores.reading,
    behaviorScore: scores.behavior
  };

  // Keep the new path model alongside the legacy fields for backward compatibility.
  data.learningProgram = currentTeacherStudentData?.level === 'noorani' ? 'noorani' : null;
  data.learningPath = getNooraniPath(currentTeacherStudentData || {});
  if (data.learningPath) {
    data.curriculum = {
      pathId: data.learningPath,
      lesson: { type: data.learningPath === 'quran' ? 'quranRange' : data.learningPath, legacyFrom: data.lessonFrom, legacyTo: data.lessonTo },
      revision: { type: data.learningPath === 'quran' ? 'quranRange' : 'freeText', legacyFrom: data.revisionFrom, legacyTo: data.revisionTo }
    };
  }
  
  // Get extra lesson data (if enabled)
  const extraLessonData = getExtraLessonData();
  if (extraLessonData) {
    data.extraLessonFrom = extraLessonData.extraLessonFrom;
    data.extraLessonTo = extraLessonData.extraLessonTo;
    data.extraLessonScore = extraLessonData.extraLessonScore;
    data.extraLessonCount = extraLessonData.extraLessonCount;
    data.additionalLessonSurahFrom = extraLessonData.additionalLessonSurahFrom;
    data.additionalLessonSurahFromName = extraLessonData.additionalLessonSurahFromName;
    data.additionalLessonVerseFrom = extraLessonData.additionalLessonVerseFrom;
    data.additionalLessonSurahTo = extraLessonData.additionalLessonSurahTo;
    data.additionalLessonSurahToName = extraLessonData.additionalLessonSurahToName;
    data.additionalLessonVerseTo = extraLessonData.additionalLessonVerseTo;
    data.hasExtraLesson = true;
  } else {
    data.hasExtraLesson = false;
    data.extraLessonScore = 0;
    data.extraLessonCount = 0;
  }
  
  // Calculate total (including extra lesson score)
  data.totalScore = data.asrPrayerScore + data.lessonScore + data.lessonSideScore
                  + data.revisionScore + data.readingScore + data.behaviorScore
                  + data.extraLessonScore;
  
  // Add status field to mark as present (not absent)
  data.status = 'present';
  
  // Check completeness
  const missing = [];
  if (!data.lessonFrom || !data.lessonTo) missing.push('lesson');
  if (!data.revisionFrom || !data.revisionTo) missing.push('revision');
  if (!data.lessonSideText) missing.push('lessonSide');
  data.missingFields = missing;
  data.isComplete = missing.length === 0;
  data.date = serverTimestamp();
  
  // ==========================================
  // حساب بيانات المراجعة الذكية
  // ==========================================
  
  // حساب السور المكتملة في هذا التقييم
  if (data.revisionSurahFrom && data.revisionVerseFrom && data.revisionSurahTo && data.revisionVerseTo) {
    const completedSurahs = getCompletedSurahs(
      parseInt(data.revisionSurahFrom),
      parseInt(data.revisionVerseFrom),
      parseInt(data.revisionSurahTo),
      parseInt(data.revisionVerseTo)
    );
    data.revisionCompletedSurahs = completedSurahs;
    console.log('📊 Completed surahs in this revision:', completedSurahs);
  } else {
    data.revisionCompletedSurahs = [];
  }
  
  // حساب نطاق المراجعة - يجب أن يكون من أول مراجعة في اللفة الأولى
  const studentLevel = currentTeacherStudentData?.level || 'hifz';
  if (data.lessonSurahFrom) {
    // جلب التقارير السابقة للتحقق من اللفة الحالية
    const reportsRef = collection(db, 'studentProgress', currentTeacherStudentId, 'dailyReports');
    const reportsQuery = query(reportsRef, orderBy('date', 'desc'), limit(10));
    const reportsSnap = await getDocs(reportsQuery);
    
    const previousReports = reportsSnap.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(report => report.status !== 'absent');
    
    let revisionRange;
    
    // إذا كان هذا أول تقرير أو لم يكتمل اللفة الأولى بعد، احسب النطاق من أول مراجعة
    if (previousReports.length === 0 || !previousReports.some(r => r.revisionSurahFrom)) {
      // أول تقرير: النطاق من أول مراجعة في هذا التقرير
      if (data.revisionSurahFrom) {
        const firstRevisionSurah = parseInt(data.revisionSurahFrom);
        if (studentLevel === 'hifz') {
          revisionRange = {
            start: firstRevisionSurah,
            end: 114,
            totalSurahs: (114 - firstRevisionSurah + 1),
            direction: 'reverse'
          };
        } else {
          revisionRange = {
            start: 1,
            end: firstRevisionSurah,
            totalSurahs: firstRevisionSurah,
            direction: 'forward'
          };
        }
        console.log('🆕 First report - range from first revision:', revisionRange);
      } else {
        // fallback للنطاق من الدرس
        revisionRange = calculateRevisionRange(parseInt(data.lessonSurahFrom), studentLevel);
      }
    } else {
      // ليس أول تقرير: تحقق من اللفة
      const tempRange = calculateRevisionRange(parseInt(data.lessonSurahFrom), studentLevel);
      const currentLoop = detectRevisionLoop(previousReports, tempRange, studentLevel);
      
      if (currentLoop === 1) {
        // لا يزال في اللفة الأولى: النطاق من أول مراجعة مسجلة
        let firstRevisionSurah = null;
        for (let i = previousReports.length - 1; i >= 0; i--) {
          if (previousReports[i].revisionSurahFrom) {
            firstRevisionSurah = parseInt(previousReports[i].revisionSurahFrom);
            break;
          }
        }
        
        if (firstRevisionSurah) {
          if (studentLevel === 'hifz') {
            revisionRange = {
              start: firstRevisionSurah,
              end: 114,
              totalSurahs: (114 - firstRevisionSurah + 1),
              direction: 'reverse'
            };
          } else {
            revisionRange = {
              start: 1,
              end: firstRevisionSurah,
              totalSurahs: firstRevisionSurah,
              direction: 'forward'
            };
          }
          console.log('🔄 Loop 1 - range from first revision:', revisionRange);
        } else {
          revisionRange = tempRange;
        }
      } else {
        // اللفة الثانية أو أكثر: النطاق من الدرس
        revisionRange = tempRange;
        console.log(`🔄 Loop ${currentLoop} - range from lesson:`, revisionRange);
      }
    }
    
    data.revisionRange = revisionRange;
    console.log('📐 Final revision range saved:', revisionRange);
  }
  
  // Get today's date in both Hijri and Gregorian formats using accurate calendar
  const today = new Date();
  today.setHours(12, 0, 0, 0); // Set to noon to ensure correct date
  
  // Get accurate Hijri date
  const todayHijri = getCurrentHijriDate();
  const dateId = todayHijri?.hijri || getTodayForStorage(); // YYYY-MM-DD format
  
  // Store Gregorian date for accurate day name retrieval
  const gregorianDate = today.toISOString().split('T')[0]; // YYYY-MM-DD format
  data.gregorianDate = gregorianDate;
  
  try {
    const targetDoc = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', dateId);
    await setDoc(targetDoc, data);
    
    // Calculate max score (30 base + extra lesson + any bonus from main lesson)
    const mainLessonBonus = data.lessonScore > 5 ? data.lessonScore - 5 : 0;
    const maxScore = 30 + mainLessonBonus + data.extraLessonScore;
    
    let successMessage = `✅ تم حفظ التقييم بنجاح — المجموع: ${data.totalScore}/${maxScore}`;
    if (data.hasExtraLesson) {
      successMessage += `\n⭐ يحتوي على درس إضافي (+${data.extraLessonScore} درجة)`;
    }
    
    statusDiv.textContent = successMessage;
    statusDiv.style.color = '#51cf66';
    statusDiv.style.whiteSpace = 'pre-line';
    
    // Reset assessment form for next student
    resetAssessmentForm();
    
    // Reload attendance report if visible to update counts
    if (document.getElementById('classAttendanceReportSection')?.style.display !== 'none') {
      await loadClassAttendanceReport(currentTeacherClassId);
    }
    
    // Get recitation type from form (hifz or dabt)
    let recitationType = document.querySelector('input[name="recitationType"]:checked')?.value;
    
    // Check if student completed a Juz based on STUDENT LEVEL AND recitation type
    let completedJuzNumber = null;
    const studentLevel = currentTeacherStudentData?.level || 'hifz';
    
    // If recitation type not found, use student level as default
    if (!recitationType) {
      recitationType = studentLevel;
      console.warn('⚠️ recitationType not found in form, using student level:', studentLevel);
    }
    
    // Debug log
    console.log('🔍 Juz Completion Check:', {
      recitationType,
      studentLevel,
      surahFrom: lessonSurahFrom.value,
      ayahFrom: lessonVerseFrom.value,
      surahTo: lessonSurahTo.value,
      ayahTo: lessonVerseTo.value
    });
    
    // Only check for students with matching level
    if (recitationType === 'hifz' && studentLevel === 'hifz') {
      // Reverse memorization (Hifz): check first ayah of first surah in Juz (from "من")
      // Students go from An-Nas → Al-Baqarah (reverse)
      if (lessonSurahFrom.value && lessonVerseFrom.value) {
        const surahNumber = parseInt(lessonSurahFrom.value);
        const startAyah = parseInt(lessonVerseFrom.value);
        console.log(`🔍 Checking Hifz completion: Surah ${surahNumber}, Ayah ${startAyah}`);
        completedJuzNumber = isLastLessonInJuz(surahNumber, startAyah);
        
        if (completedJuzNumber) {
          console.log(`✅ Hifz student completed Juz ${completedJuzNumber}: ${surahNumber}:${startAyah}`);
        } else {
          console.log(`❌ Not a Juz completion for Hifz`);
        }
      }
    } else if (recitationType === 'dabt' && studentLevel === 'dabt') {
      // Forward memorization (Dabt): check last ayah of last surah in Juz (from "إلى")
      // Students go from Al-Baqarah → An-Nas (forward)
      if (lessonSurahTo.value && lessonVerseTo.value) {
        const surahNumber = parseInt(lessonSurahTo.value);
        const endAyah = parseInt(lessonVerseTo.value);
        console.log(`🔍 Checking Dabt completion: Surah ${surahNumber}, Ayah ${endAyah}`);
        completedJuzNumber = isLastLessonInJuzDabt(surahNumber, endAyah);
        
        if (completedJuzNumber) {
          console.log(`✅ Dabt student completed Juz ${completedJuzNumber}: ${surahNumber}:${endAyah}`);
        } else {
          console.log(`❌ Not a Juz completion for Dabt`);
        }
      }
    } else {
      console.log(`⚠️ Level mismatch - recitationType: ${recitationType}, studentLevel: ${studentLevel}`);
    }
    
    if (completedJuzNumber) {
      // ✅ Student completed a Juz! Check both requirements before progression
      console.log(`🎯 Checking Juz ${completedJuzNumber} completion requirements...`);
      
      const requirements = await checkJuzCompletionRequirements(currentTeacherStudentId, completedJuzNumber);
      
      console.log('📊 Requirements Status:', requirements);
      
      // Send notification to teacher
      await sendJuzCompletionNotification(
        currentTeacherStudentId,
        currentTeacherStudentName,
        currentTeacherClassId,
        completedJuzNumber,
        dateId,
        recitationType
      );
      
      // Show detailed message based on requirements
      const typeText = recitationType === 'hifz' ? 'حفظ' : 'ضبط';
      const loopText = requirements.currentLoop === 1 ? 'اللفة الأولى' : `اللفة ${requirements.currentLoop}`;
      
      let completionMsg = ` 🎉 تنبيه: أتم الطالب الجزء ${completedJuzNumber} (${typeText})!`;
      
      if (requirements.canProceedToNextJuz) {
        completionMsg += '\n✅ الشروط مستوفاة - يمكن الانتقال للجزء التالي';
      } else {
        completionMsg += `\n⚠️ في انتظار استيفاء الشروط (${loopText}):`;
        if (!requirements.revisionMet) {
          completionMsg += `\n  • المراجعة: ${requirements.revisionProgress}% (المطلوب ≥${requirements.requiredProgress}%)`;
        } else {
          completionMsg += `\n  ✓ المراجعة: ${requirements.revisionProgress}%`;
        }
        if (!requirements.viewerDisplayMet) {
          completionMsg += '\n  • العرض: لم يتم التسجيل بعد';
        } else {
          completionMsg += `\n  ✓ العرض: ${requirements.displayDate}`;
        }
      }
      
      statusDiv.textContent += completionMsg;
    }    // Check if student is struggling and send automatic notifications
    const isStruggling = data.lessonScore < 5 || data.lessonSideScore < 5 || data.revisionScore < 5;
    if (isStruggling) {
      await sendStrugglingNotifications(currentTeacherStudentId, currentTeacherStudentName, data, dateId);
    }
    
    // Auto-refresh struggling students list
    loadTodayStrugglingStudents(currentTeacherClassId);
    
    // Reload monthly scores to update rankings
    await loadMonthlyScores(currentTeacherClassId);
    updateStudentScoreDisplay(currentTeacherStudentId);
    
    // Reload student list to update assessment indicators
    await loadTeacherStudents(currentTeacherClassId);
    
    // Close form and return to dashboard after 1.5 seconds
    setTimeout(() => {
      document.getElementById('newAssessmentForm').style.display = 'none';
      showTeacherDashboard();
    }, 1500);
  } catch (error) {
    console.error('Error saving assessment:', error);
    statusDiv.textContent = '❌ خطأ في حفظ التقييم: ' + error.message;
    statusDiv.style.color = '#ff6b6b';
  }
};

// Show past reports
window.showPastReports = async function(selectedMonthFilter = 'current-month') {
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('pastReportsSection').style.display = 'block';
  document.getElementById('strugglesSection').style.display = 'none';
  document.getElementById('monthlyExamSection').style.display = 'none';
  document.getElementById('attendanceReportSection').style.display = 'none';
  
  // Scroll to past reports section
  document.getElementById('pastReportsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
  
  const container = document.getElementById('pastReportsContainer');
  container.innerHTML = '<p>جاري تحميل التقارير...</p>';
  
  try {
    // Get actual reports from database
    const reportsSnap = await getDocs(collection(db, 'studentProgress', currentTeacherStudentId, 'dailyReports'));
    
    const actualReports = new Map();
    reportsSnap.forEach(d => {
      actualReports.set(d.id, d.data());
    });
    
    // Get study days based on selected month
    let allStudyDays = [];
    
    if (selectedMonthFilter === 'current-month') {
      // Get current month study days
      allStudyDays = getStudyDaysInCurrentHijriMonth();
    } else {
      // Get study days for selected month
      allStudyDays = getStudyDaysForHijriMonth(selectedMonthFilter);
    }
    
    // Create complete list of reports (actual + missing days)
    const completeReports = [];
    
    allStudyDays.forEach(dateId => {
      if (actualReports.has(dateId)) {
        // Has actual report
        completeReports.push({ 
          dateId: dateId, 
          hasReport: true,
          ...actualReports.get(dateId) 
        });
      } else {
        // Missing report - not assessed yet
        completeReports.push({ 
          dateId: dateId, 
          hasReport: false,
          status: 'not-assessed'
        });
      }
    });
    
    // Sort by date ascending (oldest first - from start of month to end)
    completeReports.sort((a, b) => a.dateId.localeCompare(b.dateId));
    
    // Import accurate Hijri dates to get available months
    const { accurateHijriDates } = await import('./accurate-hijri-dates.js');
    
    // Extract unique year-month combinations from accurate dates
    const availableMonths = new Map();
    const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
    
    accurateHijriDates.forEach(entry => {
      const monthKey = `${entry.hijriYear}-${String(entry.hijriMonth).padStart(2, '0')}`;
      if (!availableMonths.has(monthKey)) {
        availableMonths.set(monthKey, {
          key: monthKey,
          year: entry.hijriYear,
          month: entry.hijriMonth,
          name: hijriMonths[entry.hijriMonth - 1]
        });
      }
    });
    
    // Convert to sorted array
    const allMonths = Array.from(availableMonths.values()).sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.month - b.month;
    });
    
    // Create compact student info card with monthly score
    const { rank, score } = getStudentRankAndScore(currentTeacherStudentId);
    
    let studentCardHTML = `
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 12px 15px; border-radius: 10px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 3px 10px rgba(0,0,0,0.2);">
        <div style="display: flex; gap: 20px; align-items: center;">
          <div>
            <div style="color: rgba(255,255,255,0.9); font-size: 11px; margin-bottom: 2px;">الطالب</div>
            <div style="color: white; font-size: 14px; font-weight: bold;">${currentTeacherStudentName}</div>
          </div>
          <div style="border-left: 2px solid rgba(255,255,255,0.3); padding-left: 20px;">
            <div style="color: rgba(255,255,255,0.9); font-size: 11px; margin-bottom: 2px;">الدرجة الشهرية</div>
            <div style="color: white; font-size: 14px; font-weight: bold;">${score} نقطة</div>
          </div>
          <div>
            <div style="color: rgba(255,255,255,0.9); font-size: 11px; margin-bottom: 2px;">الترتيب</div>
            <div style="color: #ffd700; font-size: 14px; font-weight: bold;">#${rank}</div>
          </div>
        </div>
        <button onclick="window.closeStudentReports()" style="background: rgba(255,255,255,0.2); color: white; border: 2px solid white; padding: 4px 10px; border-radius: 5px; cursor: pointer; font-size: 12px; font-weight: bold; transition: all 0.3s; min-width: 60px;" onmouseover="this.style.background='rgba(255,255,255,0.3)'" onmouseout="this.style.background='rgba(255,255,255,0.2)'">
          ✖
        </button>
      </div>
    `;
    
    // Create month filter dropdown
    let filterHTML = `
      <div style="background: white; padding: 12px; border-radius: 8px; margin-bottom: 15px; border: 2px solid #667eea;">
        <label style="color: #667eea; font-weight: bold; margin-left: 10px; font-size: 14px;">📅 فلترة حسب الشهر:</label>
        <select id="monthFilter" onchange="window.showPastReports(this.value)" style="padding: 8px 12px; border-radius: 6px; border: 2px solid #667eea; font-size: 14px; font-weight: bold; cursor: pointer; min-width: 180px; background: white; color: #667eea;">
          <option value="current-month" ${!selectedMonthFilter || selectedMonthFilter === 'current-month' ? 'selected' : ''}>الشهر الحالي</option>
    `;
    
    allMonths.forEach(month => {
      const displayText = `${month.name} ${month.year} هـ`;
      filterHTML += `<option value="${month.key}" ${selectedMonthFilter === month.key ? 'selected' : ''}>${displayText}</option>`;
    });
    
    filterHTML += `
        </select>
      </div>
    `;
    
    // Reports are already filtered by getStudyDaysForHijriMonth
    const filteredReports = completeReports;
    
    if (filteredReports.length === 0) {
      container.innerHTML = studentCardHTML + filterHTML + '<p style="text-align: center; color: #999; padding: 20px;">لا توجد تقارير لهذا الشهر</p>';
      return;
    }
    
    let tableHTML = `
      <table class="reports-table compact-reports-table keep-table" style="display: table !important;">
        <thead>
          <tr>
            <th>التاريخ</th>
            <th>اليوم</th>
            <th>الحالة</th>
          </tr>
        </thead>
        <tbody>
    `;
    
    filteredReports.forEach((report, index) => {
      // dateId is already in Hijri format YYYY-MM-DD
      const [year, month, day] = report.dateId.split('-');
      const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
      const monthName = hijriMonths[parseInt(month) - 1];
      const fullHijriDate = `${parseInt(day)} ${monthName} ${year} هـ`;
      
      // Get day name
      let dayName = 'غير محدد';
      if (report.gregorianDate) {
        const gregorianDate = new Date(report.gregorianDate + 'T12:00:00');
        dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(gregorianDate);
      } else {
        // Convert Hijri date to get day name
        const gregorianDate = hijriDateToGregorian(report.dateId);
        dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(gregorianDate);
      }
      
      const uniqueId = `report-${report.dateId}-${index}`;
      
      // Check report status
      if (!report.hasReport) {
        // Not assessed yet
        tableHTML += `
          <tr class="report-row clickable-row" onclick="toggleReportDetails('${uniqueId}')" style="background: #fff3cd; cursor: pointer;">
            <td>${fullHijriDate}</td>
            <td>${dayName}</td>
            <td style="text-align: center; color: #856404; font-weight: bold;">⏳ لم يُقيّم</td>
          </tr>
          <tr id="${uniqueId}" class="report-details" style="display: none;">
            <td colspan="3" style="background: #fffbf0; padding: 20px;">
              <div style="text-align: center; color: #856404; padding: 20px;">
                <p style="font-size: 18px; font-weight: bold;">⏳ هذا اليوم لم يُقيّم بعد</p>
                <p>لا توجد تفاصيل متاحة</p>
                <button onclick="event.stopPropagation(); window.addMissingAssessment('${report.dateId}', '${fullHijriDate}')" style="background: linear-gradient(135deg, #28a745 0%, #20c997 100%); color: white; border: none; padding: 12px 25px; border-radius: 8px; cursor: pointer; font-size: 16px; font-weight: bold; margin-top: 15px; box-shadow: 0 3px 10px rgba(40, 167, 69, 0.3); transition: all 0.3s;">
                  ➕ إضافة تقييم لهذا اليوم
                </button>
              </div>
            </td>
          </tr>
        `;
      } else if (report.status === 'absent') {
        // Absent
        const excuseText = report.excuseType === 'withExcuse' ? 'بعذر' : 'بدون عذر';
        tableHTML += `
          <tr class="report-row clickable-row" onclick="toggleReportDetails('${uniqueId}')" style="background: #ffe5e5; cursor: pointer;">
            <td>${fullHijriDate}</td>
            <td>${dayName}</td>
            <td style="text-align: center; color: #dc3545; font-weight: bold;">❌ غائب (${excuseText})</td>
          </tr>
          <tr id="${uniqueId}" class="report-details" style="display: none;">
            <td colspan="3" style="background: #fff5f5; padding: 15px;">
              <div style="background: white; padding: 15px; border-radius: 8px; border: 2px solid #dc3545;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                  <strong style="color: #dc3545;">❌ غائب (${excuseText})</strong>
                  <button class="delete-report-btn" onclick="event.stopPropagation(); window.deleteReportConfirm('${report.dateId}', '${fullHijriDate}')" style="padding: 5px 15px; font-size: 13px;">🗑️ حذف</button>
                </div>
                <div style="font-size: 13px; color: #666;">
                  <div>📅 ${fullHijriDate}</div>
                  <div>📆 ${dayName}</div>
                </div>
              </div>
            </td>
          </tr>
        `;
      } else {
        // Has assessment with scores
        const statusColor = report.totalScore >= 25 ? '#28a745' : report.totalScore >= 20 ? '#ffc107' : '#dc3545';
        const statusIcon = report.totalScore >= 25 ? '✅' : report.totalScore >= 20 ? '⚠️' : '❌';
        
        // Format lesson and revision details - support both old and new format
        let lessonDetails = 'غير محدد';
        if (report.lessonFrom && report.lessonTo) {
          // New format: "البقرة 5" to "البقرة 10"
          lessonDetails = `من ${report.lessonFrom} إلى ${report.lessonTo}`;
        } else if (report.lessonSurahFrom && report.lessonVerseFrom) {
          // Old format: separate surah and verse
          lessonDetails = `من ${report.lessonSurahFrom}:${report.lessonVerseFrom} إلى ${report.lessonSurahTo}:${report.lessonVerseTo}`;
        }
        
        let revisionDetails = 'غير محدد';
        if (report.revisionFrom && report.revisionTo) {
          // New format: "آل عمران 10" to "آل عمران 20"
          revisionDetails = `من ${report.revisionFrom} إلى ${report.revisionTo}`;
        } else if (report.revisionSurahFrom && report.revisionVerseFrom) {
          // Old format: separate surah and verse
          revisionDetails = `من ${report.revisionSurahFrom}:${report.revisionVerseFrom} إلى ${report.revisionSurahTo}:${report.revisionVerseTo}`;
        }
        
        tableHTML += `
          <tr class="report-row clickable-row" onclick="toggleReportDetails('${uniqueId}')" style="cursor: pointer;">
            <td>${fullHijriDate}</td>
            <td>${dayName}</td>
            <td style="text-align: center; color: ${statusColor}; font-weight: bold;">${statusIcon} ${report.totalScore || 0}/30</td>
          </tr>
          <tr id="${uniqueId}" class="report-details" style="display: none;">
            <td colspan="3" style="background: #f8f9fa; padding: 10px;">
              <div style="background: white; padding: 12px; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.08);">
                
                <!-- Compact Header -->
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 2px solid #667eea;">
                  <div>
                    <span style="font-size: 20px; font-weight: bold; color: ${statusColor};">${report.totalScore || 0}/30</span>
                    <span style="font-size: 12px; color: #999; margin-right: 8px;">${fullHijriDate}</span>
                  </div>
                </div>
                
                <!-- Compact Scores -->
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px;">
                  <div style="background: #e8f5e9; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 16px; font-weight: bold; color: #28a745;">${report.asrPrayerScore || 0}</div>
                    <div style="font-size: 10px; color: #666;">العصر</div>
                  </div>
                  <div style="background: #e3f2fd; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 16px; font-weight: bold; color: #2196f3;">${report.lessonScore || 0}</div>
                    <div style="font-size: 10px; color: #666;">الدرس</div>
                  </div>
                  <div style="background: #f3e5f5; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 16px; font-weight: bold; color: #9c27b0;">${report.lessonSideScore || 0}</div>
                    <div style="font-size: 10px; color: #666;">جنب الدرس</div>
                  </div>
                  <div style="background: #fff3e0; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 16px; font-weight: bold; color: #ff9800;">${report.revisionScore || 0}</div>
                    <div style="font-size: 10px; color: #666;">المراجعة</div>
                  </div>
                  <div style="background: #fce4ec; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 16px; font-weight: bold; color: #e91e63;">${report.readingScore || 0}</div>
                    <div style="font-size: 10px; color: #666;">القراءة</div>
                  </div>
                  <div style="background: #e0f7fa; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 16px; font-weight: bold; color: #00bcd4;">${report.behaviorScore || 0}</div>
                    <div style="font-size: 10px; color: #666;">السلوك</div>
                  </div>
                  ${report.hasExtraLesson ? `
                  <div style="background: linear-gradient(135deg, #ff6b6b 0%, #feca57 100%); padding: 8px; border-radius: 6px; text-align: center; grid-column: span 3;">
                    <div style="font-size: 16px; font-weight: bold; color: white;">⭐ +${report.extraLessonScore || 0}</div>
                    <div style="font-size: 10px; color: white;">الدرس الإضافي</div>
                  </div>
                  ` : ''}
                </div>
                
                <!-- Recitation Details -->
                <div style="background: #f8f9fa; padding: 10px; border-radius: 6px; margin-bottom: 10px; font-size: 13px;">
                  <div style="margin-bottom: 6px;">
                    <strong style="color: #2196f3;">📖 الدرس:</strong>
                    <div style="color: #666; margin-top: 2px; margin-right: 20px;">${lessonDetails}</div>
                  </div>
                  ${report.hasExtraLesson ? `
                  <div style="margin-bottom: 6px; padding: 10px; background: linear-gradient(135deg, rgba(255,107,107,0.1) 0%, rgba(254,202,87,0.1) 100%); border-right: 3px solid #ff6b6b; border-radius: 4px;">
                    <strong style="color: #ff6b6b;">⭐ الدرس الإضافي (+${report.extraLessonScore}):</strong>
                    <div style="color: #666; margin-top: 2px; margin-right: 20px;">من ${report.extraLessonFrom || 'غير محدد'} إلى ${report.extraLessonTo || 'غير محدد'}</div>
                    <small style="color: #999; font-size: 11px;">${report.extraLessonCount || 0} درس إضافي</small>
                  </div>
                  ` : ''}
                  <div>
                    <strong style="color: #ff9800;">🔄 المراجعة:</strong>
                    <div style="color: #666; margin-top: 2px; margin-right: 20px;">${revisionDetails}</div>
                  </div>
                </div>
                
                <!-- Notes -->
                ${report.details ? `
                  <div style="background: #fffbea; padding: 8px; border-radius: 6px; margin-bottom: 10px; font-size: 12px; border-right: 3px solid #ffc107;">
                    <strong style="color: #f57c00;">📝 ملاحظات:</strong>
                    <p style="margin: 5px 0 0 0; color: #666; white-space: pre-wrap;">${report.details}</p>
                  </div>
                ` : ''}
                
                <!-- Action Buttons -->
                <div style="display: flex; gap: 8px; justify-content: flex-end;">
                  <button class="edit-report-btn" onclick="event.stopPropagation(); window.editReportDetails('${report.dateId}', ${JSON.stringify(report).replace(/"/g, '&quot;')})" style="padding: 6px 12px; font-size: 12px;">✏️ تعديل</button>
                  <button class="delete-report-btn" onclick="event.stopPropagation(); window.deleteReportConfirm('${report.dateId}', '${fullHijriDate}')" style="padding: 6px 12px; font-size: 12px;">🗑️ حذف</button>
                </div>
              </div>
            </td>
          </tr>
        `;
      }
    });
    
    tableHTML += '</tbody></table>';
    
    const summaryText = selectedMonthFilter === 'all' 
      ? `<h4>إجمالي التقارير: ${filteredReports.length} من ${completeReports.length}</h4>`
      : `<h4>تقارير الشهر المحدد: ${filteredReports.length}</h4>`;
    
    console.log('📊 Building reports HTML - Version 2.0');
    container.innerHTML = studentCardHTML + filterHTML + summaryText + tableHTML;
  } catch (error) {
    console.error('Error loading reports:', error);
    container.innerHTML = '<p style="color:red;">خطأ في تحميل التقارير</p>';
  }
};

// Toggle report details visibility
window.toggleReportDetails = function(detailsId) {
  const detailsRow = document.getElementById(detailsId);
  if (detailsRow) {
    const isVisible = detailsRow.style.display !== 'none';
    detailsRow.style.display = isVisible ? 'none' : 'table-row';
    
    // Toggle row background for visual feedback
    const mainRow = detailsRow.previousElementSibling;
    if (mainRow) {
      mainRow.style.background = isVisible ? '' : '#e8f5e9';
    }
  }
};

// Show struggles (incomplete scores)
window.showStruggles = async function() {
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('pastReportsSection').style.display = 'none';
  document.getElementById('strugglesSection').style.display = 'block';
  document.getElementById('monthlyExamSection').style.display = 'none';
  document.getElementById('attendanceReportSection').style.display = 'none';
  
  // Show close button
  const closeBtn = document.getElementById('closeSectionBtn');
  if (closeBtn) closeBtn.style.display = 'block';
  
  const container = document.getElementById('strugglesContainer');
  container.innerHTML = '<p>جاري تحميل التعثرات...</p>';
  
  try {
    const reportsSnap = await getDocs(collection(db, 'studentProgress', currentTeacherStudentId, 'dailyReports'));
    
    if (reportsSnap.empty) {
      container.innerHTML = '<p class="small">لا توجد تقارير لهذا الطالب</p>';
      return;
    }
    
    const struggles = [];
    reportsSnap.forEach(d => {
      const report = { dateId: d.id, ...d.data() };
      
      if (report.lessonScore < 5 || report.lessonSideScore < 5 || report.revisionScore < 5) {
        struggles.push(report);
      }
    });
    
    if (struggles.length === 0) {
      container.innerHTML = '<p style="color: green;">✅ ممتاز! لا توجد تعثرات لهذا الطالب</p>';
      return;
    }
    
    struggles.sort((a, b) => b.dateId.localeCompare(a.dateId));
    
    let html = `<p><strong>عدد الأيام التي بها تعثرات: ${struggles.length}</strong></p>`;
    
    struggles.forEach(report => {
      // report.dateId is in Hijri format (e.g., "1447-06-05")
      const hijriParts = report.dateId.split('-');
      const hijriYear = hijriParts[0];
      const hijriMonth = parseInt(hijriParts[1]);
      const hijriDay = parseInt(hijriParts[2]);
      
      // Get month name
      const monthNames = [
        'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر',
        'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان',
        'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
      ];
      const monthName = monthNames[hijriMonth - 1];
      const hijriDate = `${hijriDay} ${monthName} ${hijriYear} هـ`;
      
      // Get day name from gregorianDate field if available
      let dayName;
      if (report.gregorianDate) {
        const gregorianParts = report.gregorianDate.split('-');
        const date = new Date(gregorianParts[0], gregorianParts[1] - 1, gregorianParts[2], 12, 0, 0);
        dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(date);
      } else {
        // Fallback: assume dateId is Gregorian (for old records)
        const dateParts = report.dateId.split('-');
        const date = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], 12, 0, 0);
        dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(date);
      }
      
      html += `<div class="struggle-item"><h4>📅 ${dayName} ${hijriDate}</h4>`;
      
      if (report.lessonScore < 5) {
        html += `<p>❌ <strong>الدرس:</strong> ${report.lessonScore}/5 — من ${report.lessonFrom || '-'} إلى ${report.lessonTo || '-'}</p>`;
      }
      
      if (report.lessonSideScore < 5) {
        html += `<p>❌ <strong>جنب الدرس:</strong> ${report.lessonSideScore}/5 — ${report.lessonSideText || '-'}</p>`;
      }
      
      if (report.revisionScore < 5) {
        html += `<p>❌ <strong>المراجعة:</strong> ${report.revisionScore}/5 — من ${report.revisionFrom || '-'} إلى ${report.revisionTo || '-'}</p>`;
      }
      
      html += `<p class="small"><strong>المجموع الكلي:</strong> ${report.totalScore || 0}/30</p></div>`;
    });
    
    container.innerHTML = html;
  } catch (error) {
    console.error('Error loading struggles:', error);
    container.innerHTML = '<p style="color:red;">خطأ في تحميل التعثرات</p>';
  }
};

// Setup event listeners
function setupEventListeners() {
  // Check if dropdown exists (old design compatibility)
  if (teacherStudentSelect) {
    teacherStudentSelect.addEventListener('change', (e) => {
      const studentId = e.target.value;
      if (!studentId) {
        teacherStudentActions.style.display = 'none';
        return;
      }
      
      const selectedOption = e.target.options[e.target.selectedIndex];
      const studentText = selectedOption.textContent;
      
      currentTeacherStudentId = studentId;
      currentTeacherStudentName = studentText.split(' — ')[1] || studentId;
      
      // Reset assessment form for new student
      resetAssessmentForm();
      
      // selectedTeacherStudentSpan element removed from HTML
      // Student name now shown in individual section cards
      teacherStudentActions.style.display = 'block';
      
      // Update student score and rank display (kept for compatibility)
      updateStudentScoreDisplay(studentId);
      
      // Hide all sections
      document.getElementById('newAssessmentForm').style.display = 'none';
      document.getElementById('pastReportsSection').style.display = 'none';
      document.getElementById('strugglesSection').style.display = 'none';
      document.getElementById('monthlyExamSection').style.display = 'none';
      document.getElementById('attendanceReportSection').style.display = 'none';
    });
  }
}

// Load today's struggling students
async function loadTodayStrugglingStudents(classId) {
  try {
    // Get today's date in accurate Hijri format (YYYY-MM-DD)
    const todayHijriData = getCurrentHijriDate();
    const todayHijriId = todayHijriData.hijri; // e.g., "1447-06-20" - accurate format
    
    // Get Hijri date display (e.g., "20 جمادى الآخرة 1447 هـ")
    const [year, month, day] = todayHijriId.split('-');
    const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
    const monthName = hijriMonths[parseInt(month) - 1];
    const todayHijriDisplay = `${parseInt(day)} ${monthName} ${year} هـ`;
    
    // Get current day name in Arabic
    const todayDate = new Date();
    const dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(todayDate);
    
    console.log('Checking for struggling students on accurate Hijri date:', todayHijriId);
    console.log('Display format:', todayHijriDisplay);
    
    // Get all students in this class
    const studentsQuery = query(
      collection(db, 'users'),
      where('role', '==', 'student'),
      where('classId', '==', classId)
    );
    const studentsSnap = await getDocs(studentsQuery);
    
    console.log('Found students:', studentsSnap.size);
    
    const strugglingStudents = [];
    
    // Check each student's report for today
    for (const studentDoc of studentsSnap.docs) {
      const studentId = studentDoc.id;
      const studentData = studentDoc.data();
      const studentName = studentData.name || studentId;
      
      console.log(`Checking student: ${studentId} - ${studentName}`);
      
      // Get today's report specifically using Hijri date ID
      try {
        const todayReportRef = doc(db, 'studentProgress', studentId, 'dailyReports', todayHijriId);
        const todayReportSnap = await getDoc(todayReportRef);
        
        if (todayReportSnap.exists()) {
          const todayReport = todayReportSnap.data();
          console.log(`  Found today's report for ${studentId}:`, todayReport);
          
          const issues = [];
          
          // Check for struggles (scores < 5 for most, < 25 for lesson)
          if (todayReport.lessonScore !== undefined && todayReport.lessonScore < 5) {
            issues.push(`الدرس: ${todayReport.lessonScore}/25`);
          }
          if (todayReport.lessonSideScore !== undefined && todayReport.lessonSideScore < 5) {
            issues.push(`جنب الدرس: ${todayReport.lessonSideScore}/5`);
          }
          if (todayReport.revisionScore !== undefined && todayReport.revisionScore < 5) {
            issues.push(`المراجعة: ${todayReport.revisionScore}/5`);
          }
          
          console.log(`  Issues found:`, issues);
          
          if (issues.length > 0) {
            strugglingStudents.push({
              id: studentId,
              name: studentName,
              issues: issues,
              scores: {
                lesson: todayReport.lessonScore,
                lessonSide: todayReport.lessonSideScore,
                revision: todayReport.revisionScore
              }
            });
          }
        } else {
          console.log(`  No report found for today for ${studentId}`);
        }
      } catch (error) {
        console.error(`  Error checking report for ${studentId}:`, error);
      }
    }
    
    console.log('Total struggling students:', strugglingStudents.length);
    
    // Note: The red box (strugglingStudentsSection) has been removed from HTML
    // Struggling students are now only shown in the "متعثرو اليوم" modal report
    // This function now only stores data for internal use
    
    if (strugglingStudents.length > 0) {
      // Store struggling students data for sharing/reporting
      window.strugglingDataForSharing = {
        students: strugglingStudents,
        date: todayHijriDisplay,
        dayName: dayName,
        classId: classId
      };
      
      console.log('✅ Struggling students data stored for reporting:', strugglingStudents.length);
    } else {
      window.strugglingDataForSharing = null;
      console.log('✅ No struggling students today');
    }
  } catch (error) {
    console.error('Error loading struggling students:', error);
  }
}

// Send struggling students list to admin
window.sendStrugglingToAdmin = async function() {
  if (!window.currentStrugglingStudents || window.currentStrugglingStudents.length === 0) {
    alert('لا يوجد طلاب متعثرين لإرسالهم');
    return;
  }
  
  try {
    const teacherId = sessionStorage.getItem('loggedInTeacher');
    const teacherName = sessionStorage.getItem('loggedInTeacherName');
    const todayHijri = getTodayForStorage(); // Hijri date in YYYY-MM-DD format (from accurate calendar)
    
    // Get day name from accurate calendar
    const dateEntry = accurateHijriDates.find(d => d.hijri === todayHijri);
    let dayName = '';
    if (dateEntry) {
      const [gYear, gMonth, gDay] = dateEntry.gregorian.split('-').map(Number);
      const gregorianDate = new Date(gYear, gMonth - 1, gDay, 12, 0, 0);
      dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(gregorianDate);
    }
    
    // Save struggling report to Firestore
    await setDoc(doc(db, 'strugglingReports', `${teacherId}_${todayHijri}`), {
      teacherId: teacherId,
      teacherName: teacherName,
      classId: currentTeacherClassId,
      dateId: todayHijri, // Hijri format YYYY-MM-DD
      dayName: dayName, // اسم اليوم
      timestamp: serverTimestamp(),
      students: window.currentStrugglingStudents
    });
    
    alert('✅ تم إرسال القائمة للإدارة بنجاح!');
    
    // Reload struggling students list to show sent status
    loadTodayStrugglingStudents(currentTeacherClassId);
  } catch (error) {
    console.error('Error sending struggling report:', error);
    alert('حدث خطأ أثناء إرسال القائمة');
  }
};

// Load monthly scores for all students in the class
async function loadMonthlyScores(classId) {
  const startTime = performance.now();
  try {
    // Get current Hijri month and year
    const now = new Date();
    now.setHours(12, 0, 0, 0); // Noon for accurate conversion
    
    const hijriFormatter = new Intl.DateTimeFormat('en-SA-u-ca-islamic', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'Asia/Riyadh'
    });
    
    const parts = hijriFormatter.formatToParts(now);
    const currentHijriYear = parts.find(p => p.type === 'year').value;
    const currentHijriMonth = parts.find(p => p.type === 'month').value;
    
    // Create Hijri month prefix (e.g., "1447-06" for all dates in Jumada al-Akhirah 1447)
    const hijriMonthPrefix = `${currentHijriYear}-${currentHijriMonth}`;
    
    // Step 1: Get all students in this class
    const studentsQueryStart = performance.now();
    const studentsQuery = query(
      collection(db, 'users'),
      where('role', '==', 'student'),
      where('classId', '==', classId)
    );
    const studentsSnap = await getDocs(studentsQuery);
    console.log(`⏱️ استعلام الطلاب: ${(performance.now() - studentsQueryStart).toFixed(0)}ms - عدد الطلاب: ${studentsSnap.size}`);
    
    // Create student IDs set for filtering
    const studentIds = new Set(studentsSnap.docs.map(doc => doc.id));
    const studentNames = {};
    studentsSnap.docs.forEach(doc => {
      studentNames[doc.id] = doc.data().name || doc.id;
    });
    
    // Step 2: Fetch ALL daily reports for current month using collectionGroup
    const reportsQueryStart = performance.now();
    // ✅ تحسين: إضافة حد أقصى للنتائج
    const allReportsQuery = query(
      collectionGroup(db, 'dailyReports'),
      limit(500)  // حد أقصى معقول لشهر واحد
    );
    const allReportsSnap = await getDocs(allReportsQuery);
    console.log(`⏱️ استعلام التقارير: ${(performance.now() - reportsQueryStart).toFixed(0)}ms - عدد التقارير: ${allReportsSnap.size}`);
    
    // Step 3: Process reports in memory and filter by month and class
    const studentScoresMap = new Map();
    
    // Initialize all students with 0 scores
    studentIds.forEach(id => {
      studentScoresMap.set(id, {
        id,
        name: studentNames[id],
        totalScore: 0,
        daysCount: 0,
        examScore: 0,
        average: 0
      });
    });
    
    // Process daily reports
    allReportsSnap.forEach(reportDoc => {
      const pathParts = reportDoc.ref.path.split('/');
      // Path format: studentProgress/{studentId}/dailyReports/{dateId}
      if (pathParts.length >= 2) {
        const studentId = pathParts[1];
        const reportDateId = reportDoc.id;
        
        // Only process if student belongs to this class and report is from current month
        if (studentIds.has(studentId) && reportDateId.startsWith(hijriMonthPrefix)) {
          const reportData = reportDoc.data();
          const studentData = studentScoresMap.get(studentId);
          if (studentData) {
            studentData.totalScore += reportData.totalScore || 0;
            studentData.daysCount++;
          }
        }
      }
    });
    
    // Step 4: Fetch ALL exam reports using collectionGroup
    const examsQueryStart = performance.now();
    // ✅ تحسين: إضافة حد أقصى للنتائج
    const allExamsQuery = query(
      collectionGroup(db, 'examReports'),
      limit(200)  // حد أقصى للاختبارات
    );
    const allExamsSnap = await getDocs(allExamsQuery);
    console.log(`⏱️ استعلام الاختبارات: ${(performance.now() - examsQueryStart).toFixed(0)}ms - عدد الاختبارات: ${allExamsSnap.size}`);
    
    // Process exam reports
    allExamsSnap.forEach(examDoc => {
      const pathParts = examDoc.ref.path.split('/');
      // Path format: studentProgress/{studentId}/examReports/{dateId}
      if (pathParts.length >= 2) {
        const studentId = pathParts[1];
        const examDateId = examDoc.id;
        
        // Only process if student belongs to this class and exam is from current month
        if (studentIds.has(studentId) && examDateId.startsWith(hijriMonthPrefix)) {
          const examData = examDoc.data();
          const studentData = studentScoresMap.get(studentId);
          if (studentData) {
            studentData.examScore = examData.finalScore || 0;
          }
        }
      }
    });
    
    // Step 5: Calculate averages and convert to array
    const studentsScores = Array.from(studentScoresMap.values());
    studentsScores.forEach(student => {
      student.average = (student.examScore > 0) ? ((student.totalScore + student.examScore) / 2) : 0;
    });
    
    // Sort by average (descending)
    studentsScores.sort((a, b) => b.average - a.average);
    
    // Add rank to each student
    studentsScores.forEach((student, index) => {
      student.rank = index + 1;
    });
    
    // Store for later use
    window.currentClassScores = studentsScores;
    
    const endTime = performance.now();
    console.log(`✅ تم تحميل ترتيب ${studentsScores.length} طالب في ${(endTime - startTime).toFixed(0)}ms (${((endTime - startTime)/1000).toFixed(2)} ثانية)`);
    
    // Display the scores
    displayMonthlyScores(studentsScores);
    
  } catch (error) {
    console.error('Error loading monthly scores:', error);
  }
}

// Display monthly scores
function displayMonthlyScores(studentsScores) {
  const allStudentsList = document.getElementById('allStudentsList');
  
  if (!allStudentsList) return;
  
  if (studentsScores.length === 0) {
    allStudentsList.innerHTML = '<p style="text-align: center; color: #999; padding: 20px;">لا توجد بيانات</p>';
    return;
  }
  
  // Medal icons for top 3
  const medals = ['🥇', '🥈', '🥉'];
  
  // Display all students in a single list
  allStudentsList.innerHTML = studentsScores.map(student => {
    const rankDisplay = student.rank <= 3 ? medals[student.rank - 1] : `#${student.rank}`;
    const avgDisplay = student.average > 0 ? student.average.toFixed(1) : '0.0';
    const rowBg = student.rank <= 3 ? '#f0f7ff' : (student.rank % 2 === 0 ? '#f9f9f9' : 'white');
    
    return `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-bottom: 1px solid #e0e0e0; background: ${rowBg}; border-radius: 5px; margin-bottom: 3px;">
        <div style="display: flex; align-items: center; gap: 8px; flex: 1;">
          <span style="font-size: 18px; font-weight: bold; min-width: 30px;">${rankDisplay}</span>
          <span style="font-weight: ${student.rank <= 3 ? 'bold' : '500'}; color: #333; font-size: 14px;">${student.name}</span>
        </div>
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <div style="text-align: center; min-width: 45px;">
            <div style="font-size: 10px; color: #666;">النقاط</div>
            <div style="font-size: 14px; font-weight: bold; color: #667eea;">${student.totalScore}</div>
          </div>
          <div style="text-align: center; min-width: 50px;">
            <div style="font-size: 10px; color: #666;">الاختبار</div>
            <div style="font-size: 14px; font-weight: bold; color: #764ba2;">${student.examScore}</div>
          </div>
          <div style="text-align: center; min-width: 50px;">
            <div style="font-size: 10px; color: #666;">المعدل</div>
            <div style="font-size: 15px; font-weight: bold; color: ${student.rank <= 3 ? '#28a745' : '#17a2b8'};">${avgDisplay}</div>
          </div>
          <span onclick="editStudentExamScore('${student.id}', '${student.name.replace(/'/g, "\\'")}', ${student.examScore})" 
                style="font-size: 18px; cursor: pointer; padding: 4px; opacity: 0.7; transition: opacity 0.2s, transform 0.2s;" 
                onmouseover="this.style.opacity='1'; this.style.transform='scale(1.2)'" 
                onmouseout="this.style.opacity='0.7'; this.style.transform='scale(1)'"
                title="تعديل درجة الاختبار">✏️</span>
        </div>
      </div>
    `;
  }).join('');
}

// Edit student exam score manually
window.editStudentExamScore = async function(studentId, studentName, currentExamScore) {
  const newScore = prompt(`تعديل درجة الاختبار لـ ${studentName}\nالدرجة الحالية: ${currentExamScore}\n\nأدخل الدرجة الجديدة (0-100):`, currentExamScore);
  
  if (newScore === null) return; // User cancelled
  
  const scoreValue = parseFloat(newScore);
  
  // Validate input
  if (isNaN(scoreValue) || scoreValue < 0 || scoreValue > 100) {
    alert('❌ يرجى إدخال درجة صحيحة بين 0 و 100');
    return;
  }
  
  try {
    // Get current Hijri date for exam ID
    const todayHijriData = getCurrentHijriDate();
    const examId = todayHijriData.hijri; // Format: "1447-06-20"
    
    // Save to examReports collection
    const examReportRef = doc(db, 'studentProgress', studentId, 'examReports', examId);
    await setDoc(examReportRef, {
      studentId: studentId,
      studentName: studentName,
      examDate: examId,
      finalScore: scoreValue,
      maxScore: 100,
      passPercent: 97,
      isPassed: scoreValue >= 97,
      questionsCount: 0,
      errorCounts: {
        tanbih: 0,
        khata: 0,
        tajweed: 0,
        lahn: 0
      },
      manualEntry: true,
      timestamp: serverTimestamp()
    });
    
    // Update student's exam score in users collection
    const studentRef = doc(db, 'users', studentId);
    await updateDoc(studentRef, {
      examScore: scoreValue,
      lastExamDate: examId
    });
    
    // Reload monthly scores to update display
    await loadMonthlyScores(currentTeacherClassId);
    
    alert(`✅ تم حفظ درجة الاختبار بنجاح\n${studentName}: ${scoreValue} / 100`);
    
  } catch (error) {
    console.error('Error saving manual exam score:', error);
    alert('❌ حدث خطأ في حفظ الدرجة: ' + error.message);
  }
};

// Get student rank and score by ID
function getStudentRankAndScore(studentId) {
  if (!window.currentClassScores) return { rank: '-', score: 0 };
  
  const student = window.currentClassScores.find(s => s.id === studentId);
  return student ? { rank: student.rank, score: student.totalScore } : { rank: '-', score: 0 };
}

// Update student score display (kept for compatibility but elements removed from HTML)
function updateStudentScoreDisplay(studentId) {
  // Elements removed from HTML - this function is kept for compatibility
  // The score and rank are now shown in the compact card in past reports section
}

// Load student monthly score
async function loadStudentMonthlyScore(studentId) {
  try {
    // First, ensure we have class scores loaded
    if (!window.currentClassScores || window.currentClassScores.length === 0) {
      await loadMonthlyScores(currentTeacherClassId);
    }
    
    // Update display
    updateStudentScoreDisplay(studentId);
  } catch (error) {
    console.error('Error loading student monthly score:', error);
  }
}

// Show Monthly Exam Section
window.showMonthlyExam = function() {
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('pastReportsSection').style.display = 'none';
  document.getElementById('strugglesSection').style.display = 'none';
  document.getElementById('monthlyExamSection').style.display = 'block';
  document.getElementById('attendanceReportSection').style.display = 'none';
  
  // Show close button
  const closeBtn = document.getElementById('closeSectionBtn');
  if (closeBtn) closeBtn.style.display = 'block';
  
  // Fill student and teacher info
  document.getElementById('examStudentName').value = currentTeacherStudentName || '';
  document.getElementById('examTeacherName').value = sessionStorage.getItem('loggedInTeacherName') || '';
  document.getElementById('examDate').value = formatHijriDate(new Date());
  
  // Hide send to admin button initially
  document.getElementById('sendExamToAdminBtn').style.display = 'none';
};

// Show Class Attendance Report (all students)
window.showClassAttendanceReport = async function() {
  document.getElementById('classAttendanceReportSection').style.display = 'block';
  
  // Fill teacher info
  const teacherName = sessionStorage.getItem('loggedInTeacherName') || 'المعلم';
  document.getElementById('classAttendanceTeacherName').textContent = teacherName;
  
  await loadClassAttendanceReport(currentTeacherClassId);
};

// Hide Class Attendance Report
window.hideClassAttendanceReport = function() {
  document.getElementById('classAttendanceReportSection').style.display = 'none';
};

// Load attendance report for entire class
async function loadClassAttendanceReport(classId) {
  console.log('🔵 loadClassAttendanceReport: Start, classId:', classId);
  const tbody = document.getElementById('classAttendanceTableBody');
  console.log('🔵 tbody element:', tbody);
  tbody.innerHTML = '<div style="text-align: center; padding: 20px; color: #999;">جاري تحميل البيانات...</div>';
  
  try {
    // Get all students in the class
    console.log('🔵 Fetching students for class:', classId);
    const studentsSnap = await getDocs(query(collection(db, 'users'), where('classId', '==', classId), where('role', '==', 'student')));
    console.log('🔵 Students found:', studentsSnap.size);
    
    if (studentsSnap.empty) {
      console.log('⚠️ No students found');
      tbody.innerHTML = '<div style="text-align: center; padding: 20px; color: #999;">لا يوجد طلاب في هذه الحلقة</div>';
      return;
    }
    
    document.getElementById('classAttendanceTotalStudents').textContent = studentsSnap.size;
    
    // Get current Hijri month info using accurate calendar
    const today = new Date();
    const currentMonth = formatHijriDate(today);
    document.getElementById('classAttendancePeriod').textContent = currentMonth;
    
    // Get all study days (Sunday-Thursday) in current Hijri month
    const studyDays = getStudyDaysInCurrentHijriMonth();
    
    // Populate date filter dropdown
    const dateFilter = document.getElementById('attendanceDateFilter');
    dateFilter.innerHTML = '<option value="all">جميع أيام الشهر الحالي</option>';
    studyDays.forEach(day => {
      const option = document.createElement('option');
      option.value = day;
      
      // Format date for display
      const parts = day.split('-');
      const hijriYear = parts[0];
      const hijriMonth = parseInt(parts[1]);
      const hijriDay = parseInt(parts[2]);
      const monthNames = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
      const monthName = monthNames[hijriMonth - 1];
      
      option.textContent = `${hijriDay} ${monthName} ${hijriYear} هـ`;
      dateFilter.appendChild(option);
    });
    
    // Collect attendance data for each student
    const attendanceData = [];
    
    for (const studentDoc of studentsSnap.docs) {
      const studentId = studentDoc.id;
      const studentData = studentDoc.data();
      const studentName = studentData.name || 'غير محدد';
      
      // Get all daily reports for this student
      const reportsSnap = await getDocs(collection(db, 'studentProgress', studentId, 'dailyReports'));
      
      // Count for each status
      let presentCount = 0;  // Has assessment (not absent)
      let absentCount = 0;   // Marked as absent
      let notAssessedCount = 0; // No record at all
      
      studyDays.forEach(studyDay => {
        const reportDoc = reportsSnap.docs.find(doc => doc.id === studyDay);
        
        if (reportDoc) {
          const reportData = reportDoc.data();
          
          // Check status field first, then fallback to checking if it's an actual assessment
          if (reportData.status === 'absent') {
            // Explicitly marked as absent
            absentCount++;
          } else if (reportData.status === 'present' || reportData.totalScore !== undefined) {
            // Either explicitly marked as present, or has scores (old format)
            presentCount++;
          } else {
            // Has record but unclear status
            notAssessedCount++;
          }
        } else {
          notAssessedCount++;
        }
      });
      
      attendanceData.push({
        id: studentId,
        name: studentName,
        present: presentCount,
        absent: absentCount,
        notAssessed: notAssessedCount,
        total: studyDays.length
      });
    }
    
    // Sort by name
    attendanceData.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    
    // Store for filtering
    window.currentAttendanceData = attendanceData;
    window.currentStudyDays = studyDays;
    
    // Display table
    displayAttendanceTable(attendanceData);
    console.log('✅ loadClassAttendanceReport: Complete');
    
  } catch (error) {
    console.error('❌ Error loading attendance report:', error);
    tbody.innerHTML = '<div style="text-align: center; padding: 20px; color: red;">حدث خطأ في تحميل البيانات</div>';
  }
}

// Display attendance table
function displayAttendanceTable(attendanceData) {
  console.log('🔵 displayAttendanceTable: Displaying', attendanceData.length, 'students');
  const tbody = document.getElementById('classAttendanceTableBody');
  
  if (attendanceData.length === 0) {
    tbody.innerHTML = '<div style="text-align: center; padding: 20px; color: #999;">لا توجد بيانات حضور</div>';
    return;
  }
  
  // Build mobile-friendly compact list
  tbody.innerHTML = attendanceData.map((student, index) => {
    const uniqueId = `attendance-student-${student.id}`;
    
    return `
      <!-- Student Card -->
      <div onclick="toggleAttendanceDetails('${uniqueId}')" style="background: white; padding: 12px 15px; border-radius: 8px; border: 2px solid #e0e0e0; cursor: pointer; transition: all 0.2s;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <div style="flex: 1;">
            <div style="font-weight: bold; color: #333; font-size: 15px; margin-bottom: 4px;">
              ${index + 1}. ${student.name}
            </div>
            <div style="font-size: 12px; color: #666;">
              <span style="background: #28a745; color: white; padding: 2px 8px; border-radius: 10px; margin-left: 5px;">✅ ${student.present}</span>
              <span style="background: #dc3545; color: white; padding: 2px 8px; border-radius: 10px; margin-left: 5px;">❌ ${student.absent}</span>
              <span style="background: #ffc107; color: white; padding: 2px 8px; border-radius: 10px;">⏳ ${student.notAssessed}</span>
            </div>
          </div>
          <div style="font-size: 16px; font-weight: bold; color: #17a2b8; min-width: 40px; text-align: center;">
            ${student.total}
          </div>
        </div>
      </div>
      
      <!-- Expanded Details -->
      <div id="${uniqueId}" style="display: none; background: #f8f9fa; padding: 12px 15px; border-radius: 8px; margin-top: -6px; border: 2px solid #e0e0e0; border-top: none; animation: slideDown 0.3s ease;">
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px;">
          <div style="background: #e8f5e9; padding: 10px; border-radius: 6px; text-align: center;">
            <div style="font-size: 12px; color: #666; margin-bottom: 4px;">✅ حاضر</div>
            <div style="font-size: 20px; font-weight: bold; color: #28a745;">${student.present}</div>
          </div>
          <div style="background: #ffebee; padding: 10px; border-radius: 6px; text-align: center;">
            <div style="font-size: 12px; color: #666; margin-bottom: 4px;">❌ غائب</div>
            <div style="font-size: 20px; font-weight: bold; color: #dc3545;">${student.absent}</div>
          </div>
          <div style="background: #fff3e0; padding: 10px; border-radius: 6px; text-align: center;">
            <div style="font-size: 12px; color: #666; margin-bottom: 4px;">⏳ لم يُقيَّم</div>
            <div style="font-size: 20px; font-weight: bold; color: #ffc107;">${student.notAssessed}</div>
          </div>
        </div>
        <div style="margin-top: 10px; text-align: center; background: #e3f2fd; padding: 10px; border-radius: 6px;">
          <div style="font-size: 12px; color: #666;">📊 إجمالي الأيام</div>
          <div style="font-size: 20px; font-weight: bold; color: #17a2b8;">${student.total}</div>
        </div>
      </div>
    `;
  }).join('');
  
  console.log('✅ Attendance table displayed');
}

// Toggle attendance details
window.toggleAttendanceDetails = function(uniqueId) {
  const detailsDiv = document.getElementById(uniqueId);
  if (detailsDiv.style.display === 'none' || detailsDiv.style.display === '') {
    detailsDiv.style.display = 'block';
  } else {
    detailsDiv.style.display = 'none';
  }
};

// Filter attendance by date
window.filterAttendanceByDate = async function() {
  console.log('🔵 filterAttendanceByDate: Start');
  const selectedDate = document.getElementById('attendanceDateFilter').value;
  console.log('🔵 Selected date:', selectedDate);
  
  if (selectedDate === 'all') {
    // Show all days
    console.log('🔵 Showing all days data');
    displayAttendanceTable(window.currentAttendanceData);
    return;
  }
  
  // Filter for specific date
  const tbody = document.getElementById('classAttendanceTableBody');
  tbody.innerHTML = '<div style="text-align: center; padding: 20px; color: #999;">جاري تحميل البيانات...</div>';
  
  try {
    console.log('🔵 Fetching students for specific date...');
    const studentsSnap = await getDocs(query(collection(db, 'users'), where('classId', '==', currentTeacherClassId), where('role', '==', 'student')));
    console.log('🔵 Students found:', studentsSnap.size);
    
    const dayData = [];
    
    for (const studentDoc of studentsSnap.docs) {
      const studentId = studentDoc.id;
      const studentData = studentDoc.data();
      const studentName = studentData.name || 'غير محدد';
      
      // Check report for selected date
      const reportRef = doc(db, 'studentProgress', studentId, 'dailyReports', selectedDate);
      const reportSnap = await getDoc(reportRef);
      
      let status = 'لم يُقيَّم';
      let statusColor = '#ffc107';
      let statusIcon = '⏳';
      
      if (reportSnap.exists()) {
        const reportData = reportSnap.data();
        
        if (reportData.status === 'absent') {
          status = 'غائب';
          statusColor = '#dc3545';
          statusIcon = '❌';
        } else if (reportData.status === 'present' || reportData.totalScore !== undefined) {
          // Either explicitly marked as present, or has scores (old format)
          status = 'حاضر';
          statusColor = '#28a745';
          statusIcon = '✅';
        }
      }
      
      dayData.push({
        id: studentId,
        name: studentName,
        status: status,
        statusColor: statusColor,
        statusIcon: statusIcon
      });
    }
    
    // Sort by name
    dayData.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    console.log('🔵 Day data prepared:', dayData.length, 'students');
    
    // Display single day view - Mobile-friendly cards
    tbody.innerHTML = dayData.map((student, index) => {
      return `
        <div style="background: white; padding: 12px 15px; border-radius: 8px; border: 2px solid #e0e0e0; margin-bottom: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div style="flex: 1;">
              <div style="font-weight: bold; color: #333; font-size: 15px;">
                ${index + 1}. ${student.name}
              </div>
            </div>
            <div style="background: ${student.statusColor}; color: white; padding: 8px 15px; border-radius: 20px; font-weight: bold; font-size: 14px;">
              ${student.statusIcon} ${student.status}
            </div>
          </div>
        </div>
      `;
    }).join('');
    
    console.log('✅ Single day view displayed');
    
  } catch (error) {
    console.error('❌ Error filtering attendance:', error);
    tbody.innerHTML = '<div style="text-align: center; padding: 20px; color: red;">حدث خطأ في تحميل البيانات</div>';
  }
};

// Show Student Attendance Report (single student)
window.showStudentAttendanceReport = async function() {
  if (!currentTeacherStudentId) {
    alert('لم يتم اختيار طالب');
    return;
  }
  
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('pastReportsSection').style.display = 'none';
  document.getElementById('strugglesSection').style.display = 'none';
  document.getElementById('monthlyExamSection').style.display = 'none';
  document.getElementById('attendanceReportSection').style.display = 'block';
  
  // Show close button
  const closeBtn = document.getElementById('closeSectionBtn');
  if (closeBtn) closeBtn.style.display = 'block';
  
  await loadStudentAttendanceReport(currentTeacherStudentId, currentTeacherStudentName);
};

// Load attendance report for single student
async function loadStudentAttendanceReport(studentId, studentName) {
  try {
    // Fill student name
    document.getElementById('studentAttendanceName').textContent = studentName;
    
    // Get current month info using accurate calendar
    const today = new Date();
    const currentMonth = formatHijriDate(today);
    document.getElementById('studentAttendancePeriod').textContent = currentMonth;
    
    // Get all study days (Sunday-Thursday) in current Hijri month
    const studyDays = getStudyDaysInCurrentHijriMonth();
    const totalStudyDays = studyDays.length;
    
    // Get student reports
    const reportsSnap = await getDocs(collection(db, 'studentProgress', studentId, 'dailyReports'));
    
    // Count how many study days have reports (present days)
    let presentCount = 0;
    studyDays.forEach(studyDay => {
      // Check if there's a report for this study day
      const hasReport = reportsSnap.docs.some(doc => doc.id === studyDay);
      if (hasReport) {
        presentCount++;
      }
    });
    
    const absentCount = totalStudyDays - presentCount;
    
    // Update display (only 2 cards: present and absent)
    document.getElementById('studentPresentDays').textContent = presentCount;
    document.getElementById('studentAbsentDays').textContent = absentCount;
    
  } catch (error) {
    console.error('Error loading student attendance:', error);
    alert('حدث خطأ في تحميل بيانات الحضور');
  }
}

// Send absent student to admin
window.sendAbsentStudentToAdmin = async function(studentId, studentName, absentCount) {
  if (!confirm(`هل تريد إرسال تقرير غياب الطالب "${studentName}" للإدارة؟\nعدد أيام الغياب: ${absentCount}`)) {
    return;
  }
  
  try {
    const hijriToday = getCurrentHijriDate();
    const todayHijriId = hijriToday?.hijri || getTodayForStorage(); // "1447-06-05"
    
    const teacherName = sessionStorage.getItem('loggedInTeacherName') || 'المعلم';
    const currentMonth = formatHijriDate(new Date());
    
    // Save to absentStudentsReports collection
    const reportRef = doc(db, 'absentStudentsReports', `${studentId}_${todayHijriId}`);
    await setDoc(reportRef, {
      studentId: studentId,
      studentName: studentName,
      absentCount: absentCount,
      month: currentMonth,
      dateId: todayHijriId, // Hijri date ID (YYYY-MM-DD format)
      timestamp: serverTimestamp(),
      teacherName: teacherName,
      classId: currentTeacherClassId
    });
    
    alert(`✅ تم إرسال تقرير غياب الطالب "${studentName}" للإدارة بنجاح`);
    
    // Reload attendance report
    await loadClassAttendanceReport(currentTeacherClassId);
    
  } catch (error) {
    console.error('Error sending absent student report:', error);
    alert('❌ حدث خطأ في الإرسال: ' + error.message);
  }
};

// Generate exam questions
window.generateExamQuestions = function() {
  const count = parseInt(document.getElementById('examQuestionsCount').value) || 6;
  const container = document.getElementById('examQuestionsDisplay');
  container.innerHTML = '';
  
  // Sample surahs for exam
  const examSurahs = quranSurahs.slice(); // All surahs
  
  let cardsHTML = '';
  
  for (let i = 1; i <= count; i++) {
    const randomIndex = Math.floor(Math.random() * examSurahs.length);
    const surah = examSurahs[randomIndex];
    
    cardsHTML += `
      <div class="exam-question-card" data-question="${i}" style="background: white; padding: 15px; border-radius: 12px; margin-bottom: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); border: 2px solid #667eea;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px; border-radius: 8px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center;">
          <span style="font-weight: bold; font-size: 16px;">📝 السؤال ${i}</span>
          <span class="exam-row-points" style="background: rgba(255,255,255,0.3); padding: 5px 15px; border-radius: 20px; font-weight: bold;">0 نقطة</span>
        </div>
        
        <!-- السورة والموضع -->
        <div style="margin-bottom: 15px;">
          <label style="display: block; margin-bottom: 5px; color: #666; font-size: 13px; font-weight: bold;">📖 السورة</label>
          <input type="text" class="exam-surah-input" list="surahDatalist" value="${surah.name}" style="width: 100%; padding: 10px; border: 2px solid #e0e0e0; border-radius: 8px; font-size: 14px;" />
        </div>
        
        <div style="margin-bottom: 15px;">
          <label style="display: block; margin-bottom: 5px; color: #666; font-size: 13px; font-weight: bold;">📍 الموضع (اختياري)</label>
          <input type="text" class="exam-position-input" placeholder="مثال: من الآية 1 إلى الآية 10" style="width: 100%; padding: 10px; border: 2px solid #e0e0e0; border-radius: 8px; font-size: 14px;" />
        </div>
        
        <!-- الأخطاء -->
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 15px;">
          <h4 style="margin: 0 0 12px 0; color: #333; font-size: 14px;">⚠️ تسجيل الأخطاء</h4>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px;">
            
            <div style="background: #ffeaa7; padding: 10px; border-radius: 8px;">
              <label style="display: block; margin-bottom: 6px; color: #666; font-size: 12px; text-align: center; font-weight: bold;">⚡ تنبيه</label>
              <div style="display: flex; align-items: center; justify-content: center; gap: 5px;">
                <button onclick="changeExamCount(this, 'tanbih', -1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">-</button>
                <input type="number" class="exam-count" data-type="tanbih" value="0" min="0" style="width: 50px; padding: 6px; text-align: center; border: 2px solid #fdcb6e; border-radius: 6px; font-weight: bold;" onchange="calculateExamResults()" />
                <button onclick="changeExamCount(this, 'tanbih', 1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">+</button>
              </div>
            </div>
            
            <div style="background: #fab1a0; padding: 10px; border-radius: 8px;">
              <label style="display: block; margin-bottom: 6px; color: #666; font-size: 12px; text-align: center; font-weight: bold;">❌ خطأ</label>
              <div style="display: flex; align-items: center; justify-content: center; gap: 5px;">
                <button onclick="changeExamCount(this, 'khata', -1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">-</button>
                <input type="number" class="exam-count" data-type="khata" value="0" min="0" style="width: 50px; padding: 6px; text-align: center; border: 2px solid #e17055; border-radius: 6px; font-weight: bold;" onchange="calculateExamResults()" />
                <button onclick="changeExamCount(this, 'khata', 1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">+</button>
              </div>
            </div>
            
            <div style="background: #a29bfe; padding: 10px; border-radius: 8px;">
              <label style="display: block; margin-bottom: 6px; color: #fff; font-size: 12px; text-align: center; font-weight: bold;">🎯 تجويد</label>
              <div style="display: flex; align-items: center; justify-content: center; gap: 5px;">
                <button onclick="changeExamCount(this, 'tajweed', -1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">-</button>
                <input type="number" class="exam-count" data-type="tajweed" value="0" min="0" style="width: 50px; padding: 6px; text-align: center; border: 2px solid #6c5ce7; border-radius: 6px; font-weight: bold;" onchange="calculateExamResults()" />
                <button onclick="changeExamCount(this, 'tajweed', 1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">+</button>
              </div>
            </div>
            
            <div style="background: #ff7675; padding: 10px; border-radius: 8px;">
              <label style="display: block; margin-bottom: 6px; color: #fff; font-size: 12px; text-align: center; font-weight: bold;">🚫 لحن جلي</label>
              <div style="display: flex; align-items: center; justify-content: center; gap: 5px;">
                <button onclick="changeExamCount(this, 'lahn', -1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">-</button>
                <input type="number" class="exam-count" data-type="lahn" value="0" min="0" style="width: 50px; padding: 6px; text-align: center; border: 2px solid #d63031; border-radius: 6px; font-weight: bold;" onchange="calculateExamResults()" />
                <button onclick="changeExamCount(this, 'lahn', 1)" style="width: 32px; height: 32px; border: none; background: rgba(0,0,0,0.1); border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 16px;">+</button>
              </div>
            </div>
            
          </div>
        </div>
        
        <!-- ملاحظات -->
        <div>
          <label style="display: block; margin-bottom: 5px; color: #666; font-size: 13px; font-weight: bold;">📋 ملاحظات</label>
          <textarea class="exam-note-input" placeholder="أضف ملاحظاتك هنا..." style="width: 100%; padding: 10px; border: 2px solid #e0e0e0; border-radius: 8px; font-size: 14px; min-height: 60px; resize: vertical;"></textarea>
        </div>
      </div>
    `;
  }
  
  container.innerHTML = cardsHTML;
  document.getElementById('examQuestionsContainer').style.display = 'block';
};

// Change exam count
window.changeExamCount = function(button, type, delta) {
  const card = button.closest('.exam-question-card');
  const input = card.querySelector(`input[data-type="${type}"]`);
  let value = parseInt(input.value) || 0;
  value = Math.max(0, value + delta);
  input.value = value;
  calculateExamResults();
};

// Calculate exam results
window.calculateExamResults = function() {
  const wTanbih = parseFloat(document.getElementById('examWeightTanbih').value) || 0.5;
  const wKhata = parseFloat(document.getElementById('examWeightKhata').value) || 1;
  const wTajweed = parseFloat(document.getElementById('examWeightTajweed').value) || 2;
  const wLahn = parseFloat(document.getElementById('examWeightLahn').value) || 3;
  const maxScore = parseFloat(document.getElementById('examMaxScore').value) || 100;
  const passPercent = parseFloat(document.getElementById('examPassPercent').value) || 97;
  
  let sumTanbih = 0, sumKhata = 0, sumTajweed = 0, sumLahn = 0, sumPoints = 0;
  
  const cards = document.querySelectorAll('#examQuestionsDisplay .exam-question-card');
  cards.forEach(card => {
    const tanbih = parseInt(card.querySelector('input[data-type="tanbih"]').value) || 0;
    const khata = parseInt(card.querySelector('input[data-type="khata"]').value) || 0;
    const tajweed = parseInt(card.querySelector('input[data-type="tajweed"]').value) || 0;
    const lahn = parseInt(card.querySelector('input[data-type="lahn"]').value) || 0;
    
    const rowPoints = (tanbih * wTanbih) + (khata * wKhata) + (tajweed * wTajweed) + (lahn * wLahn);
    card.querySelector('.exam-row-points').textContent = rowPoints.toFixed(2) + ' نقطة';
    
    sumTanbih += tanbih;
    sumKhata += khata;
    sumTajweed += tajweed;
    sumLahn += lahn;
    sumPoints += rowPoints;
  });
  
  const finalScore = Math.max(0, maxScore - sumPoints);
  const passScore = (maxScore * passPercent) / 100;
  const passed = finalScore >= passScore;
  
  document.getElementById('examSumTanbih').textContent = sumTanbih;
  document.getElementById('examSumKhata').textContent = sumKhata;
  document.getElementById('examSumTajweed').textContent = sumTajweed;
  document.getElementById('examSumLahn').textContent = sumLahn;
  document.getElementById('examSumPoints').textContent = sumPoints.toFixed(2);
  document.getElementById('examFinalScore').textContent = finalScore.toFixed(2);
  document.getElementById('examMaxScoreDisplay').textContent = maxScore;
  
  const resultBadge = document.getElementById('examResultBadge');
  resultBadge.style.display = 'block';
  if (passed) {
    resultBadge.style.background = '#28a745';
    resultBadge.textContent = `✅ ناجح (${finalScore.toFixed(2)} / ${maxScore})`;
  } else {
    resultBadge.style.background = '#dc3545';
    resultBadge.textContent = `❌ راسب (${finalScore.toFixed(2)} / ${maxScore})`;
  }
};

// Save exam results
window.saveExamResults = async function() {
  if (!currentTeacherStudentId) {
    alert('لم يتم اختيار طالب');
    return;
  }
  
  const finalScore = parseFloat(document.getElementById('examFinalScore').textContent) || 0;
  const statusDiv = document.getElementById('examSaveStatus');
  
  try {
    statusDiv.textContent = 'جاري حفظ درجة الاختبار...';
    statusDiv.style.color = '#667eea';
    
    // Get exam details
    const maxScore = parseInt(document.getElementById('examMaxScore').value) || 100;
    const passPercent = parseInt(document.getElementById('examPassPercent').value) || 97;
    const passScore = (maxScore * passPercent) / 100;
    const isPassed = finalScore >= passScore;
    const hijriDate = new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date());
    const teacherName = sessionStorage.getItem('loggedInTeacherName') || 'المعلم';
    
    // Get questions data
    const questions = [];
    const cards = document.querySelectorAll('#examQuestionsDisplay .exam-question-card');
    cards.forEach((card, index) => {
      const surahInput = card.querySelector('.exam-surah-input');
      const positionInput = card.querySelector('.exam-position-input');
      const noteInput = card.querySelector('.exam-note-input');
      const tanbih = parseInt(card.querySelector('input[data-type="tanbih"]').value) || 0;
      const khata = parseInt(card.querySelector('input[data-type="khata"]').value) || 0;
      const tajweed = parseInt(card.querySelector('input[data-type="tajweed"]').value) || 0;
      const lahn = parseInt(card.querySelector('input[data-type="lahn"]').value) || 0;
      const pointsText = card.querySelector('.exam-row-points').textContent;
      const points = parseFloat(pointsText.replace(' نقطة', '')) || 0;
      
      questions.push({
        number: index + 1,
        surah: surahInput ? surahInput.value : '',
        position: positionInput ? positionInput.value : '',
        notes: noteInput ? noteInput.value : '',
        errors: {
          tanbih: tanbih,
          khata: khata,
          tajweed: tajweed,
          lahn: lahn
        },
        deductedPoints: points
      });
    });
    
    // Save to monthlyExams collection for the management section
    const examId = getTodayForStorage(); // Use date as exam ID
    const examRef = doc(db, 'monthlyExams', currentTeacherStudentId, 'exams', examId);
    await setDoc(examRef, {
      studentId: currentTeacherStudentId,
      studentName: currentTeacherStudentName,
      teacherName: teacherName,
      hijriDate: hijriDate,
      totalScore: finalScore,
      maxScore: maxScore,
      passPercent: passPercent,
      isPassed: isPassed,
      questions: questions,
      timestamp: serverTimestamp()
    });
    
    // Also save to examReports for top performers calculation
    const examReportRef = doc(db, 'studentProgress', currentTeacherStudentId, 'examReports', examId);
    await setDoc(examReportRef, {
      studentId: currentTeacherStudentId,
      studentName: currentTeacherStudentName,
      examDate: examId,
      finalScore: finalScore,
      maxScore: maxScore,
      passPercent: passPercent,
      isPassed: isPassed,
      questionsCount: questions.length,
      errorCounts: {
        tanbih: questions.reduce((sum, q) => sum + q.errors.tanbih, 0),
        khata: questions.reduce((sum, q) => sum + q.errors.khata, 0),
        tajweed: questions.reduce((sum, q) => sum + q.errors.tajweed, 0),
        lahn: questions.reduce((sum, q) => sum + q.errors.lahn, 0)
      },
      timestamp: serverTimestamp()
    });
    
    // Update student's exam score in users collection (for monthly scores)
    const studentRef = doc(db, 'users', currentTeacherStudentId);
    await updateDoc(studentRef, {
      examScore: finalScore,
      lastExamDate: getTodayForStorage()
    });
    
    // Reload monthly scores to update display
    await loadMonthlyScores(currentTeacherClassId);
    updateStudentScoreDisplay(currentTeacherStudentId);
    
    statusDiv.textContent = `✅ تم حفظ درجة الاختبار بنجاح: ${finalScore.toFixed(2)}`;
    statusDiv.style.color = '#28a745';
    
    // Hide send to admin button since exam is already saved to examReports
    const sendBtn = document.getElementById('sendExamToAdminBtn');
    if (sendBtn) {
      sendBtn.style.display = 'none';
    }
    
    // Reload student list to update data
    await loadTeacherStudents(currentTeacherClassId);
    
    // Reset exam, close section and return to dashboard after 1.5 seconds
    setTimeout(() => {
      // Reset exam data without confirmation
      const questionsDisplay = document.getElementById('examQuestionsDisplay');
      if (questionsDisplay) {
        questionsDisplay.innerHTML = '';
      }
      
      const questionsContainer = document.getElementById('examQuestionsContainer');
      if (questionsContainer) {
        questionsContainer.style.display = 'none';
      }
      
      const statusDiv = document.getElementById('examSaveStatus');
      if (statusDiv) {
        statusDiv.textContent = '';
      }
      
      const sendBtn = document.getElementById('sendExamToAdminBtn');
      if (sendBtn) {
        sendBtn.style.display = 'none';
      }
      
      // Reset all summary values with null checks
      const tanbihEl = document.getElementById('examSumTanbih');
      if (tanbihEl) tanbihEl.textContent = '0';
      
      const khataEl = document.getElementById('examSumKhata');
      if (khataEl) khataEl.textContent = '0';
      
      const tajweedEl = document.getElementById('examSumTajweed');
      if (tajweedEl) tajweedEl.textContent = '0';
      
      const lahnEl = document.getElementById('examSumLahn');
      if (lahnEl) lahnEl.textContent = '0';
      
      const pointsEl = document.getElementById('examSumPoints');
      if (pointsEl) pointsEl.textContent = '0';
      
      const finalScoreEl = document.getElementById('examFinalScore');
      if (finalScoreEl) finalScoreEl.textContent = '0';
      
      const resultBadge = document.getElementById('examResultBadge');
      if (resultBadge) resultBadge.style.display = 'none';
      
      // Reset settings to defaults with null checks
      const questionsCount = document.getElementById('examQuestionsCount');
      if (questionsCount) questionsCount.value = '6';
      
      const maxScore = document.getElementById('examMaxScore');
      if (maxScore) maxScore.value = '100';
      
      const passPercent = document.getElementById('examPassPercent');
      if (passPercent) passPercent.value = '97';
      
      const weightTanbih = document.getElementById('examWeightTanbih');
      if (weightTanbih) weightTanbih.value = '0.5';
      
      const weightKhata = document.getElementById('examWeightKhata');
      if (weightKhata) weightKhata.value = '1';
      
      const weightTajweed = document.getElementById('examWeightTajweed');
      if (weightTajweed) weightTajweed.value = '2';
      
      const weightLahn = document.getElementById('examWeightLahn');
      if (weightLahn) weightLahn.value = '3';
      
      // Close monthly exam section
      const examSection = document.getElementById('monthlyExamSection');
      if (examSection) {
        examSection.style.display = 'none';
      }
      
      // Return to dashboard
      showTeacherDashboard();
    }, 1500);
    
  } catch (error) {
    console.error('Error saving exam score:', error);
    statusDiv.textContent = '❌ حدث خطأ في حفظ الدرجة: ' + error.message;
    statusDiv.style.color = '#dc3545';
  }
};

// Send exam score to admin
window.sendExamScoreToAdmin = async function() {
  if (!currentTeacherStudentId || !currentTeacherStudentName) {
    alert('لم يتم اختيار طالب');
    return;
  }
  
  const finalScore = parseFloat(document.getElementById('examFinalScore').textContent) || 0;
  const examDate = getTodayForStorage();
  const statusDiv = document.getElementById('examSaveStatus');
  
  try {
    statusDiv.textContent = 'جاري إرسال درجة الاختبار للإدارة...';
    statusDiv.style.color = '#667eea';
    
    // Get exam details
    const questionsCount = parseInt(document.getElementById('examQuestionsCount').value) || 6;
    const maxScore = parseInt(document.getElementById('examMaxScore').value) || 100;
    const passPercent = parseInt(document.getElementById('examPassPercent').value) || 97;
    const passScore = (maxScore * passPercent) / 100;
    const isPassed = finalScore >= passScore;
    
    // Get error counts
    const sumTanbih = parseInt(document.getElementById('examSumTanbih').textContent) || 0;
    const sumKhata = parseInt(document.getElementById('examSumKhata').textContent) || 0;
    const sumTajweed = parseInt(document.getElementById('examSumTajweed').textContent) || 0;
    const sumLahn = parseInt(document.getElementById('examSumLahn').textContent) || 0;
    
    // Save to studentProgress/examReports collection
    const examReportRef = doc(db, 'studentProgress', currentTeacherStudentId, 'examReports', examDate);
    await setDoc(examReportRef, {
      studentId: currentTeacherStudentId,
      studentName: currentTeacherStudentName,
      examDate: examDate,
      finalScore: finalScore,
      maxScore: maxScore,
      passPercent: passPercent,
      isPassed: isPassed,
      questionsCount: questionsCount,
      errorCounts: {
        tanbih: sumTanbih,
        khata: sumKhata,
        tajweed: sumTajweed,
        lahn: sumLahn
      },
      timestamp: serverTimestamp()
    });
    
    statusDiv.textContent = '✅ تم إرسال درجة الاختبار للإدارة بنجاح';
    statusDiv.style.color = '#28a745';
    
    // Hide send button after sending
    document.getElementById('sendExamToAdminBtn').style.display = 'none';
    
    setTimeout(() => {
      statusDiv.textContent = '';
    }, 3000);
    
  } catch (error) {
    console.error('Error sending exam score to admin:', error);
    statusDiv.textContent = '❌ حدث خطأ في الإرسال: ' + error.message;
    statusDiv.style.color = '#dc3545';
  }
};

// Reset exam
window.resetExam = function() {
  if (confirm('هل أنت متأكد من إعادة تعيين الاختبار؟')) {
    const questionsDisplay = document.getElementById('examQuestionsDisplay');
    if (questionsDisplay) {
      questionsDisplay.innerHTML = '';
    }
    
    const questionsContainer = document.getElementById('examQuestionsContainer');
    if (questionsContainer) {
      questionsContainer.style.display = 'none';
    }
    
    const statusDiv = document.getElementById('examSaveStatus');
    if (statusDiv) {
      statusDiv.textContent = '';
    }
    
    const sendBtn = document.getElementById('sendExamToAdminBtn');
    if (sendBtn) {
      sendBtn.style.display = 'none';
    }
    
    // Reset all summary values with null checks
    const tanbihEl = document.getElementById('examSumTanbih');
    if (tanbihEl) tanbihEl.textContent = '0';
    
    const khataEl = document.getElementById('examSumKhata');
    if (khataEl) khataEl.textContent = '0';
    
    const tajweedEl = document.getElementById('examSumTajweed');
    if (tajweedEl) tajweedEl.textContent = '0';
    
    const lahnEl = document.getElementById('examSumLahn');
    if (lahnEl) lahnEl.textContent = '0';
    
    const pointsEl = document.getElementById('examSumPoints');
    if (pointsEl) pointsEl.textContent = '0';
    
    const finalScoreEl = document.getElementById('examFinalScore');
    if (finalScoreEl) finalScoreEl.textContent = '0';
    
    const resultBadge = document.getElementById('examResultBadge');
    if (resultBadge) resultBadge.style.display = 'none';
    
    // Reset settings to defaults with null checks
    const questionsCount = document.getElementById('examQuestionsCount');
    if (questionsCount) questionsCount.value = '6';
    
    const maxScore = document.getElementById('examMaxScore');
    if (maxScore) maxScore.value = '100';
    
    const passPercent = document.getElementById('examPassPercent');
    if (passPercent) passPercent.value = '97';
    
    const weightTanbih = document.getElementById('examWeightTanbih');
    if (weightTanbih) weightTanbih.value = '0.5';
    
    const weightKhata = document.getElementById('examWeightKhata');
    if (weightKhata) weightKhata.value = '1';
    
    const weightTajweed = document.getElementById('examWeightTajweed');
    if (weightTajweed) weightTajweed.value = '2';
    
    const weightLahn = document.getElementById('examWeightLahn');
    if (weightLahn) weightLahn.value = '3';
  }
};

// ============================================
// INBOX NOTIFICATIONS SYSTEM
// ============================================

// Start real-time listener for notifications
function startNotificationsListener(teacherId) {
  // Stop previous listener if exists
  if (notificationsListener) {
    notificationsListener();
  }
  
  try {
    const q = query(
      collection(db, 'teacherNotifications'),
      where('teacherId', '==', teacherId),
      where('read', '==', false)
    );
    
    // Real-time listener
    notificationsListener = onSnapshot(q, (snapshot) => {
      const count = snapshot.size;
      updateInboxBadge(count);
    });
  } catch (error) {
    console.error('Error starting notifications listener:', error);
  }
}

// Update inbox badge count
function updateInboxBadge(count) {
  const badge = document.getElementById('inboxBadge');
  const btn = document.getElementById('teacherInboxBtn');
  
  if (!badge || !btn) {
    console.warn('Inbox badge or button not found');
    return;
  }
  
  if (count > 0) {
    badge.textContent = count;
    badge.style.display = 'flex';
    btn.style.animation = 'pulse 1.5s infinite';
  } else {
    badge.style.display = 'none';
    btn.style.animation = 'none';
  }
}

// Toggle inbox modal
window.toggleTeacherInbox = async function() {
  const modal = document.getElementById('teacherInboxModal');
  const isVisible = modal.style.display === 'flex';
  
  if (isVisible) {
    modal.style.display = 'none';
  } else {
    modal.style.display = 'flex';
    await loadTeacherNotifications();
  }
};

// Load and display all notifications (old + new)
async function loadTeacherNotifications() {
  const container = document.getElementById('inboxNotificationsList');
  const badge = document.getElementById('inboxBadge');
  
  try {
    // Get both old notifications (teacherNotifications with teacherId) 
    // and new notifications (teacherNotifications with classId)
    const q1 = query(
      collection(db, 'teacherNotifications'),
      where('teacherId', '==', currentTeacherClassId),
      where('read', '==', false)
    );
    
    const q2 = query(
      collection(db, 'teacherNotifications'),
      where('classId', '==', currentTeacherClassId),
      where('read', '==', false)
    );
    
    const [snapshot1, snapshot2] = await Promise.all([getDocs(q1), getDocs(q2)]);
    
    const allNotifications = [];
    
    // Add old style notifications
    snapshot1.forEach(docSnapshot => {
      const data = docSnapshot.data();
      allNotifications.push({
        id: docSnapshot.id,
        ...data,
        type: data.type || 'general'
      });
    });
    
    // Add new style notifications (not-assessed)
    snapshot2.forEach(docSnapshot => {
      const data = docSnapshot.data();
      allNotifications.push({
        id: docSnapshot.id,
        ...data,
        type: data.type || 'not-assessed'
      });
    });
    
    if (allNotifications.length === 0) {
      container.innerHTML = '<p style="text-align: center; color: #999; padding: 40px;">لا توجد إشعارات جديدة</p>';
      badge.style.display = 'none';
      return;
    }
    
    // Update badge
    badge.textContent = allNotifications.length;
    badge.style.display = 'flex';
    
    // Sort by timestamp
    allNotifications.sort((a, b) => {
      if (a.timestamp && b.timestamp) {
        return b.timestamp.toDate() - a.timestamp.toDate();
      }
      if (a.createdAt && b.createdAt) {
        return b.createdAt.toDate() - a.createdAt.toDate();
      }
      return 0;
    });
    
    let html = '';
    allNotifications.forEach(notification => {
      // Format timestamp
      let dateStr = 'الآن';
      const timestamp = notification.timestamp || notification.createdAt;
      if (timestamp && timestamp.toDate) {
        const date = timestamp.toDate();
        dateStr = date.toLocaleString('ar-SA', { 
          year: 'numeric', 
          month: 'short', 
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });
      }
      
      // Determine notification styling based on type
      let bgGradient, borderColor, badgeBg, badgeIcon, badgeText;
      
      if (notification.type === 'not-assessed') {
        // Not assessed notifications - yellow/warning style
        bgGradient = 'linear-gradient(135deg, #fff3cd 0%, #ffe69c 100%)';
        borderColor = '#ffc107';
        badgeBg = '#ffc107';
        badgeIcon = '⚠️';
        badgeText = 'تنبيه: لم يُقيَّم';
      } else if (notification.type === 'juz_completed') {
        // Juz completion - orange celebration style
        bgGradient = 'linear-gradient(135deg, #fff3e0 0%, #ffe0b2 100%)';
        borderColor = '#ff9800';
        badgeBg = '#ff9800';
        badgeIcon = '🎊';
        badgeText = 'إنجاز جديد';
      } else {
        // Default/general notifications - green style
        bgGradient = 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)';
        borderColor = '#28a745';
        badgeBg = '#28a745';
        badgeIcon = '🎉';
        badgeText = 'رسالة اجتياز';
      }
      
      html += `
        <div style="background: ${bgGradient}; padding: 20px; border-radius: 10px; margin-bottom: 15px; border-right: 5px solid ${borderColor}; box-shadow: 0 3px 10px rgba(0,0,0,0.1);">
          <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 15px;">
            <div>
              <span style="background: ${badgeBg}; color: white; padding: 5px 12px; border-radius: 20px; font-size: 12px; font-weight: bold;">${badgeIcon} ${badgeText}</span>
              <p style="margin: 8px 0 0 0; color: #666; font-size: 13px;">⏰ ${dateStr}</p>
            </div>
            <button onclick="window.markNotificationAsRead('${notification.id}')" style="background: ${badgeBg}; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: bold; transition: all 0.3s;">
              ✓ تم القراءة
            </button>
          </div>
          
          <div style="background: white; padding: 15px; border-radius: 8px; white-space: pre-line; line-height: 1.8; color: #333;">
            ${notification.message || notification.title || ''}
          </div>
        </div>
      `;
    });
    
    container.innerHTML = html;
    
  } catch (error) {
    console.error('Error loading notifications:', error);
    container.innerHTML = '<p style="text-align: center; color: #f44336; padding: 40px;">حدث خطأ في تحميل الإشعارات</p>';
  }
}

// Mark notification as read (delete it)
window.markNotificationAsRead = async function(notificationId) {
  try {
    await deleteDoc(doc(db, 'teacherNotifications', notificationId));
    
    // Reload notifications
    await loadTeacherNotifications();
    
    // Show success message
    const container = document.getElementById('inboxNotificationsList');
    const tempMsg = document.createElement('div');
    tempMsg.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: #28a745; color: white; padding: 20px 40px; border-radius: 10px; font-weight: bold; z-index: 10000; box-shadow: 0 5px 20px rgba(0,0,0,0.3);';
    tempMsg.textContent = '✅ تم وضع علامة كمقروء';
    document.body.appendChild(tempMsg);
    
    setTimeout(() => {
      tempMsg.remove();
    }, 2000);
    
  } catch (error) {
    console.error('Error marking notification as read:', error);
    alert('❌ حدث خطأ في تحديث الإشعار');
  }
};

// Stop notifications listener when logging out
export function stopNotificationsListener() {
  if (notificationsListener) {
    notificationsListener();
    notificationsListener = null;
  }
  if (unsubscribePenalties) {
    unsubscribePenalties();
    unsubscribePenalties = null;
  }
}

// ============================================
// JUZ COMPLETION NOTIFICATION SYSTEM
// ============================================

// Send notification when student completes a Juz
async function sendJuzCompletionNotification(studentId, studentName, teacherId, juzNumber, completionDate, recitationType = 'hifz') {
  console.log('🎯 sendJuzCompletionNotification called:', { studentId, studentName, teacherId, juzNumber, completionDate, recitationType });
  
  try {
    // Get Juz details based on recitation type
    const juzDetails = recitationType === 'hifz' 
      ? getJuzDetails(juzNumber) 
      : getJuzDetailsDabt(juzNumber);
    
    // completionDate is already in Hijri format (YYYY-MM-DD)
    // Convert to Arabic display format
    const [year, month, day] = completionDate.split('-');
    const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
    const hijriDate = `${parseInt(day)} ${hijriMonths[parseInt(month)-1]} ${year} هـ`;
    
    // Get teacher name
    const teacherNames = {
      'ABD01': 'الأستاذ عبدالرحمن السيسي',
      'AMR01': 'الأستاذ عامر هوساوي',
      'ANS01': 'الأستاذ أنس',
      'FSL01': 'الأستاذ فيصل جاويد',
      'HRT01': 'الأستاذ حارث',
      'JHD01': 'الأستاذ جهاد',
      'JWD01': 'الأستاذ عبدالرحمن جاويد',
      'MZN01': 'الأستاذ مازن',
      'NBL01': 'الأستاذ نبيل',
      'OMR01': 'الأستاذ عمر',
      'OSM01': 'الأستاذ أسامة حبيب',
      'SLM01': 'الأستاذ سلمان رفيق'
    };
    const teacherName = teacherNames[teacherId] || teacherId;
    
    // Determine message based on recitation type
    const typeText = recitationType === 'hifz' ? 'حفظ' : 'ضبط';
    const typeEmoji = recitationType === 'hifz' ? '📚' : '✨';
    const surahInfo = recitationType === 'hifz' 
      ? (juzDetails ? juzDetails.firstSurah : '')
      : (juzDetails ? juzDetails.lastSurah : '');
    
    const notificationData = {
      type: 'juz_completed',
      teacherId: teacherId,
      teacherName: teacherName,
      studentId: studentId,
      studentName: studentName,
      juzNumber: juzNumber,
      recitationType: recitationType,
      juzSurah: surahInfo,
      completionDate: completionDate,
      completionDateHijri: hijriDate,
      message: `🎊 إنجاز جديد!\n\n✅ الطالب: ${studentName}\n👨‍🏫 المعلم: ${teacherName}\n${typeEmoji} أتم ${typeText} الجزء: ${juzNumber}\n📅 التاريخ: ${hijriDate}\n\n⚠️ يجب على الطالب عرض الجزء كاملاً عند العارض`,
      createdAt: serverTimestamp(),
      read: false,
      requiresAction: true
    };
    
    // Save to teacherNotifications collection
    await setDoc(doc(collection(db, 'teacherNotifications')), notificationData);
    console.log('✅ Saved to teacherNotifications');
    
    // Save to viewerNotifications collection (for Parts Viewer)
    await setDoc(doc(collection(db, 'viewerNotifications')), notificationData);
    console.log('✅ Saved to viewerNotifications');
    
    console.log(`✅ Juz ${juzNumber} completion notification (${typeText}) sent for student ${studentName}`);
    
  } catch (error) {
    console.error('Error sending Juz completion notification:', error);
  }
}

// ============================================
// VIEW & EDIT REPORT DETAILS
// ============================================

// View report details in modal
window.viewReportDetails = function(dateId, reportData) {
  const report = typeof reportData === 'string' ? JSON.parse(reportData.replace(/&quot;/g, '"')) : reportData;
  
  // dateId is already in Hijri format YYYY-MM-DD
  const [year, month, day] = dateId.split('-');
  const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const monthName = hijriMonths[parseInt(month) - 1];
  const hijriDate = `${parseInt(day)} ${monthName} ${year} هـ`;
  
  // Get accurate day name from stored Gregorian date
  let dayName = 'غير محدد';
  if (report.gregorianDate) {
    const gregorianDate = new Date(report.gregorianDate + 'T12:00:00');
    dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(gregorianDate);
  } else {
    // Fallback for old records
    const hijriEpoch = new Date('622-07-16');
    const daysFromEpoch = (parseInt(year) - 1) * 354.36 + (parseInt(month) - 1) * 29.53 + parseInt(day);
    const approxGregorian = new Date(hijriEpoch.getTime() + daysFromEpoch * 24 * 60 * 60 * 1000);
    dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(approxGregorian);
  }
  
  // Check if student was absent
  const isAbsent = report.status === 'absent';
  
  let contentHTML = '';
  
  if (isAbsent) {
    // Show absent message
    contentHTML = `
      <div style="background: linear-gradient(135deg, #dc3545 0%, #c82333 100%); color: white; padding: 40px; border-radius: 15px; text-align: center; margin: 20px 0;">
        <div style="font-size: 60px; margin-bottom: 15px;">❌</div>
        <h2 style="margin: 0; font-size: 28px;">الطالب كان غائباً</h2>
        <p style="margin: 10px 0 0 0; font-size: 16px; opacity: 0.9;">لم يحضر في هذا اليوم</p>
      </div>
    `;
  } else {
    // Show normal assessment details
    contentHTML = `
      <div style="display: grid; gap: 15px;">
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #28a745;">
          <strong>صلاة العصر:</strong> ${report.asrPrayerScore || 0}/5
        </div>
        
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #007bff;">
          <strong>الدرس:</strong> ${report.lessonScore || 0}/5<br>
          <small style="color: #666;">من: ${report.lessonFrom || '-'} | إلى: ${report.lessonTo || '-'}</small>
        </div>
        
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #17a2b8;">
          <strong>جنب الدرس:</strong> ${report.lessonSideScore || 0}/5<br>
          <small style="color: #666;">${report.lessonSideText || '-'}</small>
        </div>
        
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #ffc107;">
          <strong>المراجعة:</strong> ${report.revisionScore || 0}/5<br>
          <small style="color: #666;">من: ${report.revisionFrom || '-'} | إلى: ${report.revisionTo || '-'}</small>
        </div>
        
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #6f42c1;">
          <strong>القراءة:</strong> ${report.readingScore || 0}/5
        </div>
        
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #fd7e14;">
          <strong>السلوك:</strong> ${report.behaviorScore || 0}/10
        </div>
        
        ${report.hasExtraLesson ? `
        <div style="background: linear-gradient(135deg, #ff6b6b 0%, #feca57 100%); color: white; padding: 20px; border-radius: 10px; text-align: center; border: 3px solid rgba(255,255,255,0.3);">
          <div style="font-size: 24px; margin-bottom: 10px;">⭐</div>
          <h3 style="margin: 0; font-size: 20px;">الدرس الإضافي</h3>
          <p style="margin: 10px 0 5px 0; font-size: 28px; font-weight: bold;">+${report.extraLessonScore || 0} درجة</p>
          <small style="opacity: 0.9; font-size: 13px; display: block; margin-top: 8px;">من: ${report.extraLessonFrom || '-'}</small>
          <small style="opacity: 0.9; font-size: 13px; display: block;">إلى: ${report.extraLessonTo || '-'}</small>
          <small style="opacity: 0.9; font-size: 12px; display: block; margin-top: 8px; background: rgba(0,0,0,0.2); padding: 5px; border-radius: 5px;">${report.extraLessonCount || 0} درس إضافي</small>
        </div>
        ` : ''}
        
        <div style="background: linear-gradient(135deg, #28a745 0%, #20c997 100%); color: white; padding: 20px; border-radius: 10px; text-align: center; margin-top: 10px;">
          <h3 style="margin: 0; font-size: 24px;">المجموع الكلي: ${report.totalScore || 0}/${30 + (report.extraLessonScore || 0)}</h3>
          ${report.hasExtraLesson ? `<p style="margin: 8px 0 0 0; font-size: 13px; opacity: 0.9;">يشمل ${report.extraLessonScore} درجة من الدرس الإضافي</p>` : ''}
        </div>
      </div>
    `;
  }
  
  const modalHTML = `
    <div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); z-index: 10000; display: flex; justify-content: center; align-items: center;" onclick="this.remove()">
      <div style="background: white; border-radius: 15px; padding: 30px; max-width: 600px; width: 90%; max-height: 90vh; overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,0.3);" onclick="event.stopPropagation()">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 2px solid #667eea; padding-bottom: 15px;">
          <h3 style="margin: 0; color: #667eea;">📋 تفاصيل التقييم</h3>
          <button onclick="this.closest('div[style*=fixed]').remove()" style="background: #dc3545; color: white; border: none; border-radius: 50%; width: 35px; height: 35px; font-size: 20px; cursor: pointer;">×</button>
        </div>
        
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px; border-radius: 10px; margin-bottom: 20px; text-align: center;">
          <h4 style="margin: 0 0 5px 0;">${dayName}</h4>
          <p style="margin: 0; font-size: 18px; font-weight: bold;">${hijriDate}</p>
        </div>
        
        ${contentHTML}
        
        <button onclick="this.closest('div[style*=fixed]').remove()" style="width: 100%; padding: 12px; margin-top: 20px; background: #6c757d; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">إغلاق</button>
      </div>
    </div>
  `;
  
  document.body.insertAdjacentHTML('beforeend', modalHTML);
};

// Edit report details
window.editReportDetails = function(dateId, reportData) {
  const report = typeof reportData === 'string' ? JSON.parse(reportData.replace(/&quot;/g, '"')) : reportData;
  
  // dateId is already in Hijri format YYYY-MM-DD
  const [year, month, day] = dateId.split('-');
  const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const monthName = hijriMonths[parseInt(month) - 1];
  const hijriDate = `${parseInt(day)} ${monthName} ${year} هـ`;
  
  // Get accurate day name from stored Gregorian date
  let dayName = 'غير محدد';
  if (report.gregorianDate) {
    const gregorianDate = new Date(report.gregorianDate + 'T12:00:00');
    dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(gregorianDate);
  } else {
    // Fallback for old records
    const hijriEpoch = new Date('622-07-16');
    const daysFromEpoch = (parseInt(year) - 1) * 354.36 + (parseInt(month) - 1) * 29.53 + parseInt(day);
    const approxGregorian = new Date(hijriEpoch.getTime() + daysFromEpoch * 24 * 60 * 60 * 1000);
    dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(approxGregorian);
  }
  
  const modalHTML = `
    <div id="editReportModal" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); z-index: 10000; display: flex; justify-content: center; align-items: center;">
      <div style="background: white; border-radius: 15px; padding: 30px; max-width: 700px; width: 90%; max-height: 90vh; overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 2px solid #667eea; padding-bottom: 15px;">
          <h3 style="margin: 0; color: #667eea;">✏️ تعديل التقييم</h3>
          <button onclick="document.getElementById('editReportModal').remove()" style="background: #dc3545; color: white; border: none; border-radius: 50%; width: 35px; height: 35px; font-size: 20px; cursor: pointer;">×</button>
        </div>
        
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px; border-radius: 10px; margin-bottom: 20px; text-align: center;">
          <h4 style="margin: 0 0 5px 0;">${dayName}</h4>
          <p style="margin: 0; font-size: 18px; font-weight: bold;">${hijriDate}</p>
        </div>
        
        <!-- Date Editing Section -->
        <div style="background: #fff3cd; border: 2px solid #ffc107; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
          <label style="font-weight: bold; color: #856404; display: block; margin-bottom: 10px;">📅 تعديل التاريخ الهجري</label>
          <input type="text" id="edit_hijriDate" value="${parseInt(day)}-${parseInt(month)}-${year}" placeholder="DD-MM-YYYY" style="width: 100%; padding: 10px; border: 2px solid #ffc107; border-radius: 6px; font-size: 16px; text-align: center; font-weight: bold;">
          <small style="font-size: 12px; color: #856404; display: block; margin-top: 5px;">⚠️ الصيغة: يوم-شهر-سنة (مثال: 5-6-1447)</small>
        </div>
        
        <div style="display: grid; gap: 15px;">
          <!-- Lesson Section -->
          <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
            <label style="font-weight: bold; color: #007bff; display: block; margin-bottom: 10px;">📖 الدرس</label>
            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px;">
              <div>
                <label style="font-size: 12px; color: #666;">من (سورة:آية)</label>
                <input type="text" id="edit_lessonFrom" value="${report.lessonFrom || ''}" placeholder="مثال: الكهف:1" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
              </div>
              <div>
                <label style="font-size: 12px; color: #666;">إلى (سورة:آية)</label>
                <input type="text" id="edit_lessonTo" value="${report.lessonTo || ''}" placeholder="مثال: الكهف:10" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
              </div>
              <div>
                <label style="font-size: 12px; color: #666;">الدرجة (0-25)</label>
                <input type="number" id="edit_lessonScore" value="${report.lessonScore || 0}" min="0" max="25" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
                <small style="font-size: 10px; color: #007bff; display: block; margin-top: 3px;">💡 5 نقاط = درس واحد، 10 = درسين، 15 = ثلاثة دروس</small>
              </div>
            </div>
          </div>
          
          <!-- Lesson Side Section -->
          <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
            <label style="font-weight: bold; color: #17a2b8; display: block; margin-bottom: 10px;">📝 جنب الدرس</label>
            <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 10px;">
              <div>
                <label style="font-size: 12px; color: #666;">النص</label>
                <input type="text" id="edit_lessonSideText" value="${report.lessonSideText || ''}" placeholder="مثال: البقرة:100-120" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
              </div>
              <div>
                <label style="font-size: 12px; color: #666;">الدرجة (0-5)</label>
                <input type="number" id="edit_lessonSideScore" value="${report.lessonSideScore || 0}" min="0" max="5" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
              </div>
            </div>
          </div>
          
          <!-- Revision Section -->
          <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
            <label style="font-weight: bold; color: #ffc107; display: block; margin-bottom: 10px;">🔄 المراجعة</label>
            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px;">
              <div>
                <label style="font-size: 12px; color: #666;">من</label>
                <input type="text" id="edit_revisionFrom" value="${report.revisionFrom || ''}" placeholder="مثال: الكهف:1" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
              </div>
              <div>
                <label style="font-size: 12px; color: #666;">إلى</label>
                <input type="text" id="edit_revisionTo" value="${report.revisionTo || ''}" placeholder="مثال: الكهف:50" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
              </div>
              <div>
                <label style="font-size: 12px; color: #666;">الدرجة (0-5)</label>
                <input type="number" id="edit_revisionScore" value="${report.revisionScore || 0}" min="0" max="5" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
              </div>
            </div>
          </div>
          
          <!-- Other Scores -->
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
            <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
              <label style="font-weight: bold; color: #28a745; display: block; margin-bottom: 5px;">🕌 صلاة العصر</label>
              <input type="number" id="edit_asrPrayerScore" value="${report.asrPrayerScore || 0}" min="0" max="5" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
            </div>
            <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
              <label style="font-weight: bold; color: #6f42c1; display: block; margin-bottom: 5px;">📚 القراءة</label>
              <input type="number" id="edit_readingScore" value="${report.readingScore || 0}" min="0" max="5" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
            </div>
            <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
              <label style="font-weight: bold; color: #fd7e14; display: block; margin-bottom: 5px;">😊 السلوك</label>
              <input type="number" id="edit_behaviorScore" value="${report.behaviorScore || 0}" min="0" max="10" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
            </div>
          </div>
          
          <!-- Extra Lesson - الدرس الإضافي -->
          <div style="background: linear-gradient(135deg, #ff6b6b 0%, #feca57 100%); color: white; padding: 15px; border-radius: 8px; margin-top: 15px;">
            <label style="font-weight: bold; display: block; margin-bottom: 10px; font-size: 16px;">⭐ الدرس الإضافي (اختياري)</label>
            
            <!-- Check if has extra lesson -->
            <div style="margin-bottom: 10px;">
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input type="checkbox" id="edit_hasExtraLesson" ${report.hasExtraLesson ? 'checked' : ''} onchange="toggleEditExtraLesson()" style="width: 18px; height: 18px;">
                <span>تفعيل الدرس الإضافي</span>
              </label>
            </div>
            
            <div id="editExtraLessonFields" style="display: ${report.hasExtraLesson ? 'block' : 'none'};">
              <!-- Extra Lesson Range -->
              <div style="background: rgba(255,255,255,0.15); padding: 12px; border-radius: 6px; margin-bottom: 10px;">
                <label style="font-size: 13px; display: block; margin-bottom: 8px;">📖 نطاق الدرس</label>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px;">
                  <div>
                    <label style="font-size: 11px; opacity: 0.9;">من</label>
                    <input type="text" id="edit_extraLessonFrom" value="${report.extraLessonFrom || ''}" placeholder="البقرة 1" style="width: 100%; padding: 6px; border: 1px solid rgba(255,255,255,0.3); border-radius: 4px; background: rgba(255,255,255,0.95); font-size: 13px;">
                  </div>
                  <div>
                    <label style="font-size: 11px; opacity: 0.9;">إلى</label>
                    <input type="text" id="edit_extraLessonTo" value="${report.extraLessonTo || ''}" placeholder="البقرة 10" style="width: 100%; padding: 6px; border: 1px solid rgba(255,255,255,0.3); border-radius: 4px; background: rgba(255,255,255,0.95); font-size: 13px;">
                  </div>
                </div>
              </div>
              
              <!-- Extra Lesson Score -->
              <div style="background: rgba(255,255,255,0.15); padding: 12px; border-radius: 6px;">
                <label style="font-size: 13px; display: block; margin-bottom: 8px;">⭐ الدرجة (5-20)</label>
                <input type="number" id="edit_extraLessonScore" value="${report.extraLessonScore || 5}" min="5" max="20" step="5" style="width: 100%; padding: 8px; border: 1px solid rgba(255,255,255,0.3); border-radius: 4px; background: rgba(255,255,255,0.95); font-size: 14px;">
                <small style="display: block; margin-top: 5px; font-size: 11px; opacity: 0.9;">💡 5 = درس واحد | 10 = درسين | 15 = ثلاثة | 20 = أربعة</small>
              </div>
            </div>
          </div>
        </div>
        
        <div style="display: flex; gap: 10px; margin-top: 20px;">
          <button onclick="window.saveEditedReport('${dateId}')" style="flex: 1; padding: 15px; background: linear-gradient(135deg, #28a745 0%, #20c997 100%); color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 16px;">
            ✅ حفظ التعديلات
          </button>
          <button onclick="document.getElementById('editReportModal').remove()" style="flex: 1; padding: 15px; background: #6c757d; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 16px;">
            إلغاء
          </button>
        </div>
      </div>
    </div>
  `;
  
  document.body.insertAdjacentHTML('beforeend', modalHTML);
};

// Toggle extra lesson fields in edit modal
window.toggleEditExtraLesson = function() {
  const checkbox = document.getElementById('edit_hasExtraLesson');
  const fields = document.getElementById('editExtraLessonFields');
  fields.style.display = checkbox.checked ? 'block' : 'none';
};

// Save edited report
window.saveEditedReport = async function(originalDateId) {
  try {
    const lessonScore = parseInt(document.getElementById('edit_lessonScore').value) || 0;
    const lessonSideScore = parseInt(document.getElementById('edit_lessonSideScore').value) || 0;
    const revisionScore = parseInt(document.getElementById('edit_revisionScore').value) || 0;
    const asrPrayerScore = parseInt(document.getElementById('edit_asrPrayerScore').value) || 0;
    const readingScore = parseInt(document.getElementById('edit_readingScore').value) || 0;
    const behaviorScore = parseInt(document.getElementById('edit_behaviorScore').value) || 0;
    
    // Get extra lesson data
    const hasExtraLesson = document.getElementById('edit_hasExtraLesson').checked;
    let extraLessonScore = 0;
    let extraLessonCount = 0;
    let extraLessonFrom = '';
    let extraLessonTo = '';
    
    if (hasExtraLesson) {
      extraLessonScore = parseInt(document.getElementById('edit_extraLessonScore').value) || 0;
      extraLessonCount = Math.floor(extraLessonScore / 5);
      extraLessonFrom = document.getElementById('edit_extraLessonFrom').value.trim();
      extraLessonTo = document.getElementById('edit_extraLessonTo').value.trim();
    }
    
    const totalScore = lessonScore + lessonSideScore + revisionScore + asrPrayerScore + readingScore + behaviorScore + extraLessonScore;
    
    // Check if date was changed
    const newHijriDateInput = document.getElementById('edit_hijriDate').value.trim();
    const [newDay, newMonth, newYear] = newHijriDateInput.split('-').map(n => parseInt(n));
    
    // Validate date format
    if (!newDay || !newMonth || !newYear || newDay < 1 || newDay > 30 || newMonth < 1 || newMonth > 12) {
      alert('❌ صيغة التاريخ غير صحيحة. يرجى استخدام: يوم-شهر-سنة (مثال: 5-6-1447)');
      return;
    }
    
    const newDateId = `${newYear}-${String(newMonth).padStart(2, '0')}-${String(newDay).padStart(2, '0')}`;
    
    // Calculate new Gregorian date for accurate day name
    let newGregorianDate;
    try {
      const tempDate = new Date(2025, 0, 1);
      const formatter = new Intl.DateTimeFormat('en-CA', {
        calendar: 'islamic',
        timeZone: 'Asia/Riyadh'
      });
      
      const islamicParts = formatter.formatToParts(tempDate);
      const currentIslamicYear = parseInt(islamicParts.find(p => p.type === 'year').value);
      const yearDiff = newYear - currentIslamicYear;
      const approxDate = new Date(tempDate);
      approxDate.setFullYear(tempDate.getFullYear() + yearDiff);
      approxDate.setMonth((newMonth - 1));
      approxDate.setDate(newDay);
      
      newGregorianDate = approxDate.toISOString().split('T')[0];
    } catch (err) {
      console.warn('Could not calculate exact Gregorian date, using approximate', err);
      newGregorianDate = new Date().toISOString().split('T')[0];
    }
    
    const updatedData = {
      lessonFrom: document.getElementById('edit_lessonFrom').value.trim(),
      lessonTo: document.getElementById('edit_lessonTo').value.trim(),
      lessonScore: lessonScore,
      lessonSideText: document.getElementById('edit_lessonSideText').value.trim(),
      lessonSideScore: lessonSideScore,
      revisionFrom: document.getElementById('edit_revisionFrom').value.trim(),
      revisionTo: document.getElementById('edit_revisionTo').value.trim(),
      revisionScore: revisionScore,
      asrPrayerScore: asrPrayerScore,
      readingScore: readingScore,
      behaviorScore: behaviorScore,
      hasExtraLesson: hasExtraLesson,
      extraLessonScore: extraLessonScore,
      extraLessonCount: extraLessonCount,
      extraLessonFrom: extraLessonFrom,
      extraLessonTo: extraLessonTo,
      totalScore: totalScore,
      gregorianDate: newGregorianDate,
      lastModified: serverTimestamp()
    };
    
    // If date changed, delete old and create new
    if (newDateId !== originalDateId) {
      const oldReportRef = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', originalDateId);
      const newReportRef = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', newDateId);
      
      // Get old data first to preserve any fields we're not editing
      const oldReportSnap = await getDoc(oldReportRef);
      if (oldReportSnap.exists()) {
        const oldData = oldReportSnap.data();
        const mergedData = { ...oldData, ...updatedData };
        
        // Create new document
        await setDoc(newReportRef, mergedData);
        
        // Delete old document
        await deleteDoc(oldReportRef);
      }
    } else {
      // Same date, just update
      const reportRef = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', newDateId);
      await setDoc(reportRef, updatedData, { merge: true });
    }
    
    alert('✅ تم حفظ التعديلات بنجاح!');
    document.getElementById('editReportModal').remove();
    
    // Reload reports
    window.showPastReports();
    
    // Update monthly scores and rankings
    await loadMonthlyScores(currentTeacherClassId);
    updateStudentScoreDisplay(currentTeacherStudentId);
    
  } catch (error) {
    console.error('Error saving edited report:', error);
    alert('❌ حدث خطأ أثناء حفظ التعديلات');
  }
};

// Delete report with confirmation
window.deleteReportConfirm = async function(dateId, hijriDate) {
  const confirmed = confirm(`⚠️ هل أنت متأكد من حذف تقييم:\n${hijriDate}؟\n\nلا يمكن التراجع عن هذا الإجراء.`);
  
  if (!confirmed) {
    return;
  }
  
  try {
    const reportRef = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', dateId);
    await deleteDoc(reportRef);
    
    alert('✅ تم حذف التقييم بنجاح!');
    
    // Reload reports
    window.showPastReports();
    
    // Update monthly scores and rankings
    await loadMonthlyScores(currentTeacherClassId);
    updateStudentScoreDisplay(currentTeacherStudentId);
    
  } catch (error) {
    console.error('Error deleting report:', error);
    alert('❌ حدث خطأ أثناء حذف التقييم');
  }
};

// Share struggling students data to clipboard
window.shareStrugglingStudents = async function() {
  if (!window.strugglingDataForSharing || !window.strugglingDataForSharing.students || window.strugglingDataForSharing.students.length === 0) {
    alert('❌ لا توجد بيانات للمشاركة');
    return;
  }
  
  const data = window.strugglingDataForSharing;
  const students = data.students;
  const date = data.date;
  const dayName = data.dayName;
  
  // Build the message
  let message = `━━━━━━━━━━━━━━━━━━━━━━\n`;
  message += `📋 تقرير الطلاب المتعثرين\n`;
  message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  message += `📅 التاريخ الهجري: ${date}\n`;
  message += `📆 اليوم: ${dayName}\n`;
  message += `👥 عدد الطلاب المتعثرين: ${students.length}\n\n`;
  message += `━━━━━━━━━━━━━━━━━━━━━━\n`;
  message += `📝 قائمة الطلاب والتعثرات:\n`;
  message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  
  students.forEach((student, index) => {
    message += `${index + 1}. 👤 ${student.name} (${student.id})\n`;
    message += `   ⚠️ التعثرات:\n`;
    student.issues.forEach(issue => {
      message += `      • ${issue}\n`;
    });
    message += `\n`;
  });
  
  message += `━━━━━━━━━━━━━━━━━━━━━━\n`;
  message += `💡 توجيه للطالب وولي الأمر:\n`;
  message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  message += `الطالب العزيز / ولي الأمر الكريم،\n\n`;
  message += `نأمل منكم المتابعة الدقيقة والاجتهاد في حفظ ومراجعة القرآن الكريم.\n`;
  message += `التعثرات المذكورة أعلاه تحتاج إلى اهتمام خاص ومتابعة مستمرة.\n\n`;
  message += `🔹 احرصوا على المراجعة اليومية\n`;
  message += `🔹 التزموا بحضور الحلقة بانتظام\n`;
  message += `🔹 استعينوا بالله وتوكلوا عليه\n\n`;
  message += `﴿وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ﴾\n\n`;
  message += `بارك الله فيكم وفي جهودكم 🤲\n`;
  message += `━━━━━━━━━━━━━━━━━━━━━━\n`;
  
  try {
    // Copy to clipboard
    await navigator.clipboard.writeText(message);
    
    // Show success message
    const shareBtn = document.querySelector('.share-struggling-btn');
    const originalText = shareBtn.innerHTML;
    shareBtn.innerHTML = '✅ تم النسخ للحافظة!';
    shareBtn.style.background = 'linear-gradient(135deg, #28a745 0%, #20c997 100%)';
    
    setTimeout(() => {
      shareBtn.innerHTML = originalText;
      shareBtn.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    }, 2000);
    
  } catch (error) {
    console.error('Error copying to clipboard:', error);
    
    // Fallback: Show message in alert
    alert('تم إنشاء الرسالة لكن فشل النسخ للحافظة:\n\n' + message);
  }
};

// Send struggling notifications automatically to student only (admin gets daily report at 9 PM)
async function sendStrugglingNotifications(studentId, studentName, assessmentData, dateId) {
  try {
    const teacherName = sessionStorage.getItem('loggedInTeacherName') || 'المعلم';
    
    // Format Hijri date
    const hijriParts = dateId.split('-');
    const hijriYear = hijriParts[0];
    const hijriMonth = parseInt(hijriParts[1]);
    const hijriDay = parseInt(hijriParts[2]);
    
    const monthNames = [
      'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر',
      'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان',
      'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
    ];
    const monthName = monthNames[hijriMonth - 1];
    const hijriDate = `${hijriDay} ${monthName} ${hijriYear} هـ`;
    
    // Get day name
    let dayName = '';
    if (assessmentData.gregorianDate) {
      const gregorianParts = assessmentData.gregorianDate.split('-');
      const date = new Date(gregorianParts[0], gregorianParts[1] - 1, gregorianParts[2], 12, 0, 0);
      dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(date);
    }
    
    // Identify struggling areas
    const issues = [];
    if (assessmentData.lessonScore < 5) {
      issues.push(`الدرس: ${assessmentData.lessonScore}/5`);
    }
    if (assessmentData.lessonSideScore < 5) {
      issues.push(`جنب الدرس: ${assessmentData.lessonSideScore}/5`);
    }
    if (assessmentData.revisionScore < 5) {
      issues.push(`المراجعة: ${assessmentData.revisionScore}/5`);
    }
    
    // 1. Send notification to Student
    const studentNotificationRef = doc(collection(db, 'studentNotifications'));
    await setDoc(studentNotificationRef, {
      studentId: studentId,
      title: '⚠️ تنبيه: تعثر في التقييم',
      message: `عزيزي الطالب ${studentName},\n\nتم تسجيل تعثر في تقييم يوم ${dayName} ${hijriDate}:\n\n${issues.map(issue => `• ${issue}`).join('\n')}\n\nالرجاء المراجعة والاجتهاد في التحسين.\n\nالمعلم: ${teacherName}`,
      date: hijriDate,
      dateId: dateId,
      dayName: dayName,
      issues: issues,
      read: false,
      timestamp: serverTimestamp()
    });
    
    console.log('✅ Sent notification to student');
    
    // 2. Add student to daily struggling report (directly to admin)
    await addToTodayStrugglingReport(studentId, studentName, assessmentData, dateId, hijriDate, dayName, issues);
    
  } catch (error) {
    console.error('Error sending struggling notifications:', error);
  }
}

// Add student to today's struggling report (creates or updates the report)
async function addToTodayStrugglingReport(studentId, studentName, assessmentData, dateId, hijriDate, dayName, issues) {
  try {
    if (!currentTeacherClassId) return;
    
    const teacherName = sessionStorage.getItem('loggedInTeacherName') || 'المعلم';
    const reportId = `${currentTeacherClassId}_${dateId}`;
    const reportRef = doc(db, 'strugglingReports', reportId);
    
    // Get existing report or create new structure
    const reportSnap = await getDoc(reportRef);
    
    const studentEntry = {
      id: studentId,
      name: studentName,
      issues: issues,
      scores: {
        lesson: assessmentData.lessonScore,
        lessonSide: assessmentData.lessonSideScore,
        revision: assessmentData.revisionScore
      },
      totalScore: assessmentData.totalScore,
      addedAt: Date.now()
    };
    
    if (reportSnap.exists()) {
      // Update existing report
      const reportData = reportSnap.data();
      const students = reportData.students || [];
      
      // Check if student already in report (update instead of duplicate)
      const existingIndex = students.findIndex(s => s.id === studentId);
      if (existingIndex >= 0) {
        students[existingIndex] = studentEntry;
      } else {
        students.push(studentEntry);
      }
      
      await updateDoc(reportRef, {
        students: students,
        totalCount: students.length,
        lastUpdated: serverTimestamp()
      });
      
      console.log(`📊 Updated struggling report: ${students.length} students`);
    } else {
      // Create new report for today
      await setDoc(reportRef, {
        classId: currentTeacherClassId,
        teacherName: teacherName,
        date: hijriDate,
        dateId: dateId,
        dayName: dayName,
        students: [studentEntry],
        totalCount: 1,
        timestamp: serverTimestamp(),
        lastUpdated: serverTimestamp(),
        autoGenerated: true
      });
      
      console.log(`📊 Created new struggling report for ${hijriDate}`);
    }
    
  } catch (error) {
    console.error('Error adding to struggling report:', error);
  }
}

// Save absent record
async function saveAbsentRecord(skipWeekendCheck = false) {
  // Check if today is a study day (skip this check when saving for past dates)
  if (!skipWeekendCheck && !isTodayAStudyDay()) {
    alert('⚠️ لا يمكن تسجيل الغياب في أيام الإجازة (الجمعة والسبت)');
    return;
  }
  
  const statusDiv = document.getElementById('teacherStatus');
  
  try {
    // Get excuse type
    const excuseType = document.querySelector('input[name="excuseType"]:checked')?.value || 'withoutExcuse';
    
    // Get today's accurate Hijri date
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    
    const todayHijri = getCurrentHijriDate();
    const dateId = todayHijri?.hijri || getTodayForStorage();
    const gregorianDate = today.toISOString().split('T')[0];
    
    // Save absent record with excuse type
    const absentData = {
      studentId: currentTeacherStudentId,
      studentName: currentTeacherStudentName,
      status: 'absent',
      excuseType: excuseType, // 'withExcuse' or 'withoutExcuse'
      gregorianDate: gregorianDate,
      // Add zero scores to maintain data structure
      lessonScore: 0,
      lessonSideScore: 0,
      revisionScore: 0,
      readingScore: 0,
      asrPrayerScore: 0,
      totalScore: 0,
      timestamp: serverTimestamp()
    };
    
    const targetDoc = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', dateId);
    await setDoc(targetDoc, absentData);
    
    // Reload attendance report if visible to update counts
    if (document.getElementById('classAttendanceReportSection')?.style.display !== 'none') {
      await loadClassAttendanceReport(currentTeacherClassId);
    }
    
    const excuseText = excuseType === 'withExcuse' ? 'بعذر' : 'بدون عذر';
    statusDiv.textContent = `✅ تم تسجيل غياب الطالب (${excuseText}) بنجاح`;
    statusDiv.style.color = '#51cf66';
    
    // Wait a moment before reloading to ensure Firebase sync
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Reload student list to update assessment indicators
    await loadTeacherStudents(currentTeacherClassId);
    
    // Check if a specific date filter is applied
    const dateFilter = document.getElementById('attendanceDateFilter');
    if (dateFilter && dateFilter.value && dateFilter.value !== 'all') {
      // Re-apply the date filter to show the updated status
      await filterAttendanceByDate();
    } else {
      // Reload full attendance data
      await loadClassAttendanceReport(currentTeacherClassId);
    }
    
    // Close form and return to dashboard after 1.5 seconds
    setTimeout(() => {
      // Reset to present
      document.querySelector('input[name="studentStatus"][value="present"]').checked = true;
      toggleAbsentMode();
      // Close form
      document.getElementById('newAssessmentForm').style.display = 'none';
      showTeacherDashboard();
    }, 1500);
    
  } catch (error) {
    console.error('Error saving absent record:', error);
    statusDiv.textContent = '❌ خطأ في حفظ الغياب: ' + error.message;
    statusDiv.style.color = '#ff6b6b';
  }
}

// Check for not-assessed students at 9 PM daily
function scheduleNotAssessedCheck() {
  const now = new Date();
  const target = new Date();
  target.setHours(21, 0, 0, 0); // 9:00 PM
  
  // If it's already past 9 PM today, schedule for tomorrow
  if (now > target) {
    target.setDate(target.getDate() + 1);
  }
  
  const timeUntilCheck = target - now;
  
  console.log(`⏰ Scheduled 9 PM check in ${Math.round(timeUntilCheck / 1000 / 60)} minutes`);
  console.log(`⏰ Current time: ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`);
  console.log(`⏰ Will run at: 9:00 PM`);
  
  setTimeout(() => {
    console.log('🔔 Running 9 PM check NOW!');
    checkNotAssessedStudents();
    // Schedule next check for tomorrow at 9 PM
    scheduleNotAssessedCheck();
  }, timeUntilCheck);
}

// Check for students who haven't been assessed today
async function checkNotAssessedStudents() {
  if (!currentTeacherClassId) {
    console.log('⚠️ No class selected, skipping not-assessed check');
    return;
  }
  
  console.log('🔍 Running not-assessed students check at 9:55 PM...');
  console.log('📚 Current class ID:', currentTeacherClassId);
  
  try {
    // Get today's Hijri date
    const todayHijri = getCurrentHijriDate();
    const todayHijriId = todayHijri?.hijri || getTodayForStorage();
    
    console.log('📅 Today Hijri ID:', todayHijriId);
    
    // Get Hijri date display
    const [year, month, day] = todayHijriId.split('-');
    const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
    const monthName = hijriMonths[parseInt(month) - 1];
    const todayHijriDisplay = `${parseInt(day)} ${monthName} ${year} هـ`;
    
    // Get current day name
    const todayDate = new Date();
    const dayOfWeek = todayDate.getDay();
    
    console.log('📆 Day of week:', dayOfWeek, '(0=Sun, 5=Fri, 6=Sat)');
    
    // Skip if it's Friday (5) or Saturday (6)
    if (dayOfWeek === 5 || dayOfWeek === 6) {
      console.log('⏭️ Skipping check - today is a weekend');
      return;
    }
    
    const dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(todayDate);
    
    // Get teacher info
    let teacherName = 'المعلم';
    const teacherId = sessionStorage.getItem('userId') || sessionStorage.getItem('teacherId');
    if (teacherId) {
      try {
        const teacherDoc = await getDoc(doc(db, 'users', teacherId));
        if (teacherDoc.exists()) {
          teacherName = teacherDoc.data().name || 'المعلم';
        }
      } catch (err) {
        console.warn('Could not get teacher name:', err);
      }
    }
    
    // Get class info
    let className = currentTeacherClassId;
    try {
      const classDoc = await getDoc(doc(db, 'classes', currentTeacherClassId));
      if (classDoc.exists() && classDoc.data()) {
        className = classDoc.data().name || currentTeacherClassId;
      }
    } catch (err) {
      console.warn('Could not get class name:', err);
    }
    
    console.log(`👤 Teacher: ${teacherName}, 📚 Class: ${className}`);
    
    // Get all students in this class
    const studentsSnap = await getDocs(query(
      collection(db, 'users'),
      where('role', '==', 'student'),
      where('classId', '==', currentTeacherClassId)
    ));
    
    const notAssessedStudents = [];
    
    // Check each student
    for (const studentDoc of studentsSnap.docs) {
      const studentId = studentDoc.id;
      const studentName = studentDoc.data().name || studentId;
      
      // Check if student has a report for today
      const reportRef = doc(db, 'studentProgress', studentId, 'dailyReports', todayHijriId);
      const reportSnap = await getDoc(reportRef);
      
      if (!reportSnap.exists()) {
        console.log(`  ❌ ${studentName} (${studentId}) - لم يُقيَّم`);
        notAssessedStudents.push({ id: studentId, name: studentName });
      } else {
        console.log(`  ✅ ${studentName} (${studentId}) - تم التقييم`);
      }
    }
    
    console.log(`📊 Total not-assessed: ${notAssessedStudents.length} / ${studentsSnap.docs.length}`);
    
    // If there are not-assessed students, send notifications
    if (notAssessedStudents.length > 0) {
      console.log(`🔔 Sending notifications for ${notAssessedStudents.length} not-assessed students`);
      
      // Send notification to admin for each student
      for (const student of notAssessedStudents) {
        console.log(`  📧 Sending notification for ${student.name}`);
        const adminNotificationRef = doc(collection(db, 'adminNotifications'));
        await setDoc(adminNotificationRef, {
          type: 'not-assessed',
          title: 'طالب لم يُقيَّم اليوم',
          message: `الطالب ${student.name} من الحلقة ${className} (المعلم: ${teacherName}) لم يُقيَّم حتى الآن في ${dayName}`,
          studentId: student.id,
          studentName: student.name,
          classId: currentTeacherClassId,
          className: className,
          teacherName: teacherName,
          date: todayHijriDisplay,
          dateId: todayHijriId,
          dayName: dayName,
          read: false,
          timestamp: serverTimestamp()
        });
      }
      
      // Send one notification to teacher with all students
      const studentNames = notAssessedStudents.map(s => s.name).join('، ');
      const teacherNotificationRef = doc(collection(db, 'teacherNotifications'));
      await setDoc(teacherNotificationRef, {
        type: 'not-assessed',
        title: `تنبيه: ${notAssessedStudents.length} طالب لم يُقيَّم`,
        message: `الطلاب التالية أسماؤهم لم يتم تقييمهم اليوم (${dayName}):\n${studentNames}`,
        classId: currentTeacherClassId,
        className: className,
        students: notAssessedStudents,
        date: todayHijriDisplay,
        dateId: todayHijriId,
        dayName: dayName,
        read: false,
        timestamp: serverTimestamp()
      });
      
      console.log('✅ Sent not-assessed notifications to admin and teacher');
    } else {
      console.log('✓ All students assessed today');
    }
    
  } catch (error) {
    console.error('Error checking not-assessed students:', error);
  }
}

// Start the scheduled check when teacher logs in
window.startNotAssessedScheduler = function() {
  scheduleNotAssessedCheck();
  console.log('Started not-assessed student scheduler');
};

// Update notification badge periodically
setInterval(() => {
  updateTeacherNotificationBadge();
}, 30000); // Check every 30 seconds

async function updateTeacherNotificationBadge() {
  if (!currentTeacherClassId) return;
  
  try {
    // Get both old and new style notifications
    const q1 = query(
      collection(db, 'teacherNotifications'),
      where('teacherId', '==', currentTeacherClassId),
      where('read', '==', false)
    );
    
    const q2 = query(
      collection(db, 'teacherNotifications'),
      where('classId', '==', currentTeacherClassId),
      where('read', '==', false)
    );
    
    const [snapshot1, snapshot2] = await Promise.all([getDocs(q1), getDocs(q2)]);
    
    // Update both old and new badge
    const oldBadge = document.getElementById('inboxBadge');
    const newBadge = document.getElementById('notificationBadge');
    
    const totalCount = snapshot1.size + snapshot2.size;
    
    // Update old badge (if exists)
    if (oldBadge) {
      if (totalCount === 0) {
        oldBadge.style.display = 'none';
      } else {
        oldBadge.textContent = totalCount;
        oldBadge.style.display = 'flex';
      }
    }
    
    // Update new badge (toolbar)
    if (newBadge) {
      if (totalCount === 0) {
        newBadge.style.display = 'none';
      } else {
        newBadge.textContent = totalCount;
        newBadge.style.display = 'flex';
      }
    }
  } catch (error) {
    console.error('Error updating notification badge:', error);
  }
}

// ============================================
// MONTHLY EXAMS MANAGEMENT
// ============================================

// Show monthly exams management section
window.showMonthlyExamsManagement = async function() {
  // Hide other sections
  const attendanceSection = document.getElementById('classAttendanceReportSection');
  if (attendanceSection) attendanceSection.style.display = 'none';
  
  // Show exams section
  document.getElementById('monthlyExamsManagementSection').style.display = 'block';
  
  // Load exams
  await loadMonthlyExamsManagement();
};

// Hide monthly exams management section
window.hideMonthlyExamsManagement = function() {
  document.getElementById('monthlyExamsManagementSection').style.display = 'none';
};

// Load monthly exams for the class
async function loadMonthlyExamsManagement() {
  const displayContainer = document.getElementById('monthlyExamsDisplay');
  const monthFilter = document.getElementById('examMonthFilter');
  
  displayContainer.innerHTML = '<div style="text-align: center; padding: 40px; color: #999;">جاري تحميل البيانات...</div>';
  
  try {
    // Get all students in the class
    const studentsSnap = await getDocs(query(
      collection(db, 'users'),
      where('role', '==', 'student'),
      where('classId', '==', currentTeacherClassId)
    ));
    
    const allExams = [];
    const monthsSet = new Set();
    
    // Get exams for each student
    for (const studentDoc of studentsSnap.docs) {
      const studentId = studentDoc.id;
      const studentName = studentDoc.data().name || studentId;
      
      const examsSnap = await getDocs(collection(db, 'monthlyExams', studentId, 'exams'));
      
      examsSnap.forEach(examDoc => {
        const examData = examDoc.data();
        
        // Extract month from date
        if (examData.hijriDate) {
          const month = examData.hijriDate.split(' ')[1]; // e.g., "جمادى الآخرة"
          monthsSet.add(month);
        }
        
        allExams.push({
          id: examDoc.id,
          studentId: studentId,
          studentName: studentName,
          ...examData
        });
      });
    }
    
    // Populate month filter
    monthFilter.innerHTML = '<option value="all">جميع الأشهر</option>';
    const months = Array.from(monthsSet).sort();
    months.forEach(month => {
      const option = document.createElement('option');
      option.value = month;
      option.textContent = month;
      monthFilter.appendChild(option);
    });
    
    // Store all exams globally for filtering
    window.currentMonthlyExams = allExams;
    
    // Display all exams
    displayMonthlyExams(allExams);
    
  } catch (error) {
    console.error('Error loading monthly exams:', error);
    displayContainer.innerHTML = '<div style="text-align: center; padding: 40px; color: #dc3545;">❌ حدث خطأ في تحميل البيانات</div>';
  }
}

// Display monthly exams as responsive cards
function displayMonthlyExams(exams) {
  const displayContainer = document.getElementById('monthlyExamsDisplay');
  
  if (exams.length === 0) {
    displayContainer.innerHTML = '<div style="text-align: center; padding: 40px; color: #999;">لا توجد اختبارات شهرية</div>';
    updateExamsStats(0, 0, 0);
    return;
  }
  
  // Sort by date descending
  exams.sort((a, b) => {
    if (a.timestamp && b.timestamp) {
      return b.timestamp.toDate() - a.timestamp.toDate();
    }
    return 0;
  });
  
  // Calculate stats
  const passedCount = exams.filter(e => e.isPassed).length;
  const failedCount = exams.length - passedCount;
  updateExamsStats(exams.length, passedCount, failedCount);
  
  // Display exams as mobile-friendly cards
  displayContainer.innerHTML = `
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 15px;">
      ${exams.map((exam, index) => {
        const percentage = ((exam.totalScore / exam.maxScore) * 100).toFixed(1);
        const resultColor = exam.isPassed ? '#28a745' : '#dc3545';
        const resultBg = exam.isPassed ? 'linear-gradient(135deg, #d4edda 0%, #c3e6cb 100%)' : 'linear-gradient(135deg, #f8d7da 0%, #f5c6cb 100%)';
        const resultText = exam.isPassed ? '✅ ناجح' : '❌ راسب';
        const borderColor = exam.isPassed ? '#28a745' : '#dc3545';
        
        return `
          <div style="background: white; border: 2px solid ${borderColor}; border-radius: 12px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); transition: transform 0.2s;">
            <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 12px;">
              <div style="flex: 1;">
                <div style="font-weight: bold; font-size: 16px; color: #333; margin-bottom: 4px;">${exam.studentName}</div>
                <div style="font-size: 12px; color: #666;">📅 ${exam.hijriDate || '-'}</div>
              </div>
              <div style="background: ${resultBg}; padding: 6px 12px; border-radius: 20px; font-size: 13px; font-weight: bold; color: ${resultColor}; white-space: nowrap;">
                ${resultText}
              </div>
            </div>
            
            <div style="background: #f8f9fa; padding: 12px; border-radius: 8px; margin-bottom: 12px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 14px; color: #666;">📊 الدرجة النهائية:</span>
                <span style="font-size: 24px; font-weight: bold; color: ${resultColor};">${exam.totalScore} / ${exam.maxScore}</span>
              </div>
            </div>
            
            <div style="display: flex; gap: 8px;">
              <button onclick="window.viewExamDetails('${exam.studentId}', '${exam.id}')" style="flex: 1; background: #007bff; color: white; padding: 10px; border: none; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: bold;">
                👁️ عرض
              </button>
              <button onclick="window.deleteMonthlyExam('${exam.studentId}', '${exam.id}')" style="flex: 1; background: #dc3545; color: white; padding: 10px; border: none; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: bold;">
                🗑️ حذف
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

// Update exams statistics
function updateExamsStats(total, passed, failed) {
  document.getElementById('totalExamsCount').textContent = total;
  document.getElementById('passedExamsCount').textContent = passed;
  document.getElementById('failedExamsCount').textContent = failed;
}

// Filter exams by month
window.filterExamsByMonth = function() {
  const selectedMonth = document.getElementById('examMonthFilter').value;
  
  if (!window.currentMonthlyExams) return;
  
  if (selectedMonth === 'all') {
    displayMonthlyExams(window.currentMonthlyExams);
  } else {
    const filtered = window.currentMonthlyExams.filter(exam => {
      if (!exam.hijriDate) return false;
      const month = exam.hijriDate.split(' ')[1];
      return month === selectedMonth;
    });
    displayMonthlyExams(filtered);
  }
};

// View exam details
window.viewExamDetails = async function(studentId, examId) {
  try {
    const examDoc = await getDoc(doc(db, 'monthlyExams', studentId, 'exams', examId));
    
    if (!examDoc.exists()) {
      alert('الاختبار غير موجود');
      return;
    }
    
    const examData = examDoc.data();
    const content = document.getElementById('examDetailsContent');
    
    const resultColor = examData.isPassed ? '#28a745' : '#dc3545';
    const resultText = examData.isPassed ? '✅ ناجح' : '❌ راسب';
    
    let html = `
      <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; margin-bottom: 20px;">
        <h4 style="margin: 0 0 15px 0; color: #9c27b0;">معلومات الاختبار</h4>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
          <div>
            <div style="font-size: 12px; color: #666; margin-bottom: 5px;">👤 اسم الطالب</div>
            <div style="font-weight: bold; font-size: 16px;">${examData.studentName}</div>
          </div>
          <div>
            <div style="font-size: 12px; color: #666; margin-bottom: 5px;">👨‍🏫 اسم المعلم</div>
            <div style="font-weight: bold; font-size: 16px;">${examData.teacherName}</div>
          </div>
          <div>
            <div style="font-size: 12px; color: #666; margin-bottom: 5px;">📅 التاريخ</div>
            <div style="font-weight: bold; font-size: 16px;">${examData.hijriDate}</div>
          </div>
        </div>
      </div>
      
      <div style="background: white; border: 2px solid ${resultColor}; padding: 20px; border-radius: 10px; margin-bottom: 20px;">
        <h4 style="margin: 0 0 15px 0; color: ${resultColor};">النتيجة النهائية</h4>
        <div style="display: flex; justify-content: space-around; align-items: center; gap: 20px; flex-wrap: wrap;">
          <div style="text-align: center;">
            <div style="font-size: 14px; color: #666; margin-bottom: 5px;">📊 الدرجة النهائية</div>
            <div style="font-weight: bold; font-size: 32px; color: ${resultColor};">${examData.totalScore} / ${examData.maxScore}</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 14px; color: #666; margin-bottom: 5px;">الحالة</div>
            <div style="font-weight: bold; font-size: 28px; color: ${resultColor};">${resultText}</div>
          </div>
        </div>
      </div>
      
      <div style="background: #f8f9fa; padding: 15px; border-radius: 10px;">
        <h4 style="margin: 0 0 15px 0; color: #9c27b0;">تفاصيل الأسئلة</h4>
    `;
    
    // Display questions
    if (examData.questions && examData.questions.length > 0) {
      examData.questions.forEach((q, i) => {
        const hasErrors = (q.errors?.tanbih || 0) + (q.errors?.khata || 0) + (q.errors?.tajweed || 0) + (q.errors?.lahn || 0) > 0;
        const qColor = hasErrors ? '#dc3545' : '#28a745';
        
        html += `
          <div style="background: white; padding: 15px; border-right: 4px solid ${qColor}; margin-bottom: 10px; border-radius: 8px; box-shadow: 0 2px 6px rgba(0,0,0,0.08);">
            <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 10px; flex-wrap: wrap; gap: 10px;">
              <div style="font-weight: bold; color: #333; font-size: 16px;">📝 السؤال ${q.number || i + 1}</div>
              <div style="background: ${qColor}; color: white; padding: 6px 15px; border-radius: 20px; font-weight: bold; font-size: 14px;">
                -${q.deductedPoints?.toFixed(2) || 0} نقطة
              </div>
            </div>
            
            <div style="background: #f8f9fa; padding: 10px; border-radius: 6px; margin-bottom: 10px;">
              <div style="color: #666; font-size: 14px; margin-bottom: 6px;">
                <strong>📖 السورة:</strong> ${q.surah || '-'}
              </div>
              ${q.position ? `<div style="color: #666; font-size: 14px;">
                <strong>📍 الموضع:</strong> ${q.position}
              </div>` : ''}
            </div>
            
            ${q.errors ? `
              <div style="background: #fff; padding: 12px; border-radius: 6px; border: 1px solid #e0e0e0;">
                <div style="font-weight: bold; color: #333; margin-bottom: 8px; font-size: 14px;">⚠️ الأخطاء المسجلة:</div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 8px;">
                  <div style="background: #ffeaa7; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 11px; color: #666; margin-bottom: 3px;">تنبيه</div>
                    <div style="font-weight: bold; font-size: 18px; color: #fdcb6e;">${q.errors.tanbih || 0}</div>
                  </div>
                  <div style="background: #fab1a0; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 11px; color: #666; margin-bottom: 3px;">خطأ</div>
                    <div style="font-weight: bold; font-size: 18px; color: #e17055;">${q.errors.khata || 0}</div>
                  </div>
                  <div style="background: #a29bfe; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 11px; color: #666; margin-bottom: 3px;">تجويد</div>
                    <div style="font-weight: bold; font-size: 18px; color: #6c5ce7;">${q.errors.tajweed || 0}</div>
                  </div>
                  <div style="background: #ff7675; padding: 8px; border-radius: 6px; text-align: center;">
                    <div style="font-size: 11px; color: #fff; margin-bottom: 3px;">لحن جلي</div>
                    <div style="font-weight: bold; font-size: 18px; color: #fff;">${q.errors.lahn || 0}</div>
                  </div>
                </div>
              </div>
            ` : ''}
          </div>
        `;
      });
    } else {
      html += '<p style="text-align: center; color: #999; padding: 20px;">لا توجد تفاصيل أسئلة</p>';
    }
    
    html += '</div>';
    
    content.innerHTML = html;
    document.getElementById('examDetailsModal').style.display = 'flex';
    
  } catch (error) {
    console.error('Error viewing exam details:', error);
    alert('حدث خطأ في تحميل تفاصيل الاختبار');
  }
};

// Close exam details modal
window.closeExamDetailsModal = function() {
  document.getElementById('examDetailsModal').style.display = 'none';
};

// Delete monthly exam
window.deleteMonthlyExam = async function(studentId, examId) {
  if (!confirm('هل أنت متأكد من حذف هذا الاختبار؟')) {
    return;
  }
  
  try {
    // Delete exam document
    await deleteDoc(doc(db, 'monthlyExams', studentId, 'exams', examId));
    
    // Delete exam report from studentProgress
    await deleteDoc(doc(db, 'studentProgress', studentId, 'examReports', examId));
    
    // Update student's examScore to 0
    await updateDoc(doc(db, 'users', studentId), {
      examScore: 0
    });
    
    alert('✅ تم حذف الاختبار بنجاح');
    
    // Reload exams and refresh monthly scores
    await loadMonthlyExamsManagement();
    await loadMonthlyScores(currentTeacherClassId);
    
  } catch (error) {
    console.error('Error deleting exam:', error);
    alert('❌ حدث خطأ في حذف الاختبار');
  }
};

// ============================================
// DAILY STRUGGLING STUDENTS REPORT (9 PM)
// ============================================

// Send daily struggling report to admin at 9 PM
async function sendDailyStrugglingReport() {
  if (!currentTeacherClassId) return;
  
  try {
    console.log('📊 Starting daily struggling students report...');
    
    // Get current date info
    const today = new Date();
    const dayOfWeek = today.getDay();
    
    // Skip weekends (Friday=5, Saturday=6)
    if (dayOfWeek === 5 || dayOfWeek === 6) {
      console.log('⏭️ Skipping struggling report (weekend)');
      return;
    }
    
    const hijriInfo = getCurrentHijriDate();
    const dateId = hijriInfo?.hijri || getTodayForStorage(); // YYYY-MM-DD
    const hijriDate = hijriInfo.display; // "٥ جمادى الآخرة ١٤٤٧ هـ"
    const dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(today);
    const teacherName = sessionStorage.getItem('loggedInTeacherName') || 'المعلم';
    
    // Get all students in class
    const studentsSnap = await getDocs(query(
      collection(db, 'users'),
      where('role', '==', 'student'),
      where('classId', '==', currentTeacherClassId)
    ));
    
    const strugglingStudents = [];
    
    // Check each student's report for today
    for (const studentDoc of studentsSnap.docs) {
      const studentId = studentDoc.id;
      const studentName = studentDoc.data().name || studentId;
      
      // Check if there's a report for today
      const reportRef = doc(db, 'studentProgress', studentId, 'dailyReports', dateId);
      const reportSnap = await getDoc(reportRef);
      
      if (reportSnap.exists()) {
        const reportData = reportSnap.data();
        
        // Check if student is struggling (any score < 5)
        const isStruggling = reportData.lessonScore < 5 || 
                            reportData.lessonSideScore < 5 || 
                            reportData.revisionScore < 5;
        
        if (isStruggling) {
          const issues = [];
          if (reportData.lessonScore < 5) {
            issues.push(`الدرس: ${reportData.lessonScore}/5`);
          }
          if (reportData.lessonSideScore < 5) {
            issues.push(`جنب الدرس: ${reportData.lessonSideScore}/5`);
          }
          if (reportData.revisionScore < 5) {
            issues.push(`المراجعة: ${reportData.revisionScore}/5`);
          }
          
          strugglingStudents.push({
            id: studentId,
            name: studentName,
            issues: issues,
            scores: {
              lesson: reportData.lessonScore,
              lessonSide: reportData.lessonSideScore,
              revision: reportData.revisionScore
            },
            totalScore: reportData.totalScore
          });
        }
      }
    }
    
    // Send report only if there are struggling students
    if (strugglingStudents.length > 0) {
      const reportRef = doc(db, 'strugglingReports', `${currentTeacherClassId}_${dateId}`);
      await setDoc(reportRef, {
        classId: currentTeacherClassId,
        teacherName: teacherName,
        date: hijriDate,
        dateId: dateId,
        dayName: dayName,
        students: strugglingStudents,
        totalCount: strugglingStudents.length,
        timestamp: serverTimestamp(),
        autoSent: true
      });
      
      console.log(`✅ Sent daily struggling report: ${strugglingStudents.length} students`);
    } else {
      console.log('✅ No struggling students today');
    }
    
  } catch (error) {
    console.error('Error sending daily struggling report:', error);
  }
}

// ============== NEW TOOLBAR FUNCTIONS ==============

// Show Top Performers
window.showTopPerformers = async function() {
  // Hide all sections
  hideAllSections();
  
  // Create modal
  const modal = document.createElement('div');
  modal.id = 'topPerformersModal';
  modal.style.cssText = 'display: flex; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 2000; justify-content: center; align-items: center;';
  
  modal.innerHTML = `
    <div style="background: white; width: 95%; max-width: 800px; max-height: 85vh; border-radius: 15px; overflow: hidden; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
      <div style="background: linear-gradient(135deg, #FFD700 0%, #FFA500 100%); color: white; padding: 15px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <h3 style="margin: 0; font-size: 20px;">🏆 ترتيب الأوائل</h3>
        <button onclick="window.closeTopPerformersModal()" style="background: rgba(255,255,255,0.2); border: none; color: white; font-size: 24px; cursor: pointer; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">×</button>
      </div>
      
      <!-- Month Filter -->
      <div style="padding: 15px; background: #f8f9fa; border-bottom: 1px solid #e0e0e0;">
        <select id="topPerformersMonthFilter" onchange="window.filterTopPerformersByMonth()" style="width: 100%; padding: 10px; border: 2px solid #FFD700; border-radius: 8px; font-size: 15px; background: white; color: #333; cursor: pointer;">
          <option value="">اختر الشهر...</option>
        </select>
      </div>
      
      <div id="topPerformersContent" style="padding: 10px; max-height: calc(85vh - 200px); overflow-y: auto;">
        ⏳ جاري تحميل البيانات...
      </div>
      <div style="text-align: center; padding: 15px; border-top: 1px solid #eee;">
        <button onclick="window.closeTopPerformersModal()" style="background: #6c757d; color: white; padding: 10px 30px; border: none; border-radius: 8px; cursor: pointer; font-size: 15px;">
          إغلاق
        </button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Populate month filter
  await populateTopPerformersMonthFilter();
  
  // Load top performers data for current month
  try {
    const currentHijri = getCurrentHijriDate();
    const currentMonthKey = `${currentHijri.hijriYear}-${String(currentHijri.hijriMonth).padStart(2, '0')}`;
    await loadMonthlyScoresForMonth(currentTeacherClassId, currentMonthKey);
    
    const scoresData = window.currentClassScores || [];
    
    if (scoresData.length === 0) {
      document.getElementById('topPerformersContent').innerHTML = '<p style="text-align: center; color: #999; padding: 40px;">لا توجد بيانات بعد</p>';
    } else {
      // Use the same format as monthly scores table
      const medals = ['🥇', '🥈', '🥉'];
      
      const html = scoresData.map(student => {
        const rankDisplay = student.rank <= 3 ? medals[student.rank - 1] : `#${student.rank}`;
        const avgDisplay = student.average > 0 ? student.average.toFixed(1) : '0.0';
        const rowBg = student.rank <= 3 ? 
          (student.rank === 1 ? 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)' :
           student.rank === 2 ? 'linear-gradient(135deg, #C0C0C0 0%, #A8A8A8 100%)' :
           'linear-gradient(135deg, #CD7F32 0%, #B8732A 100%)') :
          (student.rank % 2 === 0 ? '#f9f9f9' : 'white');
        
        const textColor = student.rank <= 3 ? 'white' : '#333';
        const subTextColor = student.rank <= 3 ? 'rgba(255,255,255,0.9)' : '#666';
        
        return `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #e0e0e0; background: ${rowBg}; border-radius: 8px; margin-bottom: 6px; box-shadow: ${student.rank <= 3 ? '0 2px 8px rgba(0,0,0,0.15)' : '0 1px 3px rgba(0,0,0,0.05)'}; flex-wrap: wrap; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 8px; flex: 1; min-width: 150px;">
              <span style="font-size: 24px; font-weight: bold; min-width: 35px;">${rankDisplay}</span>
              <div style="flex: 1; min-width: 0;">
                <div style="font-weight: bold; color: ${textColor}; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${student.name}</div>
                <div style="font-size: 11px; color: ${subTextColor};">${student.id}</div>
              </div>
            </div>
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: nowrap;">
              <div style="text-align: center; min-width: 55px;">
                <div style="font-size: 10px; color: ${subTextColor}; margin-bottom: 2px;">النقاط</div>
                <div style="font-size: 16px; font-weight: bold; color: ${student.rank <= 3 ? 'white' : '#667eea'};">${student.totalScore}</div>
              </div>
              <div style="text-align: center; min-width: 55px;">
                <div style="font-size: 10px; color: ${subTextColor}; margin-bottom: 2px;">اختبار</div>
                <div style="font-size: 16px; font-weight: bold; color: ${student.rank <= 3 ? 'white' : '#764ba2'};">${student.examScore}</div>
              </div>
              <div style="text-align: center; min-width: 55px; padding: 6px; background: ${student.rank <= 3 ? 'rgba(255,255,255,0.2)' : '#f0f7ff'}; border-radius: 6px;">
                <div style="font-size: 10px; color: ${subTextColor}; margin-bottom: 2px;">معدل</div>
                <div style="font-size: 17px; font-weight: bold; color: ${student.rank <= 3 ? 'white' : '#28a745'};">${avgDisplay}</div>
              </div>
            </div>
          </div>
          <div style="padding: 8px; border-top: 1px solid ${student.rank <= 3 ? 'rgba(255,255,255,0.2)' : '#e0e0e0'};">
            <button onclick="editStudentExamScoreFromModal('${student.id}', '${student.name.replace(/'/g, "\\'")}', ${student.examScore})" style="width: 100%; padding: 8px; background: ${student.rank <= 3 ? 'rgba(255,255,255,0.3)' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'}; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: bold;">
              ✏️ تعديل درجة الاختبار
            </button>
          </div>
        `;
      }).join('');
      
      document.getElementById('topPerformersContent').innerHTML = html;
    }
    
  } catch (error) {
    console.error('Error loading top performers:', error);
    document.getElementById('topPerformersContent').innerHTML = '<p style="text-align: center; color: #dc3545;">❌ حدث خطأ في تحميل البيانات</p>';
  }
};

window.closeTopPerformersModal = function() {
  const modal = document.getElementById('topPerformersModal');
  if (modal) modal.remove();
};

// Edit student exam score from top performers modal
window.editStudentExamScoreFromModal = async function(studentId, studentName, currentExamScore) {
  const newScore = prompt(`تعديل درجة الاختبار لـ ${studentName}\nالدرجة الحالية: ${currentExamScore}\n\nأدخل الدرجة الجديدة (0-100):`, currentExamScore);
  
  if (newScore === null) return; // User cancelled
  
  const scoreValue = parseFloat(newScore);
  
  // Validate input
  if (isNaN(scoreValue) || scoreValue < 0 || scoreValue > 100) {
    alert('❌ يرجى إدخال درجة صحيحة بين 0 و 100');
    return;
  }
  
  try {
    // Get selected month from filter
    const monthSelect = document.getElementById('topPerformersMonthFilter');
    const selectedMonth = monthSelect ? monthSelect.value : '';
    
    if (!selectedMonth) {
      alert('❌ يرجى اختيار الشهر أولاً');
      return;
    }
    
    // Use the selected month as exam ID base
    const examId = selectedMonth + '-15'; // Use middle of month as ID
    
    // Save to examReports collection
    const examReportRef = doc(db, 'studentProgress', studentId, 'examReports', examId);
    await setDoc(examReportRef, {
      studentId: studentId,
      studentName: studentName,
      examDate: examId,
      finalScore: scoreValue,
      maxScore: 100,
      passPercent: 97,
      isPassed: scoreValue >= 97,
      questionsCount: 0,
      errorCounts: {
        tanbih: 0,
        khata: 0,
        tajweed: 0,
        lahn: 0
      },
      manualEntry: true,
      timestamp: serverTimestamp()
    });
    
    // Update student's exam score in users collection
    const studentRef = doc(db, 'users', studentId);
    await updateDoc(studentRef, {
      examScore: scoreValue,
      lastExamDate: examId
    });
    
    // Reload the modal content
    await window.filterTopPerformersByMonth();
    
    alert(`✅ تم حفظ درجة الاختبار بنجاح\n${studentName}: ${scoreValue} / 100`);
    
  } catch (error) {
    console.error('Error saving manual exam score:', error);
    alert('❌ حدث خطأ في حفظ الدرجة: ' + error.message);
  }
};

// Populate month filter for top performers (current + next 6 months)
async function populateTopPerformersMonthFilter() {
  const monthSelect = document.getElementById('topPerformersMonthFilter');
  if (!monthSelect) return;
  
  // Get current Hijri date from accurate calendar
  const currentHijri = getCurrentHijriDate();
  
  const hijriMonthNames = [
    'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
    'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
  ];
  
  // Current month + next 6 months
  monthSelect.innerHTML = '<option value="">اختر الشهر...</option>';
  
  for (let i = 0; i < 7; i++) {
    // Calculate Hijri month by adding months to current Hijri month
    let year = currentHijri.hijriYear;
    let month = currentHijri.hijriMonth + i;
    
    // Handle year overflow (month > 12)
    while (month > 12) {
      month -= 12;
      year += 1;
    }
    
    const monthName = hijriMonthNames[month - 1];
    const monthValue = `${year}-${String(month).padStart(2, '0')}`;
    
    const option = document.createElement('option');
    option.value = monthValue;
    option.textContent = `${monthName} ${year} هـ`;
    
    if (i === 0) {
      option.selected = true;
      option.textContent += ' (الشهر الحالي)';
    }
    
    monthSelect.appendChild(option);
  }
}

// Filter top performers by selected month
window.filterTopPerformersByMonth = async function() {
  const monthSelect = document.getElementById('topPerformersMonthFilter');
  const selectedMonth = monthSelect.value;
  
  if (!selectedMonth) {
    document.getElementById('topPerformersContent').innerHTML = '<p style="text-align: center; color: #999; padding: 40px;">اختر شهراً لعرض الترتيب</p>';
    return;
  }
  
  document.getElementById('topPerformersContent').innerHTML = '⏳ جاري تحميل البيانات...';
  
  try {
    await loadMonthlyScoresForMonth(currentTeacherClassId, selectedMonth);
    
    const scoresData = window.currentClassScores || [];
    
    if (scoresData.length === 0) {
      document.getElementById('topPerformersContent').innerHTML = '<p style="text-align: center; color: #999; padding: 40px;">لا توجد بيانات لهذا الشهر</p>';
    } else {
      const medals = ['🥇', '🥈', '🥉'];
      
      const html = scoresData.map(student => {
        const rankDisplay = student.rank <= 3 ? medals[student.rank - 1] : `#${student.rank}`;
        const avgDisplay = student.average > 0 ? student.average.toFixed(1) : '0.0';
        const rowBg = student.rank <= 3 ? 
          (student.rank === 1 ? 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)' :
           student.rank === 2 ? 'linear-gradient(135deg, #C0C0C0 0%, #A8A8A8 100%)' :
           'linear-gradient(135deg, #CD7F32 0%, #B8732A 100%)') :
          (student.rank % 2 === 0 ? '#f9f9f9' : 'white');
        
        const textColor = student.rank <= 3 ? 'white' : '#333';
        const subTextColor = student.rank <= 3 ? 'rgba(255,255,255,0.9)' : '#666';
        
        return `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #e0e0e0; background: ${rowBg}; border-radius: 8px; margin-bottom: 6px; box-shadow: ${student.rank <= 3 ? '0 2px 8px rgba(0,0,0,0.15)' : '0 1px 3px rgba(0,0,0,0.05)'}; flex-wrap: wrap; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 8px; flex: 1; min-width: 150px;">
              <span style="font-size: 24px; font-weight: bold; min-width: 35px;">${rankDisplay}</span>
              <div style="flex: 1; min-width: 0;">
                <div style="font-weight: bold; color: ${textColor}; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${student.name}</div>
                <div style="font-size: 11px; color: ${subTextColor};">${student.id}</div>
              </div>
            </div>
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: nowrap;">
              <div style="text-align: center; min-width: 55px;">
                <div style="font-size: 10px; color: ${subTextColor}; margin-bottom: 2px;">النقاط</div>
                <div style="font-size: 16px; font-weight: bold; color: ${student.rank <= 3 ? 'white' : '#667eea'};">${student.totalScore}</div>
              </div>
              <div style="text-align: center; min-width: 55px;">
                <div style="font-size: 10px; color: ${subTextColor}; margin-bottom: 2px;">اختبار</div>
                <div style="font-size: 16px; font-weight: bold; color: ${student.rank <= 3 ? 'white' : '#764ba2'};">${student.examScore}</div>
              </div>
              <div style="text-align: center; min-width: 55px; padding: 6px; background: ${student.rank <= 3 ? 'rgba(255,255,255,0.2)' : '#f0f7ff'}; border-radius: 6px;">
                <div style="font-size: 10px; color: ${subTextColor}; margin-bottom: 2px;">معدل</div>
                <div style="font-size: 17px; font-weight: bold; color: ${student.rank <= 3 ? 'white' : '#28a745'};">${avgDisplay}</div>
              </div>
            </div>
          </div>
        `;
      }).join('');
      
      document.getElementById('topPerformersContent').innerHTML = html;
    }
  } catch (error) {
    console.error('Error filtering top performers:', error);
    document.getElementById('topPerformersContent').innerHTML = '<p style="text-align: center; color: #dc3545;">❌ حدث خطأ في تحميل البيانات</p>';
  }
};

// Load monthly scores for specific month
async function loadMonthlyScoresForMonth(classId, monthKey) {
  const startTime = performance.now();
  try {
    // Step 1: Get all students in this class
    const studentsQueryStart = performance.now();
    const studentsQuery = query(
      collection(db, 'users'),
      where('role', '==', 'student'),
      where('classId', '==', classId)
    );
    const studentsSnap = await getDocs(studentsQuery);
    console.log(`⏱️ [${monthKey}] استعلام الطلاب: ${(performance.now() - studentsQueryStart).toFixed(0)}ms - عدد الطلاب: ${studentsSnap.size}`);
    
    // Create student IDs set for filtering
    const studentIds = new Set(studentsSnap.docs.map(doc => doc.id));
    const studentNames = {};
    studentsSnap.docs.forEach(doc => {
      studentNames[doc.id] = doc.data().name || doc.id;
    });
    
    // Step 2: Fetch ALL daily reports using collectionGroup
    const reportsQueryStart = performance.now();
    // ✅ تحسين: إضافة حد أقصى للنتائج
    const allReportsQuery = query(
      collectionGroup(db, 'dailyReports'),
      limit(500)  // حد أقصى معقول
    );
    const allReportsSnap = await getDocs(allReportsQuery);
    console.log(`⏱️ [${monthKey}] استعلام التقارير: ${(performance.now() - reportsQueryStart).toFixed(0)}ms - عدد التقارير: ${allReportsSnap.size}`);
    
    // Step 3: Process reports in memory and filter by month and class
    const studentScoresMap = new Map();
    
    // Initialize all students with 0 scores
    studentIds.forEach(id => {
      studentScoresMap.set(id, {
        id,
        name: studentNames[id],
        totalScore: 0,
        daysCount: 0,
        examScore: 0,
        average: 0
      });
    });
    
    // Process daily reports
    allReportsSnap.forEach(reportDoc => {
      const pathParts = reportDoc.ref.path.split('/');
      // Path format: studentProgress/{studentId}/dailyReports/{dateId}
      if (pathParts.length >= 2) {
        const studentId = pathParts[1];
        const reportDateId = reportDoc.id;
        
        // Only process if student belongs to this class and report is from selected month
        if (studentIds.has(studentId) && reportDateId.startsWith(monthKey)) {
          const reportData = reportDoc.data();
          const studentData = studentScoresMap.get(studentId);
          if (studentData) {
            studentData.totalScore += reportData.totalScore || 0;
            studentData.daysCount++;
          }
        }
      }
    });
    
    // Step 4: Fetch ALL exam reports using collectionGroup
    const examsQueryStart = performance.now();
    // ✅ تحسين: إضافة حد أقصى للنتائج
    const allExamsQuery = query(
      collectionGroup(db, 'examReports'),
      limit(200)  // حد أقصى للاختبارات
    );
    const allExamsSnap = await getDocs(allExamsQuery);
    console.log(`⏱️ [${monthKey}] استعلام الاختبارات: ${(performance.now() - examsQueryStart).toFixed(0)}ms - عدد الاختبارات: ${allExamsSnap.size}`);
    
    // Process exam reports
    allExamsSnap.forEach(examDoc => {
      const pathParts = examDoc.ref.path.split('/');
      // Path format: studentProgress/{studentId}/examReports/{dateId}
      if (pathParts.length >= 2) {
        const studentId = pathParts[1];
        const examDateId = examDoc.id;
        
        // Only process if student belongs to this class and exam is from selected month
        if (studentIds.has(studentId) && examDateId.startsWith(monthKey)) {
          const examData = examDoc.data();
          const studentData = studentScoresMap.get(studentId);
          if (studentData) {
            studentData.examScore = examData.finalScore || 0;
          }
        }
      }
    });
    
    // Step 5: Calculate averages and convert to array
    const studentsScores = Array.from(studentScoresMap.values());
    studentsScores.forEach(student => {
      student.average = (student.examScore > 0) ? ((student.totalScore + student.examScore) / 2) : 0;
    });
    
    // Sort by average (descending)
    studentsScores.sort((a, b) => b.average - a.average);
    
    // Add rank to each student
    studentsScores.forEach((student, index) => {
      student.rank = index + 1;
    });
    
    // Store for later use
    window.currentClassScores = studentsScores;
    
    const endTime = performance.now();
    console.log(`✅ [${monthKey}] تم تحميل ترتيب ${studentsScores.length} طالب في ${(endTime - startTime).toFixed(0)}ms (${((endTime - startTime)/1000).toFixed(2)} ثانية)`);
    
  } catch (error) {
    console.error('Error loading monthly scores for month:', error);
    throw error;
  }
}


// Show Today's Struggling Students Report
window.showTodayStrugglingReport = async function() {
  hideAllSections();
  
  const modal = document.createElement('div');
  modal.id = 'strugglingModal';
  modal.style.cssText = 'display: flex; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 2000; justify-content: center; align-items: center;';
  
  // Get accurate Hijri date for display
  const todayHijriData = getCurrentHijriDate();
  const [year, month, day] = todayHijriData.hijri.split('-');
  const hijriMonths = ['المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const monthName = hijriMonths[parseInt(month) - 1];
  const hijriDate = `${parseInt(day)} ${monthName} ${year} هـ`;
  
  modal.innerHTML = `
    <div style="background: white; width: 90%; max-width: 900px; max-height: 80vh; border-radius: 15px; overflow: hidden; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
      <div style="background: linear-gradient(135deg, #dc3545 0%, #c82333 100%); color: white; padding: 20px; display: flex; justify-content: space-between; align-items: center;">
        <div>
          <h3 style="margin: 0; font-size: 22px;">⚠️ طلاب متعثرون اليوم</h3>
          <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.9;">${hijriDate}</p>
        </div>
        <button onclick="window.closeStrugglingModal()" style="background: rgba(255,255,255,0.2); border: none; color: white; font-size: 24px; cursor: pointer; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">×</button>
      </div>
      <div id="strugglingContent" style="padding: 20px; max-height: calc(80vh - 160px); overflow-y: auto;">
        ⏳ جاري تحميل التقرير...
      </div>
      <div style="text-align: center; padding: 15px; border-top: 1px solid #eee;">
        <button onclick="window.closeStrugglingModal()" style="background: #6c757d; color: white; padding: 10px 30px; border: none; border-radius: 8px; cursor: pointer; font-size: 15px;">
          إغلاق
        </button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Load today's report using accurate Hijri date
  try {
    const dateId = todayHijriData.hijri; // Accurate Hijri date in YYYY-MM-DD format
    
    const reportId = `${currentTeacherClassId}_${dateId}`;
    const reportRef = doc(db, 'strugglingReports', reportId);
    const reportSnap = await getDoc(reportRef);
    
    let html = '';
    
    if (!reportSnap.exists()) {
      html = `
        <div style="text-align: center; padding: 40px; color: #51cf66;">
          <div style="font-size: 64px; margin-bottom: 20px;">✅</div>
          <h3 style="margin: 0; color: #51cf66;">ممتاز!</h3>
          <p style="color: #666; margin-top: 10px;">لا يوجد طلاب متعثرون اليوم</p>
        </div>
      `;
    } else {
      const reportData = reportSnap.data();
      const students = reportData.students || [];
      
      html = `
        <div style="background: #f8f9fa; padding: 15px; border-radius: 10px; margin-bottom: 20px; text-align: center;">
          <div style="font-size: 16px; color: #666;">عدد الطلاب المتعثرين</div>
          <div style="font-size: 32px; font-weight: bold; color: #dc3545;">${students.length}</div>
        </div>
        <div style="display: flex; flex-direction: column; gap: 15px;">
      `;
      
      students.forEach((student, index) => {
        html += `
          <div style="background: #fff; border: 2px solid #ffcccb; border-radius: 10px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
            <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 10px;">
              <div>
                <h4 style="margin: 0; color: #dc3545; font-size: 18px;">${index + 1}. ${student.name}</h4>
                <p style="margin: 3px 0; color: #666; font-size: 13px;">الرقم: ${student.id}</p>
              </div>
              <div style="background: #dc3545; color: white; padding: 5px 12px; border-radius: 20px; font-size: 14px; font-weight: bold;">
                ${student.totalScore}/30
              </div>
            </div>
            <div style="background: #fff5f5; padding: 10px; border-radius: 8px;">
              <div style="font-size: 13px; font-weight: bold; color: #333; margin-bottom: 5px;">⚠️ المشاكل:</div>
              <div style="display: flex; flex-wrap: wrap; gap: 5px;">
                ${student.issues.map(issue => `
                  <span style="background: #ffe6e6; color: #dc3545; padding: 4px 10px; border-radius: 15px; font-size: 12px;">
                    ${issue}
                  </span>
                `).join('')}
              </div>
            </div>
          </div>
        `;
      });
      
      html += '</div>';
    }
    
    document.getElementById('strugglingContent').innerHTML = html;
    
  } catch (error) {
    console.error('Error loading struggling report:', error);
    document.getElementById('strugglingContent').innerHTML = '<p style="text-align: center; color: #dc3545;">❌ حدث خطأ في تحميل التقرير</p>';
  }
};

window.closeStrugglingModal = function() {
  const modal = document.getElementById('strugglingModal');
  if (modal) modal.remove();
};

// Show Notifications Box
window.showNotificationsBox = async function() {
  hideAllSections();
  
  const modal = document.createElement('div');
  modal.id = 'notificationsModal';
  modal.style.cssText = 'display: flex; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 2000; justify-content: center; align-items: center;';
  
  modal.innerHTML = `
    <div style="background: white; width: 90%; max-width: 700px; max-height: 80vh; border-radius: 15px; overflow: hidden; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; display: flex; justify-content: space-between; align-items: center;">
        <h3 style="margin: 0; font-size: 22px;">🔔 الإشعارات</h3>
        <button onclick="window.closeNotificationsModal()" style="background: rgba(255,255,255,0.2); border: none; color: white; font-size: 24px; cursor: pointer; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">×</button>
      </div>
      <div id="notificationsContent" style="padding: 20px; max-height: calc(80vh - 160px); overflow-y: auto;">
        ⏳ جاري تحميل الإشعارات...
      </div>
      <div style="text-align: center; padding: 15px; border-top: 1px solid #eee;">
        <button onclick="window.closeNotificationsModal()" style="background: #6c757d; color: white; padding: 10px 30px; border: none; border-radius: 8px; cursor: pointer; font-size: 15px;">
          إغلاق
        </button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Load notifications
  try {
    const q1 = query(
      collection(db, 'teacherNotifications'),
      where('teacherId', '==', currentTeacherClassId)
    );
    
    const q2 = query(
      collection(db, 'teacherNotifications'),
      where('classId', '==', currentTeacherClassId)
    );
    
    const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
    
    const notifications = [];
    snap1.forEach(d => notifications.push({ id: d.id, ...d.data() }));
    snap2.forEach(d => {
      if (!notifications.find(n => n.id === d.id)) {
        notifications.push({ id: d.id, ...d.data() });
      }
    });
    
    // Sort by createdAt or timestamp
    notifications.sort((a, b) => {
      const timeA = a.createdAt?.toMillis?.() || a.timestamp || 0;
      const timeB = b.createdAt?.toMillis?.() || b.timestamp || 0;
      return timeB - timeA;
    });
    
    // Limit to 50 most recent
    const recentNotifications = notifications.slice(0, 50);
    
    let html = '';
    
    if (recentNotifications.length === 0) {
      html = `
        <div style="text-align: center; padding: 40px; color: #999;">
          <div style="font-size: 64px; margin-bottom: 20px;">📭</div>
          <p>لا توجد إشعارات</p>
        </div>
      `;
    } else {
      html = '<div style="display: flex; flex-direction: column; gap: 12px;">';
      
      recentNotifications.forEach(notif => {
        const isRead = notif.read || false;
        const bgColor = isRead ? '#f8f9fa' : '#e7f3ff';
        const borderColor = isRead ? '#dee2e6' : '#667eea';
        
        // Get date display
        let dateDisplay = '';
        if (notif.completionDateHijri) {
          dateDisplay = notif.completionDateHijri;
        } else if (notif.date) {
          dateDisplay = notif.date;
        } else if (notif.createdAt?.toDate) {
          dateDisplay = notif.createdAt.toDate().toLocaleString('ar-SA');
        } else if (notif.timestamp) {
          dateDisplay = new Date(notif.timestamp).toLocaleString('ar-SA');
        } else {
          dateDisplay = 'تاريخ غير محدد';
        }
        
        html += `
          <div style="background: ${bgColor}; border-right: 4px solid ${borderColor}; padding: 15px; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
            <div style="font-size: 15px; color: #333; margin-bottom: 5px; font-weight: ${isRead ? 'normal' : 'bold'}; white-space: pre-line;">
              ${notif.message || notif.title || 'إشعار'}
            </div>
            <div style="font-size: 12px; color: #666;">
              ${dateDisplay}
            </div>
          </div>
        `;
      });
      
      html += '</div>';
    }
    
    document.getElementById('notificationsContent').innerHTML = html;
    
    // Mark as read
    notifications.forEach(async (notif) => {
      if (!notif.read) {
        await updateDoc(doc(db, 'teacherNotifications', notif.id), { read: true });
      }
    });
    
    // Update badge
    updateTeacherNotificationBadge();
    
  } catch (error) {
    console.error('Error loading notifications:', error);
    document.getElementById('notificationsContent').innerHTML = '<p style="text-align: center; color: #dc3545;">❌ حدث خطأ في تحميل الإشعارات</p>';
  }
};

window.closeNotificationsModal = function() {
  const modal = document.getElementById('notificationsModal');
  if (modal) modal.remove();
};

// Show Class Attendance Report
window.showClassAttendanceReport = function() {
  console.log('🔵 showClassAttendanceReport: Start');
  hideAllSections();
  
  // Show the class attendance section (for all students)
  const classSection = document.getElementById('classAttendanceReportSection');
  console.log('🔵 classAttendanceReportSection element:', classSection);
  if (classSection) {
    classSection.style.display = 'block';
    console.log('✅ Section displayed, calling loadClassAttendanceReport...');
    loadClassAttendanceReport(currentTeacherClassId);
    classSection.scrollIntoView({ behavior: 'smooth' });
  } else {
    console.error('❌ Section not found!');
    alert('⚠️ قسم تقرير الحضور غير موجود');
  }
};

// Show Monthly Exams Report
window.showMonthlyExamsReport = function() {
  hideAllSections();
  window.showMonthlyExamsManagement();
};

// Helper function to hide all sections
function hideAllSections() {
  const sections = [
    'newAssessmentForm',
    'pastReportsSection',
    'strugglesSection',
    'monthlyExamSection',
    'attendanceReportSection',
    'classAttendanceReportSection',
    'monthlyScoresSection'
  ];
  
  sections.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

// Add missing assessment for a specific date
window.addMissingAssessment = async function(dateId, fullHijriDate) {
  console.log('📝 Adding assessment for missing date:', dateId, fullHijriDate);
  
  // Store the target date for saving
  window.targetAssessmentDate = dateId;
  window.targetAssessmentHijriDate = fullHijriDate;
  
  // Show assessment form
  document.getElementById('pastReportsSection').style.display = 'none';
  
  // Check student level and show appropriate form
  const studentLevel = currentTeacherStudentData?.level || 'hifz';
  
  // Hide all forms first
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('dabtAssessmentForm').style.display = 'none';
  document.getElementById('nooraniAssessmentForm').style.display = 'none';
  
  // Show the appropriate form based on student level
  if (studentLevel === 'hifz') {
    document.getElementById('newAssessmentForm').style.display = 'block';
    
    // Reset scores
    scores = {
      asrPrayer: 5,
      lesson: 5,
      lessonSide: 5,
      revision: 5,
      reading: 5,
      behavior: 5
    };
    
    updateScoreDisplays();
    populateSurahSelects();
    await restoreStudentFormData();
    
    document.getElementById('teacherStatus').textContent = '';
    document.getElementById('teacherStatus').style.cssText = 'text-align: center; padding: 15px; background: #fffbf0; border: 2px solid #ffc107; border-radius: 8px; margin-top: 15px; font-size: 16px; font-weight: bold; color: #856404;';
    document.getElementById('teacherStatus').innerHTML = `📅 <strong>تنبيه:</strong> أنت الآن تضيف تقييماً لليوم: <strong>${fullHijriDate}</strong><br><span style="font-size: 14px; opacity: 0.9;">سيتم حفظ التقييم على هذا التاريخ تلقائياً</span>`;
    updateStruggleIndicator();
    
    // Scroll to form
    document.getElementById('newAssessmentForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    
  } else if (studentLevel === 'dabt') {
    const dabtForm = document.getElementById('dabtAssessmentForm');
    if (dabtForm) {
      dabtForm.style.display = 'block';
      console.log('📝 Dabt form opened for past date');
    } else {
      alert('⚠️ نموذج الضبط قيد التطوير');
      document.getElementById('newAssessmentForm').style.display = 'block';
    }
  } else if (studentLevel === 'noorani') {
    const nooraniForm = document.getElementById('nooraniAssessmentForm');
    if (nooraniForm) {
      nooraniForm.style.display = 'block';
      console.log('📝 Noorani form opened for past date');
    } else {
      alert('⚠️ نموذج القاعدة النورانية قيد التطوير');
      document.getElementById('newAssessmentForm').style.display = 'block';
    }
  }
  
  // Override the save function to use the target date
  // Store original if not already stored
  if (!window.originalSaveTeacherAssessment) {
    window.originalSaveTeacherAssessment = window.saveTeacherAssessment;
  }
  
  window.saveTeacherAssessment = async function() {
    if (!window.targetAssessmentDate) {
      // No target date, use original save function (with weekend check)
      return window.originalSaveTeacherAssessment(false);
    }
    
    // Save for past date - SKIP weekend check
    // Use the target date instead of today
    const targetDateId = window.targetAssessmentDate;
    const targetHijriDate = window.targetAssessmentHijriDate;
    
    console.log('💾 Saving assessment for past date:', targetDateId, targetHijriDate);
    
    if (!currentTeacherStudentId) {
      alert('الرجاء اختيار طالب');
      return;
    }
    
    const statusDiv = document.getElementById('teacherStatus');
    statusDiv.textContent = `جاري حفظ التقييم لتاريخ ${targetHijriDate}...`;
    statusDiv.style.color = 'white';
    statusDiv.style.background = '#667eea';
    statusDiv.style.border = '2px solid #667eea';
    
    // Check student status
    const studentStatus = document.querySelector('input[name="studentStatus"]:checked').value;
    
    // If absent
    if (studentStatus === 'absent') {
      await saveAbsentRecordForDate(targetDateId, targetHijriDate);
      return;
    }
    
    // Get form data (same as original save)
    const lessonSurahFrom = document.getElementById('lessonSurahFrom');
    const lessonVerseFrom = document.getElementById('lessonVerseFrom');
    const lessonSurahTo = document.getElementById('lessonSurahTo');
    const lessonVerseTo = document.getElementById('lessonVerseTo');
    
    const revisionSurahFrom = document.getElementById('revisionSurahFrom');
    const revisionVerseFrom = document.getElementById('revisionVerseFrom');
    const revisionSurahTo = document.getElementById('revisionSurahTo');
    const revisionVerseTo = document.getElementById('revisionVerseTo');
    
    const lessonFrom = lessonSurahFrom.value && lessonVerseFrom.value 
      ? `${lessonSurahFrom.options[lessonSurahFrom.selectedIndex].text.split('. ')[1]} ${lessonVerseFrom.value}`
      : '';
      
    const lessonTo = lessonSurahTo.value && lessonVerseTo.value 
      ? `${lessonSurahTo.options[lessonSurahTo.selectedIndex].text.split('. ')[1]} ${lessonVerseTo.value}`
      : '';
      
    const revisionFrom = revisionSurahFrom.value && revisionVerseFrom.value 
      ? `${revisionSurahFrom.options[revisionSurahFrom.selectedIndex].text.split('. ')[1]} ${revisionVerseFrom.value}`
      : '';
      
    const revisionTo = revisionSurahTo.value && revisionVerseTo.value 
      ? `${revisionSurahTo.options[revisionSurahTo.selectedIndex].text.split('. ')[1]} ${revisionVerseTo.value}`
      : '';
    
    const data = {
      studentId: currentTeacherStudentId,
      studentName: currentTeacherStudentName,
      asrPrayerScore: scores.asrPrayer,
      lessonScore: scores.lesson,
      lessonFrom: lessonFrom,
      lessonTo: lessonTo,
      lessonSideScore: scores.lessonSide,
      lessonSideText: (document.getElementById('teacherLessonSideText').value || '').trim(),
      revisionScore: scores.revision,
      revisionFrom: revisionFrom,
      revisionTo: revisionTo,
      readingScore: scores.reading,
      behaviorScore: scores.behavior
    };
    
    // Get extra lesson data (if enabled)
    const extraLessonData = getExtraLessonData();
    if (extraLessonData) {
      data.extraLessonFrom = extraLessonData.extraLessonFrom;
      data.extraLessonTo = extraLessonData.extraLessonTo;
      data.extraLessonScore = extraLessonData.extraLessonScore;
      data.extraLessonCount = extraLessonData.extraLessonCount;
      data.hasExtraLesson = true;
    } else {
      data.hasExtraLesson = false;
      data.extraLessonScore = 0;
      data.extraLessonCount = 0;
    }
    
    // Add status field
    data.status = 'present';
    data.date = serverTimestamp();
    
    // Calculate total (including extra lesson score)
    data.totalScore = data.asrPrayerScore + data.lessonScore + data.lessonSideScore
                    + data.revisionScore + data.readingScore + data.behaviorScore
                    + data.extraLessonScore;
    
    const missing = [];
    if (!data.lessonFrom || !data.lessonTo) missing.push('lesson');
    if (!data.revisionFrom || !data.revisionTo) missing.push('revision');
    if (!data.lessonSideText) missing.push('lessonSide');
    data.missingFields = missing;
    data.isComplete = missing.length === 0;
    
    // Get gregorian date from targetDateId
    const dateEntry = accurateHijriDates.find(d => d.hijri === targetDateId);
    const gregorianDate = dateEntry ? dateEntry.gregorian : null;
    
    if (gregorianDate) {
      data.gregorianDate = gregorianDate;
      console.log('✅ Found gregorian date:', gregorianDate);
    } else {
      console.warn('⚠️ No gregorian date found for', targetDateId);
    }
    
    try {
      const targetDoc = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', targetDateId);
      await setDoc(targetDoc, data);
      
      // Calculate max score (30 base + extra lesson + any bonus from main lesson)
      const mainLessonBonus = data.lessonScore > 5 ? data.lessonScore - 5 : 0;
      const maxScore = 30 + mainLessonBonus + data.extraLessonScore;
      
      let successMessage = `✅ تم حفظ التقييم بنجاح لتاريخ ${targetHijriDate} — المجموع: ${data.totalScore}/${maxScore}`;
      if (data.hasExtraLesson) {
        successMessage += `\n⭐ يحتوي على درس إضافي (+${data.extraLessonScore} درجة)`;
      }
      
      // Check if student completed a Juz (same logic as original save function)
      let completedJuzNumber = null;
      const studentLevel = currentTeacherStudentData?.level || 'hifz';
      
      // Get recitation type - if not found, use student level as default
      let recitationType = document.querySelector('input[name="recitationType"]:checked')?.value;
      if (!recitationType) {
        recitationType = studentLevel; // Default to student level
        console.warn('⚠️ recitationType not found, using student level:', studentLevel);
      }
      
      console.log('🔍 Juz Completion Check (Past Date):', {
        recitationType,
        studentLevel,
        targetDate: targetDateId,
        surahFrom: lessonSurahFrom.value,
        ayahFrom: lessonVerseFrom.value,
        surahTo: lessonSurahTo.value,
        ayahTo: lessonVerseTo.value
      });
      
      // Only check for students with matching level
      if (recitationType === 'hifz' && studentLevel === 'hifz') {
        if (lessonSurahFrom.value && lessonVerseFrom.value) {
          const surahNumber = parseInt(lessonSurahFrom.value);
          const startAyah = parseInt(lessonVerseFrom.value);
          completedJuzNumber = isLastLessonInJuz(surahNumber, startAyah);
          
          if (completedJuzNumber) {
            console.log(`✅ Hifz student completed Juz ${completedJuzNumber} on past date`);
          }
        }
      } else if (recitationType === 'dabt' && studentLevel === 'dabt') {
        if (lessonSurahTo.value && lessonVerseTo.value) {
          const surahNumber = parseInt(lessonSurahTo.value);
          const endAyah = parseInt(lessonVerseTo.value);
          completedJuzNumber = isLastLessonInJuzDabt(surahNumber, endAyah);
          
          if (completedJuzNumber) {
            console.log(`✅ Dabt student completed Juz ${completedJuzNumber} on past date`);
          }
        }
      }
      
      // Send notification if Juz completed
      if (completedJuzNumber) {
        await sendJuzCompletionNotification(
          currentTeacherStudentId,
          currentTeacherStudentName,
          currentTeacherClassId,
          completedJuzNumber,
          targetDateId,
          recitationType
        );
        
        const typeText = recitationType === 'hifz' ? 'حفظ' : 'ضبط';
        successMessage += `\n🎉 تنبيه: أتم الطالب الجزء ${completedJuzNumber} (${typeText})!`;
      }
      
      statusDiv.textContent = successMessage;
      statusDiv.style.color = '#28a745';
      statusDiv.style.background = '#d4edda';
      statusDiv.style.border = '2px solid #28a745';
      statusDiv.style.whiteSpace = 'pre-line';
      
      // Clear target date
      window.targetAssessmentDate = null;
      window.targetAssessmentHijriDate = null;
      
      // Don't restore - keep override active for next time
      // Original function stored in window.originalSaveTeacherAssessment
      
      // Reload monthly scores and student list
      await loadMonthlyScores(currentTeacherClassId);
      updateStudentScoreDisplay(currentTeacherStudentId);
      await loadTeacherStudents(currentTeacherClassId);
      
      // Go back to reports after 2 seconds
      setTimeout(() => {
        alert('✅ تم حفظ التقييم بنجاح!\n\nسيتم تحديث التقارير الآن...');
        window.showPastReports();
      }, 2000);
      
    } catch (error) {
      console.error('Error saving past assessment:', error);
      statusDiv.textContent = '❌ خطأ في حفظ التقييم: ' + error.message;
      statusDiv.style.color = '#dc3545';
      statusDiv.style.background = '#f8d7da';
      statusDiv.style.border = '2px solid #dc3545';
      
      // Clear target date on error
      window.targetAssessmentDate = null;
      window.targetAssessmentHijriDate = null;
      // Don't restore - keep override active
    }
  };
};

// Save absent record for specific date
async function saveAbsentRecordForDate(dateId, fullHijriDate) {
  console.log('🔧 saveAbsentRecordForDate v3.1 - معالجة حفظ الغياب');
  const excuseTypeElement = document.querySelector('input[name="excuseType"]:checked');
  console.log('📝 excuseTypeElement:', excuseTypeElement);
  const excuseType = excuseTypeElement ? excuseTypeElement.value : 'withoutExcuse';
  console.log('✅ excuseType:', excuseType);
  const excuseText = excuseType === 'withExcuse' ? 'بعذر' : 'بدون عذر';
  
  const statusDiv = document.getElementById('teacherStatus');
  
  const data = {
    studentId: currentTeacherStudentId,
    studentName: currentTeacherStudentName,
    status: 'absent',
    excuseType: excuseType,
    date: serverTimestamp()
  };
  
  // Get gregorian date from dateId
  const dateEntry = accurateHijriDates.find(d => d.hijri === dateId);
  const gregorianDate = dateEntry ? dateEntry.gregorian : null;
  
  if (gregorianDate) {
    data.gregorianDate = gregorianDate;
  }
  
  try {
    const targetDoc = doc(db, 'studentProgress', currentTeacherStudentId, 'dailyReports', dateId);
    await setDoc(targetDoc, data);
    
    statusDiv.textContent = `✅ تم تسجيل غياب الطالب لتاريخ ${fullHijriDate} (${excuseText})`;
    statusDiv.style.color = '#28a745';
    statusDiv.style.background = '#d4edda';
    statusDiv.style.border = '2px solid #28a745';
    
    // Clear target date
    window.targetAssessmentDate = null;
    window.targetAssessmentHijriDate = null;
    
    // Reload
    await loadTeacherStudents(currentTeacherClassId);
    
    setTimeout(() => {
      alert('✅ تم تسجيل الغياب بنجاح!\n\nسيتم تحديث التقارير الآن...');
      window.showPastReports();
    }, 2000);
    
  } catch (error) {
    console.error('Error saving absent record:', error);
    statusDiv.textContent = '❌ خطأ في حفظ السجل: ' + error.message;
    statusDiv.style.color = '#dc3545';
  }
}

// ============================================
// EXTRA LESSON MANAGEMENT - إدارة الدرس الإضافي
// ============================================

// Extra lesson score
let extraLessonScore = 5;

// Toggle extra lesson fields
window.toggleExtraLessonFields = function() {
  const checkbox = document.getElementById('enableExtraLesson');
  const fields = document.getElementById('extraLessonFields');
  
  if (checkbox.checked) {
    fields.style.display = 'block';
    // Populate Surah dropdowns
    populateExtraLessonSurahs();
  } else {
    fields.style.display = 'none';
    // Reset fields
    resetExtraLessonFields();
  }
};

// Populate surah dropdowns for extra lesson
function populateExtraLessonSurahs() {
  const surahFromSelect = document.getElementById('extraLessonSurahFrom');
  const surahToSelect = document.getElementById('extraLessonSurahTo');
  
  // Clear existing options except the first one
  surahFromSelect.innerHTML = '<option value="">اختر السورة</option>';
  surahToSelect.innerHTML = '<option value="">اختر السورة</option>';
  
  // Add all surahs
  quranSurahs.forEach((surah, index) => {
    const optionFrom = document.createElement('option');
    optionFrom.value = index + 1;
    optionFrom.textContent = `${index + 1}. ${surah.name}`;
    surahFromSelect.appendChild(optionFrom);
    
    const optionTo = document.createElement('option');
    optionTo.value = index + 1;
    optionTo.textContent = `${index + 1}. ${surah.name}`;
    surahToSelect.appendChild(optionTo);
  });
}

// Update verse range for extra lesson
window.updateExtraLessonVerses = function(type) {
  const surahSelect = document.getElementById(`extraLessonSurah${type}`);
  const verseInput = document.getElementById(`extraLessonVerse${type}`);
  
  if (surahSelect.value) {
    const surahIndex = parseInt(surahSelect.value) - 1;
    const maxVerses = quranSurahs[surahIndex].verses;
    verseInput.max = maxVerses;
    verseInput.placeholder = `من 1 إلى ${maxVerses}`;
  }
};

// Change extra lesson score
window.changeExtraLessonScore = function(delta) {
  extraLessonScore = Math.max(5, Math.min(20, extraLessonScore + delta));
  document.getElementById('extraLessonScoreDisplay').textContent = extraLessonScore;
};

// Reset extra lesson fields
function resetExtraLessonFields() {
  document.getElementById('extraLessonSurahFrom').value = '';
  document.getElementById('extraLessonVerseFrom').value = '';
  document.getElementById('extraLessonSurahTo').value = '';
  document.getElementById('extraLessonVerseTo').value = '';
  extraLessonScore = 5;
  document.getElementById('extraLessonScoreDisplay').textContent = '5';
}

// Reset entire assessment form
function resetAssessmentForm() {
  // Reset extra lesson checkbox and fields
  const extraLessonCheckbox = document.getElementById('enableExtraLesson');
  if (extraLessonCheckbox) {
    extraLessonCheckbox.checked = false;
  }
  
  const extraLessonFields = document.getElementById('extraLessonFields');
  if (extraLessonFields) {
    extraLessonFields.style.display = 'none';
  }
  
  // Reset extra lesson data
  resetExtraLessonFields();
  
  // Reset main form fields
  const formFields = [
    'teacherAsrPrayer',
    'teacherLesson',
    'teacherLessonSideText',
    'teacherRevision',
    'teacherReading',
    'teacherBehavior'
  ];
  
  formFields.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field && field.type === 'range') {
      field.value = '5';
      const display = document.getElementById(fieldId + 'Display');
      if (display) display.textContent = '5';
    }
  });
  
  // Reset surah and verse selects
  const selectFields = [
    'lessonSurahFrom', 'lessonSurahTo',
    'revisionSurahFrom', 'revisionSurahTo'
  ];
  
  selectFields.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field) field.value = '';
  });
  
  const verseFields = [
    'lessonVerseFrom', 'lessonVerseTo',
    'revisionVerseFrom', 'revisionVerseTo'
  ];
  
  verseFields.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field) field.value = '';
  });
  
  // Reset lesson side text
  const lessonSideText = document.getElementById('teacherLessonSideText');
  if (lessonSideText) lessonSideText.value = '';
  
  // Reset recitation type to hifz
  const hifzRadio = document.querySelector('input[name="recitationType"][value="hifz"]');
  if (hifzRadio) hifzRadio.checked = true;
  
  // Clear status message
  const statusDiv = document.getElementById('teacherAssessmentStatus');
  if (statusDiv) statusDiv.textContent = '';
}

// Get extra lesson data
function getExtraLessonData() {
  const checkbox = document.getElementById('enableExtraLesson');
  
  if (!checkbox.checked) {
    return null; // No extra lesson
  }
  
  const surahFromSelect = document.getElementById('extraLessonSurahFrom');
  const verseFrom = document.getElementById('extraLessonVerseFrom');
  const surahToSelect = document.getElementById('extraLessonSurahTo');
  const verseTo = document.getElementById('extraLessonVerseTo');
  
  // Validate
  if (!surahFromSelect.value || !verseFrom.value || !surahToSelect.value || !verseTo.value) {
    return null; // Incomplete data
  }
  
  const extraLessonFrom = surahFromSelect.value && verseFrom.value 
    ? `${surahFromSelect.options[surahFromSelect.selectedIndex].text.split('. ')[1]} ${verseFrom.value}`
    : '';
    
  const extraLessonTo = surahToSelect.value && verseTo.value 
    ? `${surahToSelect.options[surahToSelect.selectedIndex].text.split('. ')[1]} ${verseTo.value}`
    : '';
  
  const additionalSurahFromName = surahFromSelect.value 
    ? surahFromSelect.options[surahFromSelect.selectedIndex].text.split('. ')[1] 
    : '';
  const additionalSurahToName = surahToSelect.value 
    ? surahToSelect.options[surahToSelect.selectedIndex].text.split('. ')[1] 
    : '';
  
  return {
    extraLessonFrom,
    extraLessonTo,
    extraLessonScore,
    extraLessonCount: Math.floor(extraLessonScore / 5), // حساب عدد الدروس
    additionalLessonSurahFrom: surahFromSelect.value,
    additionalLessonSurahFromName: additionalSurahFromName,
    additionalLessonVerseFrom: verseFrom.value,
    additionalLessonSurahTo: surahToSelect.value,
    additionalLessonSurahToName: additionalSurahToName,
    additionalLessonVerseTo: verseTo.value
  };
}

// Return to teacher dashboard home
window.showTeacherDashboard = function() {
  // Hide all sections
  document.getElementById('newAssessmentForm').style.display = 'none';
  document.getElementById('pastReportsSection').style.display = 'none';
  document.getElementById('strugglesSection').style.display = 'none';
  document.getElementById('monthlyExamSection').style.display = 'none';
  document.getElementById('classAttendanceReportSection').style.display = 'none';
  document.getElementById('monthlyExamsManagementSection').style.display = 'none';
  document.getElementById('studentsGridContainer').style.display = 'block';
};

// ==========================================
// NEW MOBILE-FIRST DESIGN FUNCTIONS
// ==========================================

let teacherSectionRenderId = 0;

// Switch between teacher sections
window.switchTeacherSection = function(sectionName) {
  console.log('Switching to teacher section:', sectionName);
  const renderId = ++teacherSectionRenderId;
  
  // Update active state in nav
  const navItems = document.querySelectorAll('.new-teacher-design .nav-item');
  navItems.forEach(item => {
    if (item.dataset.section === sectionName) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });
  
  // Get content container
  const contentContainer = document.getElementById('teacherMainContent');
  if (!contentContainer) return;
  
  // Load section content
  switch(sectionName) {
    case 'home':
      loadTeacherHomeSection(contentContainer, renderId);
      break;
    case 'reports':
      loadTeacherReportsSection(contentContainer);
      break;
    case 'attendance':
      loadTeacherAttendanceSection(contentContainer);
      break;
    case 'assessments':
      loadTeacherAssessmentsSection(contentContainer);
      break;
    case 'more':
      loadTeacherMoreSection(contentContainer);
      break;
    default:
      loadTeacherHomeSection(contentContainer);
  }
};

const nooraniTeachers = [
  { id: 'FSL01', name: 'أ/ فيصل جاويد' },
  { id: 'OSM01', name: 'أ/ أسامة حبيب' },
  { id: 'JHD01', name: 'أ/ جهاد راشد' }
];
let nooraniStudentsByTeacher = {};
let previewPreviousReportsCache = {};
let classSummaryDataByContainer = {};

function escapeTeacherMarkup(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character]));
}

async function getNooraniStudents(teacherId) {
  if (nooraniStudentsByTeacher[teacherId]) return nooraniStudentsByTeacher[teacherId];
  const studentsSnapshot = await getDocs(query(
    collection(db, 'users'),
    where('role', '==', 'student'),
    where('classId', '==', teacherId)
  ));
  const students = studentsSnapshot.docs
    .map(studentDoc => ({ id: studentDoc.id, ...studentDoc.data() }))
    .filter(student => student.level === 'noorani')
    .sort((first, second) => (first.name || '').localeCompare(second.name || '', 'ar'));
  nooraniStudentsByTeacher[teacherId] = students;
  return students;
}

function getAvailableNooraniTeachers() {
  const loggedInTeacherId = sessionStorage.getItem('loggedInTeacher');
  if (loggedInTeacherId === 'OSM01') return nooraniTeachers;
  const currentTeacher = nooraniTeachers.find(teacher => teacher.id === loggedInTeacherId);
  return currentTeacher ? [currentTeacher] : [];
}

function getDefaultNooraniTeacherId() {
  return getAvailableNooraniTeachers()[0]?.id || '';
}

function hasNooraniAssessmentAccess() {
  return getAvailableNooraniTeachers().length > 0;
}

function teacherOptions(selectedId = getDefaultNooraniTeacherId()) {
  return getAvailableNooraniTeachers().map(teacher => `<option value="${teacher.id}" ${teacher.id === selectedId ? 'selected' : ''}>${teacher.name} · ${teacher.id}</option>`).join('');
}

async function renderNooraniStudentOptions(selectId, teacherId, selectedStudentId = '') {
  const select = document.getElementById(selectId);
  if (!select) return [];
  select.innerHTML = '<option value="">جاري تحميل الطلاب...</option>';
  const students = await getNooraniStudents(teacherId);
  select.innerHTML = students.length
    ? `<option value="">اختر الطالب</option>${students.map(student => `<option value="${student.id}" ${student.id === selectedStudentId ? 'selected' : ''}>${escapeTeacherMarkup(student.name || student.id)}</option>`).join('')}`
    : '<option value="">لا يوجد طلاب قاعدة في هذه الحلقة</option>';
  return students;
}

async function loadTeacherAssessmentsSection(container) {
  if (!hasNooraniAssessmentAccess()) {
    container.innerHTML = `
      <section class="teacher-assessment-hub" aria-labelledby="teacherAssessmentTitle">
        <div class="teacher-assessment-heading"><div><p class="teacher-eyebrow">القاعدة النورانية</p><h2 id="teacherAssessmentTitle">التقييم اليومي</h2><p>هذا القسم غير متاح لحسابك.</p></div></div>
        <div class="teacher-assessment-note"><strong>لا توجد صلاحية</strong><span>تقييم طلاب القاعدة النورانية متاح فقط لمعلمي الحلقات الثلاث المسجلين حاليًا في هذا النظام.</span></div>
      </section>`;
    return;
  }
  container.innerHTML = `
    <section class="teacher-assessment-hub" aria-labelledby="teacherAssessmentTitle">
      <div class="teacher-assessment-heading"><div><p class="teacher-eyebrow">القاعدة النورانية</p><h2 id="teacherAssessmentTitle">التقييم اليومي</h2><p>اختر المعلم ثم الطالب لبدء التقييم أو إدارة المسار.</p></div><div class="teacher-date-chip"><span>الحلقات المفعلة</span><strong>FSL01 · OSM01 · JHD01</strong></div></div>
      <div class="teacher-assessment-cards">
        <button class="teacher-assessment-card primary" type="button" onclick="window.openNooraniAssessmentPreview()"><span class="card-kicker">الحلقة اليومية</span><strong>تقييم الطلاب</strong><span>اختيار المعلم والطالب وإدخال درجات اليوم</span><span class="card-action">فتح النموذج</span></button>
        <button class="teacher-assessment-card" type="button" onclick="window.openNooraniTracksPreview()"><span class="card-kicker">الإعداد والتنظيم</span><strong>مسارات الطلاب</strong><span>تحديد مسار كل طالب من طلاب القاعدة</span><span class="card-action">إدارة المسارات</span></button>
        <button class="teacher-assessment-card" type="button" onclick="window.openNooraniReportsPreview()"><span class="card-kicker">المتابعة والإحصاء</span><strong>التقارير</strong><span>عرض تقارير الطالب حسب المعلم والحلقة</span><span class="card-action">فتح التقارير</span></button>
        <button class="teacher-assessment-card" type="button" onclick="window.openNooraniLeadersPreview()"><span class="card-kicker">ترتيب التحصيل</span><strong>الأوائل</strong><span>ترتيب طلاب الحلقة حسب مجموع درجات الفترة</span><span class="card-action">عرض الأوائل</span></button>
      </div>
      <div class="teacher-assessment-note"><strong>مصدر البيانات</strong><span>يتم جلب طلاب المستوى العام «القاعدة النورانية» مباشرة من بيانات الحلقات الثلاث.</span></div>
    </section>`;
}

window.updateStudentLearningPath = async function(studentId, pathId, reason = '') {
  const path = getLearningPath(pathId);
  const studentRef = doc(db, 'users', studentId);
  const studentSnapshot = await getDoc(studentRef);
  if (!studentSnapshot.exists()) throw new Error('لم يتم العثور على الطالب');

  const previousPath = getNooraniPath(studentSnapshot.data());
  if (studentSnapshot.data().level !== 'noorani') {
    throw new Error('المسارات الجديدة متاحة فقط لطلاب القاعدة النورانية');
  }
  if (previousPath === path.id) return { changed: false, pathId: path.id };

  await updateDoc(studentRef, {
    learningPath: path.id,
    learningPathName: path.name,
    learningPathUpdatedAt: serverTimestamp()
  });

  const historyId = `${Date.now()}_${path.id}`;
  await setDoc(doc(db, 'studentProgress', studentId, 'learningPathHistory', historyId), {
    studentId,
    previousPath,
    newPath: path.id,
    newPathName: path.name,
    reason,
    changedBy: sessionStorage.getItem('loggedInTeacher') || 'teacher',
    changedAt: serverTimestamp()
  });

  return { changed: true, previousPath, pathId: path.id };
};

window.openNooraniAssessmentPreview = function() {
  const container = document.getElementById('teacherMainContent');
  if (!container) return;
  if (!hasNooraniAssessmentAccess()) { loadTeacherAssessmentsSection(container); return; }
  container.innerHTML = `
    <section class="teacher-assessment-screen" aria-labelledby="nooraniAssessmentTitle">
      <div class="teacher-form-topbar"><button class="teacher-inline-back" type="button" onclick="window.switchTeacherSection('assessments')">العودة</button><span class="teacher-eyebrow">تقييم الطلاب</span><span class="teacher-form-date">٨ ربيع الأول ١٤٤٨</span></div>
      <div class="teacher-assessment-heading compact"><div><h2 id="nooraniAssessmentTitle">نموذج التقييم اليومي</h2><p>طلاب المستوى العام: القاعدة النورانية</p></div></div>
      <div class="teacher-form-tabs" role="tablist" aria-label="أقسام التقييم">
        <button class="teacher-form-tab active" type="button" role="tab" aria-selected="true" data-tab="current" onclick="window.switchPreviewAssessmentTab('current')">التقييم الحالي</button>
        <button class="teacher-form-tab" type="button" role="tab" aria-selected="false" data-tab="previous" onclick="window.switchPreviewAssessmentTab('previous')">التقييمات السابقة</button>
        <button class="teacher-form-tab" type="button" role="tab" aria-selected="false" data-tab="classSummary" onclick="window.switchPreviewAssessmentTab('classSummary')">ملخص الحلقة</button>
      </div>
      <div id="previewCurrentPanel" class="teacher-form-tab-panel active" role="tabpanel">
      <div class="teacher-assessment-selector-grid">
        <label class="teacher-inline-field"><span>المعلم</span><select id="assessmentTeacherSelect" onchange="window.changeAssessmentTeacher(this.value)">${teacherOptions()}</select></label>
        <label class="teacher-inline-field"><span>الطالب</span><select id="assessmentStudentSelect" onchange="window.changeAssessmentStudent(this.value)"><option value="">جاري تحميل الطلاب...</option></select></label>
        <label class="teacher-inline-field"><span>المسار</span><select id="previewLearningPath" disabled><option value="">اختر الطالب</option></select></label>
        <button class="teacher-outline-action" type="button" onclick="window.openNooraniTracksPreview()">تعديل المسارات والخطط</button>
      </div>
      <div class="teacher-previous-score" id="previewPreviousScore"><span>السابق</span><strong>--</strong><p>اختر طالبا لعرض آخر تقييم</p></div>
      <div id="previewCurriculumFields"></div>
      <div id="previewAdditionalLessons" class="teacher-additional-lessons"></div>
      <button type="button" id="previewAddLessonBtn" class="teacher-add-lesson-btn" onclick="window.addAdditionalLessonBlock('previewAdditionalLessons','previewAddLesson', document.getElementById('previewLearningPath')?.value, 'previewAddLessonBtn')">+ إضافة درس إضافي</button>
      <section class="teacher-score-panel" aria-label="نقاط التقييم">
        <div class="teacher-score-panel-head"><strong>نقاط التقييم</strong><span id="previewScoreSummary">30 / 30</span></div>
        <div class="teacher-score-grid teacher-score-grid-compact">
          ${[['صلاة العصر','asr'],['الدرس','lesson'],['المراجعة','revision'],['التلاوة في البيت','homeRecitation'],['القراءة في البيت','homeReading'],['السلوك','behavior']].map(([label, id]) => `<label class="teacher-score-field">${label}<span class="teacher-score-control"><button type="button" onclick="window.previewScore('${id}', -1)">−</button><output id="preview-${id}">5</output><button type="button" onclick="window.previewScore('${id}', 1)">+</button></span></label>`).join('')}
        </div>
      </section>
      <div class="teacher-form-footer"><div class="teacher-total-row"><span>المجموع الحالي</span><strong id="previewTotalScore">30 / 30</strong></div><button id="previewSaveButton" class="teacher-save-preview" type="button" onclick="window.savePreviewAssessment()">حفظ التقييم</button></div><p id="teacherPreviewNotice" class="teacher-preview-notice" role="status"></p>
      </div>
      <div id="previewPreviousPanel" class="teacher-form-tab-panel" role="tabpanel" hidden>
        <div class="teacher-previous-table-wrap"><table class="teacher-previous-table keep-table"><thead><tr><th>اليوم/التاريخ</th><th>الدرس</th><th>مقدار الدرس</th><th>المراجعة</th><th>مجموع الدرجات</th></tr></thead><tbody id="previewPreviousTableBody"><tr><td colspan="5">اختر طالبا لعرض التقييمات</td></tr></tbody></table></div>
      </div>
      <div id="previewClassSummaryPanel" class="teacher-form-tab-panel" role="tabpanel" hidden>
        <div id="assessmentClassSummaryContent" class="teacher-reports-content"></div>
      </div>
    </section>`;
  applyPreviewStudyDayState();
  window.changeAssessmentTeacher(getDefaultNooraniTeacherId());
};

function applyPreviewStudyDayState() {
  const currentPanel = document.getElementById('previewCurrentPanel');
  if (!currentPanel) return;
  const isStudyDay = isTodayAStudyDay();
  currentPanel.classList.toggle('teacher-weekend-disabled', !isStudyDay);
  currentPanel.querySelectorAll('input, select, button').forEach(control => {
    control.disabled = !isStudyDay;
    control.setAttribute('aria-disabled', String(!isStudyDay));
  });
  ['assessmentTeacherSelect', 'assessmentStudentSelect', 'previewLearningPath'].forEach(id => {
    const selector = document.getElementById(id);
    if (selector) {
      selector.disabled = false;
      selector.setAttribute('aria-disabled', 'false');
    }
  });
  const notice = document.getElementById('teacherPreviewNotice');
  if (!isStudyDay && notice) {
    notice.textContent = 'التقييم متاح من الأحد إلى الخميس فقط. الجمعة والسبت إجازة.';
    notice.classList.add('teacher-weekend-notice');
  } else if (notice) {
    notice.textContent = '';
    notice.classList.remove('teacher-weekend-notice');
  }
}

window.changeAssessmentTeacher = async function(teacherId) {
  const students = await renderNooraniStudentOptions('assessmentStudentSelect', teacherId);
  const firstStudent = students[0];
  if (firstStudent) {
    document.getElementById('assessmentStudentSelect').value = firstStudent.id;
    await window.changeAssessmentStudent(firstStudent.id);
  } else {
    window.renderPreviewCurriculumFields('noorani');
  }
  applyPreviewStudyDayState();
  if (!document.getElementById('previewClassSummaryPanel')?.hidden) {
    loadTodayClassSummaryForAssessmentForm();
  }
};

window.changeAssessmentStudent = async function(studentId) {
  const teacherSelect = document.getElementById('assessmentTeacherSelect');
  const student = (nooraniStudentsByTeacher[teacherSelect?.value] || []).find(item => item.id === studentId);
  if (!student) return;
  const pathId = getNooraniPath(student) || 'noorani';
  const pathSelect = document.getElementById('previewLearningPath');
  if (pathSelect) {
    pathSelect.innerHTML = `<option value="${pathId}">${getLearningPath(pathId).name}</option>`;
    pathSelect.value = pathId;
    pathSelect.disabled = true;
  }
  window.renderPreviewCurriculumFields(pathId);
  const previousScore = document.getElementById('previewPreviousScore');
  if (previousScore) await loadPreviousNooraniAssessment(student.id, previousScore);
  await loadPreviewPreviousReports(student.id);
  applyPreviewStudyDayState();
};

window.switchPreviewAssessmentTab = function(tabName) {
  document.querySelectorAll('.teacher-form-tab').forEach(tab => {
    const active = tab.dataset.tab === tabName;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.teacher-form-tab-panel').forEach(panel => {
    const active = panel.id === `preview${tabName[0].toUpperCase()}${tabName.slice(1)}Panel`;
    panel.classList.toggle('active', active);
    panel.hidden = !active;
  });
  if (tabName === 'classSummary') {
    loadTodayClassSummaryForAssessmentForm();
  }
};

// Whole-class, today-only progress glance embedded in the assessment form (independent of the selected student).
function loadTodayClassSummaryForAssessmentForm() {
  const teacherId = document.getElementById('assessmentTeacherSelect')?.value;
  if (!teacherId) return;
  const todayHijri = getCurrentHijriDate();
  const dateId = todayHijri?.hijri || getTodayForStorage();
  loadNooraniDailyClassSummary(teacherId, dateId, 'assessmentClassSummaryContent');
}

async function loadPreviewPreviousReports(studentId) {
  const body = document.getElementById('previewPreviousTableBody');
  if (!body) return;
  body.innerHTML = '<tr><td colspan="5">جاري تحميل التقييمات...</td></tr>';
  try {
    const reportsSnapshot = await getDocs(collection(db, 'studentProgress', studentId, 'dailyReports'));
    const reports = reportsSnapshot.docs
      .map(report => ({ id: report.id, ...report.data() }))
      .sort((first, second) => String(second.id).localeCompare(String(first.id)));
    previewPreviousReportsCache[studentId] = reports;
    if (!reports.length) {
      body.innerHTML = '<tr><td colspan="5">لا توجد تقييمات سابقة</td></tr>';
      return;
    }
    body.innerHTML = reports.map(report => {
      const curriculum = report.curriculum || {};
      const lesson = curriculum.lesson || {};
      const revision = curriculum.revision || {};
      const lessonText = lesson.type === 'quranRange'
        ? formatQuranRangeText(lesson) || '—'
        : lesson.lessonNumber ? `الدرس ${lesson.lessonNumber}${lesson.pageNumber ? ` · ص${lesson.pageNumber}` : ''}` : (report.lessonFrom || '—');
      const amountText = lesson.type === 'quranRange' ? '—' : lesson.amountLabel || lesson.amount || '—';
      const revisionText = revision.type === 'quranRange'
        ? formatQuranRangeText(revision) || '—'
        : revision.text || report.revisionFrom || '—';
      const additionalCount = curriculum.additionalLessons?.length || 0;
      const additionalSuffix = additionalCount ? ` + ${additionalCount} إضافي` : '';
      return `<tr><td><button type="button" class="teacher-previous-date-link" onclick="window.openPreviousAssessmentEditor('${studentId}', '${report.id}')">${escapeTeacherMarkup(report.id)}</button></td><td>${escapeTeacherMarkup(lessonText)}${additionalSuffix} ${lessonStatusBadge(lesson.lessonStatus)}</td><td>${escapeTeacherMarkup(amountText)}</td><td>${escapeTeacherMarkup(revisionText)}</td><td>${report.totalScore ?? '—'} / ${report.maxTotalScore ?? 30}</td></tr>`;
    }).join('');
  } catch (error) {
    console.error('Error loading previous preview reports:', error);
    body.innerHTML = '<tr><td colspan="5">تعذر تحميل التقييمات</td></tr>';
  }
}

async function loadPreviousNooraniAssessment(studentId, target) {
  try {
    const reportsSnapshot = await getDocs(collection(db, 'studentProgress', studentId, 'dailyReports'));
    const reports = reportsSnapshot.docs.map(report => ({ id: report.id, ...report.data() })).sort((first, second) => String(second.id).localeCompare(String(first.id)));
    const report = reports[0];
    if (!report) {
      target.innerHTML = '<span>السابق</span><strong>--</strong><p>لا يوجد تقييم سابق</p>';
      return;
    }
    const curriculum = report.curriculum || {};
    const lesson = curriculum.lesson || {};
    const revision = curriculum.revision || {};
    const lessonSummary = lesson.type === 'quranRange'
      ? (formatQuranRangeText(lesson) || 'قرآن كريم')
      : lesson.lessonNumber
        ? `الدرس ${lesson.lessonNumber}${lesson.pageNumber ? ` · الصفحة ${lesson.pageNumber}` : ''}`
        : report.lessonFrom || 'بدون مقرر';
    const revisionSummary = revision.type === 'quranRange'
      ? (formatQuranRangeText(revision) || 'بدون مراجعة')
      : (revision.text || report.revisionFrom || 'بدون مراجعة');
    const additionalSuffix = report.curriculum?.additionalLessons?.length ? ` + ${report.curriculum.additionalLessons.length} إضافي` : '';
    target.innerHTML = `<span>السابق</span><strong>${report.totalScore ?? '--'} / ${report.maxTotalScore ?? 30}</strong><p>${escapeTeacherMarkup(report.id)} · ${escapeTeacherMarkup(lessonSummary)}${additionalSuffix} ${lessonStatusBadge(lesson.lessonStatus)} · مراجعة: ${escapeTeacherMarkup(revisionSummary)}</p>`;
  } catch (error) {
    console.error('Error loading previous Noorani assessment:', error);
  }
}

function buildLessonStatusToggle() {
  return `<div class="teacher-status-toggle" role="group" aria-label="حالة الدرس">
    <button type="button" class="teacher-status-btn is-active" data-status="${LESSON_STATUS.COMPLETED}" onclick="window.setPreviewLessonStatus(this)">أنجز</button>
    <button type="button" class="teacher-status-btn" data-status="${LESSON_STATUS.NOT_COMPLETED}" onclick="window.setPreviewLessonStatus(this)">لم ينجز</button>
  </div>`;
}

function buildLessonScoreControl(scoreId) {
  return `<label class="teacher-score-field teacher-lesson-score-field">درجة الدرس<span class="teacher-score-control"><button type="button" onclick="window.previewScore('${scoreId}', -1)">−</button><output id="preview-${scoreId}">5</output><button type="button" onclick="window.previewScore('${scoreId}', 1)">+</button></span></label>`;
}

function buildQuranRangeMarkup(prefix) {
  return `<div class="teacher-range-row"><select id="preview-${prefix}-surah" onchange="window.updatePreviewVerseOptions('${prefix}')"><option value="">السورة</option>${quranSurahs.map(surah => `<option value="${surah.number}">${surah.name}</option>`).join('')}</select><select id="preview-${prefix}-from"><option value="">من آية</option></select><select id="preview-${prefix}-to"><option value="">إلى آية</option></select></div>`;
}

// Page-range entry for the Quran-Kareem track (simpler than surah/verse selection; kept alongside buildQuranRangeMarkup for future reuse).
function buildQuranPageRangeMarkup(prefix) {
  return `<div class="teacher-range-row teacher-page-range-row"><input id="preview-${prefix}-fromPage" type="number" min="1" placeholder="من صفحة"><input id="preview-${prefix}-toPage" type="number" min="1" placeholder="إلى صفحة"></div><input id="preview-${prefix}-partial" class="teacher-free-text teacher-partial-input" type="text" placeholder="عدد الأسطر/الآيات (إن لم تكتمل الصفحة)">`;
}

// Prefers the new page range; falls back to the legacy surah/verse format for older saved assessments.
function formatQuranRangeText(range = {}) {
  if (range.fromPage || range.toPage) {
    const base = `صفحة ${range.fromPage || '؟'} - ${range.toPage || '؟'}`;
    return range.partialNote ? `${base} (${range.partialNote})` : base;
  }
  const surahName = range.surahName || getSurah(range.surahNumber)?.name;
  return surahName ? `${surahName} ${range.fromVerse || ''}-${range.toVerse || ''}` : '';
}

function buildNonQuranLessonMarkup(prefix, path, amountOptions, compact = false) {
  const page = path.lesson.requiresPage ? `<input id="${prefix}Page" type="number" min="1" placeholder="رقم الصفحة">` : '';
  const numberRow = `<div class="teacher-range-row"><input id="${prefix}Number" type="number" min="1" placeholder="رقم الدرس">${page}</div>`;
  if (!compact) {
    return `${numberRow}<details class="teacher-amount-sheet"><summary><span>مقدار الدرس</span><strong>درس كامل</strong></summary><select id="${prefix}Amount" onchange="window.updatePreviewLessonAmount(this)">${amountOptions}</select><div class="teacher-lines-row" hidden><input id="${prefix}LineFrom" type="number" min="1" placeholder="من سطر"><input id="${prefix}LineTo" type="number" min="1" placeholder="إلى سطر"></div></details>`;
  }
  const pills = LESSON_AMOUNT_OPTIONS.map((option, index) => `<button type="button" class="teacher-amount-pill${index === 0 ? ' is-active' : ''}" data-amount="${option.value}" onclick="window.setPreviewAmountPill(this)">${option.label}</button>`).join('');
  return `${numberRow}<div class="teacher-amount-compact"><span class="teacher-amount-compact-label">مقدار الدرس</span><div class="teacher-amount-pills" role="group" aria-label="مقدار الدرس">${pills}</div><select id="${prefix}Amount" hidden aria-hidden="true" tabindex="-1">${amountOptions}</select><div class="teacher-lines-row" hidden><input id="${prefix}LineFrom" type="number" min="1" placeholder="من سطر"><input id="${prefix}LineTo" type="number" min="1" placeholder="إلى سطر"></div></div>`;
}

window.setPreviewAmountPill = function(button) {
  const wrapper = button.closest('.teacher-amount-compact');
  if (!wrapper) return;
  wrapper.querySelectorAll('.teacher-amount-pill').forEach(pill => pill.classList.toggle('is-active', pill === button));
  const select = wrapper.querySelector('select');
  if (select) select.value = button.dataset.amount;
  const lines = wrapper.querySelector('.teacher-lines-row');
  if (lines) lines.hidden = button.dataset.amount !== 'lines';
};

function buildLessonBoxWrapper(boxId, label, fieldsHtml, scoreId, scoreControlHtml = '') {
  return `<div class="teacher-path-range" id="${boxId}" data-lesson-status="${LESSON_STATUS.COMPLETED}" data-score-id="${scoreId}"><div class="teacher-lesson-box-head"><strong>${label}</strong>${buildLessonStatusToggle()}</div>${fieldsHtml}${scoreControlHtml}</div>`;
}

function updateAddLessonButtonLabel(buttonId, count) {
  const button = document.getElementById(buttonId);
  if (button) button.textContent = count > 0 ? '+ إضافة درس آخر' : '+ إضافة درس إضافي';
}

function updatePreviewTotals({ root, additionalSelector, totalId, summaryId }) {
  if (!root) return { total: 0, maxScore: 30 };
  const additionalCount = additionalSelector ? root.querySelectorAll(additionalSelector).length : 0;
  const maxScore = 30 + additionalCount * 5;
  const total = [...root.querySelectorAll('.teacher-score-field output')].reduce((sum, item) => sum + Number(item.value || item.textContent || 0), 0);
  const totalOutput = totalId ? document.getElementById(totalId) : null;
  const summaryOutput = summaryId ? document.getElementById(summaryId) : null;
  if (totalOutput) totalOutput.textContent = `${total} / ${maxScore}`;
  if (summaryOutput) summaryOutput.textContent = `${total} / ${maxScore}`;
  return { total, maxScore };
}

function refreshTotalsForContainer(containerId) {
  if (containerId === 'previewAdditionalLessons') {
    const root = document.getElementById('previewCurrentPanel');
    if (root) updatePreviewTotals({ root, additionalSelector: '#previewAdditionalLessons .teacher-additional-lesson-block', totalId: 'previewTotalScore', summaryId: 'previewScoreSummary' });
  } else {
    const root = document.getElementById('previewEditModalBody');
    if (root) updatePreviewTotals({ root, additionalSelector: `#${containerId} .teacher-additional-lesson-block`, totalId: 'editTotalScore', summaryId: 'editScoreSummary' });
  }
}

function lessonStatusBadge(status) {
  if (status === LESSON_STATUS.COMPLETED) return '<span class="teacher-lesson-status is-completed" title="أنجز الدرس">● أنجز</span>';
  if (status === LESSON_STATUS.NOT_COMPLETED) return '<span class="teacher-lesson-status is-not-completed" title="لم ينجز الدرس">● لم ينجز</span>';
  return '';
}

// Disables/enables a score's +/- controls without touching its current value (used for prefilling saved data).
function applyScoreLockState(scoreId, isLocked) {
  const output = document.getElementById(`preview-${scoreId}`);
  const scoreControl = output?.closest('.teacher-score-field');
  scoreControl?.querySelectorAll('button').forEach(btn => { btn.disabled = isLocked; });
}

function collectAdditionalLessonsFromContainer(containerId, pathId) {
  const container = document.getElementById(containerId);
  if (!container) return [];
  return [...container.querySelectorAll('.teacher-additional-lesson-block')].map((block, index) => {
    const prefix = block.dataset.prefix;
    const blockPathId = block.dataset.pathId || pathId;
    const scoreOutput = document.getElementById(`preview-${prefix}Score`);
    const lesson = blockPathId === 'quran'
      ? {
          type: 'quranRange',
          fromPage: document.getElementById(`preview-${prefix}-fromPage`)?.value || '',
          toPage: document.getElementById(`preview-${prefix}-toPage`)?.value || '',
          partialNote: document.getElementById(`preview-${prefix}-partial`)?.value.trim() || ''
        }
      : {
          type: blockPathId,
          lessonNumber: document.getElementById(`${prefix}Number`)?.value || '',
          pageNumber: document.getElementById(`${prefix}Page`)?.value || '',
          amount: document.getElementById(`${prefix}Amount`)?.value || 'full_lesson',
          amountLabel: document.getElementById(`${prefix}Amount`)?.selectedOptions?.[0]?.textContent || 'درس كامل',
          lineFrom: document.getElementById(`${prefix}LineFrom`)?.value || '',
          lineTo: document.getElementById(`${prefix}LineTo`)?.value || ''
        };
    lesson.lessonStatus = block.dataset.lessonStatus === LESSON_STATUS.NOT_COMPLETED ? LESSON_STATUS.NOT_COMPLETED : LESSON_STATUS.COMPLETED;
    lesson.score = Number(scoreOutput?.value || scoreOutput?.textContent || 0);
    lesson.order = index;
    return lesson;
  });
}

window.setPreviewLessonStatus = function(button) {
  const group = button.parentElement;
  group.querySelectorAll('.teacher-status-btn').forEach(btn => btn.classList.toggle('is-active', btn === button));
  const box = button.closest('[data-lesson-status]');
  if (!box) return;
  const notCompleted = button.dataset.status === LESSON_STATUS.NOT_COMPLETED;
  box.dataset.lessonStatus = button.dataset.status;
  const scoreId = box.dataset.scoreId;
  if (!scoreId) return;
  const output = document.getElementById(`preview-${scoreId}`);
  if (output) {
    output.value = notCompleted ? 0 : 5;
    output.textContent = notCompleted ? '0' : '5';
  }
  applyScoreLockState(scoreId, notCompleted);
  const modalRoot = document.getElementById('previewEditModalBody');
  if (modalRoot && output && modalRoot.contains(output)) {
    updatePreviewTotals({ root: modalRoot, additionalSelector: '#editAdditionalLessons .teacher-additional-lesson-block', totalId: 'editTotalScore', summaryId: 'editScoreSummary' });
  } else {
    const mainRoot = document.getElementById('previewCurrentPanel');
    if (mainRoot) updatePreviewTotals({ root: mainRoot, additionalSelector: '#previewAdditionalLessons .teacher-additional-lesson-block', totalId: 'previewTotalScore', summaryId: 'previewScoreSummary' });
  }
};

window.addAdditionalLessonBlock = function(containerId, prefixBase, pathId, buttonId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const effectivePathId = pathId || 'noorani';
  const path = getLearningPath(effectivePathId);
  const amountOptions = LESSON_AMOUNT_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('');
  const index = container.childElementCount;
  const fieldPrefix = `${prefixBase}${index}`;
  const scoreId = `${fieldPrefix}Score`;
  const compact = containerId === 'previewAdditionalLessons';
  const body = effectivePathId === 'quran' ? buildQuranPageRangeMarkup(fieldPrefix) : buildNonQuranLessonMarkup(fieldPrefix, path, amountOptions, compact);
  const block = document.createElement('div');
  block.className = 'teacher-additional-lesson-block';
  block.id = `${fieldPrefix}Box`;
  block.dataset.lessonStatus = LESSON_STATUS.COMPLETED;
  block.dataset.prefix = fieldPrefix;
  block.dataset.pathId = effectivePathId;
  block.dataset.scoreId = scoreId;
  block.innerHTML = `<div class="teacher-lesson-box-head"><strong>درس إضافي</strong>${buildLessonStatusToggle()}<button type="button" class="teacher-remove-lesson-btn" onclick="window.removeAdditionalLessonBlock('${block.id}', '${containerId}', '${buttonId}')">حذف</button></div>${body}${buildLessonScoreControl(scoreId)}`;
  container.appendChild(block);
  updateAddLessonButtonLabel(buttonId, container.children.length);
  refreshTotalsForContainer(containerId);
};

window.removeAdditionalLessonBlock = function(blockId, containerId, buttonId) {
  document.getElementById(blockId)?.remove();
  const container = document.getElementById(containerId);
  updateAddLessonButtonLabel(buttonId, container ? container.children.length : 0);
  refreshTotalsForContainer(containerId);
};

window.renderPreviewCurriculumFields = function(pathId) {
  const container = document.getElementById('previewCurriculumFields');
  if (!container) return;
  const path = getLearningPath(pathId);
  const amountOptions = LESSON_AMOUNT_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('');
  const lessonBody = pathId === 'quran' ? buildQuranPageRangeMarkup('lesson') : buildNonQuranLessonMarkup('previewLesson', path, amountOptions, true);
  const lessonFields = buildLessonBoxWrapper('previewLessonBox', 'الدرس الجديد', lessonBody, 'lesson');
  const revisionFields = pathId === 'quran'
    ? `<div class="teacher-path-range"><strong>المراجعة</strong>${buildQuranPageRangeMarkup('revision')}</div>`
    : `<div class="teacher-path-range"><strong>المراجعة</strong><input class="teacher-free-text" type="text" placeholder="اكتب مقرر المراجعة"></div>`;
  container.innerHTML = `<div class="teacher-curriculum-grid">${lessonFields}${revisionFields}</div>`;

  const additionalContainer = document.getElementById('previewAdditionalLessons');
  if (additionalContainer) additionalContainer.innerHTML = '';
  updateAddLessonButtonLabel('previewAddLessonBtn', 0);
  refreshTotalsForContainer('previewAdditionalLessons');
};

function setInputValue(id, value) {
  const el = document.getElementById(id);
  if (el && value !== undefined && value !== null && value !== '') el.value = value;
}

function setSelectValue(id, value) {
  const el = document.getElementById(id);
  if (el && value !== undefined && value !== null && value !== '') el.value = String(value);
}

function buildEditScoreSheetMarkup(report) {
  const fields = [
    ['صلاة العصر', 'editAsr', report.asrPrayerScore],
    ['الدرس', 'editLessonScore', report.lessonScore],
    ['المراجعة', 'editRevisionScore', report.revisionScore],
    ['التلاوة في البيت', 'editHomeRecitation', report.homeRecitationScore],
    ['القراءة في البيت', 'editHomeReading', report.homeReadingScore ?? report.readingScore],
    ['السلوك', 'editBehavior', report.behaviorScore]
  ];
  return fields.map(([label, id, value]) => `<label class="teacher-score-field">${label}<span class="teacher-score-control"><button type="button" onclick="window.previewScore('${id}', -1)">−</button><output id="preview-${id}">${Number.isFinite(value) ? value : 5}</output><button type="button" onclick="window.previewScore('${id}', 1)">+</button></span></label>`).join('');
}

function prefillAdditionalLessonBlock(block, existingLesson, pathId) {
  if (!block) return;
  const status = existingLesson.lessonStatus === LESSON_STATUS.NOT_COMPLETED ? LESSON_STATUS.NOT_COMPLETED : LESSON_STATUS.COMPLETED;
  block.dataset.lessonStatus = status;
  block.querySelectorAll('.teacher-status-btn').forEach(btn => btn.classList.toggle('is-active', btn.dataset.status === status));
  applyScoreLockState(block.dataset.scoreId, status === LESSON_STATUS.NOT_COMPLETED);
  const prefix = block.dataset.prefix;
  if (pathId === 'quran') {
    setInputValue(`preview-${prefix}-fromPage`, existingLesson.fromPage);
    setInputValue(`preview-${prefix}-toPage`, existingLesson.toPage);
    setInputValue(`preview-${prefix}-partial`, existingLesson.partialNote);
  } else {
    setInputValue(`${prefix}Number`, existingLesson.lessonNumber);
    setInputValue(`${prefix}Page`, existingLesson.pageNumber);
    setSelectValue(`${prefix}Amount`, existingLesson.amount || 'full_lesson');
    window.updatePreviewLessonAmount(document.getElementById(`${prefix}Amount`));
    setInputValue(`${prefix}LineFrom`, existingLesson.lineFrom);
    setInputValue(`${prefix}LineTo`, existingLesson.lineTo);
  }
  const scoreOutput = document.getElementById(`preview-${prefix}Score`);
  if (scoreOutput && Number.isFinite(existingLesson.score)) {
    scoreOutput.value = existingLesson.score;
    scoreOutput.textContent = existingLesson.score;
  }
}

window.closePreviousAssessmentEditor = function() {
  document.getElementById('previewEditModal')?.remove();
};

window.openPreviousAssessmentEditor = async function(studentId, reportId) {
  const cached = (previewPreviousReportsCache[studentId] || []).find(report => report.id === reportId);
  let report = cached;
  if (!report) {
    try {
      const snapshot = await getDoc(doc(db, 'studentProgress', studentId, 'dailyReports', reportId));
      if (!snapshot.exists()) return;
      report = { id: snapshot.id, ...snapshot.data() };
    } catch (error) {
      console.error('Error loading assessment for edit:', error);
      return;
    }
  }
  renderPreviousAssessmentEditorModal(studentId, report);
};

function renderPreviousAssessmentEditorModal(studentId, report) {
  window.closePreviousAssessmentEditor();
  const pathId = report.curriculum?.pathId || report.learningPath || 'noorani';
  const path = getLearningPath(pathId);
  const amountOptions = LESSON_AMOUNT_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('');
  const lesson = report.curriculum?.lesson || {};
  const revision = report.curriculum?.revision || {};
  const lessonStatus = lesson.lessonStatus === LESSON_STATUS.NOT_COMPLETED ? LESSON_STATUS.NOT_COMPLETED : LESSON_STATUS.COMPLETED;

  const lessonBody = pathId === 'quran' ? buildQuranPageRangeMarkup('editLesson') : buildNonQuranLessonMarkup('editLesson', path, amountOptions);
  const revisionBody = pathId === 'quran' ? buildQuranPageRangeMarkup('editRevision') : `<input id="editRevisionText" class="teacher-free-text" type="text" placeholder="اكتب مقرر المراجعة">`;

  const modal = document.createElement('div');
  modal.id = 'previewEditModal';
  modal.className = 'teacher-edit-modal';
  modal.dataset.pathId = pathId;
  modal.innerHTML = `
    <div class="teacher-edit-modal-backdrop" onclick="window.closePreviousAssessmentEditor()"></div>
    <div class="teacher-edit-modal-sheet" role="dialog" aria-modal="true" aria-labelledby="editModalTitle">
      <div class="teacher-edit-modal-head">
        <h3 id="editModalTitle">تعديل تقييم ${escapeTeacherMarkup(report.id)}</h3>
        <button type="button" class="teacher-inline-back" onclick="window.closePreviousAssessmentEditor()">إغلاق</button>
      </div>
      <div id="previewEditModalBody" class="teacher-edit-modal-body">
        <div class="teacher-path-range" id="editLessonBox" data-lesson-status="${lessonStatus}" data-score-id="editLessonScore">
          <div class="teacher-lesson-box-head"><strong>الدرس الجديد</strong>${buildLessonStatusToggle()}</div>
          ${lessonBody}
        </div>
        <div class="teacher-path-range"><strong>المراجعة</strong>${revisionBody}</div>
        <details class="teacher-score-sheet" open>
          <summary><span>نقاط التقييم</span><strong id="editScoreSummary">-- / --</strong></summary>
          <div class="teacher-score-grid">${buildEditScoreSheetMarkup(report)}</div>
        </details>
        <div id="editAdditionalLessons" class="teacher-additional-lessons"></div>
        <button type="button" id="editAddLessonBtn" class="teacher-add-lesson-btn" onclick="window.addAdditionalLessonBlock('editAdditionalLessons','editAddLesson', '${pathId}', 'editAddLessonBtn')">+ إضافة درس</button>
        <div class="teacher-total-row"><span>المجموع</span><strong id="editTotalScore">-- / --</strong></div>
        <p id="editModalNotice" class="teacher-preview-notice" role="status"></p>
      </div>
      <div class="teacher-edit-modal-actions">
        <button type="button" class="teacher-outline-action" onclick="window.closePreviousAssessmentEditor()">إلغاء</button>
        <button type="button" id="editSaveButton" class="teacher-save-preview" onclick="window.saveEditedPreviousAssessment('${studentId}', '${report.id}')">حفظ التعديلات</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const statusGroup = document.querySelector('#editLessonBox .teacher-status-toggle');
  if (statusGroup) {
    statusGroup.querySelectorAll('.teacher-status-btn').forEach(btn => btn.classList.toggle('is-active', btn.dataset.status === lessonStatus));
  }
  applyScoreLockState('editLessonScore', lessonStatus === LESSON_STATUS.NOT_COMPLETED);

  if (pathId === 'quran') {
    setInputValue('preview-editLesson-fromPage', lesson.fromPage);
    setInputValue('preview-editLesson-toPage', lesson.toPage);
    setInputValue('preview-editLesson-partial', lesson.partialNote);
    setInputValue('preview-editRevision-fromPage', revision.fromPage);
    setInputValue('preview-editRevision-toPage', revision.toPage);
    setInputValue('preview-editRevision-partial', revision.partialNote);
  } else {
    setInputValue('editLessonNumber', lesson.lessonNumber);
    setInputValue('editLessonPage', lesson.pageNumber);
    setSelectValue('editLessonAmount', lesson.amount || 'full_lesson');
    window.updatePreviewLessonAmount(document.getElementById('editLessonAmount'));
    setInputValue('editLessonLineFrom', lesson.lineFrom);
    setInputValue('editLessonLineTo', lesson.lineTo);
    setInputValue('editRevisionText', revision.text);
  }

  (report.curriculum?.additionalLessons || []).forEach(existingLesson => {
    window.addAdditionalLessonBlock('editAdditionalLessons', 'editAddLesson', pathId, 'editAddLessonBtn');
    const container = document.getElementById('editAdditionalLessons');
    prefillAdditionalLessonBlock(container?.lastElementChild, existingLesson, pathId);
  });

  refreshTotalsForContainer('editAdditionalLessons');
}

window.saveEditedPreviousAssessment = async function(studentId, reportId) {
  const modal = document.getElementById('previewEditModal');
  const pathId = modal?.dataset.pathId || 'noorani';
  const saveButton = document.getElementById('editSaveButton');
  const notice = document.getElementById('editModalNotice');

  const lessonData = pathId === 'quran'
    ? {
        type: 'quranRange',
        fromPage: document.getElementById('preview-editLesson-fromPage')?.value || '',
        toPage: document.getElementById('preview-editLesson-toPage')?.value || '',
        partialNote: document.getElementById('preview-editLesson-partial')?.value.trim() || ''
      }
    : {
        type: pathId,
        lessonNumber: document.getElementById('editLessonNumber')?.value || '',
        pageNumber: document.getElementById('editLessonPage')?.value || '',
        amount: document.getElementById('editLessonAmount')?.value || 'full_lesson',
        amountLabel: document.getElementById('editLessonAmount')?.selectedOptions?.[0]?.textContent || 'درس كامل',
        lineFrom: document.getElementById('editLessonLineFrom')?.value || '',
        lineTo: document.getElementById('editLessonLineTo')?.value || ''
      };
  lessonData.lessonStatus = document.getElementById('editLessonBox')?.dataset.lessonStatus === LESSON_STATUS.NOT_COMPLETED ? LESSON_STATUS.NOT_COMPLETED : LESSON_STATUS.COMPLETED;

  const revisionData = pathId === 'quran'
    ? {
        type: 'quranRange',
        fromPage: document.getElementById('preview-editRevision-fromPage')?.value || '',
        toPage: document.getElementById('preview-editRevision-toPage')?.value || '',
        partialNote: document.getElementById('preview-editRevision-partial')?.value.trim() || ''
      }
    : {
        type: 'freeText',
        text: document.getElementById('editRevisionText')?.value.trim() || ''
      };

  const additionalLessons = collectAdditionalLessonsFromContainer('editAdditionalLessons', pathId);
  const readEditScore = id => Number(document.getElementById(`preview-${id}`)?.value || document.getElementById(`preview-${id}`)?.textContent || 0);
  const scoreData = {
    asrPrayer: readEditScore('editAsr'),
    lesson: readEditScore('editLessonScore'),
    revision: readEditScore('editRevisionScore'),
    homeRecitation: readEditScore('editHomeRecitation'),
    homeReading: readEditScore('editHomeReading'),
    behavior: readEditScore('editBehavior')
  };
  const baseTotal = Object.values(scoreData).reduce((total, score) => total + score, 0);
  const additionalLessonsScore = additionalLessons.reduce((sum, lesson) => sum + (lesson.score || 0), 0);
  const totalScore = baseTotal + additionalLessonsScore;
  const maxTotalScore = 30 + additionalLessons.length * 5;

  try {
    if (saveButton) {
      saveButton.disabled = true;
      saveButton.textContent = 'جاري الحفظ...';
    }
    await updateDoc(doc(db, 'studentProgress', studentId, 'dailyReports', reportId), {
      curriculum: { pathId, pathName: getLearningPath(pathId).name, lesson: lessonData, revision: revisionData, additionalLessons },
      asrPrayerScore: scoreData.asrPrayer,
      lessonScore: scoreData.lesson,
      revisionScore: scoreData.revision,
      homeRecitationScore: scoreData.homeRecitation,
      homeReadingScore: scoreData.homeReading,
      readingScore: scoreData.homeReading,
      behaviorScore: scoreData.behavior,
      additionalLessonsCount: additionalLessons.length,
      totalScore,
      maxTotalScore,
      percentage: Math.round((totalScore / maxTotalScore) * 100),
      lastEditedBy: sessionStorage.getItem('loggedInTeacher') || 'teacher',
      lastEditedAt: serverTimestamp()
    });
    window.closePreviousAssessmentEditor();
    await loadPreviewPreviousReports(studentId);
    const previousScoreCard = document.getElementById('previewPreviousScore');
    if (previousScoreCard) await loadPreviousNooraniAssessment(studentId, previousScoreCard);
    showPreviewSaveToast('تم تحديث التقييم بنجاح');
  } catch (error) {
    console.error('Error saving edited assessment:', error);
    if (notice) notice.textContent = 'تعذر حفظ التعديلات، حاول مرة أخرى.';
  } finally {
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = 'حفظ التعديلات';
    }
  }
};

window.updatePreviewLessonAmount = function(select) {
  const sheet = select.closest('.teacher-amount-sheet');
  const summary = sheet?.querySelector('summary strong');
  const lines = sheet?.querySelector('.teacher-lines-row');
  const selectedOption = select.options[select.selectedIndex];
  if (summary) summary.textContent = selectedOption?.textContent || 'درس كامل';
  if (lines) lines.hidden = select.value !== 'lines';
};

window.updatePreviewVerseOptions = function(prefix) {
  const surahSelect = document.getElementById(`preview-${prefix}-surah`);
  const fromSelect = document.getElementById(`preview-${prefix}-from`);
  const toSelect = document.getElementById(`preview-${prefix}-to`);
  if (!surahSelect || !fromSelect || !toSelect) return;
  const options = getVerseOptions(surahSelect.value).map(verse => `<option value="${verse}">${verse}</option>`).join('');
  fromSelect.innerHTML = `<option value="">من آية</option>${options}`;
  toSelect.innerHTML = `<option value="">إلى آية</option>${options}`;
};

window.previewScore = function(id, delta) {
  const output = document.getElementById(`preview-${id}`);
  if (!output) return;
  output.value = Math.max(0, Math.min(5, Number(output.value || output.textContent) + delta));
  output.textContent = output.value;
  const modalRoot = document.getElementById('previewEditModalBody');
  if (modalRoot && modalRoot.contains(output)) {
    updatePreviewTotals({ root: modalRoot, additionalSelector: '#editAdditionalLessons .teacher-additional-lesson-block', totalId: 'editTotalScore', summaryId: 'editScoreSummary' });
    return;
  }
  const mainRoot = document.getElementById('previewCurrentPanel');
  if (mainRoot) {
    updatePreviewTotals({ root: mainRoot, additionalSelector: '#previewAdditionalLessons .teacher-additional-lesson-block', totalId: 'previewTotalScore', summaryId: 'previewScoreSummary' });
  }
};

window.savePreviewAssessment = async function() {
  const saveButton = document.getElementById('previewSaveButton');
  const notice = document.getElementById('teacherPreviewNotice');
  const teacherId = document.getElementById('assessmentTeacherSelect')?.value;
  const studentId = document.getElementById('assessmentStudentSelect')?.value;
  const student = (nooraniStudentsByTeacher[teacherId] || []).find(item => item.id === studentId);
  const pathId = document.getElementById('previewLearningPath')?.value;

  if (!student || !pathId) {
    if (notice) notice.textContent = 'اختر المعلم والطالب أولا.';
    return;
  }

  const readScore = id => Number(document.getElementById(`preview-${id}`)?.value || document.getElementById(`preview-${id}`)?.textContent || 0);
  const revisionPathBox = document.querySelectorAll('#previewCurriculumFields .teacher-path-range')[1];
  const todayHijri = getCurrentHijriDate();
  const dateId = todayHijri?.hijri || getTodayForStorage();
  const lessonAmount = document.getElementById('previewLessonAmount');
  const lessonData = pathId === 'quran'
    ? {
        type: 'quranRange',
        fromPage: document.getElementById('preview-lesson-fromPage')?.value || '',
        toPage: document.getElementById('preview-lesson-toPage')?.value || '',
        partialNote: document.getElementById('preview-lesson-partial')?.value.trim() || ''
      }
    : {
        type: pathId,
        lessonNumber: document.getElementById('previewLessonNumber')?.value || '',
        pageNumber: document.getElementById('previewLessonPage')?.value || '',
        amount: lessonAmount?.value || 'full_lesson',
        amountLabel: lessonAmount?.selectedOptions[0]?.textContent || 'درس كامل',
        lineFrom: document.getElementById('previewLessonLineFrom')?.value || '',
        lineTo: document.getElementById('previewLessonLineTo')?.value || ''
      };
  lessonData.lessonStatus = document.getElementById('previewLessonBox')?.dataset.lessonStatus === LESSON_STATUS.NOT_COMPLETED ? LESSON_STATUS.NOT_COMPLETED : LESSON_STATUS.COMPLETED;
  const revisionData = pathId === 'quran'
    ? {
        type: 'quranRange',
        fromPage: document.getElementById('preview-revision-fromPage')?.value || '',
        toPage: document.getElementById('preview-revision-toPage')?.value || '',
        partialNote: document.getElementById('preview-revision-partial')?.value.trim() || ''
      }
    : {
        type: 'freeText',
        text: revisionPathBox?.querySelector('.teacher-free-text')?.value.trim() || ''
      };
  const additionalLessons = collectAdditionalLessonsFromContainer('previewAdditionalLessons', pathId);
  const scoreData = {
    asrPrayer: readScore('asr'),
    lesson: readScore('lesson'),
    revision: readScore('revision'),
    homeRecitation: readScore('homeRecitation'),
    homeReading: readScore('homeReading'),
    behavior: readScore('behavior')
  };
  const baseTotal = Object.values(scoreData).reduce((total, score) => total + score, 0);
  const additionalLessonsScore = additionalLessons.reduce((sum, lesson) => sum + (lesson.score || 0), 0);
  const totalScore = baseTotal + additionalLessonsScore;
  const maxTotalScore = 30 + additionalLessons.length * 5;
  const reportData = {
    studentId,
    studentName: student.name || studentId,
    teacherId,
    learningProgram: 'noorani',
    learningPath: pathId,
    learningPathName: getLearningPath(pathId).name,
    curriculum: { pathId, pathName: getLearningPath(pathId).name, lesson: lessonData, revision: revisionData, additionalLessons },
    asrPrayerScore: scoreData.asrPrayer,
    lessonScore: scoreData.lesson,
    revisionScore: scoreData.revision,
    homeRecitationScore: scoreData.homeRecitation,
    homeReadingScore: scoreData.homeReading,
    readingScore: scoreData.homeReading,
    behaviorScore: scoreData.behavior,
    additionalLessonsCount: additionalLessons.length,
    totalScore,
    maxTotalScore,
    percentage: Math.round((totalScore / maxTotalScore) * 100),
    status: 'present',
    dateId,
    date: serverTimestamp(),
    createdBy: sessionStorage.getItem('loggedInTeacher') || teacherId
  };

  try {
    if (saveButton) {
      saveButton.disabled = true;
      saveButton.textContent = 'جاري الحفظ...';
    }
    // merge:true preserves attendance fields (status/excuseType/late/distracted) written separately by the daily attendance tool.
    await setDoc(doc(db, 'studentProgress', studentId, 'dailyReports', dateId), reportData, { merge: true });
    resetPreviewAssessmentFields(pathId);
    const previousScore = document.getElementById('previewPreviousScore');
    if (previousScore) await loadPreviousNooraniAssessment(studentId, previousScore);
    await loadPreviewPreviousReports(studentId);
    if (notice) notice.textContent = 'تم حفظ التقييم بنجاح';
    showPreviewSaveToast('تم حفظ التقييم بنجاح');
  } catch (error) {
    console.error('Error saving preview assessment:', error);
    if (notice) notice.textContent = 'تعذر حفظ التقييم، حاول مرة أخرى.';
  } finally {
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = 'حفظ التقييم';
    }
  }
};

function resetPreviewAssessmentFields(pathId) {
  document.querySelectorAll('#previewCurrentPanel .teacher-score-field output').forEach(output => {
    output.value = 5;
    output.textContent = '5';
  });
  window.renderPreviewCurriculumFields(pathId);
}

function showPreviewSaveToast(message) {
  const existingToast = document.querySelector('.teacher-save-toast');
  if (existingToast) existingToast.remove();
  const toast = document.createElement('div');
  toast.className = 'teacher-save-toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('visible'));
  setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => toast.remove(), 220);
  }, 2600);
}

window.openNooraniTracksPreview = function() {
  const container = document.getElementById('teacherMainContent');
  if (!container) return;
  if (!hasNooraniAssessmentAccess()) { loadTeacherAssessmentsSection(container); return; }
  container.innerHTML = `
    <section class="teacher-assessment-screen" aria-labelledby="tracksPreviewTitle">
      <button class="teacher-inline-back" type="button" onclick="window.switchTeacherSection('assessments')">العودة إلى التقييم</button>
      <div class="teacher-assessment-heading compact"><div><p class="teacher-eyebrow">الإعداد والتنظيم</p><h2 id="tracksPreviewTitle">مسارات الطلاب</h2><p>اختر الحلقة ثم الطالب لتعديل مساره الفرعي.</p></div></div>
      <div class="teacher-track-selectors">
        <label class="teacher-inline-field"><span>المعلم</span><select id="tracksTeacherSelect" onchange="window.changeTracksTeacher(this.value)">${teacherOptions()}</select></label>
        <label class="teacher-inline-field"><span>الطالب</span><select id="tracksStudentSelect" onchange="window.changeTracksStudent(this.value)"><option value="">جاري تحميل الطلاب...</option></select></label>
      </div>
      <div id="selectedTrackPanel" class="teacher-selected-track"><span>المسار الحالي</span><strong>جاري تحميل البيانات...</strong></div>
      <div class="teacher-track-editor">
        <label class="teacher-inline-field"><span>المسار الجديد</span><select id="tracksPathSelect"><option value="notebook">الدفتر</option><option value="noorani">القاعدة النورانية</option><option value="quran">القرآن الكريم</option></select></label>
        <label class="teacher-inline-field"><span>سبب التعديل</span><input id="tracksChangeReason" type="text" placeholder="اختياري"></label>
        <button class="teacher-save-preview" type="button" onclick="window.saveSelectedNooraniPath()">حفظ المسار</button>
      </div>
      <p id="teacherPreviewNotice" class="teacher-preview-notice" role="status"></p>
    </section>`;
  window.changeTracksTeacher(getDefaultNooraniTeacherId());
};

window.changeTracksTeacher = async function(teacherId) {
  const students = await renderNooraniStudentOptions('tracksStudentSelect', teacherId);
  if (students[0]) {
    document.getElementById('tracksStudentSelect').value = students[0].id;
    window.changeTracksStudent(students[0].id);
  } else {
    const panel = document.getElementById('selectedTrackPanel');
    if (panel) panel.innerHTML = '<span>المسار الحالي</span><strong>لا يوجد طلاب</strong>';
  }
};

window.changeTracksStudent = function(studentId) {
  const teacherId = document.getElementById('tracksTeacherSelect')?.value;
  const student = (nooraniStudentsByTeacher[teacherId] || []).find(item => item.id === studentId);
  if (!student) return;
  const pathId = getNooraniPath(student) || 'noorani';
  const path = getLearningPath(pathId);
  const panel = document.getElementById('selectedTrackPanel');
  const pathSelect = document.getElementById('tracksPathSelect');
  if (panel) panel.innerHTML = `<span>${escapeTeacherMarkup(student.name || student.id)}</span><strong>${path.name}</strong>`;
  if (pathSelect) pathSelect.value = pathId;
};

const STRUGGLE_THRESHOLD_PERCENT = 70;

function describeLessonCurriculum(lesson = {}) {
  if (lesson.type === 'quranRange') {
    return formatQuranRangeText(lesson);
  }
  if (lesson.lessonNumber) {
    return `الدرس ${lesson.lessonNumber}${lesson.pageNumber ? ` - الصفحة ${lesson.pageNumber}` : ''}`;
  }
  return '';
}

function describeRevisionCurriculum(revision = {}) {
  if (revision.type === 'quranRange') {
    return formatQuranRangeText(revision);
  }
  return revision.text || '';
}

function buildStatusPill(type, label) {
  return `<span class="teacher-status-pill is-${type}">${label}</span>`;
}

function renderDailySummaryRow(student, report) {
  const name = escapeTeacherMarkup(student.name || student.id);
  if (!report || report.status === undefined || (report.status !== 'absent' && !report.curriculum)) {
    return `<div class="teacher-daily-row"><div class="teacher-daily-name">${name}</div>${buildStatusPill('pending', 'لم يُقيَّم بعد')}</div>`;
  }
  if (report.status === 'absent') {
    const excuseLabel = report.excuseType === 'withExcuse' ? 'غياب بعذر' : report.excuseType === 'withoutExcuse' ? 'غياب بدون عذر' : 'غائب';
    return `<div class="teacher-daily-row"><div class="teacher-daily-name">${name}</div>${buildStatusPill('absent', excuseLabel)}</div>`;
  }
  const lesson = report.curriculum.lesson || {};
  const revision = report.curriculum.revision || {};
  const lessonText = describeLessonCurriculum(lesson) || 'بدون مقرر';
  const revisionText = describeRevisionCurriculum(revision);
  const total = report.totalScore ?? 0;
  const max = report.maxTotalScore ?? 30;
  const percentage = max ? Math.round((total / max) * 100) : 0;
  const isFullScore = max > 0 && total === max;
  const isStruggling = lesson.lessonStatus === LESSON_STATUS.NOT_COMPLETED || percentage < STRUGGLE_THRESHOLD_PERCENT;
  const statusPill = lesson.lessonStatus === LESSON_STATUS.NOT_COMPLETED
    ? buildStatusPill('not-completed', 'لم ينجز الدرس')
    : buildStatusPill('completed', 'أنجز الدرس');
  const extraPills = [
    isFullScore ? buildStatusPill('full-score', 'الدرجة كاملة') : '',
    isStruggling ? buildStatusPill('struggling', 'متعثر') : ''
  ].filter(Boolean).join('');
  const additionalCount = report.curriculum.additionalLessons?.length || 0;
  const additionalNote = additionalCount ? ` + ${additionalCount} إضافي` : '';
  return `<div class="teacher-daily-row is-assessed">
    <div class="teacher-daily-row-top"><div class="teacher-daily-name">${name}</div><div class="teacher-daily-score">${total} / ${max}</div></div>
    <div class="teacher-daily-row-meta">${escapeTeacherMarkup(lessonText)}${additionalNote}${revisionText ? ` · مراجعة: ${escapeTeacherMarkup(revisionText)}` : ''}</div>
    <div class="teacher-daily-row-pills">${statusPill}${extraPills}</div>
  </div>`;
}

async function loadNooraniDailyClassSummary(teacherId, dateId, containerId = 'reportsContentPanel') {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '<p class="teacher-reports-loading">جاري تحميل ملخص اليوم...</p>';
  try {
    const students = await getNooraniStudents(teacherId);
    if (!students.length) {
      container.innerHTML = '<p class="teacher-reports-empty">لا يوجد طلاب قاعدة في هذه الحلقة.</p>';
      return;
    }
    const rows = await Promise.all(students.map(async student => {
      const snapshot = await getDoc(doc(db, 'studentProgress', student.id, 'dailyReports', dateId));
      return { student, report: snapshot.exists() ? snapshot.data() : null };
    }));
    classSummaryDataByContainer[containerId] = { teacherId, dateId, rows };
    const totalCount = rows.length;
    const absentCount = rows.filter(item => item.report?.status === 'absent').length;
    const assessedCount = rows.filter(item => item.report?.curriculum).length;
    const pendingCount = totalCount - absentCount - assessedCount;
    container.innerHTML = `
      <div class="teacher-daily-summary-header"><button type="button" id="${containerId}CopyBtn" class="teacher-outline-action teacher-copy-report-btn" onclick="window.copyClassSummaryReport('${containerId}')">نسخ التقرير</button></div>
      <div class="teacher-daily-summary-stats">
        <div class="teacher-daily-stat"><strong>${totalCount}</strong><span>إجمالي الطلاب</span></div>
        <div class="teacher-daily-stat"><strong>${assessedCount}</strong><span>تم تقييمهم</span></div>
        <div class="teacher-daily-stat"><strong>${absentCount}</strong><span>غائب</span></div>
        <div class="teacher-daily-stat"><strong>${pendingCount}</strong><span>لم يُقيَّم</span></div>
      </div>
      <div class="teacher-daily-summary-list">${rows.map(({ student, report }) => renderDailySummaryRow(student, report)).join('')}</div>
    `;
  } catch (error) {
    console.error('Error loading daily class summary:', error);
    container.innerHTML = '<p class="teacher-reports-empty">تعذر تحميل ملخص اليوم.</p>';
  }
}

function formatHijriDateForReport(dateId) {
  const [year, month, day] = dateId.split('-').map(Number);
  const hijriMonths = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const gregorianDate = hijriToGregorian(year, month, day);
  const dayName = gregorianDate ? getHijriDayName(gregorianDate) : '';
  return { dayName, formatted: `${day} ${hijriMonths[month - 1] || ''} ${year} هـ` };
}

function renderDailySummaryRowText(student, report) {
  const name = student.name || student.id;
  if (!report || report.status === undefined || (report.status !== 'absent' && !report.curriculum)) {
    return `اسم الطالب: ${name}\nالحالة: لم يُقيَّم بعد`;
  }
  if (report.status === 'absent') {
    const excuseLabel = report.excuseType === 'withExcuse' ? 'غياب بعذر' : report.excuseType === 'withoutExcuse' ? 'غياب بدون عذر' : 'غائب';
    return `اسم الطالب: ${name}\nالحالة: ${excuseLabel}`;
  }
  const lesson = report.curriculum.lesson || {};
  const revision = report.curriculum.revision || {};
  const lessonText = describeLessonCurriculum(lesson) || 'بدون مقرر';
  const revisionText = describeRevisionCurriculum(revision);
  const total = report.totalScore ?? 0;
  const max = report.maxTotalScore ?? 30;
  const percentage = max ? Math.round((total / max) * 100) : 0;
  const isFullScore = max > 0 && total === max;
  const isStruggling = lesson.lessonStatus === LESSON_STATUS.NOT_COMPLETED || percentage < STRUGGLE_THRESHOLD_PERCENT;
  const statusLabel = lesson.lessonStatus === LESSON_STATUS.NOT_COMPLETED ? 'لم ينجز الدرس' : 'أنجز الدرس';
  const additionalCount = report.curriculum.additionalLessons?.length || 0;
  const notes = [isFullScore ? 'الدرجة كاملة' : '', isStruggling ? 'متعثر' : ''].filter(Boolean).join(' ، ');
  const lines = [
    `اسم الطالب: ${name}`,
    `الدرس: ${lessonText}${additionalCount ? ` + ${additionalCount} إضافي` : ''}`
  ];
  if (revisionText) lines.push(`المراجعة: ${revisionText}`);
  lines.push(`حالة الدرس: ${statusLabel}`);
  lines.push(`الدرجة: ${total} / ${max}`);
  if (notes) lines.push(`ملاحظة: ${notes}`);
  return lines.join('\n');
}

function buildClassSummaryReportText(teacherId, dateId, rows) {
  const teacherName = nooraniTeachers.find(teacher => teacher.id === teacherId)?.name || teacherId;
  const { dayName, formatted } = formatHijriDateForReport(dateId);
  const totalCount = rows.length;
  const absentCount = rows.filter(item => item.report?.status === 'absent').length;
  const assessedCount = rows.filter(item => item.report?.curriculum).length;
  const pendingCount = totalCount - absentCount - assessedCount;
  const header = [
    'الحصاد اليومي',
    `المعلم: ${teacherName}`,
    dayName ? `اليوم: ${dayName}` : '',
    `التاريخ: ${formatted}`,
    '',
    `إجمالي الطلاب: ${totalCount}`,
    `تم تقييمهم: ${assessedCount}`,
    `غائب: ${absentCount}`,
    `لم يُقيَّم: ${pendingCount}`
  ].filter(line => line !== '').join('\n');
  const studentsText = rows.map(({ student, report }) => renderDailySummaryRowText(student, report)).join('\n\n');
  return `${header}\n\n${studentsText}`;
}

window.copyClassSummaryReport = async function(containerId) {
  const data = classSummaryDataByContainer[containerId];
  if (!data) return;
  const button = document.getElementById(`${containerId}CopyBtn`);
  const text = buildClassSummaryReportText(data.teacherId, data.dateId, data.rows);
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      const originalLabel = button.textContent;
      button.textContent = 'تم النسخ';
      setTimeout(() => { button.textContent = originalLabel; }, 1800);
    }
  } catch (error) {
    console.error('Error copying class summary report:', error);
  }
};

function populateReportsDatePickers() {
  const daySelect = document.getElementById('reportsDaySelect');
  const monthSelect = document.getElementById('reportsMonthSelect');
  const yearSelect = document.getElementById('reportsYearSelect');
  if (!daySelect || !monthSelect || !yearSelect) return;
  const hijriMonths = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const today = getCurrentHijriDate();
  daySelect.innerHTML = Array.from({ length: 30 }, (_, index) => index + 1).map(day => `<option value="${day}">${day}</option>`).join('');
  monthSelect.innerHTML = hijriMonths.map((name, index) => `<option value="${index + 1}">${name}</option>`).join('');
  yearSelect.innerHTML = [today.hijriYear - 1, today.hijriYear, today.hijriYear + 1].map(year => `<option value="${year}">${year}</option>`).join('');
  daySelect.value = today.hijriDay;
  monthSelect.value = today.hijriMonth;
  yearSelect.value = today.hijriYear;
}

let leadersPreviewData = null;

function getHijriMonthEndDay(year, month) {
  const prefix = `${year}-${String(month).padStart(2, '0')}-`;
  const endDay = accurateHijriDates
    .filter(entry => entry.hijri?.startsWith(prefix))
    .reduce((maximum, entry) => Math.max(maximum, Number(entry.hijriDay || entry.hijri?.slice(-2) || 0)), 0);
  return endDay || 30;
}

function buildLeadersHijriRange(prefix, today) {
  const monthNames = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  const days = Array.from({ length: 30 }, (_, index) => index + 1)
    .map(day => `<option value="${day}" ${day === today.hijriDay ? 'selected' : ''}>${day}</option>`).join('');
  const months = monthNames
    .map((name, index) => `<option value="${index + 1}" ${index + 1 === today.hijriMonth ? 'selected' : ''}>${name}</option>`).join('');
  const years = [today.hijriYear - 2, today.hijriYear - 1, today.hijriYear, today.hijriYear + 1]
    .map(year => `<option value="${year}" ${year === today.hijriYear ? 'selected' : ''}>${year}</option>`).join('');
  return `<div class="teacher-leaders-hijri-range"><span>${prefix === 'Start' ? 'من' : 'إلى'}</span><div class="teacher-hijri-range-fields"><select id="leaders${prefix}Day" onchange="window.changeLeadersPeriod()" aria-label="اليوم الهجري">${days}</select><select id="leaders${prefix}Month" onchange="window.changeLeadersPeriod()" aria-label="الشهر الهجري">${months}</select><select id="leaders${prefix}Year" onchange="window.changeLeadersPeriod()" aria-label="السنة الهجرية">${years}</select></div></div>`;
}

function getLeadersPeriodRange(mode) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const todayHijri = gregorianToHijri(today);
  const todayId = todayHijri.formatted;

  if (mode === 'today') return { startId: todayId, endId: todayId, label: 'اليوم' };

  if (mode === 'week') {
    const sundayIndex = today.getDay();
    const start = new Date(today);
    start.setDate(today.getDate() - sundayIndex);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return {
      startId: gregorianToHijri(start).formatted,
      endId: gregorianToHijri(end).formatted,
      label: 'الأسبوع الحالي'
    };
  }

  if (mode === 'month') {
    const month = todayHijri.month;
    const year = todayHijri.year;
    const endDay = getHijriMonthEndDay(year, month);
    const monthName = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'][month - 1];
    return {
      startId: `${year}-${String(month).padStart(2, '0')}-01`,
      endId: `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
      label: `${monthName} ${year}`
    };
  }

  if (mode === 'selectedMonth') {
    const year = Number(document.getElementById('leadersMonthYear')?.value || todayHijri.year);
    const month = Number(document.getElementById('leadersMonthSelect')?.value || todayHijri.month);
    const endDay = getHijriMonthEndDay(year, month);
    const monthName = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'][month - 1];
    return {
      startId: `${year}-${String(month).padStart(2, '0')}-01`,
      endId: `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
      label: `${monthName} ${year}`
    };
  }

  const startDay = Number(document.getElementById('leadersStartDay')?.value);
  const startMonth = Number(document.getElementById('leadersStartMonth')?.value);
  const startYear = Number(document.getElementById('leadersStartYear')?.value);
  const endDay = Number(document.getElementById('leadersEndDay')?.value);
  const endMonth = Number(document.getElementById('leadersEndMonth')?.value);
  const endYear = Number(document.getElementById('leadersEndYear')?.value);
  if (!startDay || !startMonth || !startYear || !endDay || !endMonth || !endYear) return null;
  const startId = `${startYear}-${String(startMonth).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
  const endId = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
  if (endId < startId) return { invalid: true };
  return {
    startId,
    endId,
    label: `${formatHijriDateForReport(startId).formatted} - ${formatHijriDateForReport(endId).formatted}`
  };
}

function assignCompetitionRanks(entries) {
  let previousScore = null;
  let previousRank = 0;
  return entries.map((entry, index) => {
    const rank = previousScore !== null && entry.totalScore === previousScore ? previousRank : index + 1;
    previousScore = entry.totalScore;
    previousRank = rank;
    return { ...entry, rank };
  });
}

async function loadNooraniLeaders(teacherId) {
  const content = document.getElementById('leadersPreviewContent');
  if (!content) return;
  const mode = document.getElementById('leadersPeriodMode')?.value || 'today';
  const period = getLeadersPeriodRange(mode);
  if (!period) {
    content.innerHTML = '<p class="teacher-reports-empty">اختر تاريخ البداية وتاريخ النهاية.</p>';
    return;
  }
  if (period.invalid) {
    content.innerHTML = '<p class="teacher-reports-empty">تاريخ البداية يجب ألا يكون بعد تاريخ النهاية.</p>';
    return;
  }

  content.innerHTML = '<p class="teacher-reports-loading">جاري حساب الأوائل...</p>';
  try {
    const students = await getNooraniStudents(teacherId);
    if (!students.length) {
      content.innerHTML = '<p class="teacher-reports-empty">لا يوجد طلاب قاعدة في هذه الحلقة.</p>';
      return;
    }

    const studentResults = await Promise.all(students.map(async student => {
      const reportsRef = collection(db, 'studentProgress', student.id, 'dailyReports');
      let snapshot;
      try {
        snapshot = await getDocs(query(
          reportsRef,
          where('__name__', '>=', period.startId),
          where('__name__', '<=', period.endId)
        ));
      } catch (error) {
        console.warn('Scoped leaders query unavailable; loading student reports:', error);
        snapshot = await getDocs(reportsRef);
      }
      const reports = snapshot.docs
        .map(reportDoc => ({ id: reportDoc.id, ...reportDoc.data() }))
        .filter(report => report.id >= period.startId && report.id <= period.endId)
        .filter(report => report.status !== 'absent' && Number.isFinite(report.totalScore) && report.curriculum);

      const totalScore = reports.reduce((sum, report) => sum + Number(report.totalScore || 0), 0);
      const evaluationDays = reports.length;
      const average = evaluationDays ? totalScore / evaluationDays : 0;
      return { student, totalScore, evaluationDays, average, reports };
    }));

    const ranked = assignCompetitionRanks(studentResults
      .filter(entry => entry.evaluationDays > 0)
      .sort((a, b) => b.totalScore - a.totalScore || b.average - a.average || b.evaluationDays - a.evaluationDays || (a.student.name || '').localeCompare(b.student.name || '', 'ar')));

    const evaluatedCount = ranked.length;
    const totalEvaluations = ranked.reduce((sum, entry) => sum + entry.evaluationDays, 0);
    const averagePercentage = evaluatedCount ? ranked.reduce((sum, entry) => {
      const maxScore = entry.reports.reduce((total, report) => total + Number(report.maxTotalScore || 30), 0);
      return sum + (maxScore ? entry.totalScore / maxScore : 0);
    }, 0) / evaluatedCount * 100 : 0;

    leadersPreviewData = { teacherId, period, ranked, evaluatedCount, totalEvaluations, averagePercentage };

    if (!ranked.length) {
      content.innerHTML = '<div class="teacher-leaders-empty"><strong>لا توجد تقييمات في هذه الفترة</strong><span>اختر فترة أخرى أو أضف تقييمات للطلاب.</span></div>';
      return;
    }

    const topThree = ranked.slice(0, 3);
    const remainder = ranked.slice(3);
    content.innerHTML = `
      <div class="teacher-leaders-actions">
        <button type="button" class="teacher-outline-action" onclick="window.copyLeadersReport()">نسخ النتائج</button>
        <button type="button" class="teacher-outline-action" onclick="window.downloadLeadersPdf()">تصدير PDF</button>
      </div>
      <div class="teacher-leaders-stats">
        <div class="teacher-leaders-stat"><strong>${evaluatedCount}</strong><span>طلاب تم تقييمهم</span></div>
        <div class="teacher-leaders-stat"><strong>${totalEvaluations}</strong><span>إجمالي التقييمات</span></div>
        <div class="teacher-leaders-stat"><strong>${Math.round(averagePercentage)}%</strong><span>متوسط نسبة الحلقة</span></div>
        <div class="teacher-leaders-stat"><strong>${ranked[0].totalScore}</strong><span>أعلى مجموع</span></div>
      </div>
      <div class="teacher-leaders-podium">${topThree.map(entry => {
        const position = entry.rank === 1 ? 'الأول' : entry.rank === 2 ? 'الثاني' : 'الثالث';
        return `<article class="teacher-leader-card is-rank-${entry.rank}"><span class="teacher-leader-rank">${position}</span><strong>${escapeTeacherMarkup(entry.student.name || entry.student.id)}</strong><div class="teacher-leader-score">${entry.totalScore} نقطة</div><small>${entry.evaluationDays} تقييم · متوسط ${entry.average.toFixed(1)}</small></article>`;
      }).join('')}</div>
      ${remainder.length ? `<div class="teacher-leaders-list">${remainder.map(entry => `<div class="teacher-leader-row"><strong class="teacher-leader-position">${entry.rank}</strong><div class="teacher-leader-name"><strong>${escapeTeacherMarkup(entry.student.name || entry.student.id)}</strong><span>متوسط ${entry.average.toFixed(1)} درجة</span></div><strong class="teacher-leader-total">${entry.totalScore}</strong></div>`).join('')}</div>` : ''}
    `;
  } catch (error) {
    console.error('Unable to calculate Noorani leaders:', error);
    content.innerHTML = '<p class="teacher-reports-empty">تعذر حساب الأوائل حاليًا. حاول مرة أخرى.</p>';
  }
}

function buildLeadersReportText() {
  if (!leadersPreviewData) return '';
  const teacherName = nooraniTeachers.find(teacher => teacher.id === leadersPreviewData.teacherId)?.name || leadersPreviewData.teacherId;
  const lines = [`الأوائل – حلقة ${teacherName}`, `الفترة: ${leadersPreviewData.period.label}`, `التاريخ: ${leadersPreviewData.period.startId} إلى ${leadersPreviewData.period.endId}`, ''];
  leadersPreviewData.ranked.forEach(entry => {
    const position = entry.rank === 1 ? 'الأول' : entry.rank === 2 ? 'الثاني' : entry.rank === 3 ? 'الثالث' : `${entry.rank}.`;
    lines.push(`${position}: ${entry.student.name || entry.student.id} - ${entry.totalScore} نقطة`);
  });
  return lines.join('\n');
}

window.copyLeadersReport = async function() {
  const text = buildLeadersReportText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    console.error('Unable to copy leaders report:', error);
  }
};

window.downloadLeadersPdf = async function() {
  if (!leadersPreviewData || !window.html2canvas || !window.jspdf?.jsPDF) {
    alert('مكتبات إنشاء PDF غير متاحة حاليًا.');
    return;
  }
  const teacherName = nooraniTeachers.find(teacher => teacher.id === leadersPreviewData.teacherId)?.name || leadersPreviewData.teacherId;
  const container = document.createElement('div');
  container.style.cssText = 'position:absolute;left:-10000px;top:0;width:1000px;padding:36px;background:#fff;color:#173b35;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;';
  const rows = leadersPreviewData.ranked.map(entry => `<tr><td style="padding:9px;border-bottom:1px solid #dde7e4;text-align:center">${entry.rank}</td><td style="padding:9px;border-bottom:1px solid #dde7e4">${escapeTeacherMarkup(entry.student.name || entry.student.id)}</td><td style="padding:9px;border-bottom:1px solid #dde7e4;text-align:center;font-weight:bold">${entry.totalScore}</td><td style="padding:9px;border-bottom:1px solid #dde7e4;text-align:center">${entry.evaluationDays}</td><td style="padding:9px;border-bottom:1px solid #dde7e4;text-align:center">${entry.average.toFixed(1)}</td></tr>`).join('');
  container.innerHTML = `<div style="text-align:center;margin-bottom:24px"><h1 style="margin:0 0 8px">الأوائل – حلقة ${teacherName}</h1><p style="margin:0;color:#64748b">الفترة: ${escapeTeacherMarkup(leadersPreviewData.period.label)} (${leadersPreviewData.period.startId} إلى ${leadersPreviewData.period.endId})</p></div><table style="width:100%;border-collapse:collapse"><thead><tr><th style="background:#effaf6;padding:10px">المركز</th><th style="background:#effaf6;padding:10px">الطالب</th><th style="background:#effaf6;padding:10px">المجموع</th><th style="background:#effaf6;padding:10px">عدد التقييمات</th><th style="background:#effaf6;padding:10px">المتوسط اليومي</th></tr></thead><tbody>${rows}</tbody></table><p style="margin-top:18px;color:#64748b;font-size:12px">تاريخ الإصدار: ${new Date().toLocaleDateString('ar-SA-u-ca-gregory')}</p>`;
  document.body.appendChild(container);
  try {
    const canvas = await window.html2canvas(container, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const width = 210;
    const height = (canvas.height * width) / canvas.width;
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, width, height);
    pdf.save(`الأوائل_${leadersPreviewData.teacherId}_${leadersPreviewData.period.startId}_${leadersPreviewData.period.endId}.pdf`);
  } finally {
    container.remove();
  }
};

window.openNooraniLeadersPreview = function() {
  const container = document.getElementById('teacherMainContent');
  if (!container) return;
  if (!hasNooraniAssessmentAccess()) { loadTeacherAssessmentsSection(container); return; }
  const today = getCurrentHijriDate();
  const monthOptions = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة']
    .map((name, index) => `<option value="${index + 1}" ${index + 1 === today.hijriMonth ? 'selected' : ''}>${name}</option>`).join('');
  const yearOptions = [today.hijriYear - 2, today.hijriYear - 1, today.hijriYear, today.hijriYear + 1]
    .map(year => `<option value="${year}" ${year === today.hijriYear ? 'selected' : ''}>${year}</option>`).join('');
  container.innerHTML = `
    <section class="teacher-assessment-screen" aria-labelledby="leadersPreviewTitle">
      <button class="teacher-inline-back" type="button" onclick="window.switchTeacherSection('assessments')">العودة إلى التقييم</button>
      <div class="teacher-assessment-heading compact"><div><p class="teacher-eyebrow">ترتيب التحصيل</p><h2 id="leadersPreviewTitle">الأوائل</h2><p>ترتيب طلاب الحلقة حسب مجموع درجات التقييمات المسجلة للفترة.</p></div></div>
      <div class="teacher-leaders-controls">
        <label class="teacher-inline-field"><span>المعلم</span><select id="leadersTeacherSelect" onchange="window.changeLeadersTeacher(this.value)">${teacherOptions()}</select></label>
        <label class="teacher-inline-field"><span>الفترة</span><select id="leadersPeriodMode" onchange="window.changeLeadersPeriod()"><option value="today">اليوم</option><option value="week">الأسبوع الحالي</option><option value="month">الشهر الحالي</option><option value="selectedMonth">شهر محدد</option><option value="custom">فترة مخصصة</option></select></label>
      </div>
      <div id="leadersSelectedMonthControls" class="teacher-leaders-period-extra" hidden>
        <label class="teacher-inline-field"><span>الشهر الهجري</span><select id="leadersMonthSelect" onchange="window.changeLeadersPeriod()">${monthOptions}</select></label>
        <label class="teacher-inline-field"><span>السنة الهجرية</span><select id="leadersMonthYear" onchange="window.changeLeadersPeriod()">${yearOptions}</select></label>
      </div>
      <div id="leadersCustomControls" class="teacher-leaders-period-extra" hidden>
        ${buildLeadersHijriRange('Start', today)}
        ${buildLeadersHijriRange('End', today)}
      </div>
      <div id="leadersPreviewContent" class="teacher-leaders-content"></div>
    </section>`;
  window.changeLeadersTeacher(getDefaultNooraniTeacherId());
};

window.changeLeadersPeriod = function() {
  const mode = document.getElementById('leadersPeriodMode')?.value;
  const selectedMonth = document.getElementById('leadersSelectedMonthControls');
  const custom = document.getElementById('leadersCustomControls');
  if (selectedMonth) selectedMonth.hidden = mode !== 'selectedMonth';
  if (custom) custom.hidden = mode !== 'custom';
  const teacherId = document.getElementById('leadersTeacherSelect')?.value;
  if (teacherId) loadNooraniLeaders(teacherId);
};

window.changeLeadersTeacher = function(teacherId) {
  const select = document.getElementById('leadersTeacherSelect');
  if (select) select.value = teacherId;
  window.changeLeadersPeriod();
};

window.openNooraniReportsPreview = function() {
  const container = document.getElementById('teacherMainContent');
  if (!container) return;
  if (!hasNooraniAssessmentAccess()) { loadTeacherAssessmentsSection(container); return; }
  container.innerHTML = `
    <section class="teacher-assessment-screen" aria-labelledby="reportsPreviewTitle">
      <button class="teacher-inline-back" type="button" onclick="window.switchTeacherSection('assessments')">العودة إلى التقييم</button>
      <div class="teacher-assessment-heading compact"><div><p class="teacher-eyebrow">المتابعة والإحصاء</p><h2 id="reportsPreviewTitle">ملخص الحلقة اليومي</h2><p>اختر المعلم والتاريخ الهجري لعرض ملخص تقييم طلابه لذلك اليوم.</p></div></div>
      <div class="teacher-reports-controls">
        <label class="teacher-inline-field"><span>المعلم</span><select id="reportsTeacherSelect" onchange="window.changeReportsTeacher(this.value)">${teacherOptions()}</select></label>
        <div class="teacher-hijri-picker">
          <select id="reportsDaySelect" onchange="window.changeReportsDate()" aria-label="اليوم"></select>
          <select id="reportsMonthSelect" onchange="window.changeReportsDate()" aria-label="الشهر"></select>
          <select id="reportsYearSelect" onchange="window.changeReportsDate()" aria-label="السنة"></select>
        </div>
      </div>
      <div id="reportsContentPanel" class="teacher-reports-content"></div>
    </section>`;
  populateReportsDatePickers();
  window.changeReportsTeacher(getDefaultNooraniTeacherId());
};

window.changeReportsTeacher = function(teacherId) {
  const select = document.getElementById('reportsTeacherSelect');
  if (select) select.value = teacherId;
  window.changeReportsDate();
};

window.changeReportsDate = function() {
  const teacherId = document.getElementById('reportsTeacherSelect')?.value;
  const day = document.getElementById('reportsDaySelect')?.value;
  const month = document.getElementById('reportsMonthSelect')?.value;
  const year = document.getElementById('reportsYearSelect')?.value;
  if (!teacherId || !day || !month || !year) return;
  const dateId = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  loadNooraniDailyClassSummary(teacherId, dateId);
};

window.saveSelectedNooraniPath = async function() {
  const studentId = document.getElementById('tracksStudentSelect')?.value;
  const pathId = document.getElementById('tracksPathSelect')?.value;
  const reason = document.getElementById('tracksChangeReason')?.value.trim() || '';
  const notice = document.getElementById('teacherPreviewNotice');
  if (!studentId || !pathId) {
    if (notice) notice.textContent = 'اختر الطالب والمسار أولا.';
    return;
  }
  try {
    if (notice) notice.textContent = 'جاري حفظ المسار...';
    const result = await window.updateStudentLearningPath(studentId, pathId, reason);
    const teacherId = document.getElementById('tracksTeacherSelect')?.value;
    const student = (nooraniStudentsByTeacher[teacherId] || []).find(item => item.id === studentId);
    if (student) {
      student.learningPath = pathId;
      student.learningPathName = getLearningPath(pathId).name;
    }
    window.changeTracksStudent(studentId);
    if (notice) notice.textContent = result.changed ? 'تم حفظ المسار وتسجيل التغيير.' : 'المسار المحدد هو المسار الحالي بالفعل.';
  } catch (error) {
    console.error('Error saving Noorani path:', error);
    if (notice) notice.textContent = error.message || 'تعذر حفظ المسار.';
  }
};

window.showPreviewNotice = function() {
  const notice = document.getElementById('teacherPreviewNotice');
  if (notice) notice.textContent = 'هذه معاينة واجهة فقط، وسيتم تفعيل الحفظ بعد اعتماد بنية المسارات.';
};

// Load Home Section
async function loadTeacherHomeSection(container, renderId = teacherSectionRenderId) {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  
  // Get monthly report from study-days-calendar.js
  const monthlyReport = getMonthlyReport(currentYear, currentMonth);
  
  // Calculate actual attendance days (for now, show total study days)
  // TODO: Get actual teacher attendance from database
  const totalStudyDays = monthlyReport.studyDaysCount;
  const attendedDays = totalStudyDays; // Placeholder - will be replaced with actual data
  
  // Get teacher ID and salary from settings
  const teacherId = sessionStorage.getItem('loggedInTeacher');
  let baseSalary = 3000; // Default salary
  let deductionPerDay = 100; // Default deduction per absent day
  let staffSettings = { workSchedule: { shiftMode: 'legacy' } };
  
  // Fetch actual salary from staffSettings
  try {
    staffSettings = await getStaffSettings(teacherId);
    console.log('📊 Settings loaded for teacher home:', staffSettings);
    baseSalary = getConfiguredBaseSalary(staffSettings);
    
    console.log('💰 Base salary:', baseSalary);
    deductionPerDay = Math.round(baseSalary / 30); // Calculate daily deduction
  } catch (error) {
    console.error('Error fetching salary:', error);
  }
  
  // Fetch incentives for current month
  // ⚠️ TEMPORARILY DISABLED - Under Development
  // تعطيل مؤقت - قيد التطوير
  let incentivesData = {
    total: 0,
    count: 0,
    incentives: [],
    automatic: { count: 0, total: 0 },
    manual: { count: 0, total: 0 }
  };
  
  // Incentives feature is under development
  // try {
  //   incentivesData = await getTeacherIncentivesForMonth(teacherId, currentYear, currentMonth);
  //   console.log('🎁 Incentives data loaded:', incentivesData);
  // } catch (error) {
  //   console.error('Error fetching incentives:', error);
  // }
  
  console.log('⚠️ Incentives feature temporarily disabled - Under development');
  
  // Fetch penalties (deductions) for current month
  let penaltiesData = {
    total: 0,
    late: { count: 0, total: 0 },
    earlyLeave: { count: 0, total: 0 },
    absent: { count: 0, total: 0 },
    byShift: {
      morning: { late: 0, earlyLeave: 0, absence: 0, total: 0 },
      asr: { late: 0, earlyLeave: 0, absence: 0, total: 0 }
    },
    shiftMode: staffSettings.workSchedule?.shiftMode || 'legacy',
    details: []
  };
  
  try {
    penaltiesData = await getMonthlyPenalties(teacherId, currentYear, currentMonth, staffSettings.workSchedule?.shiftMode);
    console.log('💰 Penalties data loaded:', penaltiesData);
  } catch (error) {
    console.error('Error fetching penalties:', error);
  }
  
  const totalDeductions = penaltiesData.total;
  const expectedSalary = baseSalary - totalDeductions + incentivesData.total;
  
  // Get month name in Arabic
  const monthNames = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  const currentMonthName = monthNames[currentMonth - 1];
  const dualShiftMode = staffSettings.workSchedule?.shiftMode === 'dual';
  const shiftSalaryBreakdownHTML = dualShiftMode ? ['morning', 'asr'].map(shiftId => {
    const label = shiftId === 'morning' ? 'الصباح' : 'العصر';
    const salary = getShiftSalary(staffSettings, shiftId);
    const deduction = Number(penaltiesData.byShift?.[shiftId]?.total) || 0;
    const expected = salary - deduction;
    return `
      <div class="shift-salary-summary-card" data-shift-salary="${shiftId}" data-base-salary="${salary}">
        <h4>الوردية ${label}</h4>
        <div class="shift-salary-summary-line"><span>الراتب الأساسي</span><div class="shift-salary-private-value"><div class="salary-amount" id="${shiftId}BaseSalaryAmount" data-value="${salary}"><span class="salary-hidden">●●●●●</span><span class="salary-visible" style="display:none">${salary.toLocaleString('ar-SA')} ريال</span></div><button type="button" class="shift-salary-toggle" onclick="toggleSalaryVisibility('${shiftId}BaseSalary')">إظهار</button></div></div>
        <div class="shift-salary-summary-line"><span>الخصميات</span><strong class="shift-salary-deductions">${deduction.toLocaleString('ar-SA')} ريال</strong></div>
        <div class="shift-salary-summary-line expected"><span>الراتب المتوقع</span><div class="shift-salary-private-value"><div class="salary-amount shift-salary-expected" id="${shiftId}ExpectedSalaryAmount" data-value="${expected}"><span class="salary-hidden">●●●●●</span><span class="salary-visible" style="display:none">${expected.toLocaleString('ar-SA')} ريال</span></div><button type="button" class="shift-salary-toggle" onclick="toggleSalaryVisibility('${shiftId}ExpectedSalary')">إظهار</button></div></div>
      </div>`;
  }).join('') : '';
  
  // Generate incentives HTML - Under Development
  // عرض بطاقة قيد التطوير
  const incentivesHTML = `
    <div class="salary-row">
      <div class="salary-item incentives under-development">
        <span class="salary-icon">🎁</span>
        <div class="salary-details">
          <div class="salary-label">الحوافز والمكافآت</div>
          <div class="salary-meta" style="color: #f59e0b; font-weight: 600;">
            <span style="font-size: 16px;">🔧</span> جاري تطوير هذه الخاصية
          </div>
          <div class="salary-meta" style="font-size: 11px; margin-top: 4px; color: #94a3b8;">
            سيتم تفعيلها قريباً بمنهجية جديدة
          </div>
        </div>
      </div>
    </div>
  `;

  if (renderId !== teacherSectionRenderId) {
    return;
  }
  
  container.innerHTML = `
    <div class="teacher-home-container">
      <!-- Monthly Statistics Section -->
      <div class="section-title">
        <span class="section-icon">📊</span>
        <h2>إحصائية الشهر الحالي</h2>
        <p class="section-subtitle">${currentMonthName} ${currentYear}</p>
      </div>
      
      <!-- Statistics Card -->
      <div class="teacher-stats-card animate-fade-in">
        <!-- Attendance Section -->
        <div class="stats-section attendance-section">
          <div class="stats-icon">✅</div>
          <div class="stats-content">
            <div class="stats-label">أيام الحضور الفعلية</div>
            <div class="stats-value attendance-value">${attendedDays}</div>
            <div class="stats-meta">من أصل ${totalStudyDays} يوم دراسة</div>
          </div>
        </div>
        
        <!-- Divider -->
        <div class="stats-divider"></div>
        
        <!-- Salary Section -->
        <div class="stats-section salary-section">
          <div class="salary-row">
            <div class="salary-item base-salary">
              <span class="salary-icon">💰</span>
              <div class="salary-details">
                <div class="salary-label">${dualShiftMode ? 'إجمالي الراتب الأساسي' : staffSettings.workSchedule?.shiftMode === 'morning' ? 'الراتب الأساسي · الصباح' : 'الراتب الأساسي'}</div>
                <div class="salary-amount-wrapper">
                  <div class="salary-amount" id="baseSalaryAmount" data-value="${baseSalary}">
                    <span class="salary-hidden">●●●●●</span>
                    <span class="salary-visible" style="display: none;">${baseSalary.toLocaleString('ar-SA')} ريال</span>
                  </div>
                  <button class="salary-toggle-btn" onclick="toggleSalaryVisibility('baseSalary')" title="إظهار/إخفاء">
                    <svg id="baseSalaryEyeIcon" class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
          ${dualShiftMode ? `<div class="shift-salary-summary-grid">${shiftSalaryBreakdownHTML}</div>` : ''}
          
          <div class="salary-row">
            <div class="salary-item deductions ${totalDeductions > 0 ? 'clickable' : ''}" ${totalDeductions > 0 ? `onclick="window.openPenaltiesBottomSheet(${JSON.stringify(penaltiesData).replace(/"/g, '&quot;')}, '${currentMonthName}')"` : ''}>
              <span class="salary-icon">📉</span>
              <div class="salary-details">
                <div class="salary-label">الخصومات الحالية</div>
                <div class="salary-amount deduction-amount">${totalDeductions.toLocaleString('ar-SA')} ريال</div>
                ${totalDeductions > 0 ? `
                  <div class="salary-meta">
                    ${penaltiesData.late.count > 0 ? `${penaltiesData.late.count} تأخير` : ''}
                    ${penaltiesData.late.count > 0 && (penaltiesData.earlyLeave.count > 0 || penaltiesData.absent.count > 0) ? ' • ' : ''}
                    ${penaltiesData.earlyLeave.count > 0 ? `${penaltiesData.earlyLeave.count} خروج مبكر` : ''}
                    ${penaltiesData.earlyLeave.count > 0 && penaltiesData.absent.count > 0 ? ' • ' : ''}
                    ${penaltiesData.absent.count > 0 ? `${penaltiesData.absent.count} غياب` : ''}
                  </div>
                ` : '<div class="salary-meta">لا توجد خصومات</div>'}
              </div>
              ${totalDeductions > 0 ? '<span class="salary-arrow">◀</span>' : ''}
            </div>
          </div>
          
          ${incentivesHTML}
          
          <!-- Expected Salary Highlight -->
          <div class="salary-row expected-salary-row">
            <div class="salary-item expected-salary">
              <span class="salary-icon">✅</span>
              <div class="salary-details">
                <div class="salary-label">الراتب المتوقع</div>
                <div class="salary-amount-wrapper">
                  <div class="salary-amount expected-amount" id="expectedSalaryAmount" data-value="${expectedSalary}">
                    <span class="salary-hidden">●●●●●</span>
                    <span class="salary-visible" style="display: none;">${expectedSalary.toLocaleString('ar-SA')} ريال</span>
                  </div>
                  <button class="salary-toggle-btn" onclick="toggleSalaryVisibility('expectedSalary')" title="إظهار/إخفاء">
                    <svg id="expectedSalaryEyeIcon" class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <!-- Month Details Info -->
      <div class="month-details-info">
        <div class="info-pill">
          <span class="info-icon">📅</span>
          <span class="info-text">${monthlyReport.totalDays} يوم في الشهر</span>
        </div>
        <div class="info-pill">
          <span class="info-icon">🏖️</span>
          <span class="info-text">${monthlyReport.weekendsCount} إجازة أسبوعية</span>
        </div>
        <div class="info-pill">
          <span class="info-icon">🎉</span>
          <span class="info-text">${monthlyReport.officialHolidaysCount} إجازة رسمية</span>
        </div>
      </div>
      
      <!-- Attendance Record Section -->
      <div class="section-title" style="margin-top: 40px;">
        <span class="section-icon">📄</span>
        <h2>سجل الحضور الشهري</h2>
      </div>
      
      <!-- Attendance Record Button -->
      <button class="attendance-record-btn" onclick="window.openAttendanceRecordModal('${currentMonthName}', ${currentYear}, ${currentMonth})">
        <div class="btn-icon">📅</div>
        <div class="btn-content">
          <div class="btn-title">استعراض جدول حضور الشهر الحالي</div>
          <div class="btn-subtitle">عرض تفاصيل الحضور والانصراف</div>
        </div>
        <div class="btn-arrow">◀</div>
      </button>
    </div>
  `;
  
  // ✅ Update penalties card if data is already available from global listener
  if (window.currentPenaltiesData) {
    console.log('♻️ Updating card with pre-loaded penalties data:', window.currentPenaltiesData);
    updatePenaltiesCard(window.currentPenaltiesData);
  }
  
  // ============================================
  // Setup Real-time Listener for Attendance Changes
  // ============================================
  const monthStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
  
  // Stop previous listener if exists
  if (window.teacherAttendanceListener) {
    window.teacherAttendanceListener();
    window.teacherAttendanceListener = null;
  }
  
  // Create real-time listener for attendance changes
  const attendanceQuery = query(
    collection(db, 'teacherAttendance'),
    where('teacherId', '==', teacherId),
    where('date', '>=', `${monthStr}-01`),
    where('date', '<=', `${monthStr}-31`)
  );
  
  window.teacherAttendanceListener = onSnapshot(attendanceQuery, async (snapshot) => {
    console.log('🔄 Attendance changed! Snapshot size:', snapshot.size);
    
    // Recalculate penalties
    const updatedPenalties = await getMonthlyPenalties(teacherId, currentYear, currentMonth, staffSettings.workSchedule?.shiftMode);
    console.log('📊 Updated penalties:', updatedPenalties);
    
    const updatedTotalDeductions = updatedPenalties.total;
    const updatedExpectedSalary = baseSalary - updatedTotalDeductions + incentivesData.total;
    
    // Update deductions card
    const deductionsCard = container.querySelector('.salary-item.deductions');
    if (deductionsCard) {
      console.log('✅ Found deductions card, updating...');
      const isClickable = updatedTotalDeductions > 0;
      
      // Update classes
      if (isClickable) {
        deductionsCard.classList.add('clickable');
      } else {
        deductionsCard.classList.remove('clickable');
      }
      
      // Update onclick
      if (isClickable) {
        deductionsCard.onclick = function() {
          window.openPenaltiesBottomSheet(updatedPenalties, currentMonthName);
        };
      } else {
        deductionsCard.onclick = null;
      }
      
      // Update HTML content
      deductionsCard.innerHTML = `
        <span class="salary-icon">📉</span>
        <div class="salary-details">
          <div class="salary-label">الخصومات الحالية</div>
          <div class="salary-amount deduction-amount">${updatedTotalDeductions.toLocaleString('ar-SA')} ريال</div>
          ${updatedTotalDeductions > 0 ? `
            <div class="salary-meta">
              ${updatedPenalties.late.count > 0 ? `${updatedPenalties.late.count} تأخير` : ''}
              ${updatedPenalties.late.count > 0 && (updatedPenalties.earlyLeave.count > 0 || updatedPenalties.absent.count > 0) ? ' • ' : ''}
              ${updatedPenalties.earlyLeave.count > 0 ? `${updatedPenalties.earlyLeave.count} خروج مبكر` : ''}
              ${updatedPenalties.earlyLeave.count > 0 && updatedPenalties.absent.count > 0 ? ' • ' : ''}
              ${updatedPenalties.absent.count > 0 ? `${updatedPenalties.absent.count} غياب` : ''}
            </div>
          ` : '<div class="salary-meta">لا توجد خصومات</div>'}
        </div>
        ${updatedTotalDeductions > 0 ? '<span class="salary-arrow">◀</span>' : ''}
      `;
      
      console.log('✅ Deductions card updated with total:', updatedTotalDeductions, 'SAR');
    } else {
      console.warn('⚠️ Deductions card not found in DOM!');
    }
    
    // Update expected salary
    const expectedSalaryAmount = container.querySelector('.salary-item.expected-salary .expected-amount');
    if (expectedSalaryAmount) {
      const expectedSalaryVisible = expectedSalaryAmount.querySelector('.salary-visible');
      if (expectedSalaryVisible) {
        expectedSalaryVisible.textContent = `${updatedExpectedSalary.toLocaleString('ar-SA')} ريال`;
      }
      // Update data-value attribute for reference
      expectedSalaryAmount.setAttribute('data-value', updatedExpectedSalary);
      console.log('✅ Expected salary updated:', updatedExpectedSalary, 'SAR');
    } else {
      console.warn('⚠️ Expected salary element not found in DOM!');
    }
    
    console.log('✅ Real-time penalties update completed!');
  }, (error) => {
    console.error('❌ Error in attendance listener:', error);
  });
}

// ============================================
// Open Incentives Bottom Sheet with Details
// ============================================
window.openIncentivesBottomSheet = function(incentivesData, monthName) {
  console.log('🎁 Opening incentives bottom sheet:', incentivesData);
  
  // Create overlay
  const overlay = document.createElement('div');
  overlay.className = 'bottom-sheet-overlay';
  overlay.onclick = function() {
    closeIncentivesBottomSheet();
  };
  
  // Create bottom sheet
  const bottomSheet = document.createElement('div');
  bottomSheet.className = 'incentives-bottom-sheet';
  bottomSheet.id = 'incentivesBottomSheet';
  
  // Generate incentive items HTML
  let incentivesListHTML = '';
  
  if (incentivesData.incentives && incentivesData.incentives.length > 0) {
    incentivesData.incentives.forEach(incentive => {
      const isAutomatic = incentive.type === 'automatic';
      const typeLabel = isAutomatic ? 'تلقائي' : 'يدوي';
      const typeClass = isAutomatic ? 'automatic' : 'manual';
      const iconLabel = isAutomatic ? '⚡' : '✍️';
      
      // Format date
      let dateDisplay = '';
      if (incentive.createdAt && incentive.createdAt.toDate) {
        const date = incentive.createdAt.toDate();
        dateDisplay = date.toLocaleDateString('ar-SA', { 
          year: 'numeric', 
          month: 'long', 
          day: 'numeric' 
        });
      }
      
      incentivesListHTML += `
        <div class="incentive-item ${typeClass}">
          <div class="incentive-item-header">
            <div class="incentive-type-badge">
              <span class="badge-icon">${iconLabel}</span>
              <span class="badge-text">${typeLabel}</span>
            </div>
            <div class="incentive-amount">+${incentive.amount.toLocaleString('ar-SA')} ريال</div>
          </div>
          <div class="incentive-item-body">
            <div class="incentive-reason">${incentive.reason || incentive.incentiveName || 'حافز'}</div>
            ${dateDisplay ? `<div class="incentive-date">${dateDisplay}</div>` : ''}
            ${incentive.grantedByName ? `<div class="incentive-granted-by">منحها: ${incentive.grantedByName}</div>` : ''}
          </div>
        </div>
      `;
    });
  } else {
    incentivesListHTML = `
      <div class="no-incentives-message">
        <div class="no-incentives-icon">🎁</div>
        <div class="no-incentives-text">لا توجد حوافز في الشهر الحالي</div>
      </div>
    `;
  }
  
  bottomSheet.innerHTML = `
    <div class="bottom-sheet-header">
      <div class="bottom-sheet-handle"></div>
      <h3 class="bottom-sheet-title">الحوافز والمكافآت - ${monthName}</h3>
      <button class="bottom-sheet-close" onclick="closeIncentivesBottomSheet()">✕</button>
    </div>
    
    <div class="bottom-sheet-summary">
      <div class="summary-card total">
        <div class="summary-label">إجمالي الحوافز</div>
        <div class="summary-value">${incentivesData.total.toLocaleString('ar-SA')} ريال</div>
        <div class="summary-count">${incentivesData.count} حافز</div>
      </div>
      
      ${incentivesData.automatic.count > 0 ? `
        <div class="summary-card automatic">
          <div class="summary-label">⚡ حوافز تلقائية</div>
          <div class="summary-value">${incentivesData.automatic.total.toLocaleString('ar-SA')} ريال</div>
          <div class="summary-count">${incentivesData.automatic.count} حافز</div>
        </div>
      ` : ''}
      
      ${incentivesData.manual.count > 0 ? `
        <div class="summary-card manual">
          <div class="summary-label">✍️ حوافز يدوية</div>
          <div class="summary-value">${incentivesData.manual.total.toLocaleString('ar-SA')} ريال</div>
          <div class="summary-count">${incentivesData.manual.count} حافز</div>
        </div>
      ` : ''}
    </div>
    
    <div class="bottom-sheet-content">
      <h4 class="content-title">تفاصيل الحوافز</h4>
      <div class="incentives-list">
        ${incentivesListHTML}
      </div>
    </div>
  `;
  
  // Add to DOM
  document.body.appendChild(overlay);
  document.body.appendChild(bottomSheet);
  
  // Trigger animation after a small delay
  setTimeout(() => {
    overlay.classList.add('active');
    bottomSheet.classList.add('active');
  }, 10);
};

// Close Incentives Bottom Sheet
window.closeIncentivesBottomSheet = function() {
  const overlay = document.querySelector('.bottom-sheet-overlay');
  const bottomSheet = document.getElementById('incentivesBottomSheet');
  
  if (overlay) {
    overlay.classList.remove('active');
    setTimeout(() => overlay.remove(), 300);
  }
  
  if (bottomSheet) {
    bottomSheet.classList.remove('active');
    setTimeout(() => bottomSheet.remove(), 300);
  }
};

// ============================================
// Open Penalties Bottom Sheet with Details
// ============================================
window.openPenaltiesBottomSheet = function(penaltiesData, monthName) {
  console.log('💰 Opening penalties bottom sheet:', penaltiesData);
  
  // Create overlay
  const overlay = document.createElement('div');
  overlay.className = 'bottom-sheet-overlay';
  overlay.onclick = function() {
    closePenaltiesBottomSheet();
  };
  
  // Create bottom sheet
  const bottomSheet = document.createElement('div');
  bottomSheet.className = 'incentives-bottom-sheet penalties-bottom-sheet';
  bottomSheet.id = 'penaltiesBottomSheet';
  
  // Generate summary HTML
  const summaryHTML = `
    <div class="summary-cards">
      ${penaltiesData.late.count > 0 ? `
        <div class="summary-card late-card">
          <div class="summary-icon">⏰</div>
          <div class="summary-content">
            <div class="summary-label">التأخير</div>
            <div class="summary-value">${penaltiesData.late.count} مرة</div>
            <div class="summary-amount">-${penaltiesData.late.total.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
      ` : ''}
      
      ${penaltiesData.earlyLeave.count > 0 ? `
        <div class="summary-card early-leave-card">
          <div class="summary-icon">🚪</div>
          <div class="summary-content">
            <div class="summary-label">الخروج المبكر</div>
            <div class="summary-value">${penaltiesData.earlyLeave.count} مرة</div>
            <div class="summary-amount">-${penaltiesData.earlyLeave.total.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
      ` : ''}
      
      ${penaltiesData.absent.count > 0 ? `
        <div class="summary-card absent-card">
          <div class="summary-icon">❌</div>
          <div class="summary-content">
            <div class="summary-label">الغياب</div>
            <div class="summary-value">${penaltiesData.absent.count} يوم</div>
            <div class="summary-amount">-${penaltiesData.absent.total.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  const shiftBreakdownHTML = penaltiesData.shiftMode === 'dual' ? `
    <div class="penalty-shift-breakdown">
      <h4>تفصيل الخصميات حسب الوردية</h4>
      ${['morning', 'asr'].map(shiftId => {
        const label = shiftId === 'morning' ? 'الصباح' : 'العصر';
        const breakdown = penaltiesData.byShift?.[shiftId] || { late: 0, earlyLeave: 0, absence: 0, total: 0 };
        return `<div class="penalty-shift-breakdown-row"><strong>${label}</strong><span>تأخير ${breakdown.late} ريال</span><span>خروج ${breakdown.earlyLeave} ريال</span><span>غياب ${breakdown.absence} ريال</span><b>الإجمالي ${breakdown.total} ريال</b></div>`;
      }).join('')}
    </div>` : '';
  
  bottomSheet.innerHTML = `
    <div class="bottom-sheet-header">
      <h3>📉 تفاصيل الخصميات - ${monthName}</h3>
      <button class="close-sheet-btn" onclick="closePenaltiesBottomSheet()">✕</button>
    </div>
    
    <div class="bottom-sheet-body">
      <div class="incentives-summary penalties-summary">
        <div class="summary-row">
          <span class="summary-label">إجمالي الخصميات</span>
          <span class="summary-value penalties-total">-${penaltiesData.total.toLocaleString('ar-SA')} ريال</span>
        </div>
      </div>
      
      ${summaryHTML}
      ${shiftBreakdownHTML}
      
      <div class="incentives-note">
        <span class="note-icon">ℹ️</span>
        <span class="note-text">الخصميات يتم احتسابها تلقائياً بناءً على سياسة الحضور والانصراف</span>
      </div>
    </div>
  `;
  
  // Add to DOM
  document.body.appendChild(overlay);
  document.body.appendChild(bottomSheet);
  
  // Trigger animation after a small delay
  setTimeout(() => {
    overlay.classList.add('active');
    bottomSheet.classList.add('active');
  }, 10);
};

// Close Penalties Bottom Sheet
window.closePenaltiesBottomSheet = function() {
  const overlay = document.querySelector('.bottom-sheet-overlay');
  const bottomSheet = document.getElementById('penaltiesBottomSheet');
  
  if (overlay) {
    overlay.classList.remove('active');
    setTimeout(() => overlay.remove(), 300);
  }
  
  if (bottomSheet) {
    bottomSheet.classList.remove('active');
    setTimeout(() => bottomSheet.remove(), 300);
  }
};

// Toggle Salary Visibility (Hide/Show)
window.toggleSalaryVisibility = function(salaryType) {
  const amountElement = document.getElementById(`${salaryType}Amount`);
  const eyeIcon = document.getElementById(`${salaryType}EyeIcon`);
  
  if (!amountElement) return;
  
  const hiddenElement = amountElement.querySelector('.salary-hidden');
  const visibleElement = amountElement.querySelector('.salary-visible');
  
  if (!hiddenElement || !visibleElement) return;
  
  // Toggle visibility
  const isCurrentlyHidden = hiddenElement.style.display !== 'none';
  
  if (isCurrentlyHidden) {
    // Show the amount
    hiddenElement.style.display = 'none';
    visibleElement.style.display = 'inline';
    
    // Change eye icon to "eye-off" (crossed eye)
    if (eyeIcon) {
      eyeIcon.innerHTML = `
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
        <line x1="1" y1="1" x2="23" y2="23"></line>
      `;
    }
  } else {
    // Hide the amount
    hiddenElement.style.display = 'inline';
    visibleElement.style.display = 'none';
    
    // Change eye icon back to normal
    if (eyeIcon) {
      eyeIcon.innerHTML = `
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      `;
    }
  }
};

// Open Attendance Record Modal
window.openAttendanceRecordModal = function(monthName, year, month, overrideStaffId = null) {
  // ✅ إيقاف أي listeners قديمة قبل فتح المودل الجديد
  cleanupAttendanceModalListeners();
  
  // Show modal
  const modal = document.createElement('div');
  modal.className = overrideStaffId
    ? 'attendance-modal attendance-report-modal'
    : 'attendance-modal';
  
  // Store staffId for this modal session
  window._currentModalStaffId = overrideStaffId;
  
  console.log('🔵 Opening attendance modal for staffId:', overrideStaffId);
  
  // Generate month options
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth() + 1;
  
  const monthNames = [
    '', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  
  // Generate options for past 6 months and next 6 months
  let monthOptions = '';
  for (let i = -6; i <= 6; i++) {
    const targetDate = new Date(currentYear, currentMonth - 1 + i, 1);
    const targetYear = targetDate.getFullYear();
    const targetMonth = targetDate.getMonth() + 1;
    const targetMonthName = monthNames[targetMonth];
    const selected = (targetYear === year && targetMonth === month) ? 'selected' : '';
    monthOptions += `<option value="${targetYear}-${targetMonth}" ${selected}>${targetMonthName} ${targetYear}</option>`;
  }
  
  modal.innerHTML = `
    <div class="attendance-modal-overlay" onclick="closeAttendanceModal()"></div>
    <div class="attendance-modal-content">
      <div class="attendance-modal-header">
        <div class="modal-header-info">
          <h3>📄 سجل الحضور الشهري</h3>
          <div class="attendance-month-filter">
            <label for="attendance-month-selector">📅 الشهر:</label>
            <select id="attendance-month-selector" onchange="changeAttendanceMonth(this.value)">
              ${monthOptions}
            </select>
            ${sessionStorage.getItem('loggedInAdmin') === 'true' ? 
              '<button class="enable-selection-btn" onclick="toggleBulkSelectionMode()">تحديد متعدد</button>' 
              : ''}
          </div>
        </div>
        <button class="modal-close-btn" onclick="closeAttendanceModal()">✕</button>
      </div>
      
      <div class="attendance-modal-body">
        <!-- Loading Skeleton -->
        <div class="attendance-loading">
          <div class="skeleton-table">
            <div class="skeleton-row skeleton-header"></div>
            ${Array(5).fill(0).map(() => '<div class="skeleton-row"></div>').join('')}
          </div>
          <div class="skeleton-text">جاري تحميل بيانات الحضور...</div>
        </div>
        
        <!-- Table Container (will be filled with data) -->
        <div class="attendance-table-container" style="display: none;"></div>
      </div>
      
      <div class="attendance-modal-footer">
        <button class="modal-action-btn print-btn" onclick="window.print()">
          <span>🖨️</span> طباعة
        </button>
        <button class="modal-action-btn pdf-btn" onclick="downloadAttendancePDF()">
          <span>📥</span> تحميل PDF
        </button>
        <button class="modal-action-btn close-btn" onclick="closeAttendanceModal()">
          إغلاق
        </button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Trigger animation
  setTimeout(() => {
    modal.classList.add('show');
  }, 10);
  
  // Load attendance data
  setTimeout(() => {
    loadAttendanceData(year, month, overrideStaffId);
  }, 500);
};

// Change Attendance Month
window.changeAttendanceMonth = function(value) {
  const [year, month] = value.split('-').map(Number);
  const overrideStaffId = window._currentModalStaffId;
  const monthNames = [
    '', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  const monthName = monthNames[month];
  
  console.log('📅 Changing month to:', month, year, 'for staffId:', overrideStaffId);
  
  // ✅ Exit selection mode if active
  if (window._bulkSelectionModeActive) {
    exitBulkSelectionMode();
  }
  
  // ✅ إيقاف الـ listeners القديمة قبل تحميل الشهر الجديد
  cleanupAttendanceModalListeners();
  
  // Show loading state
  const tableContainer = document.querySelector('.attendance-table-container');
  const loadingDiv = document.querySelector('.attendance-loading');
  
  if (tableContainer && loadingDiv) {
    tableContainer.style.display = 'none';
    tableContainer.innerHTML = '';
    loadingDiv.style.display = 'block';
  }
  
  // Reload data for new month
  setTimeout(() => {
    loadAttendanceData(year, month, overrideStaffId);
  }, 300);
};

// Close Attendance Modal
window.closeAttendanceModal = function() {
  console.log('🔴 Closing attendance modal and cleaning up listeners...');
  
  // ✅ إيقاف جميع الـ listeners قبل إغلاق المودل
  cleanupAttendanceModalListeners();
  
  // ✅ Exit bulk selection mode if active
  if (window._bulkSelectionModeActive) {
    window._bulkSelectionModeActive = false;
    window._bulkPenaltySelections.clear();
    
    // Remove floating bar
    const floatingBar = document.getElementById('penalty-floating-bar');
    if (floatingBar) {
      floatingBar.remove();
    }
    
    // Remove loading overlay if exists
    const loadingOverlay = document.getElementById('bulk-action-loading');
    if (loadingOverlay) {
      loadingOverlay.remove();
    }
  }
  
  const modal = document.querySelector('.attendance-modal');
  if (modal) {
    modal.classList.remove('show');
    setTimeout(() => {
      modal.remove();
      // Clear modal staff ID and name
      window._currentModalStaffId = null;
      window.currentStaffName = null;
      
      console.log('✅ Modal closed and all data cleared');
    }, 300);
  }
};

// ✅ تنظيف شامل لجميع الـ listeners الخاصة بالمودل
function cleanupAttendanceModalListeners() {
  console.log('🧹 Cleaning up attendance modal listeners...');
  
  // إيقاف penalties listener إذا كان موجود
  if (typeof unsubscribePenalties === 'function') {
    console.log('  ↳ Stopping penalties listener');
    unsubscribePenalties();
    unsubscribePenalties = null;
  }
  
  // إيقاف attendance listener إذا كان موجود
  if (window.teacherAttendanceListener && typeof window.teacherAttendanceListener === 'function') {
    console.log('  ↳ Stopping attendance listener');
    window.teacherAttendanceListener();
    window.teacherAttendanceListener = null;
  }
  
  // مسح أي listeners عامة أخرى مرتبطة بالمودل
  if (window.attendanceModalListeners && Array.isArray(window.attendanceModalListeners)) {
    console.log('  ↳ Stopping', window.attendanceModalListeners.length, 'additional listeners');
    window.attendanceModalListeners.forEach(unsubscribe => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    });
    window.attendanceModalListeners = [];
  }
  
  console.log('✅ All listeners cleaned up');
};

// ✅ Refresh Attendance Modal (تحديث البيانات دون إعادة فتح)
window.refreshAttendanceModal = async function() {
  console.log('🔄 Refreshing attendance modal data...');
  
  // التحقق من وجود modal مفتوح
  const modal = document.querySelector('.attendance-modal');
  if (!modal) {
    console.warn('⚠️ No modal found to refresh');
    return;
  }
  
  // الحصول على البيانات المخزنة
  const teacherId = window._currentModalStaffId || sessionStorage.getItem('loggedInTeacher');
  const monthSelector = document.getElementById('attendance-month-selector');
  
  if (!monthSelector) {
    console.warn('⚠️ Cannot find attendance-month-selector');
    return;
  }
  
  // القيمة بصيغة "YYYY-MM"
  const [selectedYear, selectedMonth] = monthSelector.value.split('-').map(Number);
  
  console.log('📅 Reloading data for:', { teacherId, year: selectedYear, month: selectedMonth });
  
  // ✅ إظهار loading state
  const tableContainer = modal.querySelector('.attendance-table-container');
  const loadingDiv = modal.querySelector('.attendance-loading');
  
  if (tableContainer && loadingDiv) {
    // إخفاء الجدول وإظهار loading
    tableContainer.style.display = 'none';
    loadingDiv.style.display = 'block';
    
    try {
      // إعادة تحميل البيانات
      await loadAttendanceData(selectedYear, selectedMonth, teacherId);
      console.log('✅ Attendance modal refreshed successfully');
    } catch (error) {
      console.error('❌ Error refreshing modal:', error);
      // إظهار الجدول مرة أخرى في حالة الخطأ
      tableContainer.style.display = 'block';
      loadingDiv.style.display = 'none';
      throw error;
    }
  } else {
    await loadAttendanceData(selectedYear, selectedMonth, teacherId);
    console.log('✅ Attendance modal refreshed successfully');
  }
};

// Format Gregorian Date (YYYY-MM-DD to readable format)
function formatGregorianDate(dateStr) {
  if (!dateStr) return '—';
  
  const [year, month, day] = dateStr.split('-');
  const monthNames = [
    '', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  
  return `${parseInt(day)} ${monthNames[parseInt(month)]} ${year}`;
}

// Load Attendance Data
async function loadAttendanceData(year, month, overrideStaffId = null) {
  try {
    // Use override staffId if provided (from admin), otherwise use session storage
    const teacherId = overrideStaffId || sessionStorage.getItem('loggedInTeacher');
    
    // Get all working days in month (excluding weekends only)
    const allWorkingDays = getAllWorkingDaysInMonth(year, month);
    
    // Fetch staff settings for shift times
    const settings = await getStaffSettings(teacherId);
    if (settings.workSchedule?.shiftMode === 'morning' || settings.workSchedule?.shiftMode === 'dual') {
      await loadMultiShiftAttendanceData(year, month, teacherId, settings);
      return;
    }
    
    // Fetch actual attendance records from Firestore
    // Using document IDs instead of query to avoid composite index requirement
    const attendanceMap = {};
    
    // Fetch records in parallel
    const fetchPromises = allWorkingDays.map(async (day) => {
      const date = day.date;
      const docId = `${teacherId}_${date}`;
      try {
        const docRef = doc(db, 'teacherAttendance', docId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          attendanceMap[date] = docSnap.data();
        }
      } catch (error) {
        console.warn(`Could not fetch attendance for ${date}:`, error);
      }
    });
    
    await Promise.all(fetchPromises);
    
    // Get prayer times for each day to calculate shift times
    const attendanceRecords = await Promise.all(allWorkingDays.map(async (day) => {
      const date = day.date; // Format: YYYY-MM-DD
      const dayInfo = day.dayInfo;
      const record = attendanceMap[date];
      
      // Get prayer times for this specific day
      const prayerTimes = await getPrayerTimesLocal(date);
      // Calculate shift times based on settings
      let shiftStart = '—';
      let shiftEnd = '—';
      shiftStart = await calculateShiftStart(prayerTimes, teacherId, date);
      shiftEnd = await calculateShiftEnd(prayerTimes, teacherId, date);
      
      // Build record based on status
      if (!record) {
        // Check if it's an official holiday
        if (dayInfo.isOfficialHoliday) {
          // Official holiday - no attendance required
          return {
            date,
            dayName: dayInfo.dayNameArabic,
            gregorianDate: dayInfo.gregorianDate,
            shiftStart: '—',
            shiftEnd: '—',
            status: 'holiday',
            actualArrival: '—',
            actualLeave: '—',
            lateDeduction: 0,
            earlyLeaveDeduction: 0,
            absenceDeduction: 0,
            notes: `إجازة ${dayInfo.holidayInfo?.name || 'رسمية'} 🎉`,
            isHoliday: true
          };
        }
        
        // No record found - not registered
        return {
          date,
          dayName: dayInfo.dayNameArabic,
          gregorianDate: dayInfo.gregorianDate,
          shiftStart,
          shiftEnd,
          status: 'not-registered',
          actualArrival: '—',
          actualLeave: '—',
          lateDeduction: 0,
          earlyLeaveDeduction: 0,
          absenceDeduction: 0,
          notes: 'لم يتم التسجيل'
        };
      } else if (record.status === 'absent') {
        // Absent record - check if annual vacation
        const isAnnualVacation = record.isAnnualVacation || false;
        
        return {
          date,
          dayName: dayInfo.dayNameArabic,
          gregorianDate: dayInfo.gregorianDate,
          shiftStart,
          shiftEnd,
          status: isAnnualVacation ? 'annual-vacation' : 'absent',
          actualArrival: isAnnualVacation ? '🏖' : 'غائب',
          actualLeave: '—',
          lateDeduction: 0,
          earlyLeaveDeduction: 0,
          absenceDeduction: record.absenceDeduction || 0,
          absenceDeductionOriginal: record.absenceDeductionOriginal || 0,
          absenceApprovalStatus: record.absenceApprovalStatus,
          notes: isAnnualVacation ? '🏖 إجازة سنوية معتمدة' : (record.absentReason || 'غياب بدون عذر'),
          isAnnualVacation: isAnnualVacation
        };
      } else {
        // Present record
        const checkInTime = record.checkInTime ? new Date(record.checkInTime.seconds * 1000).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
        const checkOutTime = record.checkOutTime ? new Date(record.checkOutTime.seconds * 1000).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
        
        // 🔍 Debug: Check late deduction value
        if (record.lateDeduction !== undefined && record.lateDeduction !== 0) {
          console.log(`📊 [${date}] Late deduction found:`, record.lateDeduction, 'ریال');
        }
        
        return {
          date,
          dayName: dayInfo.dayNameArabic,
          gregorianDate: dayInfo.gregorianDate,
          shiftStart,
          shiftEnd,
          status: 'present',
          actualArrival: checkInTime,
          actualLeave: checkOutTime,
          lateDeduction: record.lateDeduction || 0,
          lateDeductionOriginal: record.lateDeductionOriginal || 0,
          lateApprovalStatus: record.lateApprovalStatus,
          earlyLeaveDeduction: record.earlyLeaveDeduction || 0,
          earlyLeaveDeductionOriginal: record.earlyLeaveDeductionOriginal || 0,
          earlyLeaveApprovalStatus: record.earlyLeaveApprovalStatus,
          absenceDeduction: 0,
          absenceDeductionOriginal: 0,
          absenceApprovalStatus: record.absenceApprovalStatus,
          notes: record.checkInNotes || record.checkOutNotes || '—'
        };
      }
    }));
  
    // Calculate summary (excluding pardoned penalties)
    const absences = attendanceRecords.filter(r => r.status === 'absent').length;
    const absenceDeductions = attendanceRecords.reduce((sum, r) => {
      if (r.absenceApprovalStatus === 'pardoned') return sum;
      return sum + r.absenceDeduction;
    }, 0);
    const lateDeductions = attendanceRecords.reduce((sum, r) => {
      if (r.lateApprovalStatus === 'pardoned') return sum;
      return sum + r.lateDeduction;
    }, 0);
    
    // 🔍 Debug: Print summary
    console.log(`📊 Monthly Summary for ${teacherId}:`);
    console.log(`   - Total records: ${attendanceRecords.length}`);
    console.log(`   - Present days: ${attendanceRecords.filter(r => r.status === 'present').length}`);
    console.log(`   - Late deductions: ${lateDeductions} ریال`);
    console.log(`   - Records with late penalties:`, attendanceRecords.filter(r => r.lateDeduction > 0).map(r => ({ date: r.date, amount: r.lateDeduction })));
    const earlyLeaveDeductions = attendanceRecords.reduce((sum, r) => {
      if (r.earlyLeaveApprovalStatus === 'pardoned') return sum;
      return sum + r.earlyLeaveDeduction;
    }, 0);
    const totalDeductions = absenceDeductions + lateDeductions + earlyLeaveDeductions;
    
    // Get salary from staffSettings - handle both object and number formats
    let baseSalary = 3000;
    if (settings.salary && typeof settings.salary === 'object') {
      baseSalary = settings.salary.monthlySalary || 3000;
    } else if (typeof settings.salary === 'number') {
      baseSalary = settings.salary;
    }
    
    console.log('💰 Salary in monthly report:', baseSalary);
    const expectedSalary = baseSalary - totalDeductions;
  
    // Build table HTML
    const tableHTML = `
      <div class="table-wrapper">
        <table class="attendance-table keep-table">
          <thead>
            <tr>
              <th>اليوم والتاريخ</th>
              <th>بداية الدوام</th>
              <th>وقت الحضور</th>
              <th>خصمية التأخير</th>
              <th>نهاية الدوام</th>
              <th>وقت الخروج</th>
              <th>خصمية الخروج المبكر</th>
              <th>الملاحظات</th>
            </tr>
          </thead>
          <tbody>
            ${attendanceRecords.map(record => {
              // Check if we're in admin mode (for penalty actions)
              const isAdminMode = sessionStorage.getItem('loggedInAdmin') === 'true';
              
              // Determine styling based on status and approval
              let rowClass = '';
              if (record.status === 'annual-vacation') {
                rowClass = 'annual-vacation-row';
              } else if (record.status === 'absent') {
                rowClass = record.absenceApprovalStatus === 'pardoned' ? 'penalty-pardoned' : 'absent-row';
              } else if (record.status === 'not-registered') {
                rowClass = 'not-registered-row';
              } else if (record.status === 'holiday') {
                rowClass = 'holiday-row';
              }
              
              const arrivalClass = record.status === 'absent' ? 'absent-cell' : 
                                  record.status === 'annual-vacation' ? 'vacation-cell' :
                                  record.lateDeduction > 0 ? 'late' : '';
              const leaveClass = record.earlyLeaveDeduction > 0 ? 'early' : '';
              
              // Penalty cell classes based on approval status
              const latePenaltyClass = record.lateApprovalStatus === 'pardoned' ? 'penalty-pardoned' : 
                                       record.lateDeduction > 0 ? 'penalty-approved' : '';
              const earlyPenaltyClass = record.earlyLeaveApprovalStatus === 'pardoned' ? 'penalty-pardoned' : 
                                        record.earlyLeaveDeduction > 0 ? 'penalty-approved' : '';
              
              // Onclick handlers for admin mode - COMPLETELY DISABLED in selection mode
              const lateClick = isAdminMode && !window._bulkSelectionModeActive && (record.lateDeduction > 0 || record.lateDeductionOriginal > 0) ? 
                `onclick="window.showPenaltyActionSheet('${teacherId}', '${record.date}', 'late')" style="cursor: pointer;"` : '';
              const earlyClick = isAdminMode && !window._bulkSelectionModeActive && (record.earlyLeaveDeduction > 0 || record.earlyLeaveDeductionOriginal > 0) ? 
                `onclick="window.showPenaltyActionSheet('${teacherId}', '${record.date}', 'earlyLeave')" style="cursor: pointer;"` : '';
              const absenceClick = isAdminMode && !window._bulkSelectionModeActive && (record.status === 'absent' || record.absenceDeduction > 0 || record.absenceDeductionOriginal > 0) ? 
                `onclick="window.showPenaltyActionSheet('${teacherId}', '${record.date}', 'absence')" style="cursor: pointer;"` : '';
              
              // onclick handler for editing (admin only) - disabled in selection mode
              const dateClickHandler = isAdminMode && !window._bulkSelectionModeActive ? `onclick="window.openEditAttendanceModal('${teacherId}', '${record.date}', '${record.dayName}', ${JSON.stringify(record).replace(/"/g, '&quot;')})" style="cursor: pointer;" class="clickable-date"` : '';
              
              // ✅ حساب خصمية الغياب للعرض (حتى لو كانت pardoned)
              let absenceDisplay = '—';
              if (record.status === 'absent' && !record.isAnnualVacation) {
                if (record.absenceApprovalStatus === 'pardoned' && record.absenceDeductionOriginal > 0) {
                  absenceDisplay = `<strike>${record.absenceDeductionOriginal} ريال</strike> <span style="color: #f59e0b;">سماح</span>`;
                } else if (record.absenceDeduction > 0) {
                  absenceDisplay = `${record.absenceDeduction} ريال`;
                } else if (record.absenceDeductionOriginal > 0) {
                  absenceDisplay = `<strike>${record.absenceDeductionOriginal} ريال</strike> <span style="color: #f59e0b;">سماح</span>`;
                }
              }
              
              const absencePenaltyClass = record.absenceApprovalStatus === 'pardoned' ? 'penalty-pardoned' : 
                                          record.absenceDeduction > 0 ? 'penalty-approved' : '';
              
              // ✅ عرض القيمة الأصلية في حالة السماح
              let lateDisplay = '—';
              let lateCheckbox = '';
              if (record.lateDeductionOriginal > 0 && record.lateApprovalStatus === 'pardoned') {
                lateDisplay = `<strike>${record.lateDeductionOriginal} ريال</strike> <span style="color: #f59e0b;">سماح</span>`;
                lateCheckbox = isAdminMode ? `
                  <label class="penalty-checkbox-wrapper">
                    <input type="checkbox" class="penalty-checkbox" data-penalty-key="${teacherId}|${record.date}|late" onchange="handlePenaltyCheckboxChange(this)">
                    <span class="penalty-checkbox-custom"></span>
                  </label>` : '';
              } else if (record.lateDeduction > 0) {
                lateDisplay = record.lateApprovalStatus === 'pardoned' ? 
                  `<strike>${record.lateDeduction} ريال</strike> <span style="color: #f59e0b;">سماح</span>` : 
                  `${record.lateDeduction} ريال`;
                lateCheckbox = isAdminMode ? `
                  <label class="penalty-checkbox-wrapper">
                    <input type="checkbox" class="penalty-checkbox" data-penalty-key="${teacherId}|${record.date}|late" onchange="handlePenaltyCheckboxChange(this)">
                    <span class="penalty-checkbox-custom"></span>
                  </label>` : '';
              }
              
              let earlyDisplay = '—';
              let earlyCheckbox = '';
              if (record.earlyLeaveDeductionOriginal > 0 && record.earlyLeaveApprovalStatus === 'pardoned') {
                earlyDisplay = `<strike>${record.earlyLeaveDeductionOriginal} ريال</strike> <span style="color: #f59e0b;">سماح</span>`;
                earlyCheckbox = isAdminMode ? `
                  <label class="penalty-checkbox-wrapper">
                    <input type="checkbox" class="penalty-checkbox" data-penalty-key="${teacherId}|${record.date}|earlyLeave" onchange="handlePenaltyCheckboxChange(this)">
                    <span class="penalty-checkbox-custom"></span>
                  </label>` : '';
              } else if (record.earlyLeaveDeduction > 0) {
                earlyDisplay = record.earlyLeaveApprovalStatus === 'pardoned' ? 
                  `<strike>${record.earlyLeaveDeduction} ريال</strike> <span style="color: #f59e0b;">سماح</span>` : 
                  `${record.earlyLeaveDeduction} ريال`;
                earlyCheckbox = isAdminMode ? `
                  <label class="penalty-checkbox-wrapper">
                    <input type="checkbox" class="penalty-checkbox" data-penalty-key="${teacherId}|${record.date}|earlyLeave" onchange="handlePenaltyCheckboxChange(this)">
                    <span class="penalty-checkbox-custom"></span>
                  </label>` : '';
              }
              
              // Handle absence penalty display and checkbox
              let absenceCheckbox = '';
              if (record.status === 'absent' && !record.isAnnualVacation && (record.absenceDeduction > 0 || record.absenceDeductionOriginal > 0)) {
                absenceCheckbox = isAdminMode ? `
                  <label class="penalty-checkbox-wrapper">
                    <input type="checkbox" class="penalty-checkbox" data-penalty-key="${teacherId}|${record.date}|absence" onchange="handlePenaltyCheckboxChange(this)">
                    <span class="penalty-checkbox-custom"></span>
                  </label>` : '';
              }
              
              return `
                <tr class="${rowClass}" ${record.status === 'absent' && !window._bulkSelectionModeActive ? absenceClick : ''}>
                  <td class="date-cell" ${dateClickHandler}>
                    <div class="date-day">${record.dayName}${isAdminMode && !window._bulkSelectionModeActive ? ' <span style="font-size:12px">✏️</span>' : ''}</div>
                    <div class="date-gregorian">${formatGregorianDate(record.date)}</div>
                  </td>
                  <td class="time-cell">${record.shiftStart}</td>
                  <td class="time-cell ${arrivalClass}">
                    ${record.status === 'annual-vacation' ? '<span class="vacation-badge">🏖 إجازة</span>' : 
                      record.status === 'absent' ? `<span class="absent-badge">غائب 🔴</span>${absenceDisplay !== '—' ? '<br><span style="font-size:12px;color:#ef4444;">' + absenceDisplay + '</span>' : ''}${absenceCheckbox ? '<br>' + absenceCheckbox : ''}` : 
                      record.actualArrival}
                  </td>
                  <td class="deduction-cell ${latePenaltyClass}" ${lateClick}>
                    ${lateCheckbox}
                    ${lateDisplay}
                  </td>
                  <td class="time-cell">${record.shiftEnd}</td>
                  <td class="time-cell ${leaveClass}">${record.actualLeave}</td>
                  <td class="deduction-cell ${earlyPenaltyClass}" ${earlyClick}>
                    ${earlyCheckbox}
                    ${earlyDisplay}
                  </td>
                  <td class="notes-cell">${record.notes || '—'}</td>
                </tr>
              `;
            }).join('')}
        </tbody>
      </table>
    </div>
    
    <!-- Summary Section -->
    <div class="attendance-summary">
      <h4>📊 الملخص النهائي</h4>
      <div class="summary-grid">
        <div class="summary-item">
          <span class="summary-icon">�</span>
          <div class="summary-details">
            <div class="summary-label">الراتب الأساسي</div>
            <div class="summary-value">${baseSalary.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
        <div class="summary-item">
          <span class="summary-icon">📅</span>
          <div class="summary-details">
            <div class="summary-label">عدد الغيابات</div>
            <div class="summary-value">${absences} يوم</div>
          </div>
        </div>
        <div class="summary-item">
          <span class="summary-icon">💸</span>
          <div class="summary-details">
            <div class="summary-label">خصومات الغياب</div>
            <div class="summary-value">${absenceDeductions.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
        <div class="summary-item">
          <span class="summary-icon">⏰</span>
          <div class="summary-details">
            <div class="summary-label">خصومات التأخير</div>
            <div class="summary-value">${lateDeductions.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
        <div class="summary-item">
          <span class="summary-icon">🚪</span>
          <div class="summary-details">
            <div class="summary-label">خصومات الخروج المبكر</div>
            <div class="summary-value">${earlyLeaveDeductions.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
        <div class="summary-item total">
          <span class="summary-icon">📉</span>
          <div class="summary-details">
            <div class="summary-label">إجمالي الخصومات</div>
            <div class="summary-value">${totalDeductions.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
        <div class="summary-item expected-salary-item">
          <span class="summary-icon">✅</span>
          <div class="summary-details">
            <div class="summary-label">الراتب المتوقع</div>
            <div class="summary-value">${expectedSalary.toLocaleString('ar-SA')} ريال</div>
          </div>
        </div>
      </div>
    </div>
  `;
  
    // Hide loading, show table
    const loadingEl = document.querySelector('.attendance-loading');
    const tableContainer = document.querySelector('.attendance-table-container');
    
    if (loadingEl) loadingEl.style.display = 'none';
    if (tableContainer) {
      tableContainer.innerHTML = tableHTML;
      tableContainer.style.display = 'block';
    }
  } catch (error) {
    console.error('Error loading attendance data:', error);
    
    // Show error message
    const loadingEl = document.querySelector('.attendance-loading');
    const tableContainer = document.querySelector('.attendance-table-container');
    
    if (loadingEl) loadingEl.style.display = 'none';
    if (tableContainer) {
      tableContainer.innerHTML = `
        <div class="error-message">
          <div class="error-icon">⚠️</div>
          <div class="error-text">حدث خطأ في تحميل بيانات الحضور</div>
          <div class="error-details">${error.message}</div>
          <button class="retry-btn" onclick="location.reload()">إعادة المحاولة</button>
        </div>
      `;
      tableContainer.style.display = 'block';
    }
  }
}

async function loadMultiShiftAttendanceData(year, month, teacherId, settings) {
  const allWorkingDays = getAllWorkingDaysInMonth(year, month);
  const shiftIds = settings.workSchedule.shiftMode === 'dual' ? ['morning', 'asr'] : ['morning'];
  const isAdminMode = sessionStorage.getItem('loggedInAdmin') === 'true';
  const penaltyActionButton = (date, shiftId, type, amount, original, label) => {
    if (!isAdminMode || (!(Number(amount) > 0) && !(Number(original) > 0))) return '';
    return `<button type="button" class="multi-report-penalty-action" onclick="window.showPenaltyActionSheet('${teacherId}', '${date}', '${type}', '${shiftId}')">${label}</button>`;
  };
  const penaltyCheckbox = (date, shiftId, type, amount, original) => {
    if (!isAdminMode || (!(Number(amount) > 0) && !(Number(original) > 0))) return '';
    return `<label class="penalty-checkbox-wrapper multi-report-checkbox-wrapper"><input type="checkbox" class="penalty-checkbox" data-penalty-key="${teacherId}|${date}|${type}|${shiftId}" onchange="handlePenaltyCheckboxChange(this)"><span class="penalty-checkbox-custom"></span></label>`;
  };
  const shiftEditButton = (date, shiftId) => isAdminMode
    ? `<button type="button" class="multi-report-edit-action" onclick="window.openMultiShiftEditModal('${teacherId}', '${date}', '${shiftId}')">تعديل</button>`
    : '';
  const records = await Promise.all(allWorkingDays.map(async day => {
    const [attendanceDoc, prayerTimes] = await Promise.all([
      getDoc(doc(db, 'teacherAttendance', `${teacherId}_${day.date}`)).catch(() => null),
      getPrayerTimesLocal(day.date).catch(() => null)
    ]);
    const attendance = attendanceDoc?.exists() ? attendanceDoc.data() : {};
    const shifts = getShiftRecordsForMode(attendance, settings.workSchedule.shiftMode);
    const shiftRecords = {};

    for (const shiftId of shiftIds) {
      const saved = shifts[shiftId] || {};
      const configured = getMultiShiftScheduleTimes(day.date, settings, shiftId, prayerTimes);
      const start = getAttendanceDateValue(saved.scheduledStartTime) || configured.start;
      const end = getAttendanceDateValue(saved.scheduledEndTime) || configured.end;
      const annualLeave = saved.isAnnualVacation || saved.status === 'annual-vacation';
      const absent = saved.status === 'absent' || annualLeave;
      const registered = Boolean(saved.checkInTime || absent);
      shiftRecords[shiftId] = {
        ...saved,
        start,
        end,
        annualLeave,
        absent,
        registered,
        arrival: formatAttendanceTime(saved.checkInTime),
        departure: formatAttendanceTime(saved.checkOutTime)
      };
    }

    return { ...day, attendance, shiftRecords };
  }));

  let totalAbsences = 0;
  let annualLeaveCount = 0;
  let totalDeductions = 0;
  let absenceDeductions = 0;
  let lateDeductions = 0;
  let earlyDeductions = 0;
  const deductionsByShift = { morning: 0, asr: 0 };
  const mobileCards = [];

  const tableRows = records.map(day => {
    const holiday = day.dayInfo.isOfficialHoliday;
    const dayPenalty = { morning: 0, asr: 0 };
    const cells = shiftIds.map(shiftId => {
      const shift = day.shiftRecords[shiftId];
      if (holiday) {
        return { arrival: 'عطلة رسمية', departure: '—', details: day.dayInfo.holidayInfo?.name || 'إجازة رسمية' };
      }

      const label = shiftId === 'morning' ? 'الصباح' : 'العصر';
      if (shift.annualLeave) {
        annualLeaveCount++;
        return { arrival: 'إجازة سنوية', departure: '—', details: 'مدفوعة، دون خصم من الراتب' };
      }
      if (shift.absent) {
        totalAbsences++;
        const amount = shift.absenceApprovalStatus === 'pardoned' ? 0 : Number(shift.absenceDeduction) || 0;
        absenceDeductions += amount;
        dayPenalty[shiftId] += amount;
        const pardonLabel = shift.absenceApprovalStatus === 'pardoned' ? 'سماح' : 'إجراء الخصم';
        const action = shift.isAnnualVacation ? '' : penaltyActionButton(day.date, shiftId, 'absence', shift.absenceDeduction, shift.absenceDeductionOriginal, pardonLabel);
        const checkbox = shift.isAnnualVacation ? '' : penaltyCheckbox(day.date, shiftId, 'absence', shift.absenceDeduction, shift.absenceDeductionOriginal);
        return { arrival: 'غائب', departure: '—', details: `${escapeAttendanceText(shift.absentReason || 'غياب عادي')}${shift.absenceDeductionOriginal ? ` · ${shift.absenceDeductionOriginal} ريال` : shift.absenceDeduction ? ` · خصم ${shift.absenceDeduction} ريال` : ''} ${checkbox} ${action}` };
      }
      if (!shift.registered) {
        return { arrival: '—', departure: '—', details: 'لم يتم التسجيل' };
      }

      const late = shift.lateApprovalStatus === 'pardoned' ? 0 : Number(shift.lateDeduction) || 0;
      const early = shift.earlyLeaveApprovalStatus === 'pardoned' ? 0 : Number(shift.earlyLeaveDeduction) || 0;
      lateDeductions += late;
      earlyDeductions += early;
      dayPenalty[shiftId] += late + early;
      const lateAction = penaltyActionButton(day.date, shiftId, 'late', shift.lateDeduction, shift.lateDeductionOriginal, shift.lateApprovalStatus === 'pardoned' ? 'سماح التأخير' : 'إجراء التأخير');
      const earlyAction = penaltyActionButton(day.date, shiftId, 'earlyLeave', shift.earlyLeaveDeduction, shift.earlyLeaveDeductionOriginal, shift.earlyLeaveApprovalStatus === 'pardoned' ? 'سماح الخروج' : 'إجراء الخروج');
      const lateCheckbox = penaltyCheckbox(day.date, shiftId, 'late', shift.lateDeduction, shift.lateDeductionOriginal);
      const earlyCheckbox = penaltyCheckbox(day.date, shiftId, 'earlyLeave', shift.earlyLeaveDeduction, shift.earlyLeaveDeductionOriginal);
      return {
        arrival: `${formatConfiguredShiftTime(shift.start)} · ${shift.arrival}`,
        departure: `${formatConfiguredShiftTime(shift.end)} · ${shift.departure}`,
        details: `تأخير ${shift.lateDeductionOriginal || shift.lateDeduction || 0} ريال ${lateCheckbox} ${lateAction} · خروج مبكر ${shift.earlyLeaveDeductionOriginal || shift.earlyLeaveDeduction || 0} ريال ${earlyCheckbox} ${earlyAction}`
      };
    });
    const dayTotal = dayPenalty.morning + dayPenalty.asr;
    totalDeductions += dayTotal;
    shiftIds.forEach(shiftId => {
      deductionsByShift[shiftId] += dayPenalty[shiftId] || 0;
    });
    const mobileShiftCards = shiftIds.map((shiftId, index) => {
      const shift = day.shiftRecords[shiftId];
      const label = shiftId === 'morning' ? 'الصباح' : 'العصر';
      const cell = cells[index];
      return `
        <section class="multi-report-mobile-shift">
          <h4>وردية ${label}</h4>
          <div class="multi-report-mobile-times">
            <div><span>الحضور</span><strong>${cell.arrival}</strong></div>
            <div><span>الانصراف</span><strong>${cell.departure}</strong></div>
          </div>
          <p>${cell.details}</p>
          ${shiftEditButton(day.date, shiftId)}
        </section>`;
    }).join('');
    mobileCards.push(`
      <article class="multi-report-mobile-day ${holiday ? 'holiday-row' : ''}">
        <header><div><strong>${day.dayInfo.dayNameArabic}</strong><span>${formatGregorianDate(day.date)}</span></div><b>إجمالي الخصم: ${dayTotal.toLocaleString('ar-SA')} ريال</b></header>
        <div class="multi-report-mobile-shifts">${mobileShiftCards}</div>
      </article>`);

    const shiftCell = (cell, shiftId) => `
      <td class="multi-report-time-cell">${cell.arrival}</td>
      <td class="multi-report-time-cell">${cell.departure}</td>
      <td class="multi-report-detail-cell">${cell.details} ${shiftEditButton(day.date, shiftId)}</td>`;
    const morningCells = shiftCell(cells[0], 'morning');
    const asrCells = shiftIds.length > 1 ? shiftCell(cells[1], 'asr') : '<td colspan="3" class="multi-report-detail-cell">لا توجد وردية عصر</td>';

    return `
      <tr class="${holiday ? 'holiday-row' : ''}">
        <td class="date-cell"><div class="date-day">${day.dayInfo.dayNameArabic}</div><div class="date-gregorian">${formatGregorianDate(day.date)}</div></td>
        ${morningCells}
        ${asrCells}
        <td class="multi-report-total-cell">${dayTotal.toLocaleString('ar-SA')} ريال</td>
      </tr>`;
  }).join('');

  const salaryByShift = Object.fromEntries(shiftIds.map(shiftId => [shiftId, getShiftSalary(settings, shiftId)]));
  const baseSalary = shiftIds.reduce((total, shiftId) => total + salaryByShift[shiftId], 0);
  const expectedByShift = Object.fromEntries(shiftIds.map(shiftId => [
    shiftId,
    salaryByShift[shiftId] - deductionsByShift[shiftId]
  ]));
  const expectedSalary = shiftIds.reduce((total, shiftId) => total + expectedByShift[shiftId], 0);
  const shiftSalarySummary = shiftIds.map(shiftId => {
    const label = shiftId === 'morning' ? 'الصباح' : 'العصر';
    return `
      <div class="summary-item"><div class="summary-details"><div class="summary-label">الراتب الأساسي · ${label}</div><div class="summary-value">${salaryByShift[shiftId].toLocaleString('ar-SA')} ريال</div></div></div>
      <div class="summary-item"><div class="summary-details"><div class="summary-label">خصميات · ${label}</div><div class="summary-value">${deductionsByShift[shiftId].toLocaleString('ar-SA')} ريال</div></div></div>
      <div class="summary-item expected-salary-item"><div class="summary-details"><div class="summary-label">الراتب المتوقع · ${label}</div><div class="summary-value">${expectedByShift[shiftId].toLocaleString('ar-SA')} ريال</div></div></div>`;
  }).join('');
  const heading = settings.workSchedule.shiftMode === 'dual'
    ? 'تقرير الحضور الشهري · الصباح والعصر'
    : 'تقرير الحضور الشهري · الصباح';
  const tableHtml = `
    <div class="multi-shift-report">
      <h3 class="multi-shift-report-title">${heading}</h3>
      <div class="table-wrapper multi-shift-report-table-wrapper">
        <table class="attendance-table keep-table multi-shift-report-table">
          <thead>
            <tr>
              <th rowspan="2">اليوم والتاريخ</th>
              <th colspan="3">الوردية الصباحية</th>
              ${shiftIds.length > 1 ? '<th colspan="3">وردية العصر</th>' : ''}
              <th rowspan="2">إجمالي خصم اليوم</th>
            </tr>
            <tr>
              <th>الحضور</th><th>الانصراف</th><th>الحالة والخصم</th>
              ${shiftIds.length > 1 ? '<th>الحضور</th><th>الانصراف</th><th>الحالة والخصم</th>' : ''}
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
      <div class="multi-shift-report-mobile">${mobileCards.join('')}</div>
      <div class="attendance-summary multi-shift-report-summary">
        <h4>الملخص الشهري</h4>
        <div class="summary-grid">
          ${shiftSalarySummary}
          <div class="summary-item"><div class="summary-details"><div class="summary-label">إجمالي الراتب الأساسي</div><div class="summary-value">${baseSalary.toLocaleString('ar-SA')} ريال</div></div></div>
          <div class="summary-item"><div class="summary-details"><div class="summary-label">غياب الورديات</div><div class="summary-value">${totalAbsences}</div></div></div>
          ${shiftIds.includes('asr') ? `<div class="summary-item"><div class="summary-details"><div class="summary-label">إجازات العصر السنوية</div><div class="summary-value">${annualLeaveCount} يوم</div></div></div>` : ''}
          <div class="summary-item"><div class="summary-details"><div class="summary-label">خصومات الغياب</div><div class="summary-value">${absenceDeductions.toLocaleString('ar-SA')} ريال</div></div></div>
          <div class="summary-item"><div class="summary-details"><div class="summary-label">خصومات التأخير</div><div class="summary-value">${lateDeductions.toLocaleString('ar-SA')} ريال</div></div></div>
          <div class="summary-item"><div class="summary-details"><div class="summary-label">خصومات الخروج المبكر</div><div class="summary-value">${earlyDeductions.toLocaleString('ar-SA')} ريال</div></div></div>
          <div class="summary-item total"><div class="summary-details"><div class="summary-label">إجمالي الخصومات</div><div class="summary-value">${totalDeductions.toLocaleString('ar-SA')} ريال</div></div></div>
          <div class="summary-item expected-salary-item"><div class="summary-details"><div class="summary-label">إجمالي الراتب المتوقع</div><div class="summary-value">${expectedSalary.toLocaleString('ar-SA')} ريال</div></div></div>
        </div>
      </div>
    </div>`;

  const loadingEl = document.querySelector('.attendance-loading');
  const tableContainer = document.querySelector('.attendance-table-container');
  if (loadingEl) loadingEl.style.display = 'none';
  if (tableContainer) {
    tableContainer.innerHTML = tableHtml;
    tableContainer.style.display = 'block';
  }
}

window.openMultiShiftEditModal = async function(staffId, date, shiftId) {
  try {
    const [attendanceDoc, settings, prayerTimes] = await Promise.all([
      getDoc(doc(db, 'teacherAttendance', `${staffId}_${date}`)),
      getStaffSettings(staffId),
      getPrayerTimesLocal(date)
    ]);
    const record = attendanceDoc.exists() ? attendanceDoc.data() : {};
    const shift = getShiftRecordsForMode(record, settings.workSchedule?.shiftMode)[shiftId] || {};
    const label = shiftId === 'morning' ? 'الوردية الصباحية' : 'وردية العصر';
    const annualOption = shiftId === 'asr'
      ? `<option value="annual-vacation" ${(shift.isAnnualVacation || shift.status === 'annual-vacation') ? 'selected' : ''}>إجازة سنوية مدفوعة</option>`
      : '';
    const timeValue = value => {
      const time = getAttendanceDateValue(value);
      return time ? `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}` : '';
    };
    const currentStatus = shift.isAnnualVacation || shift.status === 'annual-vacation'
      ? 'annual-vacation'
      : shift.status === 'absent' ? 'absent'
      : shift.checkInTime ? 'present' : 'not-registered';
    const modal = document.createElement('div');
    modal.className = 'attendance-modal multi-shift-edit-modal';
    modal.innerHTML = `
      <div class="modal-overlay" onclick="closeMultiShiftEditModal()"></div>
      <div class="modal-bottom-sheet">
        <div class="modal-header">
          <h3>تعديل ${label} · ${formatGregorianDate(date)}</h3>
          <button class="modal-close" onclick="closeMultiShiftEditModal()">×</button>
        </div>
        <div class="modal-body">
          <label class="multi-shift-field-label" for="multiShiftEditStatus">حالة الوردية</label>
          <select id="multiShiftEditStatus" class="form-input" onchange="toggleMultiShiftEditFields()">
            <option value="not-registered" ${currentStatus === 'not-registered' ? 'selected' : ''}>غير مسجل</option>
            <option value="present" ${currentStatus === 'present' ? 'selected' : ''}>حاضر</option>
            <option value="absent" ${currentStatus === 'absent' ? 'selected' : ''}>غياب عادي</option>
            ${annualOption}
          </select>
          <div id="multiShiftEditTimes">
            <label class="multi-shift-field-label" for="multiShiftEditCheckIn">وقت الحضور</label>
            <input type="time" id="multiShiftEditCheckIn" class="form-input" value="${timeValue(shift.checkInTime)}">
            <label class="multi-shift-field-label" for="multiShiftEditCheckOut">وقت الانصراف</label>
            <input type="time" id="multiShiftEditCheckOut" class="form-input" value="${timeValue(shift.checkOutTime)}">
          </div>
          <div id="multiShiftEditReasonFields">
            <label class="multi-shift-field-label" for="multiShiftEditReason">السبب أو الملاحظة</label>
            <textarea id="multiShiftEditReason" class="notes-textarea">${escapeAttendanceText(shift.absentReason || shift.checkInNotes || shift.checkOutNotes || '')}</textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="modal-btn primary" onclick="saveMultiShiftEdit('${staffId}', '${date}', '${shiftId}')">حفظ التعديل</button>
          <button class="modal-btn secondary" onclick="closeMultiShiftEditModal()">إلغاء</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 10);
    window.toggleMultiShiftEditFields();
  } catch (error) {
    console.error('Error opening multi-shift edit modal:', error);
    alert('تعذر فتح تعديل الوردية.');
  }
};

window.toggleMultiShiftEditFields = function() {
  const status = document.getElementById('multiShiftEditStatus')?.value;
  const times = document.getElementById('multiShiftEditTimes');
  const reason = document.getElementById('multiShiftEditReasonFields');
  if (!times || !reason) return;
  times.hidden = status !== 'present';
  reason.hidden = status === 'not-registered';
};

window.closeMultiShiftEditModal = function() {
  const modal = document.querySelector('.multi-shift-edit-modal');
  if (modal) {
    modal.classList.remove('show');
    setTimeout(() => modal.remove(), 300);
  }
};

window.saveMultiShiftEdit = async function(staffId, date, shiftId) {
  try {
    const status = document.getElementById('multiShiftEditStatus').value;
    const [attendanceDoc, settings, prayerTimes] = await Promise.all([
      getDoc(doc(db, 'teacherAttendance', `${staffId}_${date}`)),
      getStaffSettings(staffId),
      getPrayerTimesLocal(date)
    ]);
    const currentData = attendanceDoc.exists() ? attendanceDoc.data() : {};
    const shifts = getShiftRecordsForMode(currentData, settings.workSchedule?.shiftMode);
    const previousShift = shifts[shiftId] || {};
    const previousAnnualLeave = previousShift.isAnnualVacation || previousShift.status === 'annual-vacation';
    const nextAnnualLeave = status === 'annual-vacation';
    const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
    if (nextAnnualLeave && shiftId !== 'asr') {
      alert('الإجازة السنوية متاحة لوردية العصر فقط.');
      return;
    }
    if (nextAnnualLeave && !previousAnnualLeave && Number(vacationDays.remaining) <= 0) {
      alert('لا يوجد رصيد متبقٍ من الإجازة السنوية.');
      return;
    }

    const resetPenalties = {
      lateMinutes: 0,
      lateDeduction: 0,
      lateDeductionOriginal: null,
      lateApprovalStatus: null,
      earlyMinutes: 0,
      earlyLeaveDeduction: 0,
      earlyLeaveDeductionOriginal: null,
      earlyLeaveApprovalStatus: null,
      absenceDeduction: 0,
      absenceDeductionOriginal: null,
      absenceApprovalStatus: null
    };
    let updatedShift;
    if (status === 'not-registered') {
      updatedShift = { status: 'not-registered' };
    } else if (status === 'annual-vacation') {
      updatedShift = {
        ...resetPenalties,
        status: 'annual-vacation',
        isAnnualVacation: true,
        absenceDeduction: 0,
        checkInTime: null,
        checkOutTime: null,
        checkInNotes: null,
        checkOutNotes: null,
        absentReason: document.getElementById('multiShiftEditReason').value.trim() || 'إجازة سنوية معتمدة'
      };
    } else if (status === 'absent') {
      const reason = document.getElementById('multiShiftEditReason').value.trim();
      if (!reason) {
        alert('يرجى إدخال سبب الغياب.');
        return;
      }
      updatedShift = {
        ...resetPenalties,
        status: 'absent',
        isAnnualVacation: false,
        checkInTime: null,
        checkOutTime: null,
        checkInNotes: null,
        checkOutNotes: null,
        absentReason: reason,
        absenceDeduction: calculateShiftAbsenceDeduction(settings, shiftId),
      };
    } else {
      const checkInValue = document.getElementById('multiShiftEditCheckIn').value;
      const checkOutValue = document.getElementById('multiShiftEditCheckOut').value;
      if (!checkInValue || !checkOutValue) {
        alert('يرجى إدخال وقت الحضور والانصراف.');
        return;
      }
      const checkInTime = new Date(`${date}T${checkInValue}:00`);
      const checkOutTime = new Date(`${date}T${checkOutValue}:00`);
      if (checkOutTime <= checkInTime) {
        alert('يجب أن يكون وقت الانصراف بعد وقت الحضور.');
        return;
      }
      const times = getMultiShiftScheduleTimes(date, settings, shiftId, prayerTimes);
      const late = calculateShiftDeduction(checkInTime, times.start, settings.penalties?.latePenalty, 'late');
      const early = calculateShiftDeduction(checkOutTime, times.end, settings.penalties?.earlyLeavePenalty, 'early');
      if (!times.start || !times.end) {
        alert('إعداد وقت بداية أو نهاية الوردية غير مكتمل.');
        return;
      }
      const note = document.getElementById('multiShiftEditReason').value.trim();
      updatedShift = {
        ...resetPenalties,
        status: 'present',
        isAnnualVacation: false,
        absentReason: null,
        checkInTime: Timestamp.fromDate(checkInTime),
        checkOutTime: Timestamp.fromDate(checkOutTime),
        scheduledStartTime: Timestamp.fromDate(times.start),
        scheduledEndTime: Timestamp.fromDate(times.end),
        checkInNotes: note,
        checkOutNotes: note,
        lateMinutes: late.minutes,
        lateDeduction: late.deduction,
        earlyMinutes: early.minutes,
        earlyLeaveDeduction: early.deduction,
        absenceDeduction: 0
      };
    }

    const batch = writeBatch(db);
    const attendanceRef = doc(db, 'teacherAttendance', `${staffId}_${date}`);
    batch.set(attendanceRef, {
      teacherId: staffId,
      staffId,
      date,
      shifts: {
        ...shifts,
        [shiftId]: {
          ...(status === 'not-registered' ? {} : previousShift),
          ...updatedShift,
          updatedAt: serverTimestamp()
        }
      },
      updatedAt: serverTimestamp(),
      updatedBy: 'admin'
    }, { merge: true });

    if (previousAnnualLeave !== nextAnnualLeave) {
      const annual = Number(vacationDays.annual) || 6;
      const used = Math.max(0, (Number(vacationDays.used) || 0) + (nextAnnualLeave ? 1 : -1));
      const remaining = nextAnnualLeave
        ? Math.max(0, (Number(vacationDays.remaining) || 0) - 1)
        : Math.min(annual, (Number(vacationDays.remaining) || 0) + 1);
      batch.set(doc(db, 'staffSettings', staffId), {
        vacationDays: { ...vacationDays, annual, used, remaining },
        updatedAt: serverTimestamp()
      }, { merge: true });
    }

    await batch.commit();
    firestoreCache.delete(`staffSettings_${staffId}`);
    window.closeMultiShiftEditModal();
    if (window.refreshAttendanceModal) await window.refreshAttendanceModal();
    else await window.viewStaffAttendanceReport();
  } catch (error) {
    console.error('Error saving multi-shift attendance edit:', error);
    alert('تعذر حفظ تعديل الوردية.');
  }
};

// Download Attendance PDF
window.downloadAttendancePDF = async function() {
  try {
    console.log('📄 Starting PDF generation with html2canvas...');
    
    // Get data from modal
    const modal = document.querySelector('.attendance-modal');
    if (!modal) {
      alert('⚠️ لا يمكن العثور على بيانات السجل');
      return;
    }
    
    // Get teacher info
    const teacherId = window._currentModalStaffId || sessionStorage.getItem('loggedInTeacher');
    
    // Get teacher name - use window.currentStaffName if available (from admin section)
    // otherwise use sessionStorage (from teacher dashboard)
    const teacherName = window.currentStaffName || sessionStorage.getItem('loggedInTeacherName') || 'المعلم';
    console.log('📄 PDF Teacher Info:', { teacherId, teacherName });
    
    // Get month/year from selector
    const monthSelector = document.getElementById('attendance-month-selector');
    if (!monthSelector) {
      alert('⚠️ لا يمكن تحديد الشهر');
      return;
    }
    
    const [year, month] = monthSelector.value.split('-');
    const monthNames = ['', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const monthName = monthNames[parseInt(month)];
    
    // Show loading message
    const loadingMsg = document.createElement('div');
    loadingMsg.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: white;
      padding: 30px 50px;
      border-radius: 12px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.2);
      z-index: 10001;
      text-align: center;
      font-size: 18px;
      color: #667eea;
    `;
    loadingMsg.innerHTML = '⏳ جاري إنشاء التقرير...';
    document.body.appendChild(loadingMsg);
    
    // Extract table data
    const tableRows = modal.querySelectorAll('.attendance-table tbody tr');
    let tableRowsHTML = '';
    
    tableRows.forEach((row, index) => {
      const cells = row.querySelectorAll('td');
      if (cells.length >= 8) {
        // Get row class for styling
        const rowClass = row.className;
        let bgColor = 'white';
        if (rowClass.includes('absent-row')) {
          bgColor = '#fee2e2';
        } else if (rowClass.includes('holiday-row')) {
          bgColor = '#dcfce7';
        } else if (rowClass.includes('not-registered-row')) {
          bgColor = '#f3f4f6';
        } else if (index % 2 === 0) {
          bgColor = '#f8f9fa';
        }
        
        // Extract cell data (remove edit emoji)
        const dayCell = cells[0].querySelector('.date-day');
        const dateCell = cells[0].querySelector('.date-gregorian');
        const dayText = dayCell ? dayCell.textContent.replace('✏️', '').trim() : '—';
        const dateText = dateCell ? dateCell.textContent.trim() : '';
        
        const shiftStart = cells[1].textContent.trim();
        const arrival = cells[2].textContent.replace(/🏖|🔴/g, '').trim();
        const latePenalty = cells[3].textContent.trim();
        const shiftEnd = cells[4].textContent.trim();
        const leave = cells[5].textContent.trim();
        const earlyPenalty = cells[6].textContent.trim();
        const notes = cells[7].textContent.trim();
        
        // Apply special styling for penalties
        let latePenaltyStyle = '';
        let earlyPenaltyStyle = '';
        
        if (latePenalty.includes('سماح')) {
          latePenaltyStyle = 'background: #ffedd5; color: #f59e0b; font-weight: bold;';
        } else if (latePenalty !== '—' && latePenalty !== '') {
          latePenaltyStyle = 'background: #fecaca; font-weight: bold; color: #dc2626;';
        }
        
        if (earlyPenalty.includes('سماح')) {
          earlyPenaltyStyle = 'background: #ffedd5; color: #f59e0b; font-weight: bold;';
        } else if (earlyPenalty !== '—' && earlyPenalty !== '') {
          earlyPenaltyStyle = 'background: #fecaca; font-weight: bold; color: #dc2626;';
        }
        
        tableRowsHTML += `
          <tr style="background: ${bgColor};">
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 11px; text-align: center;">
              <div style="font-weight: bold;">${dayText}</div>
              <div style="font-size: 10px; color: #666;">${dateText}</div>
            </td>
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 11px; text-align: center;">${shiftStart}</td>
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 11px; text-align: center;">${arrival || '—'}</td>
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 11px; text-align: center; ${latePenaltyStyle}">${latePenalty || '—'}</td>
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 11px; text-align: center;">${shiftEnd}</td>
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 11px; text-align: center;">${leave || '—'}</td>
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 11px; text-align: center; ${earlyPenaltyStyle}">${earlyPenalty || '—'}</td>
            <td style="padding: 8px; border: 1px solid #dee2e6; font-size: 10px; text-align: center;">${notes || '—'}</td>
          </tr>
        `;
      }
    });
    
    // Extract summary data
    const summaryItems = modal.querySelectorAll('.summary-item');
    let baseSalary = '—';
    let absences = '—';
    let absenceDeductions = '—';
    let lateDeductions = '—';
    let earlyDeductions = '—';
    let totalDeductions = '—';
    let expectedSalary = '—';
    
    summaryItems.forEach(item => {
      const label = item.querySelector('.summary-label')?.textContent.trim();
      const value = item.querySelector('.summary-value')?.textContent.trim();
      
      if (label && value) {
        if (label.includes('الراتب الأساسي')) baseSalary = value;
        else if (label.includes('عدد الغيابات')) absences = value;
        else if (label.includes('خصومات الغياب')) absenceDeductions = value;
        else if (label.includes('خصومات التأخير')) lateDeductions = value;
        else if (label.includes('الخروج المبكر')) earlyDeductions = value;
        else if (label.includes('إجمالي الخصومات')) totalDeductions = value;
        else if (label.includes('الراتب المتوقع')) expectedSalary = value;
      }
    });
    
    // Create temporary container with HTML content
    const container = document.createElement('div');
    container.style.cssText = `
      position: absolute;
      left: -9999px;
      top: 0;
      width: 1000px;
      background: white;
      padding: 30px;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      direction: rtl;
      text-align: right;
    `;
    
    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 15px;">
        <h1 style="color: #667eea; margin: 0 0 5px 0; font-size: 28px;">📊 سجل الحضور الشهري</h1>
        <p style="color: #666; font-size: 16px; margin: 0 0 5px 0;">${monthName} ${year}</p>
        <p style="color: #667eea; font-size: 18px; margin: 0; font-weight: bold;">المعلم: ${teacherName}</p>
      </div>
      
      <div style="margin-bottom: 15px; overflow-x: auto;">
        <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
          <thead>
            <tr>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">اليوم</th>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">بداية الدوام</th>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">حضور</th>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">خصم تأخير</th>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">نهاية الدوام</th>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">انصراف</th>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">خصم خروج</th>
              <th style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 10px 5px; text-align: center; border: none; font-size: 12px;">ملاحظات</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHTML}
          </tbody>
        </table>
      </div>
      
      <div style="margin-top: 15px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 15px; border-radius: 8px;">
        <h2 style="color: white; margin: 0 0 12px 0; font-size: 18px; text-align: center;">📋 الملخص النهائي</h2>
        <div style="display: flex; justify-content: space-around; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div style="background: white; padding: 8px 12px; border-radius: 6px; text-align: center; min-width: 110px;">
            <div style="color: #666; font-size: 10px; margin-bottom: 3px;">الراتب الأساسي</div>
            <div style="font-size: 14px; font-weight: bold; color: #667eea;">${baseSalary}</div>
          </div>
          <div style="background: white; padding: 8px 12px; border-radius: 6px; text-align: center; min-width: 110px;">
            <div style="color: #666; font-size: 10px; margin-bottom: 3px;">عدد الغيابات</div>
            <div style="font-size: 14px; font-weight: bold; color: #ef4444;">${absences}</div>
          </div>
          <div style="background: white; padding: 8px 12px; border-radius: 6px; text-align: center; min-width: 110px;">
            <div style="color: #666; font-size: 10px; margin-bottom: 3px;">خصم الغياب</div>
            <div style="font-size: 14px; font-weight: bold; color: #dc2626;">${absenceDeductions}</div>
          </div>
          <div style="background: white; padding: 8px 12px; border-radius: 6px; text-align: center; min-width: 110px;">
            <div style="color: #666; font-size: 10px; margin-bottom: 3px;">خصم التأخير</div>
            <div style="font-size: 14px; font-weight: bold; color: #dc2626;">${lateDeductions}</div>
          </div>
          <div style="background: white; padding: 8px 12px; border-radius: 6px; text-align: center; min-width: 110px;">
            <div style="color: #666; font-size: 10px; margin-bottom: 3px;">خصم الخروج</div>
            <div style="font-size: 14px; font-weight: bold; color: #dc2626;">${earlyDeductions}</div>
          </div>
          <div style="background: #fee2e2; padding: 8px 12px; border-radius: 6px; border: 2px solid #ef4444; text-align: center; min-width: 110px;">
            <div style="color: #7f1d1d; font-size: 10px; margin-bottom: 3px; font-weight: bold;">⚠️ إجمالي الخصومات</div>
            <div style="font-size: 15px; font-weight: bold; color: #dc2626;">${totalDeductions}</div>
          </div>
          <div style="background: #dcfce7; padding: 8px 12px; border-radius: 6px; border: 2px solid #22c55e; text-align: center; min-width: 130px;">
            <div style="color: #14532d; font-size: 10px; margin-bottom: 3px; font-weight: bold;">✅ الراتب المتوقع</div>
            <div style="font-size: 16px; font-weight: bold; color: #16a34a;">${expectedSalary}</div>
          </div>
        </div>
      </div>
      
      <div style="text-align: center; margin-top: 15px; padding-top: 10px; border-top: 2px solid #e5e7eb;">
        <p style="margin: 5px 0; color: #999; font-size: 11px;">تاريخ التصدير: ${new Date().toLocaleDateString('ar-SA')}</p>
      </div>
    `;
    
    document.body.appendChild(container);
    console.log('📸 Converting HTML to canvas...');
    
    // Convert HTML to canvas using html2canvas
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff'
    });
    
    console.log('✅ Canvas created successfully');
    
    // Remove temporary container
    document.body.removeChild(container);
    
    // Create PDF from canvas
    console.log('📄 Creating PDF from canvas...');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
      orientation: 'p',
      unit: 'mm',
      format: 'a4'
    });
    
    const imgData = canvas.toDataURL('image/png');
    const imgWidth = 210; // A4 width in mm
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    
    doc.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
    console.log('✅ PDF generated successfully');
    
    // Save PDF
    const fileName = `سجل_حضور_${monthName}_${year}.pdf`;
    doc.save(fileName);
    
    console.log('🎉 PDF saved successfully:', fileName);
    
    // Remove loading message
    loadingMsg.remove();
    
    alert('✅ تم تصدير التقرير بنجاح!');
    
  } catch (error) {
    console.error('❌ Error generating PDF:', error);
    alert('حدث خطأ في إنشاء ملف PDF. يرجى المحاولة مرة أخرى.');
  }
};

// Load Reports Section
function loadTeacherReportsSection(container) {
  container.innerHTML = `
    <div class="section-header" style="text-align: center; margin-bottom: 30px;">
      <h2 style="color: #667eea; font-size: 26px; margin-bottom: 10px;">📊 التقارير</h2>
      <p style="color: #666; font-size: 14px;">عرض وإدارة تقارير الطلاب</p>
    </div>
    
    <div style="text-align: center; padding: 80px 20px; color: #999;">
      <div style="font-size: 64px; margin-bottom: 20px;">📊</div>
      <p style="font-size: 18px;">قسم التقارير قيد التطوير</p>
    </div>
  `;
}

// Load Attendance Section
// Load Attendance Section
async function loadTeacherAttendanceSection(container) {
  const today = new Date();
  const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayName = dayNames[today.getDay()];
  const dateStr = today.toLocaleDateString('ar-SA');
  
  // Get prayer times
  let prayerTimes = null;
  try {
    prayerTimes = await getTodayPrayerTimes();
  } catch (error) {
    console.error('Error loading prayer times:', error);
  }
  
  // Get today's attendance status
  const teacherId = sessionStorage.getItem('loggedInTeacher');
  const attendanceStatus = await getTeacherAttendanceStatus(teacherId, today);
  
  // Get vacation balance
  const settings = await getStaffSettings(teacherId);
  const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
  
  // Calculate shift times based on staff settings
  let shiftStartTime = '--:--';
  let shiftEndTime = '--:--';
  if (teacherId) {
    const todayKey = getLocalDateKey(today);
    shiftStartTime = await calculateShiftStart(prayerTimes, teacherId, todayKey);
    shiftEndTime = await calculateShiftEnd(prayerTimes, teacherId, todayKey);
  }

  if (settings.workSchedule?.shiftMode === 'morning' || settings.workSchedule?.shiftMode === 'dual') {
    await renderMultiShiftAttendanceSection(container, today, prayerTimes, settings, teacherId);
    return;
  }
  
  container.innerHTML = `
    <div class="attendance-page">
      <!-- Header -->
      <div class="attendance-header">
        <h1 class="attendance-title">📅 تسجيل الحضور</h1>
        <div class="attendance-date">
          <span class="day-name">${dayName}</span>
          <span class="date-separator">—</span>
          <span class="date-value">${dateStr}</span>
        </div>
      </div>
      
      <!-- Prayer Times Card -->
      <div class="prayer-times-card">
        <h3 class="card-title">🕌 مواقيت الصلاة لليوم</h3>
        <div class="prayer-times-grid">
          <div class="prayer-time-item">
            <span class="prayer-name">العصر</span>
            <span class="prayer-time">${prayerTimes ? prayerTimes.asr : '--:--'}</span>
          </div>
          <div class="prayer-time-item">
            <span class="prayer-name">المغرب</span>
            <span class="prayer-time">${prayerTimes ? prayerTimes.maghrib : '--:--'}</span>
          </div>
          <div class="prayer-time-item">
            <span class="prayer-name">العشاء</span>
            <span class="prayer-time">${prayerTimes ? prayerTimes.isha : '--:--'}</span>
          </div>
        </div>
        
        <div class="shift-times">
          <div class="shift-time-item">
            <span class="shift-icon">⏰</span>
            <span class="shift-label">بداية الدوام:</span>
            <span class="shift-value" id="shiftStartTime">${shiftStartTime}</span>
          </div>
          <div class="shift-time-item">
            <span class="shift-icon">⏰</span>
            <span class="shift-label">نهاية الدوام:</span>
            <span class="shift-value" id="shiftEndTime">${shiftEndTime}</span>
          </div>
        </div>
      </div>
      
      <!-- Annual Vacation Balance Card -->
      <div class="vacation-balance-card">
        <div class="vacation-card-header">
          <h3 class="vacation-card-title">🏖 رصيد الإجازات السنوية</h3>
          <span class="vacation-year-badge">2026</span>
        </div>
        <div class="vacation-stats">
          <div class="vacation-stat-item">
            <div class="stat-icon">📅</div>
            <div class="stat-content">
              <div class="stat-label">المخصص سنوياً</div>
              <div class="stat-value">${vacationDays.annual} أيام</div>
            </div>
          </div>
          <div class="vacation-stat-item used">
            <div class="stat-icon">✅</div>
            <div class="stat-content">
              <div class="stat-label">المستخدم</div>
              <div class="stat-value">${vacationDays.used} ${vacationDays.used === 1 ? 'يوم' : 'أيام'}</div>
            </div>
          </div>
          <div class="vacation-stat-item remaining ${vacationDays.remaining === 0 ? 'depleted' : ''}">
            <div class="stat-icon">${vacationDays.remaining === 0 ? '⚠️' : '🎯'}</div>
            <div class="stat-content">
              <div class="stat-label">المتبقي</div>
              <div class="stat-value">${vacationDays.remaining} ${vacationDays.remaining === 1 ? 'يوم' : 'أيام'}</div>
            </div>
          </div>
        </div>
        ${vacationDays.remaining === 0 ? `
          <div class="vacation-depleted-note">
            <span class="note-icon">💡</span>
            <span class="note-text">تم استنفاد جميع أيام الإجازة المسموحة لهذا العام</span>
          </div>
        ` : `
          <div class="vacation-progress">
            <div class="progress-bar-container">
              <div class="progress-bar" style="width: ${(vacationDays.used / vacationDays.annual) * 100}%"></div>
            </div>
            <div class="progress-label">${Math.round((vacationDays.used / vacationDays.annual) * 100)}% مستخدم</div>
          </div>
        `}
      </div>
      
      <!-- Main Content Area -->
      <div id="attendanceMainContent">
        ${renderAttendanceContent(attendanceStatus)}
      </div>
    </div>
  `;
  
  // Start countdown timer if checked in
  if (attendanceStatus.checkedIn && !attendanceStatus.checkedOut) {
    startCountdownTimer();
  }
}

// Calculate shift start time (dynamic based on staff settings)
function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getConfiguredShiftDate(dateString, settings, shiftType, prayerTimes) {
  const schedule = settings.workSchedule || {};
  const isStart = shiftType === 'start';
  const mode = isStart ? schedule.startTimeMode : schedule.endTimeMode;
  const fixedTime = isStart ? schedule.fixedStartTime : schedule.fixedEndTime;
  const baseDate = new Date(`${dateString}T00:00:00`);

  if (mode === 'fixed') {
    if (!fixedTime) return null;
    const match = fixedTime.match(/^(\d{2}):(\d{2})$/);
    if (!match) return null;
    baseDate.setHours(Number(match[1]), Number(match[2]), 0, 0);
    return baseDate;
  }

  const prayerName = isStart ? 'asr' : (schedule.endPrayer === 'maghrib' ? 'maghrib' : 'isha');
  const prayerTime = prayerTimes?.[prayerName];
  if (!prayerTime) return null;

  const offsetValue = isStart
    ? schedule.minutesAfterAsr
    : (prayerName === 'maghrib' ? schedule.minutesAfterMaghrib : schedule.minutesAfterIsha);
  const parsedOffset = Number(offsetValue);
  const defaultOffset = isStart ? 15 : 5;
  const offsetMinutes = offsetValue !== undefined && offsetValue !== null && Number.isFinite(parsedOffset)
    ? parsedOffset
    : defaultOffset;
  const [hours, minutes] = prayerTime.split(':').map(Number);
  baseDate.setHours(hours, minutes + offsetMinutes, 0, 0);
  return baseDate;
}

function formatConfiguredShiftTime(date) {
  return date
    ? date.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true })
    : '--:--';
}

async function calculateShiftStart(prayerTimes, staffId, dateString) {
  const settings = await getStaffSettings(staffId);
  return formatConfiguredShiftTime(getConfiguredShiftDate(dateString, settings, 'start', prayerTimes));
}

async function calculateShiftEnd(prayerTimes, staffId, dateString) {
  const settings = await getStaffSettings(staffId);
  return formatConfiguredShiftTime(getConfiguredShiftDate(dateString, settings, 'end', prayerTimes));
}

function getMultiShiftScheduleTimes(dateString, settings, shiftId, prayerTimes) {
  const schedule = settings.workSchedule || {};
  if (shiftId === 'morning') {
    const morning = schedule.morningShift || {};
    return {
      start: getConfiguredShiftDate(dateString, { workSchedule: { startTimeMode: 'fixed', fixedStartTime: morning.startTime } }, 'start', prayerTimes),
      end: getConfiguredShiftDate(dateString, { workSchedule: { endTimeMode: 'fixed', fixedEndTime: morning.endTime } }, 'end', prayerTimes)
    };
  }

  const asrSchedule = schedule.asrShift || schedule;
  return {
    start: getConfiguredShiftDate(dateString, { workSchedule: asrSchedule }, 'start', prayerTimes),
    end: getConfiguredShiftDate(dateString, { workSchedule: asrSchedule }, 'end', prayerTimes)
  };
}

function getAttendanceDateValue(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (value.seconds) return new Date(value.seconds * 1000);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function escapeAttendanceText(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function getShiftRecordsForMode(attendance, shiftMode) {
  if (attendance.shifts && typeof attendance.shifts === 'object') return attendance.shifts;
  const hasLegacyAttendance = attendance.checkInTime || attendance.checkOutTime ||
    attendance.status === 'present' || attendance.status === 'absent' || attendance.isAnnualVacation;
  if (shiftMode !== 'dual' || !hasLegacyAttendance) return {};

  const legacyFields = [
    'status', 'checkInTime', 'checkOutTime', 'checkInNotes', 'checkOutNotes', 'absentReason',
    'lateMinutes', 'lateDeduction', 'lateDeductionOriginal', 'lateApprovalStatus',
    'earlyMinutes', 'earlyLeaveDeduction', 'earlyLeaveDeductionOriginal', 'earlyLeaveApprovalStatus',
    'absenceDeduction', 'absenceDeductionOriginal', 'absenceApprovalStatus', 'isAnnualVacation'
  ];
  const asrRecord = {};
  legacyFields.forEach(field => {
    if (attendance[field] !== undefined) asrRecord[field] = attendance[field];
  });
  return { asr: asrRecord };
}

function formatAttendanceTime(value) {
  const date = getAttendanceDateValue(value);
  return date ? date.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
}

function calculateShiftDeduction(actualTime, scheduledTime, penaltySettings, kind) {
  if (!actualTime || !scheduledTime) return { minutes: 0, deduction: 0 };
  const difference = kind === 'late'
    ? actualTime.getTime() - scheduledTime.getTime()
    : scheduledTime.getTime() - actualTime.getTime();
  const minutes = Math.max(0, Math.floor(difference / 60000));
  if (minutes === 0 || !penaltySettings?.enabled) return { minutes, deduction: 0 };

  const effectiveMinutes = Math.max(0, minutes - (Number(penaltySettings.graceMinutes) || 0));
  const intervalMinutes = Number(penaltySettings.intervalMinutes) || 30;
  const amount = Number(penaltySettings.amount) || 0;
  let deduction = effectiveMinutes > 0 ? Math.ceil(effectiveMinutes / intervalMinutes) * amount : 0;
  if (penaltySettings.maxDailyPenalty > 0) {
    deduction = Math.min(deduction, penaltySettings.maxDailyPenalty);
  }
  return { minutes, deduction };
}

function calculateShiftAbsenceDeduction(settings, shiftId) {
  const config = settings.penalties?.absencePenalty || { enabled: true, calculationMethod: 'salary_divided_by_30' };
  if (config.enabled === false) return 0;
  const salary = shiftId ? getShiftSalary(settings, shiftId) : getConfiguredBaseSalary(settings);
  if (config.calculationMethod === 'fixed' || config.calculationMethod === 'fixed_amount' || config.calculationMethod === 'custom_amount') {
    return Number(config.fixedAmount ?? config.customAmount) || 0;
  }
  return Math.round(salary / 30);
}

async function renderMultiShiftAttendanceSection(container, today, prayerTimes, settings, staffId) {
  const dateKey = getLocalDateKey(today);
  const attendanceRef = doc(db, 'teacherAttendance', `${staffId}_${dateKey}`);
  const attendanceDoc = await getDoc(attendanceRef);
  const attendance = attendanceDoc.exists() ? attendanceDoc.data() : {};
  const shifts = getShiftRecordsForMode(attendance, settings.workSchedule.shiftMode);
  const shiftIds = settings.workSchedule.shiftMode === 'dual' ? ['morning', 'asr'] : ['morning'];
  const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };

  const shiftCards = shiftIds.map(shiftId => {
    const shiftRecord = shifts[shiftId] || {};
    const times = getMultiShiftScheduleTimes(dateKey, settings, shiftId, prayerTimes);
    const label = shiftId === 'morning' ? 'الوردية الصباحية' : 'وردية العصر';
    const status = shiftRecord.isAnnualVacation ? 'إجازة سنوية مدفوعة' :
      shiftRecord.status === 'absent' ? 'غياب عادي' :
      shiftRecord.checkOutTime ? 'اكتملت الوردية' :
      shiftRecord.checkInTime ? 'تم تسجيل الحضور' : 'لم يبدأ التسجيل';
    const statusClass = shiftRecord.isAnnualVacation ? 'annual-vacation' :
      shiftRecord.status === 'absent' ? 'absent' :
      shiftRecord.checkOutTime ? 'complete' :
      shiftRecord.checkInTime ? 'in-progress' : 'pending';
    let actions = '';

    if ((!shiftRecord.status || shiftRecord.status === 'not-registered') && !shiftRecord.checkInTime) {
      actions = `
        <div class="multi-shift-actions">
          <button class="attendance-btn primary-btn" onclick="openMultiShiftAttendanceModal('${shiftId}', 'checkIn')">تسجيل الحضور</button>
          <button class="attendance-btn absent-btn" onclick="openMultiShiftAttendanceModal('${shiftId}', 'absence')">تسجيل غياب</button>
        </div>`;
    } else if (shiftRecord.checkInTime && !shiftRecord.checkOutTime) {
      actions = `<button class="attendance-btn checkout-btn" onclick="openMultiShiftAttendanceModal('${shiftId}', 'checkOut')">تسجيل الانصراف</button>`;
    }


  window.openMultiShiftAttendanceModal = async function(shiftId, action) {
    if (!['morning', 'asr'].includes(shiftId) || !['checkIn', 'checkOut', 'absence'].includes(action)) return;
    if (action === 'checkIn') {
      const dayInfo = getDayInfo(new Date());
      if (dayInfo.isWeekend || dayInfo.isOfficialHoliday) {
        showDayTypeWarningModal({
          icon: dayInfo.isWeekend ? '🏖️' : '🎉',
          title: dayInfo.isWeekend ? 'اليوم إجازة أسبوعية' : 'اليوم إجازة رسمية',
          message: dayInfo.isWeekend ? 'لا يمكن تسجيل الحضور في أيام الجمعة والسبت' : `الآن فترة إجازة ${dayInfo.holidayInfo?.name || 'رسمية'}`,
          subtitle: dayInfo.isWeekend ? 'التحضير متاح فقط في أيام الدراسة' : '',
          type: dayInfo.isWeekend ? 'weekend' : 'holiday'
        });
        return;
      }
    }

    const teacherId = sessionStorage.getItem('loggedInTeacher');
    const settings = await getStaffSettings(teacherId);
    const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
    const isCheckIn = action === 'checkIn';
    const isCheckOut = action === 'checkOut';
    const isAbsence = action === 'absence';
    const shiftLabel = shiftId === 'morning' ? 'الوردية الصباحية' : 'وردية العصر';
    const title = isCheckIn ? `تسجيل الحضور: ${shiftLabel}` : isCheckOut ? `تسجيل الانصراف: ${shiftLabel}` : `تسجيل الغياب: ${shiftLabel}`;
    const now = new Date();
    const timeValue = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const annualLeaveOption = isAbsence && shiftId === 'asr' ? `
      <div class="multi-shift-vacation-option">
        <label>
          <input type="checkbox" id="multiShiftAnnualLeave" ${vacationDays.remaining <= 0 ? 'disabled' : ''}>
          <span>استخدام إجازة سنوية مدفوعة (المتبقي: ${vacationDays.remaining} أيام)</span>
        </label>
        ${vacationDays.remaining <= 0 ? '<small>لا يوجد رصيد متبقٍ من الإجازة السنوية.</small>' : '<small>تخصم يوماً من رصيد الإجازة ولا تخصم من الراتب.</small>'}
      </div>` : '';

    const modal = document.createElement('div');
    modal.className = 'attendance-modal multi-shift-action-modal';
    modal.innerHTML = `
      <div class="modal-overlay" onclick="closeMultiShiftAttendanceModal()"></div>
      <div class="modal-bottom-sheet">
        <div class="modal-header">
          <h3>${title}</h3>
          <button class="modal-close" onclick="closeMultiShiftAttendanceModal()">×</button>
        </div>
        <div class="modal-body">
          ${isAbsence ? `
            <label class="multi-shift-field-label" for="multiShiftAbsenceReason">سبب الغياب</label>
            <textarea id="multiShiftAbsenceReason" class="notes-textarea" placeholder="اكتب سبب الغياب" required></textarea>
            ${annualLeaveOption}` : `
            <div class="time-display"><span class="time-value">${new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true })}</span></div>
            <label class="manual-time-toggle"><input type="checkbox" id="multiShiftManualTime"> تسجيل وقت يدوي</label>
            <div class="multi-shift-manual-field" id="multiShiftManualField" hidden>
              <label class="multi-shift-field-label" for="multiShiftTime">الوقت</label>
              <input type="time" id="multiShiftTime" class="time-input" value="${timeValue}">
            </div>
            ${isCheckOut ? '<label class="multi-shift-field-label" for="multiShiftNotes">ملاحظات (اختياري)</label><textarea id="multiShiftNotes" class="notes-textarea" placeholder="ملاحظات الانصراف"></textarea>' : '<label class="multi-shift-field-label" for="multiShiftNotes">ملاحظات (اختياري)</label><textarea id="multiShiftNotes" class="notes-textarea" placeholder="ملاحظات الحضور"></textarea>'}`}
        </div>
        <div class="modal-footer">
          <button class="modal-btn primary" onclick="submitMultiShiftAttendanceAction('${shiftId}', '${action}')">تأكيد</button>
          <button class="modal-btn secondary" onclick="closeMultiShiftAttendanceModal()">إلغاء</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 10);

    const manualTimeToggle = document.getElementById('multiShiftManualTime');
    if (manualTimeToggle) {
      manualTimeToggle.addEventListener('change', () => {
        document.getElementById('multiShiftManualField').hidden = !manualTimeToggle.checked;
      });
    }
  };

  window.closeMultiShiftAttendanceModal = function() {
    const modal = document.querySelector('.multi-shift-action-modal');
    if (modal) {
      modal.classList.remove('show');
      setTimeout(() => modal.remove(), 300);
    }
  };

  window.submitMultiShiftAttendanceAction = async function(shiftId, action) {
    const teacherId = sessionStorage.getItem('loggedInTeacher');
    const today = new Date();
    const dateKey = getLocalDateKey(today);
    const attendanceRef = doc(db, 'teacherAttendance', `${teacherId}_${dateKey}`);
    const settingsRef = doc(db, 'staffSettings', teacherId);

    try {
      const [attendanceDoc, settings] = await Promise.all([getDoc(attendanceRef), getStaffSettings(teacherId)]);
      const attendance = attendanceDoc.exists() ? attendanceDoc.data() : {};
      const shifts = getShiftRecordsForMode(attendance, settings.workSchedule.shiftMode);
      const shiftRecord = shifts[shiftId] || {};
      const prayerTimes = await getTodayPrayerTimes();
      const times = getMultiShiftScheduleTimes(dateKey, settings, shiftId, prayerTimes);
      const annualLeave = shiftId === 'asr' && action === 'absence' && document.getElementById('multiShiftAnnualLeave')?.checked;
      let update = {};

      if (action === 'checkIn' || action === 'checkOut') {
        const manualTime = document.getElementById('multiShiftManualTime')?.checked;
        const selectedTime = manualTime ? document.getElementById('multiShiftTime')?.value : '';
        if (manualTime && !selectedTime) {
          alert('الرجاء إدخال الوقت');
          return;
        }
        if (action === 'checkIn' && shiftRecord.status && shiftRecord.status !== 'not-registered' && !shiftRecord.checkInTime) {
          alert('تم تسجيل حالة هذه الوردية مسبقاً.');
          return;
        }
        if (action === 'checkOut' && !shiftRecord.checkInTime) {
          alert('يجب تسجيل الحضور لهذه الوردية أولاً.');
          return;
        }
        if ((action === 'checkIn' && !times.start) || (action === 'checkOut' && !times.end)) {
          alert('إعداد وقت بداية أو نهاية الوردية غير مكتمل.');
          return;
        }
        const actualTime = selectedTime
          ? new Date(`${dateKey}T${selectedTime}:00`)
          : new Date();
        const notes = document.getElementById('multiShiftNotes')?.value.trim() || '';
        if (action === 'checkIn') {
          const penalty = calculateShiftDeduction(actualTime, times.start, settings.penalties?.latePenalty, 'late');
          update = {
            status: 'present',
            checkInTime: Timestamp.fromDate(actualTime),
            scheduledStartTime: times.start ? Timestamp.fromDate(times.start) : null,
            scheduledEndTime: times.end ? Timestamp.fromDate(times.end) : null,
            checkInNotes: notes,
            lateMinutes: penalty.minutes,
            lateDeduction: penalty.deduction
          };
        } else {
          const penalty = calculateShiftDeduction(actualTime, times.end, settings.penalties?.earlyLeavePenalty, 'early');
          update = {
            checkOutTime: Timestamp.fromDate(actualTime),
            scheduledEndTime: times.end ? Timestamp.fromDate(times.end) : null,
            checkOutNotes: notes,
            earlyMinutes: penalty.minutes,
            earlyLeaveDeduction: penalty.deduction
          };
        }
      } else if (action === 'absence') {
        const reason = document.getElementById('multiShiftAbsenceReason')?.value.trim();
        if (!reason) {
          alert('الرجاء كتابة سبب الغياب');
          return;
        }
        if (shiftRecord.checkInTime || (shiftRecord.status && shiftRecord.status !== 'not-registered')) {
          alert('تم تسجيل حالة هذه الوردية مسبقاً.');
          return;
        }
        const currentVacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
        if (annualLeave && Number(currentVacationDays.remaining) <= 0) {
          alert('لا يوجد رصيد متبقٍ من الإجازة السنوية.');
          return;
        }
        update = {
          status: annualLeave ? 'annual-vacation' : 'absent',
          isAnnualVacation: Boolean(annualLeave),
          absenceDeduction: annualLeave ? 0 : calculateShiftAbsenceDeduction(settings, shiftId),
          absentReason: reason,
          scheduledStartTime: times.start ? Timestamp.fromDate(times.start) : null,
          scheduledEndTime: times.end ? Timestamp.fromDate(times.end) : null
        };
      } else {
        return;
      }

      const updatedShift = { ...shiftRecord, ...update, updatedAt: serverTimestamp() };
      const updatedShifts = { ...shifts, [shiftId]: updatedShift };
      const batch = writeBatch(db);
      batch.set(attendanceRef, {
        teacherId,
        staffId: teacherId,
        date: dateKey,
        shifts: updatedShifts,
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (annualLeave) {
        const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
        batch.set(settingsRef, {
          vacationDays: {
            ...vacationDays,
            used: (Number(vacationDays.used) || 0) + 1,
            remaining: Math.max(0, (Number(vacationDays.remaining) || 0) - 1)
          },
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      await batch.commit();
      firestoreCache.delete(`staffSettings_${teacherId}`);
      window.closeMultiShiftAttendanceModal();
      showSuccessAnimation(action === 'absence'
        ? annualLeave ? 'تم تسجيل الإجازة السنوية المدفوعة لوردية العصر.' : 'تم تسجيل الغياب للوردية.'
        : action === 'checkIn' ? 'تم تسجيل حضور الوردية.' : 'تم تسجيل انصراف الوردية.');
      await loadTeacherAttendanceSection(document.getElementById('teacherMainContent'));
    } catch (error) {
      console.error('Error saving multi-shift attendance:', error);
      alert('تعذر حفظ تسجيل الوردية. الرجاء المحاولة مرة أخرى.');
    }
  };
    return `
      <section class="multi-shift-card ${statusClass}">
        <div class="multi-shift-card-header">
          <div>
            <h2>${label}</h2>
            <span class="multi-shift-status">${status}</span>
          </div>
        </div>
        <div class="multi-shift-schedule">
          <div><span>بداية الدوام</span><strong>${formatConfiguredShiftTime(times.start)}</strong></div>
          <div><span>نهاية الدوام</span><strong>${formatConfiguredShiftTime(times.end)}</strong></div>
        </div>
        <div class="multi-shift-actual">
          <div><span>الحضور</span><strong>${formatAttendanceTime(shiftRecord.checkInTime)}</strong></div>
          <div><span>الانصراف</span><strong>${formatAttendanceTime(shiftRecord.checkOutTime)}</strong></div>
        </div>
        ${shiftRecord.status === 'absent' ? `<p class="multi-shift-note">${escapeAttendanceText(shiftRecord.absentReason || 'تم تسجيل الغياب')}</p>` : ''}
        ${shiftRecord.isAnnualVacation ? '<p class="multi-shift-note">إجازة مدفوعة، دون خصم من الراتب.</p>' : ''}
        ${actions}
      </section>`;
  }).join('');

  container.innerHTML = `
    <div class="attendance-page multi-shift-attendance-page">
      <div class="attendance-header">
        <h1 class="attendance-title">تسجيل الحضور والانصراف</h1>
        <div class="attendance-date"><span>${today.toLocaleDateString('ar-SA', { weekday: 'long' })}</span><span class="date-separator">—</span><span>${today.toLocaleDateString('ar-SA')}</span></div>
      </div>
      ${settings.workSchedule.shiftMode === 'dual' ? `
        <div class="vacation-balance-card multi-shift-vacation-balance">
          <h3 class="vacation-card-title">رصيد الإجازة السنوية لوردية العصر</h3>
          <div class="vacation-stats">
            <div class="vacation-stat-item"><div class="stat-content"><div class="stat-label">المخصص</div><div class="stat-value">${vacationDays.annual} أيام</div></div></div>
            <div class="vacation-stat-item used"><div class="stat-content"><div class="stat-label">المستخدم</div><div class="stat-value">${vacationDays.used} أيام</div></div></div>
            <div class="vacation-stat-item remaining"><div class="stat-content"><div class="stat-label">المتبقي</div><div class="stat-value">${vacationDays.remaining} أيام</div></div></div>
          </div>
          <p class="input-hint">الإجازة السنوية متاحة لوردية العصر فقط، وهي مدفوعة.</p>
        </div>` : ''}
      <div class="multi-shift-cards">${shiftCards}</div>
    </div>`;
}

// Get teacher attendance status for today
async function getTeacherAttendanceStatus(teacherId, date) {
  const dateStr = date.toISOString().split('T')[0];
  
  try {
    const attendanceRef = doc(db, 'teacherAttendance', `${teacherId}_${dateStr}`);
    const attendanceDoc = await getDoc(attendanceRef);
    
    if (attendanceDoc.exists()) {
      const data = attendanceDoc.data();
      return {
        exists: true,
        checkedIn: !!data.checkInTime,
        checkedOut: !!data.checkOutTime,
        isAbsent: data.status === 'absent',
        checkInTime: data.checkInTime,
        checkOutTime: data.checkOutTime,
        checkInNotes: data.checkInNotes || '',
        checkOutNotes: data.checkOutNotes || '',
        absentReason: data.absentReason || '',
        lateDeduction: data.lateDeduction || 0,
        earlyLeaveDeduction: data.earlyLeaveDeduction || 0
      };
    }
    
    return {
      exists: false,
      checkedIn: false,
      checkedOut: false,
      isAbsent: false
    };
  } catch (error) {
    console.error('Error getting attendance status:', error);
    return {
      exists: false,
      checkedIn: false,
      checkedOut: false,
      isAbsent: false
    };
  }
}

// Render attendance content based on status
function renderAttendanceContent(status) {
  if (status.isAbsent) {
    return renderAbsentState(status);
  } else if (status.checkedOut) {
    return renderCheckedOutState(status);
  } else if (status.checkedIn) {
    return renderCheckedInState(status);
  } else {
    return renderInitialState();
  }
}

// Render initial state (before check-in)
function renderInitialState() {
  return `
    <div class="attendance-actions">
      <button class="attendance-btn primary-btn" onclick="window.showCheckInModal()">
        <span class="btn-icon">✅</span>
        <span class="btn-text">تسجيل الحضور</span>
      </button>
      
      <button class="attendance-btn absent-btn" onclick="window.showAbsentModal()">
        <span class="btn-icon">❌</span>
        <span class="btn-text">غائب اليوم</span>
      </button>
    </div>
    
    <div class="attendance-note">
      ⚠️ إذا لم تسجل حضورك حتى الساعة 9:00 مساءً، سيتم احتسابك غائباً تلقائياً
    </div>
  `;
}

// Render checked-in state
function renderCheckedInState(status) {
  const checkInTime = status.checkInTime ? new Date(status.checkInTime.seconds * 1000).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true }) : '--:--';
  
  return `
    <div class="status-card success-card">
      <div class="status-header">
        <span class="status-icon">🟢</span>
        <span class="status-label">الحالة: حاضر</span>
      </div>
      <div class="status-details">
        <div class="status-detail-item">
          <span class="detail-icon">🕘</span>
          <span class="detail-label">وقت الحضور:</span>
          <span class="detail-value">${checkInTime}</span>
        </div>
        <div class="status-detail-item">
          <span class="detail-icon">⏳</span>
          <span class="detail-label">المتبقي لنهاية الدوام:</span>
          <span class="detail-value" id="countdownTimer">جاري الحساب...</span>
        </div>
      </div>
      ${status.checkInNotes ? `<div class="status-notes">📝 ${status.checkInNotes}</div>` : ''}
    </div>
    
    <button class="attendance-btn checkout-btn" onclick="window.showCheckOutModal()">
      <span class="btn-icon">📤</span>
      <span class="btn-text">تسجيل الانصراف</span>
    </button>
  `;
}

// Render checked-out state (day summary)
function renderCheckedOutState(status) {
  const checkInTime = status.checkInTime ? new Date(status.checkInTime.seconds * 1000).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true }) : '--:--';
  const checkOutTime = status.checkOutTime ? new Date(status.checkOutTime.seconds * 1000).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true }) : '--:--';
  
  const today = new Date();
  const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayName = dayNames[today.getDay()];
  const dateStr = today.toLocaleDateString('ar-SA');
  
  return `
    <div class="day-summary-card">
      <h3 class="summary-title">📊 ملخص دوام اليوم</h3>
      <div class="summary-date">${dayName} — ${dateStr}</div>
      
      <div class="summary-times">
        <div class="summary-time-item">
          <span class="time-icon">🕘</span>
          <span class="time-label">وقت الحضور:</span>
          <span class="time-value">${checkInTime}</span>
        </div>
        <div class="summary-time-item">
          <span class="time-icon">📤</span>
          <span class="time-label">وقت الانصراف:</span>
          <span class="time-value">${checkOutTime}</span>
        </div>
      </div>
      
      <div class="deductions-section">
        <h4 class="deductions-title">الخصميات</h4>
        <div class="deductions-grid">
          <div class="deduction-item ${status.lateDeduction > 0 ? 'has-deduction' : ''}">
            <span class="deduction-icon">⏰</span>
            <span class="deduction-label">خصمية التأخير:</span>
            <span class="deduction-value">${status.lateDeduction || 0} ريال</span>
          </div>
          <div class="deduction-item ${status.earlyLeaveDeduction > 0 ? 'has-deduction' : ''}">
            <span class="deduction-icon">📉</span>
            <span class="deduction-label">خصمية الخروج المبكر:</span>
            <span class="deduction-value">${status.earlyLeaveDeduction || 0} ريال</span>
          </div>
        </div>
      </div>
      
      ${status.checkInNotes || status.checkOutNotes ? `
        <div class="summary-notes">
          ${status.checkInNotes ? `<div class="note-item">📝 ملاحظة الحضور: ${status.checkInNotes}</div>` : ''}
          ${status.checkOutNotes ? `<div class="note-item">📝 ملاحظة الانصراف: ${status.checkOutNotes}</div>` : ''}
        </div>
      ` : ''}
      
      <div class="summary-success">
        ✅ تم تسجيل دوام اليوم بنجاح
      </div>
    </div>
  `;
}

// Render absent state
function renderAbsentState(status) {
  const today = new Date();
  const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayName = dayNames[today.getDay()];
  const dateStr = today.toLocaleDateString('ar-SA');
  
  return `
    <div class="status-card absent-card">
      <div class="status-header">
        <span class="status-icon">🔴</span>
        <span class="status-label">الحالة: غائب</span>
      </div>
      <div class="summary-date">${dayName} — ${dateStr}</div>
      
      ${status.absentReason ? `
        <div class="absent-reason">
          <div class="reason-label">سبب الغياب:</div>
          <div class="reason-text">${status.absentReason}</div>
        </div>
      ` : ''}
      
      <div class="absent-note">
        تم تسجيل الغياب لهذا اليوم. سيتم احتساب الخصمية حسب إعدادات الإدارة.
      </div>
    </div>
  `;
}

// Start countdown timer
function startCountdownTimer() {
  const timerElement = document.getElementById('countdownTimer');
  if (!timerElement) return;
  
  const updateTimer = () => {
    const shiftEndElement = document.getElementById('shiftEndTime');
    if (!shiftEndElement) return;
    
    const shiftEndText = shiftEndElement.textContent;
    if (!shiftEndText || shiftEndText === '--:--') {
      timerElement.textContent = 'غير محدد';
      return;
    }
    
    // Parse shift end time
    const now = new Date();
    const endTime = parseArabicTime(shiftEndText);
    
    if (!endTime || endTime <= now) {
      timerElement.textContent = 'انتهى الدوام';
      return;
    }
    
    const diff = endTime - now;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours > 0) {
      timerElement.textContent = `${hours} ساعة و${minutes} دقيقة`;
    } else {
      timerElement.textContent = `${minutes} دقيقة`;
    }
  };
  
  updateTimer();
  setInterval(updateTimer, 60000); // Update every minute
}

// Parse Arabic time format
function parseArabicTime(timeStr) {
  // Convert Arabic numerals and AM/PM
  timeStr = timeStr.replace(/٠/g, '0').replace(/١/g, '1').replace(/٢/g, '2')
    .replace(/٣/g, '3').replace(/٤/g, '4').replace(/٥/g, '5')
    .replace(/٦/g, '6').replace(/٧/g, '7').replace(/٨/g, '8').replace(/٩/g, '9');
  
  const isPM = timeStr.includes('م') || timeStr.includes('PM');
  const isAM = timeStr.includes('ص') || timeStr.includes('AM');
  
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  
  let hours = parseInt(match[1]);
  const minutes = parseInt(match[2]);
  
  if (isPM && hours !== 12) hours += 12;
  if (isAM && hours === 12) hours = 0;
  
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  
  return date;
}

// ===== عرض رسالة تنبيه عند محاولة التسجيل في يوم غير مسموح =====
function showDayTypeWarningModal(options) {
  const modal = document.createElement('div');
  modal.className = 'attendance-modal day-warning-modal';
  modal.innerHTML = `
    <div class="modal-overlay" onclick="closeDayWarningModal()"></div>
    <div class="modal-bottom-sheet">
      <div class="warning-header ${options.type}">
        <div class="warning-icon-large">${options.icon}</div>
        <h2 class="warning-title">${options.title}</h2>
      </div>
      
      <div class="modal-body">
        <div class="warning-message-box">
          <div class="warning-message-main">${options.message}</div>
          ${options.subtitle ? `<div class="warning-message-sub">${options.subtitle}</div>` : ''}
        </div>
        
        <div class="study-days-info">
          <div class="info-icon">📅</div>
          <div class="info-text">
            <div class="info-title">أيام الدراسة:</div>
            <div class="info-value">الأحد • الإثنين • الثلاثاء • الأربعاء • الخميس</div>
          </div>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="modal-btn primary" onclick="closeDayWarningModal()">
          <span class="btn-text">حسناً، فهمت</span>
        </button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  setTimeout(() => modal.classList.add('show'), 10);
}

// Close day warning modal
window.closeDayWarningModal = function() {
  const modal = document.querySelector('.day-warning-modal');
  if (modal) {
    modal.classList.remove('show');
    setTimeout(() => modal.remove(), 300);
  }
};

// Show check-in modal
window.showCheckInModal = function() {
  // ===== التحقق من نوع اليوم قبل السماح بالتسجيل =====
  const today = new Date();
  const todayInfo = getDayInfo(today);
  
  // 🚫 فحص: هل اليوم ويكند (جمعة أو سبت)؟
  if (todayInfo.isWeekend) {
    showDayTypeWarningModal({
      icon: '🏖️',
      title: 'اليوم إجازة أسبوعية',
      message: 'لا يمكن تسجيل الحضور في أيام الجمعة والسبت',
      subtitle: 'التحضير متاح فقط من الأحد إلى الخميس',
      type: 'weekend'
    });
    return;
  }
  
  // 🚫 فحص: هل اليوم إجازة رسمية؟
  if (todayInfo.isOfficialHoliday) {
    showDayTypeWarningModal({
      icon: '🎉',
      title: 'اليوم إجازة رسمية',
      message: `الآن فترة إجازة ${todayInfo.holidayInfo.name}`,
      subtitle: `من ${todayInfo.holidayInfo.startGregorian} إلى ${todayInfo.holidayInfo.endGregorian}`,
      type: 'holiday'
    });
    return;
  }
  
  // ✅ اليوم يوم دراسة عادي - افتح المودل
  const modal = document.createElement('div');
  modal.className = 'attendance-modal';
  modal.innerHTML = `
    <div class="modal-overlay" onclick="closeAttendanceModal()"></div>
    <div class="modal-bottom-sheet">
      <div class="modal-header">
        <h3>✅ تسجيل الحضور</h3>
        <button class="modal-close" onclick="closeAttendanceModal()">✕</button>
      </div>
      
      <div class="modal-body">
        <div class="time-display">
          <span class="time-icon">🕐</span>
          <span class="time-value" id="currentTimeDisplay">${new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
        </div>
        
        <div class="manual-time-toggle">
          <label class="toggle-label">
            <input type="checkbox" id="manualTimeCheckbox" onchange="toggleManualTime()">
            <span>🕘 تسجيل وقت يدوي</span>
          </label>
        </div>
        
        <div id="manualTimeInput" class="manual-time-input" style="display: none;">
          <label>الوقت:</label>
          <input type="time" id="manualCheckInTime" class="time-input">
        </div>
        
        <div class="notes-input">
          <label>📝 ملاحظات (اختياري):</label>
          <textarea id="checkInNotes" class="notes-textarea" placeholder="مثال: ازدحام، ظرف طارئ..."></textarea>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="modal-btn primary" onclick="submitCheckIn()" id="submitCheckInBtn">
          <span class="btn-spinner" style="display: none;">⏳</span>
          <span class="btn-text">تأكيد الحضور</span>
        </button>
        <button class="modal-btn secondary" onclick="closeAttendanceModal()">إلغاء</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  setTimeout(() => modal.classList.add('show'), 10);
  
  // Update current time every second
  const timeInterval = setInterval(() => {
    const timeDisplay = document.getElementById('currentTimeDisplay');
    if (timeDisplay && !document.getElementById('manualTimeCheckbox').checked) {
      timeDisplay.textContent = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true });
    } else {
      clearInterval(timeInterval);
    }
  }, 1000);
};

// Show absent modal
window.showAbsentModal = async function() {
  // Get staff vacation balance
  const teacherId = sessionStorage.getItem('loggedInTeacher');
  const settings = await getStaffSettings(teacherId);
  const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
  
  const modal = document.createElement('div');
  modal.className = 'attendance-modal';
  modal.innerHTML = `
    <div class="modal-overlay" onclick="closeAttendanceModal()"></div>
    <div class="modal-bottom-sheet">
      <div class="modal-header">
        <h3>❌ تسجيل غياب</h3>
        <button class="modal-close" onclick="closeAttendanceModal()">✕</button>
      </div>
      
      <div class="modal-body">
        <div class="absent-warning">
          ⚠️ سيتم تسجيلك غائباً لهذا اليوم
        </div>
        
        <div class="notes-input">
          <label>📝 سبب الغياب:</label>
          <textarea id="absentReason" class="notes-textarea" placeholder="اكتب سبب الغياب..." required></textarea>
        </div>
        
        <!-- Annual Vacation Option -->
        <div class="vacation-option-container">
          <div class="vacation-header">
            <h4 class="vacation-question">🏖 هل هذا الغياب ضمن إجازتك السنوية؟</h4>
            <div class="vacation-balance ${vacationDays.remaining === 0 ? 'vacation-depleted' : ''}">
              <span class="vacation-icon">📅</span>
              <span class="vacation-text">المتبقي: <strong>${vacationDays.remaining}</strong> من ${vacationDays.annual} أيام</span>
            </div>
          </div>
          
          <div class="vacation-radio-group">
            <label class="vacation-radio-label">
              <input type="radio" name="vacationType" value="yes" ${vacationDays.remaining === 0 ? 'disabled' : ''} onchange="toggleVacationWarning()">
              <span class="radio-custom"></span>
              <span class="radio-text">نعم (إجازة سنوية مدفوعة الأجر)</span>
            </label>
            <label class="vacation-radio-label">
              <input type="radio" name="vacationType" value="no" checked onchange="toggleVacationWarning()">
              <span class="radio-custom"></span>
              <span class="radio-text">لا (غياب عادي خاضع للخصم)</span>
            </label>
          </div>
          
          <div id="vacationDepletedWarning" class="vacation-warning" style="display: ${vacationDays.remaining === 0 ? 'block' : 'none'};">
            <div class="warning-icon">⚠️</div>
            <div class="warning-content">
              <strong>لا يوجد رصيد متبقٍ من الإجازات السنوية</strong>
              <p>تم استنفاد جميع أيام الإجازة المسموحة لهذا العام. وسيتم احتساب هذا اليوم كغياب عادي خاضع للخصم.</p>
            </div>
          </div>
          
          <div id="vacationConfirmMsg" class="vacation-confirm-msg" style="display: none;">
            <div class="confirm-icon">✅</div>
            <div class="confirm-content">
              <strong>سيتم تسجيل هذا اليوم كإجازة سنوية</strong>
              <p>• لن يتم خصم أي مبلغ من الراتب</p>
              <p>• سيتم خصم يوم واحد من رصيد الإجازات السنوية</p>
              <p>• الرصيد بعد الحفظ: <strong>${vacationDays.remaining - 1}</strong> أيام</p>
            </div>
          </div>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="modal-btn danger" onclick="submitAbsent()" id="submitAbsentBtn">
          <span class="btn-spinner" style="display: none;">⏳</span>
          <span class="btn-text">تأكيد الغياب</span>
        </button>
        <button class="modal-btn secondary" onclick="closeAttendanceModal()">إلغاء</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  setTimeout(() => modal.classList.add('show'), 10);
};

// Toggle vacation warning messages
window.toggleVacationWarning = function() {
  const selectedValue = document.querySelector('input[name="vacationType"]:checked').value;
  const confirmMsg = document.getElementById('vacationConfirmMsg');
  
  if (selectedValue === 'yes') {
    confirmMsg.style.display = 'block';
  } else {
    confirmMsg.style.display = 'none';
  }
};

// Show check-out modal
window.showCheckOutModal = function() {
  const modal = document.createElement('div');
  modal.className = 'attendance-modal';
  modal.innerHTML = `
    <div class="modal-overlay" onclick="closeAttendanceModal()"></div>
    <div class="modal-bottom-sheet">
      <div class="modal-header">
        <h3>📤 تسجيل الانصراف</h3>
        <button class="modal-close" onclick="closeAttendanceModal()">✕</button>
      </div>
      
      <div class="modal-body">
        <div class="time-display">
          <span class="time-icon">🕐</span>
          <span class="time-value" id="currentTimeDisplay">${new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
        </div>
        
        <div class="manual-time-toggle">
          <label class="toggle-label">
            <input type="checkbox" id="manualTimeCheckbox" onchange="toggleManualTime()">
            <span>🕘 تسجيل وقت يدوي</span>
          </label>
        </div>
        
        <div id="manualTimeInput" class="manual-time-input" style="display: none;">
          <label>الوقت:</label>
          <input type="time" id="manualCheckOutTime" class="time-input">
        </div>
        
        <div class="notes-input">
          <label>📝 ملاحظات (اختياري):</label>
          <textarea id="checkOutNotes" class="notes-textarea" placeholder="مثال: خروج مبكر لظرف عائلي..."></textarea>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="modal-btn primary" onclick="submitCheckOut()" id="submitCheckOutBtn">
          <span class="btn-spinner" style="display: none;">⏳</span>
          <span class="btn-text">تأكيد الانصراف</span>
        </button>
        <button class="modal-btn secondary" onclick="closeAttendanceModal()">إلغاء</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  setTimeout(() => modal.classList.add('show'), 10);
  
  // Update current time every second
  const timeInterval = setInterval(() => {
    const timeDisplay = document.getElementById('currentTimeDisplay');
    if (timeDisplay && !document.getElementById('manualTimeCheckbox').checked) {
      timeDisplay.textContent = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true });
    } else {
      clearInterval(timeInterval);
    }
  }, 1000);
};

// Toggle manual time input
window.toggleManualTime = function() {
  const checkbox = document.getElementById('manualTimeCheckbox');
  const manualInput = document.getElementById('manualTimeInput');
  
  if (checkbox.checked) {
    manualInput.style.display = 'block';
  } else {
    manualInput.style.display = 'none';
  }
};

// Submit check-in
window.submitCheckIn = async function() {
  const btn = document.getElementById('submitCheckInBtn');
  const spinner = btn.querySelector('.btn-spinner');
  const text = btn.querySelector('.btn-text');
  
  // Disable button
  btn.disabled = true;
  spinner.style.display = 'inline-block';
  text.textContent = 'جاري التسجيل...';
  
  try {
    const teacherId = sessionStorage.getItem('loggedInTeacher');
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];
    
    // Get time
    let checkInTime;
    const manualCheckbox = document.getElementById('manualTimeCheckbox');
    if (manualCheckbox.checked) {
      const manualTime = document.getElementById('manualCheckInTime').value;
      if (!manualTime) {
        alert('الرجاء إدخال الوقت');
        btn.disabled = false;
        spinner.style.display = 'none';
        text.textContent = 'تأكيد الحضور';
        return;
      }
      const [hours, minutes] = manualTime.split(':');
      checkInTime = new Date();
      checkInTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    } else {
      checkInTime = new Date();
    }
    
    const notes = document.getElementById('checkInNotes').value;
    
    // Get staff settings for penalty calculations
    const settings = await getStaffSettings(teacherId);
    
    // Calculate if late
    const shiftStartElement = document.getElementById('shiftStartTime');
    const shiftStartText = shiftStartElement ? shiftStartElement.textContent : null;
    const shiftStartTime = shiftStartText ? parseArabicTime(shiftStartText) : null;
    
    let lateDeduction = 0;
    let lateMinutes = 0;
    if (shiftStartTime && checkInTime > shiftStartTime) {
      lateMinutes = Math.floor((checkInTime - shiftStartTime) / (1000 * 60));
      
      // Get penalty settings from staffSettings.penalties.latePenalty
      const latePenalty = settings.penalties?.latePenalty || {
        enabled: true,
        amount: 5,
        intervalMinutes: 30,
        graceMinutes: 0,
        maxDailyPenalty: null,
        roundingMethod: 'ceil'
      };
      
      console.log('⏰ Late penalty settings:', latePenalty);
      console.log('⏰ Late minutes:', lateMinutes);
      console.log('⏰ Shift start time:', shiftStartTime);
      console.log('⏰ Check in time:', checkInTime);
      
      // Check if penalty is enabled
      if (latePenalty.enabled) {
        // Apply grace period
        const gracePeriod = latePenalty.graceMinutes || 0;
        const effectiveLateMinutes = Math.max(0, lateMinutes - gracePeriod);
        
        console.log('⏰ Effective late minutes after grace period:', effectiveLateMinutes);
        
        if (effectiveLateMinutes > 0) {
          // Calculate number of intervals
          const intervals = Math.ceil(effectiveLateMinutes / latePenalty.intervalMinutes);
          lateDeduction = intervals * latePenalty.amount;
          
          console.log('⏰ Intervals:', intervals, 'Deduction before max:', lateDeduction);
          
          // Apply max daily penalty if set
          if (latePenalty.maxDailyPenalty && latePenalty.maxDailyPenalty > 0) {
            lateDeduction = Math.min(lateDeduction, latePenalty.maxDailyPenalty);
          }
          
          console.log('💰 Final late deduction:', lateDeduction);
        }
      }
    }
    
    // Save to Firestore
    const attendanceRef = doc(db, 'teacherAttendance', `${teacherId}_${dateStr}`);
    const attendanceData = {
      teacherId,
      date: dateStr,
      checkInTime: Timestamp.fromDate(checkInTime),
      checkInNotes: notes,
      lateDeduction,
      lateMinutes: lateMinutes || 0,
      status: 'present',
      updatedAt: serverTimestamp()
    };
    
    console.log('💾 Saving attendance to Firestore:', attendanceData);
    
    await setDoc(attendanceRef, attendanceData);
    
    // Show success animation
    showSuccessAnimation('✅ تم تسجيل الحضور بنجاح!');
    
    // Close modal
    closeAttendanceModal();
    
    // Reload section
    const container = document.getElementById('teacherMainContent');
    setTimeout(() => loadTeacherAttendanceSection(container), 1000);
    
  } catch (error) {
    console.error('Error submitting check-in:', error);
    alert('حدث خطأ أثناء التسجيل. الرجاء المحاولة مرة أخرى.');
    btn.disabled = false;
    spinner.style.display = 'none';
    text.textContent = 'تأكيد الحضور';
  }
};

// Submit absent
window.submitAbsent = async function() {
  const btn = document.getElementById('submitAbsentBtn');
  const spinner = btn.querySelector('.btn-spinner');
  const text = btn.querySelector('.btn-text');
  const reason = document.getElementById('absentReason').value.trim();
  
  if (!reason) {
    alert('الرجاء كتابة سبب الغياب');
    return;
  }
  
  // Check if annual vacation is selected
  const isAnnualVacation = document.querySelector('input[name="vacationType"]:checked')?.value === 'yes';
  
  // Disable button
  btn.disabled = true;
  spinner.style.display = 'inline-block';
  text.textContent = 'جاري التسجيل...';
  
  try {
    const teacherId = sessionStorage.getItem('loggedInTeacher');
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];
    
    // Get staff settings for penalty calculations and vacation balance
    const settings = await getStaffSettings(teacherId);
    const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
    
    // Handle annual vacation
    let absenceDeduction = 0;
    let isVacationDay = false;
    let updatedVacationDays = null;
    
    if (isAnnualVacation && vacationDays.remaining > 0) {
      // Annual vacation - no deduction
      absenceDeduction = 0;
      isVacationDay = true;
      
      // Update vacation balance
      updatedVacationDays = {
        annual: vacationDays.annual,
        used: vacationDays.used + 1,
        remaining: vacationDays.remaining - 1
      };
      
      // Update staff settings with new vacation balance
      const settingsRef = doc(db, 'staffSettings', teacherId);
      await updateDoc(settingsRef, {
        vacationDays: updatedVacationDays,
        updatedAt: serverTimestamp()
      });
      
      // Clear cache to force reload
      const cacheKey = `staffSettings_${teacherId}`;
      firestoreCache.delete(cacheKey);
      
    } else {
      // Regular absence - calculate deduction based on salary
      let monthlySalary = 3000;
      
      // Access salary correctly - it's stored as an object with monthlySalary property
      if (settings.salary && typeof settings.salary === 'object') {
        monthlySalary = settings.salary.monthlySalary || 3000;
      } else if (typeof settings.salary === 'number') {
        monthlySalary = settings.salary;
      }
      
      // Get absence penalty settings from staffSettings.penalties.absencePenalty
      const absencePenalty = settings.penalties?.absencePenalty || {
        enabled: true,
        calculationMethod: 'salary_divided_by_30'
      };
      
      console.log('❌ Absence penalty settings:', absencePenalty);
      console.log('💰 Monthly salary for absence calculation:', monthlySalary);
      
      if (absencePenalty.enabled) {
        switch (absencePenalty.calculationMethod) {
          case 'salary_divided_by_30':
            absenceDeduction = Math.round(monthlySalary / 30);
            break;
          case 'custom_amount':
            absenceDeduction = absencePenalty.customAmount || 100;
            break;
          default:
            absenceDeduction = Math.round(monthlySalary / 30);
        }
      }
      
      console.log('💰 Final absence deduction:', absenceDeduction);
    }
    
    // Save to Firestore
    const attendanceRef = doc(db, 'teacherAttendance', `${teacherId}_${dateStr}`);
    await setDoc(attendanceRef, {
      teacherId,
      date: dateStr,
      status: 'absent',
      absentReason: reason,
      absenceDeduction,
      isAnnualVacation: isVacationDay,
      updatedAt: serverTimestamp()
    });
    
    // Show success animation
    if (isVacationDay) {
      showSuccessAnimation('✅ تم تسجيل الإجازة السنوية بنجاح!');
    } else {
      showSuccessAnimation('تم تسجيل الغياب');
    }
    
    // Close modal
    closeAttendanceModal();
    
    // Reload section
    const container = document.getElementById('teacherMainContent');
    setTimeout(() => loadTeacherAttendanceSection(container), 1000);
    
  } catch (error) {
    console.error('Error submitting absent:', error);
    alert('حدث خطأ أثناء التسجيل. الرجاء المحاولة مرة أخرى.');
    btn.disabled = false;
    spinner.style.display = 'none';
    text.textContent = 'تأكيد الغياب';
  }
};

// Submit check-out
window.submitCheckOut = async function() {
  const btn = document.getElementById('submitCheckOutBtn');
  const spinner = btn.querySelector('.btn-spinner');
  const text = btn.querySelector('.btn-text');
  
  // Disable button
  btn.disabled = true;
  spinner.style.display = 'inline-block';
  text.textContent = 'جاري التسجيل...';
  
  try {
    const teacherId = sessionStorage.getItem('loggedInTeacher');
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];
    
    // Get time
    let checkOutTime;
    const manualCheckbox = document.getElementById('manualTimeCheckbox');
    if (manualCheckbox.checked) {
      const manualTime = document.getElementById('manualCheckOutTime').value;
      if (!manualTime) {
        alert('الرجاء إدخال الوقت');
        btn.disabled = false;
        spinner.style.display = 'none';
        text.textContent = 'تأكيد الانصراف';
        return;
      }
      const [hours, minutes] = manualTime.split(':');
      checkOutTime = new Date();
      checkOutTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    } else {
      checkOutTime = new Date();
    }
    
    const notes = document.getElementById('checkOutNotes').value;
    
    // Get staff settings for penalty calculations
    const settings = await getStaffSettings(teacherId);
    
    // Calculate if early leave
    const shiftEndElement = document.getElementById('shiftEndTime');
    const shiftEndText = shiftEndElement ? shiftEndElement.textContent : null;
    const shiftEndTime = shiftEndText ? parseArabicTime(shiftEndText) : null;
    
    let earlyLeaveDeduction = 0;
    let earlyMinutes = 0;
    if (shiftEndTime && checkOutTime < shiftEndTime) {
      earlyMinutes = Math.floor((shiftEndTime - checkOutTime) / (1000 * 60));
      
      // Get penalty settings from staffSettings.penalties.earlyLeavePenalty
      const earlyLeavePenalty = settings.penalties?.earlyLeavePenalty || {
        enabled: true,
        amount: 5,
        intervalMinutes: 30,
        graceMinutes: 5,
        maxDailyPenalty: 15,
        roundingMethod: 'ceil'
      };
      
      console.log('🚪 Early leave penalty settings:', earlyLeavePenalty);
      console.log('🚪 Early minutes:', earlyMinutes);
      
      // Check if early leave penalty is enabled
      if (earlyLeavePenalty.enabled) {
        // Apply grace period
        const gracePeriod = earlyLeavePenalty.graceMinutes || 0;
        const effectiveEarlyMinutes = Math.max(0, earlyMinutes - gracePeriod);
        
        console.log('🚪 Effective early minutes after grace period:', effectiveEarlyMinutes);
        
        if (effectiveEarlyMinutes > 0) {
          // Calculate number of intervals
          const intervals = Math.ceil(effectiveEarlyMinutes / earlyLeavePenalty.intervalMinutes);
          earlyLeaveDeduction = intervals * earlyLeavePenalty.amount;
          
          console.log('🚪 Intervals:', intervals, 'Deduction before max:', earlyLeaveDeduction);
          
          // Apply max daily penalty if set
          if (earlyLeavePenalty.maxDailyPenalty && earlyLeavePenalty.maxDailyPenalty > 0) {
            earlyLeaveDeduction = Math.min(earlyLeaveDeduction, earlyLeavePenalty.maxDailyPenalty);
          }
          
          console.log('💰 Final early leave deduction:', earlyLeaveDeduction);
        }
      }
    }
    
    // Update Firestore
    const attendanceRef = doc(db, 'teacherAttendance', `${teacherId}_${dateStr}`);
    await updateDoc(attendanceRef, {
      checkOutTime: Timestamp.fromDate(checkOutTime),
      checkOutNotes: notes,
      earlyLeaveDeduction,
      updatedAt: serverTimestamp()
    });
    
    // Show success animation
    showSuccessAnimation('✅ تم تسجيل الانصراف بنجاح!');
    
    // Close modal
    closeAttendanceModal();
    
    // Reload section
    const container = document.getElementById('teacherMainContent');
    setTimeout(() => loadTeacherAttendanceSection(container), 1000);
    
  } catch (error) {
    console.error('Error submitting check-out:', error);
    alert('حدث خطأ أثناء التسجيل. الرجاء المحاولة مرة أخرى.');
    btn.disabled = false;
    spinner.style.display = 'none';
    text.textContent = 'تأكيد الانصراف';
  }
};

// Show success animation
function showSuccessAnimation(message) {
  const successDiv = document.createElement('div');
  successDiv.className = 'success-toast';
  successDiv.innerHTML = `
    <div class="success-toast-content">
      <span class="success-icon">✅</span>
      <span class="success-message">${message}</span>
    </div>
  `;
  
  document.body.appendChild(successDiv);
  setTimeout(() => successDiv.classList.add('show'), 10);
  
  setTimeout(() => {
    successDiv.classList.remove('show');
    setTimeout(() => successDiv.remove(), 300);
  }, 3000);
}

// Load Tasks Section
function loadTeacherTasksSection(container) {
  container.innerHTML = `
    <div class="section-header" style="text-align: center; margin-bottom: 30px;">
      <h2 style="color: #ffc107; font-size: 26px; margin-bottom: 10px;">📝 المهام</h2>
      <p style="color: #666; font-size: 14px;">عرض وإدارة المهام</p>
    </div>
    
    <div style="text-align: center; padding: 80px 20px; color: #999;">
      <div style="font-size: 64px; margin-bottom: 20px;">📝</div>
      <p style="font-size: 18px;">قسم المهام قيد التطوير</p>
    </div>
  `;
}

// Load More Section
function loadTeacherMoreSection(container) {
  container.innerHTML = `
    <div class="section-header" style="text-align: center; margin-bottom: 30px;">
      <h2 style="color: #dc3545; font-size: 26px; margin-bottom: 10px;">⋯ المزيد</h2>
      <p style="color: #666; font-size: 14px;">إعدادات ومعلومات إضافية</p>
    </div>
    
    <div class="more-options" style="display: flex; flex-direction: column; gap: 15px;">
      <button class="teacher-more-enrollment-button" type="button" onclick="window.loadTeacherEnrollmentForms()">استمارات الطلاب</button>
      <button onclick="window.logoutTeacher()" style="background: linear-gradient(135deg, #dc3545 0%, #c82333 100%); color: white; padding: 18px; border: none; border-radius: 12px; cursor: pointer; font-size: 16px; font-weight: bold; display: flex; align-items: center; justify-content: center; gap: 10px; box-shadow: 0 3px 10px rgba(220,53,69,0.2);">
        <span style="font-size: 24px;">🚪</span>
        <span>تسجيل الخروج</span>
      </button>
    </div>
  `;
}

window.loadTeacherEnrollmentForms = async function() {
  const container = document.getElementById('teacherMainContent');
  if (!container) return;

  const classId = currentTeacherClassId;
  container.innerHTML = `
    <section class="enrollment-library-page" dir="rtl">
      <header class="enrollment-library-page-header">
        <div>
          <h2>استمارات الطلاب</h2>
          <p>استمارات طلاب الحلقة المسندة إليك</p>
        </div>
        <button class="enrollment-library-back" type="button">العودة إلى المزيد</button>
      </header>
      <div class="enrollment-library-list" aria-live="polite"><p class="enrollment-library-state">جار تحميل الطلاب...</p></div>
    </section>
  `;
  container.querySelector('.enrollment-library-back').addEventListener('click', () => window.switchTeacherSection('more'));

  const list = container.querySelector('.enrollment-library-list');
  if (!classId) {
    list.innerHTML = '<p class="enrollment-library-state">تعذر تحديد الحلقة المسندة إليك.</p>';
    return;
  }

  try {
    const [formsSnapshot, studentsSnapshot, classSnapshot] = await Promise.all([
      getDocs(query(collection(db, 'enrollmentForms'), where('classId', '==', classId))).catch(error => {
        console.warn('Saved enrollment forms are unavailable; using current student data:', error);
        return null;
      }),
      getDocs(query(collection(db, 'users'), where('role', '==', 'student'), where('classId', '==', classId))),
      getDoc(doc(db, 'classes', classId))
    ]);
    const classData = classSnapshot.exists() ? classSnapshot.data() : {};
    const forms = (formsSnapshot?.docs || []).map(formDoc => ({ id: formDoc.id, ...formDoc.data() }));
    const students = studentsSnapshot.docs.map(studentDoc => ({ id: studentDoc.id, ...studentDoc.data() }));
    const studentsWithForms = new Set(forms.map(form => form.studentId));

    students.filter(student => !studentsWithForms.has(student.id)).forEach(student => {
      forms.push({
        id: `current-${student.id}`,
        studentId: student.id,
        studentName: student.name || student.id,
        classId,
        className: classData.className || classData.name || student.className || classId,
        teacherName: classData.teacherName || classData.teacher || student.teacherName || student.teacher,
        formSnapshot: student,
        createdAt: student.registrationDateGregorian || student.addedDate || null,
        isCurrentProfile: true
      });
    });

    if (!forms.length) {
      list.innerHTML = '<p class="enrollment-library-state">لا يوجد طلاب مسجلون في هذه الحلقة حاليًا.</p>';
      return;
    }

    forms.sort((first, second) => (first.studentName || '').localeCompare(second.studentName || '', 'ar'));
    list.replaceChildren();
    forms.forEach(form => {
      const card = document.createElement('article');
      card.className = 'enrollment-library-card';
      const copy = document.createElement('div');
      copy.className = 'enrollment-library-card-copy';
      const name = document.createElement('h3');
      name.textContent = form.studentName || form.studentId;
      const levelNames = { hifz: 'حفظ', dabt: 'ضبط', noorani: 'القاعدة النورانية' };
      const details = document.createElement('p');
      const createdAt = form.createdAt?.toDate?.() || (form.createdAt ? new Date(form.createdAt) : null);
      const dateText = createdAt && !Number.isNaN(createdAt.getTime())
        ? new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { year: 'numeric', month: 'short', day: 'numeric' }).format(createdAt)
        : 'التاريخ غير متوفر';
      const levelText = levelNames[form.formSnapshot?.level] || form.formSnapshot?.level || 'المستوى غير محدد';
      details.textContent = `${form.className || classId} · ${levelText} · ${dateText}${form.isCurrentProfile ? ' · النسخة الحالية من البيانات' : ''}`;
      copy.append(name, details);

      const button = document.createElement('button');
      button.className = 'enrollment-library-action';
      button.type = 'button';
      button.textContent = 'فتح الاستمارة';
      const status = document.createElement('p');
      status.className = 'enrollment-library-action-status';
      status.setAttribute('aria-live', 'polite');
      card.append(copy, button, status);
      list.appendChild(card);

      button.addEventListener('click', async () => {
        button.disabled = true;
        button.textContent = 'جار تجهيز الاستمارة...';
        status.textContent = '';
        try {
          const opened = await openEnrollmentPdf(form.formSnapshot || {}, form);
          if (!opened) status.textContent = 'يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجددًا.';
        } catch (error) {
          console.error('Unable to open student enrollment form:', error);
          status.textContent = 'تعذر تجهيز الاستمارة. حاول مرة أخرى.';
        } finally {
          button.disabled = false;
          button.textContent = 'فتح الاستمارة';
        }
      });
    });
  } catch (error) {
    console.error('Unable to load teacher enrollment forms:', error);
    list.innerHTML = '<p class="enrollment-library-state">تعذر تحميل الطلاب. حاول مرة أخرى.</p>';
  }
};

// Toggle teacher notifications
window.toggleTeacherNotifications = function() {
  alert('قسم الإشعارات قيد التطوير');
};

// Update date and time display
function updateTeacherDateTime() {
  const hijriDateEl = document.getElementById('hijriDateTextTeacher');
  const gregorianTimeEl = document.getElementById('gregorianDateTimeTeacher');
  
  if (!hijriDateEl || !gregorianTimeEl) return;
  
  const now = new Date();
  
  // Accurate Hijri date from internal file or automatic fallback
  try {
    const hijriData = getTodayAccurateHijri();
    const hijriMonths = [
      'المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 
      'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 
      'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
    ];
    const monthName = (hijriData && hijriData.hijriMonth) ? (hijriMonths[hijriData.hijriMonth - 1] || `شهر ${hijriData.hijriMonth}`) : '';
    const dayName = (hijriData && hijriData.dayName) ? hijriData.dayName : new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(now);
    
    if (hijriData && hijriData.hijriDay && monthName && hijriData.hijriYear) {
      hijriDateEl.textContent = `${dayName} ${hijriData.hijriDay} ${monthName} ${hijriData.hijriYear}هـ`;
    } else {
      // Direct browser Intl fallback
      const formatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      hijriDateEl.textContent = `${dayName} ${formatter.format(now)}`;
    }
  } catch (err) {
    console.warn('Error displaying Hijri date in teacher header, using direct format:', err);
    try {
      const dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(now);
      const fallbackFormatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      hijriDateEl.textContent = `${dayName} ${fallbackFormatter.format(now)}`;
    } catch (finalErr) {
      hijriDateEl.textContent = formatAccurateHijriDate(now);
    }
  }
  
  // Gregorian date and time
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayName = days[now.getDay()];
  const date = now.getDate();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  
  gregorianTimeEl.textContent = `${dayName} ${date}/${month}/${year} - ${hours}:${minutes}`;
}

// Start date/time updater
setInterval(updateTeacherDateTime, 1000);
updateTeacherDateTime();

// ============================================
// تعديل/إضافة سجل الحضور (للإدارة فقط)
// ============================================

/**
 * فتح نافذة تعديل/إضافة سجل الحضور
 * @param {string} staffId - معرف الموظف
 * @param {string} date - تاريخ اليوم (YYYY-MM-DD)
 * @param {string} dayName - اسم اليوم
 * @param {object} record - سجل الحضور الحالي (إن وجد)
 */
window.openEditAttendanceModal = async function(staffId, date, dayName, record) {
  // التحقق من صلاحية الإدارة
  const isAdmin = sessionStorage.getItem('loggedInAdmin') === 'true';
  if (!isAdmin) {
    alert('⚠️ هذه الخاصية متاحة للإدارة فقط');
    return;
  }
  
  // Parse record if it's a string (from HTML attribute)
  const parsedRecord = typeof record === 'string' ? JSON.parse(record) : record;
  
  // Get staff settings for vacation balance
  const settings = await getStaffSettings(staffId);
  const vacationDays = settings.vacationDays || { annual: 6, used: 0, remaining: 6 };
  
  // تحديد نوع النافذة: تعديل أم إضافة
  const isEdit = parsedRecord && parsedRecord.status !== 'not-registered' && parsedRecord.status !== 'holiday';
  const title = isEdit ? 'تعديل سجل الحضور' : 'إضافة تسجيل حضور';
  const icon = isEdit ? '✏️' : '➕';
  
  // قيم افتراضية من السجل الحالي
  let defaultCheckIn = '';
  let defaultCheckOut = '';
  let defaultStatus = 'present';
  let defaultIsAnnualVacation = false;
  let defaultNotes = '';
  
  if (isEdit && parsedRecord.status === 'present') {
    // تحويل الوقت من النص إلى HH:MM format
    defaultCheckIn = convertTimeToInput(parsedRecord.actualArrival);
    defaultCheckOut = convertTimeToInput(parsedRecord.actualLeave);
    defaultStatus = 'present';
    defaultNotes = parsedRecord.notes !== '—' ? parsedRecord.notes : '';
  } else if (isEdit && (parsedRecord.status === 'absent' || parsedRecord.status === 'annual-vacation')) {
    defaultStatus = 'absent';
    defaultIsAnnualVacation = parsedRecord.status === 'annual-vacation' || parsedRecord.isAnnualVacation || false;
    defaultNotes = parsedRecord.notes !== '—' ? parsedRecord.notes : '';
  }
  
  // إنشاء Modal
  const modal = document.createElement('div');
  modal.className = 'attendance-modal edit-attendance-modal';
  modal.innerHTML = `
    <div class="modal-overlay" onclick="closeEditAttendanceModal()"></div>
    <div class="modal-bottom-sheet">
      <div class="modal-header admin-edit-header">
        <div class="header-content">
          <h3>${icon} ${title}</h3>
          <div class="header-subtitle">${dayName} — ${formatGregorianDate(date)}</div>
        </div>
        <button class="modal-close" onclick="closeEditAttendanceModal()">✕</button>
      </div>
      
      <div class="modal-body">
        <!-- حالة اليوم -->
        <div class="form-section">
          <label class="form-label">
            <span class="label-icon">📋</span>
            <span class="label-text">حالة اليوم</span>
          </label>
          <div class="status-radio-group">
            <label class="status-radio-label">
              <input type="radio" name="dayStatus" value="present" ${defaultStatus === 'present' ? 'checked' : ''} onchange="toggleStatusFields()">
              <span class="radio-custom"></span>
              <span class="radio-text">✅ حاضر</span>
            </label>
            <label class="status-radio-label">
              <input type="radio" name="dayStatus" value="absent" ${defaultStatus === 'absent' ? 'checked' : ''} onchange="toggleStatusFields()">
              <span class="radio-custom"></span>
              <span class="radio-text">❌ غائب</span>
            </label>
          </div>
        </div>
        
        <!-- حقول الحضور (تظهر فقط إذا كان حاضر) -->
        <div id="presenceFields" style="display: ${defaultStatus === 'present' ? 'block' : 'none'}">
          <div class="form-section">
            <label class="form-label required">
              <span class="label-icon">🕐</span>
              <span class="label-text">وقت الحضور</span>
            </label>
            <input type="time" id="editCheckInTime" class="time-input-field" value="${defaultCheckIn}" required>
          </div>
          
          <div class="form-section">
            <label class="form-label required">
              <span class="label-icon">📤</span>
              <span class="label-text">وقت الانصراف</span>
            </label>
            <input type="time" id="editCheckOutTime" class="time-input-field" value="${defaultCheckOut}" required>
          </div>
        </div>
        
        <!-- حقول الغياب (تظهر فقط إذا كان غائب) -->
        <div id="absenceFields" style="display: ${defaultStatus === 'absent' ? 'block' : 'none'}">
          <div class="form-section vacation-option-section">
            <div class="vacation-header-compact">
              <label class="form-label">
                <span class="label-icon">🏖</span>
                <span class="label-text">هل الغياب ضمن الإجازة السنوية؟</span>
              </label>
              <div class="vacation-balance-compact ${vacationDays.remaining === 0 ? 'vacation-depleted' : ''}">
                <span class="vacation-icon">📅</span>
                <span class="vacation-text">المتبقي: <strong>${vacationDays.remaining}</strong>/${vacationDays.annual}</span>
              </div>
            </div>
            
            <div class="vacation-radio-group-compact">
              <label class="vacation-radio-label">
                <input type="radio" name="vacationType" value="yes" ${defaultIsAnnualVacation ? 'checked' : ''} ${vacationDays.remaining === 0 ? 'disabled' : ''} onchange="toggleVacationWarning()">
                <span class="radio-custom"></span>
                <span class="radio-text">نعم (إجازة سنوية)</span>
              </label>
              <label class="vacation-radio-label">
                <input type="radio" name="vacationType" value="no" ${!defaultIsAnnualVacation ? 'checked' : ''} onchange="toggleVacationWarning()">
                <span class="radio-custom"></span>
                <span class="radio-text">لا (غياب عادي)</span>
              </label>
            </div>
            
            ${vacationDays.remaining === 0 ? `
              <div class="vacation-warning" style="display: block;">
                <div class="warning-icon">⚠️</div>
                <div class="warning-content">لا يوجد رصيد متبقٍ من الإجازات السنوية</div>
              </div>
            ` : `
              <div id="vacationConfirmMsg" class="vacation-confirm-msg" style="display: ${defaultIsAnnualVacation ? 'block' : 'none'};">
                <div class="confirm-icon">✅</div>
                <div class="confirm-content">سيتم احتساب هذا اليوم كإجازة سنوية مدفوعة الأجر</div>
              </div>
            `}
          </div>
        </div>
        
        <!-- الملاحظات -->
        <div class="form-section">
          <label class="form-label">
            <span class="label-icon">📝</span>
            <span class="label-text">الملاحظات</span>
          </label>
          <textarea id="editNotes" class="notes-textarea-field" placeholder="مثال: تعديل إداري، المعلم نسي التسجيل، ظرف طارئ...">${defaultNotes}</textarea>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="modal-btn primary" onclick="saveEditedAttendance('${staffId}', '${date}')" id="saveEditBtn">
          <span class="btn-spinner" style="display: none;">⏳</span>
          <span class="btn-text">💾 حفظ التعديلات</span>
        </button>
        <button class="modal-btn secondary" onclick="closeEditAttendanceModal()">إلغاء</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  setTimeout(() => modal.classList.add('show'), 10);
  
  // تخزين البيانات للاستخدام لاحقاً
  window._editAttendanceData = {
    staffId,
    date,
    dayName,
    originalRecord: record,
    vacationDays
  };
};

/**
 * تبديل عرض الحقول حسب حالة اليوم
 */
window.toggleStatusFields = function() {
  const selectedStatus = document.querySelector('input[name="dayStatus"]:checked').value;
  const presenceFields = document.getElementById('presenceFields');
  const absenceFields = document.getElementById('absenceFields');
  
  if (selectedStatus === 'present') {
    presenceFields.style.display = 'block';
    absenceFields.style.display = 'none';
  } else {
    presenceFields.style.display = 'none';
    absenceFields.style.display = 'block';
  }
};

/**
 * تبديل رسالة تأكيد الإجازة
 */
window.toggleVacationWarning = function() {
  const vacationType = document.querySelector('input[name="vacationType"]:checked')?.value;
  const confirmMsg = document.getElementById('vacationConfirmMsg');
  
  if (confirmMsg) {
    confirmMsg.style.display = vacationType === 'yes' ? 'block' : 'none';
  }
};

/**
 * حفظ التعديلات
 */
window.saveEditedAttendance = async function(staffId, date) {
  const btn = document.getElementById('saveEditBtn');
  const btnText = btn.querySelector('.btn-text');
  const btnSpinner = btn.querySelector('.btn-spinner');
  
  try {
    // إظهار loading
    btn.disabled = true;
    btnSpinner.style.display = 'inline-block';
    btnText.style.display = 'none';
    
    const selectedStatus = document.querySelector('input[name="dayStatus"]:checked').value;
    const notes = document.getElementById('editNotes').value.trim();
    
    const docRef = doc(db, 'teacherAttendance', `${staffId}_${date}`);
    
    // ✅ جلب إعدادات المعلم لحساب الخصميات
    const settings = await getStaffSettings(staffId);
    console.log('⚙️ Staff settings for penalties calculation:', settings);
    
    if (selectedStatus === 'present') {
      // حالة حاضر
      const checkInTime = document.getElementById('editCheckInTime').value;
      const checkOutTime = document.getElementById('editCheckOutTime').value;
      
      // التحقق من ملء الحقول
      if (!checkInTime || !checkOutTime) {
        alert('⚠️ يرجى تعبئة وقت الحضور والانصراف');
        return;
      }
      
      // تحويل الأوقات إلى Date objects
      const checkInDate = new Date(date + 'T' + checkInTime + ':00');
      const checkOutDate = new Date(date + 'T' + checkOutTime + ':00');
      
      // ✅ حساب الخصميات بناءً على الإعدادات
      let lateDeduction = 0;
      let earlyLeaveDeduction = 0;
      let lateMinutes = 0;
      let earlyMinutes = 0;
      
      // جلب مواقيت الصلاة لهذا اليوم
      const prayerTimes = await getPrayerTimesLocal(date);
      const workStartTime = getConfiguredShiftDate(date, settings, 'start', prayerTimes);
      const workEndTime = getConfiguredShiftDate(date, settings, 'end', prayerTimes);
      
      if (workStartTime || workEndTime) {
        
        console.log('🕰️ Work times for', date);
        console.log('   Prayer times:', prayerTimes);
        console.log('   Work start:', workStartTime);
        console.log('   Check in:', checkInDate);
        console.log('   Work end:', workEndTime);
        console.log('   Check out:', checkOutDate);
        
        // حساب خصمية التأخير
        if (workStartTime && checkInDate > workStartTime) {
          lateMinutes = Math.floor((checkInDate - workStartTime) / (1000 * 60));
          
          const latePenalty = settings.penalties?.latePenalty || {
            enabled: true,
            amount: 5,
            intervalMinutes: 30,
            graceMinutes: 0,
            maxDailyPenalty: null
          };
          
          console.log('⚙️ Late penalty settings:', latePenalty);
          
          if (latePenalty.enabled) {
            const effectiveLateMinutes = Math.max(0, lateMinutes - (latePenalty.graceMinutes || 0));
            if (effectiveLateMinutes > 0) {
              const intervals = Math.ceil(effectiveLateMinutes / latePenalty.intervalMinutes);
              lateDeduction = intervals * latePenalty.amount;
              if (latePenalty.maxDailyPenalty && latePenalty.maxDailyPenalty > 0) {
                lateDeduction = Math.min(lateDeduction, latePenalty.maxDailyPenalty);
              }
            }
          } else {
            console.log('⚠️ Late penalty is DISABLED in settings - no deduction');
          }
        }
        
        console.log('💰 Late penalty:', lateDeduction, 'SAR (', lateMinutes, 'minutes late)');
        
        // حساب خصمية الخروج المبكر
        if (workEndTime && checkOutDate < workEndTime) {
          earlyMinutes = Math.floor((workEndTime - checkOutDate) / (1000 * 60));
          
          const earlyLeavePenalty = settings.penalties?.earlyLeavePenalty || {
            enabled: true,
            amount: 5,
            intervalMinutes: 30,
            graceMinutes: 5,
            maxDailyPenalty: 15
          };
          
          console.log('⚙️ Early leave penalty settings:', earlyLeavePenalty);
          
          if (earlyLeavePenalty.enabled) {
            const effectiveEarlyMinutes = Math.max(0, earlyMinutes - (earlyLeavePenalty.graceMinutes || 0));
            if (effectiveEarlyMinutes > 0) {
              const intervals = Math.ceil(effectiveEarlyMinutes / earlyLeavePenalty.intervalMinutes);
              earlyLeaveDeduction = intervals * earlyLeavePenalty.amount;
              if (earlyLeavePenalty.maxDailyPenalty && earlyLeavePenalty.maxDailyPenalty > 0) {
                earlyLeaveDeduction = Math.min(earlyLeaveDeduction, earlyLeavePenalty.maxDailyPenalty);
              }
            }
          } else {
            console.log('⚠️ Early leave penalty is DISABLED in settings - no deduction');
          }
        }
        
        console.log('💰 Early leave penalty:', earlyLeaveDeduction, 'SAR (', earlyMinutes, 'minutes early)!');
      } else {
        console.warn('⚠️ Could not fetch prayer times for', date, '- penalties not calculated');
      }
      
      const attendanceData = {
        teacherId: staffId,
        staffId: staffId,
        date: date,
        gregorianDate: date,
        checkInTime: Timestamp.fromDate(checkInDate),
        checkOutTime: Timestamp.fromDate(checkOutDate),
        status: 'present',
        checkInNotes: notes,
        lateDeduction: lateDeduction, // ✅ محسوبة تلقائياً
        lateMinutes: lateMinutes,
        earlyLeaveDeduction: earlyLeaveDeduction, // ✅ محسوبة تلقائياً
        earlyMinutes: earlyMinutes,
        absenceDeduction: 0,
        updatedAt: serverTimestamp(),
        updatedBy: 'admin',
        editedManually: true
      };
      
      console.log('💾 Saving attendance with calculated penalties:', attendanceData);
      
      await setDoc(docRef, attendanceData, { merge: true });
      
    } else {
      // حالة غائب
      const isAnnualVacation = document.querySelector('input[name="vacationType"]:checked')?.value === 'yes';
      
      // التحقق من رصيد الإجازات
      if (isAnnualVacation) {
        const editData = window._editAttendanceData;
        if (editData.vacationDays.remaining <= 0) {
          alert('⚠️ لا يوجد رصيد كافٍ من الإجازات السنوية');
          return;
        }
      }
      
      // ✅ حساب خصمية الغياب مباشرة من settings
      let absenceDeduction = 0;
      if (!isAnnualVacation) {
        // التحقق من تفعيل خصمية الغياب
        const absencePenalty = settings.penalties?.absencePenalty || {
          enabled: true,
          calculationMethod: 'salary_divided_by_30',
          fixedAmount: 100
        };
        
        console.log('⚙️ Absence penalty settings:', absencePenalty);
        
        if (absencePenalty.enabled) {
          // ✅ حساب الخصمية مباشرة من الإعدادات
          const salary = settings.salary?.monthlySalary || settings.salary || 3000;
          
          if (absencePenalty.calculationMethod === 'salary_divided_by_30') {
            absenceDeduction = Math.round(salary / 30);
          } else if (absencePenalty.calculationMethod === 'salary_divided_by_study_days') {
            // حساب أيام الدراسة في الشهر
            const monthYear = date.substring(0, 7);
            const [year, month] = monthYear.split('-').map(Number);
            // استخدام 22 كقيمة افتراضية (يمكن تحسينها لاحقاً)
            const studyDaysInMonth = 22;
            absenceDeduction = Math.round(salary / studyDaysInMonth);
          } else if (absencePenalty.calculationMethod === 'fixed') {
            absenceDeduction = absencePenalty.fixedAmount || 100;
          } else {
            absenceDeduction = Math.round(salary / 30);
          }
          
          console.log('💰 Absence penalty calculated:', absenceDeduction, 'SAR from salary', salary);
        } else {
          console.log('⚠️ Absence penalty is DISABLED in settings - no deduction');
        }
      } else {
        console.log('🏖️ Annual vacation - no penalty');
      }
      
      const attendanceData = {
        teacherId: staffId,
        staffId: staffId,
        date: date,
        gregorianDate: date,
        status: 'absent',
        isAnnualVacation: isAnnualVacation,
        absentReason: notes || (isAnnualVacation ? 'إجازة سنوية معتمدة' : 'غياب'),
        checkInTime: null,
        checkOutTime: null,
        lateDeduction: 0,
        earlyLeaveDeduction: 0,
        absenceDeduction: absenceDeduction, // ✅ محسوبة تلقائياً
        updatedAt: serverTimestamp(),
        updatedBy: 'admin',
        editedManually: true
      };
      
      console.log('💾 Saving absence record with calculated penalty:', attendanceData);
      
      await setDoc(docRef, attendanceData, { merge: true });
      
      // تحديث رصيد الإجازات إذا كانت إجازة سنوية
      if (isAnnualVacation) {
        const settingsRef = doc(db, 'staffSettings', staffId);
        const currentSettings = await getDoc(settingsRef);
        
        if (currentSettings.exists()) {
          const currentVacation = currentSettings.data().vacationDays || { annual: 6, used: 0, remaining: 6 };
          await updateDoc(settingsRef, {
            'vacationDays.used': currentVacation.used + 1,
            'vacationDays.remaining': Math.max(0, currentVacation.remaining - 1),
            updatedAt: serverTimestamp()
          });
        }
      }
    }
    
    // إغلاق النافذة
    closeEditAttendanceModal();
    
    // إظهار رسالة نجاح
    showSuccessMessage('✅ تم حفظ التعديلات بنجاح');
    
    // إعادة تحميل التقرير
    setTimeout(() => {
      if (window.viewStaffAttendanceReport) {
        window.viewStaffAttendanceReport();
      }
    }, 500);
    
  } catch (error) {
    console.error('Error saving attendance:', error);
    alert('حدث خطأ في الحفظ: ' + error.message);
  } finally {
    // إخفاء loading
    btn.disabled = false;
    btnSpinner.style.display = 'none';
    btnText.style.display = 'inline-block';
  }
};

/**
 * إغلاق نافذة التعديل
 */
window.closeEditAttendanceModal = function() {
  const modal = document.querySelector('.edit-attendance-modal');
  if (modal) {
    modal.classList.remove('show');
    setTimeout(() => {
      modal.remove();
      window._editAttendanceData = null;
    }, 300);
  }
};

/**
 * تحويل وقت من نص عربي إلى HH:MM format
 */
function convertTimeToInput(timeStr) {
  if (!timeStr || timeStr === '—' || timeStr === 'غائب' || timeStr.includes('إجازة')) {
    return '';
  }
  
  // إزالة AM/PM بالعربي
  timeStr = timeStr.replace(/ص|م/g, '').trim();
  
  // استخراج الساعات والدقائق
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (match) {
    let hours = parseInt(match[1]);
    const minutes = match[2];
    
    // تحويل إلى 24 ساعة (الأوقات عادة مسائية)
    // هذا تخمين - قد يحتاج تحسين
    if (hours < 12) {
      hours += 12;
    }
    
    return `${String(hours).padStart(2, '0')}:${minutes}`;
  }
  
  return '';
}

/**
 * عرض رسالة نجاح
 */
function showSuccessMessage(message) {
  const toast = document.createElement('div');
  toast.className = 'success-toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.classList.add('show');
  }, 10);
  
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ============================================
// Bulk Penalty Selection Mode Functions
// ============================================

// Store for selected penalties
window._bulkPenaltySelections = new Set();
window._bulkSelectionModeActive = false;

/**
 * Toggle bulk selection mode on/off
 */
window.toggleBulkSelectionMode = function() {
  const modalBody = document.querySelector('.attendance-modal-body');
  
  if (window._bulkSelectionModeActive) {
    // Exit selection mode
    exitBulkSelectionMode();
  } else {
    // Enter selection mode
    window._bulkSelectionModeActive = true;
    window._bulkPenaltySelections.clear();
    
    // Add selection mode class to modal body
    if (modalBody) {
      modalBody.classList.add('selection-mode-active');
    }
    
    // Show selection header
    showSelectionModeHeader();
    
    // ✅ لا نُظهر floating bar إلا عند التحديد الأول
    
    console.log('✅ Bulk selection mode activated');
  }
};

/**
 * Show selection mode header bar
 */
function showSelectionModeHeader() {
  const tableWrapper = document.querySelector('.table-wrapper');
  
  if (!tableWrapper) return;
  
  // Check if header already exists
  if (document.getElementById('penalty-selection-header')) return;
  
  const header = document.createElement('div');
  header.id = 'penalty-selection-header';
  header.className = 'penalty-selection-header';
  header.innerHTML = `
    <div class="selection-mode-label">
      <span class="selection-mode-badge">نشط</span>
      <span>وضع التحديد المتعدد</span>
    </div>
    <div class="selection-controls">
      <button class="selection-control-btn select-all" onclick="selectAllPenalties()">تحديد الكل</button>
      <button class="selection-control-btn clear-all" onclick="clearAllSelections()">إلغاء التحديد</button>
      <button class="selection-control-btn exit-mode" onclick="exitBulkSelectionMode()">إنهاء</button>
    </div>
  `;
  
  tableWrapper.parentNode.insertBefore(header, tableWrapper);
}

/**
 * Select all penalties in the table
 */
window.selectAllPenalties = function() {
  const checkboxes = document.querySelectorAll('.penalty-checkbox');
  window._bulkPenaltySelections.clear();
  
  checkboxes.forEach(checkbox => {
    checkbox.checked = true;
    const penaltyKey = checkbox.getAttribute('data-penalty-key');
    if (penaltyKey) {
      window._bulkPenaltySelections.add(penaltyKey);
      highlightSelectedRow(checkbox);
    }
  });
  
  updateFloatingBarCount();
  console.log(`✅ Selected all penalties: ${window._bulkPenaltySelections.size} total`);
};

/**
 * Clear all selections
 */
window.clearAllSelections = function() {
  const checkboxes = document.querySelectorAll('.penalty-checkbox:checked');
  
  checkboxes.forEach(checkbox => {
    checkbox.checked = false;
    unhighlightSelectedRow(checkbox);
  });
  
  window._bulkPenaltySelections.clear();
  updateFloatingBarCount();
  console.log('✅ Cleared all selections');
};

/**
 * Exit bulk selection mode
 */
window.exitBulkSelectionMode = function() {
  const modalBody = document.querySelector('.attendance-modal-body');
  const header = document.getElementById('penalty-selection-header');
  const floatingBar = document.getElementById('penalty-floating-bar');
  
  // Remove selection mode class
  if (modalBody) {
    modalBody.classList.remove('selection-mode-active');
  }
  
  // Remove header
  if (header) {
    header.remove();
  }
  
  // ✅ حذف floating bar تماماً من DOM
  if (floatingBar) {
    floatingBar.classList.remove('show');
    setTimeout(() => {
      floatingBar.remove();
    }, 300); // انتظر انتهاء animation
  }
  
  // Clear selections
  window._bulkPenaltySelections.clear();
  window._bulkSelectionModeActive = false;
  
  // Uncheck all checkboxes and remove highlights
  document.querySelectorAll('.penalty-checkbox:checked').forEach(cb => {
    cb.checked = false;
    unhighlightSelectedRow(cb);
  });
  
  console.log('✅ Exited bulk selection mode');
};

/**
 * Handle individual penalty checkbox change
 */
window.handlePenaltyCheckboxChange = function(checkbox) {
  const penaltyKey = checkbox.getAttribute('data-penalty-key');
  
  if (!penaltyKey) return;
  
  if (checkbox.checked) {
    window._bulkPenaltySelections.add(penaltyKey);
    highlightSelectedRow(checkbox);
    console.log('✅ Penalty selected:', penaltyKey, 'Total:', window._bulkPenaltySelections.size);
  } else {
    window._bulkPenaltySelections.delete(penaltyKey);
    unhighlightSelectedRow(checkbox);
    console.log('❌ Penalty deselected:', penaltyKey, 'Total:', window._bulkPenaltySelections.size);
  }
  
  updateFloatingBarCount();
};

/**
 * Highlight row when penalty is selected
 */
function highlightSelectedRow(checkbox) {
  const row = checkbox.closest('tr');
  if (row) {
    row.classList.add('penalty-row-selected');
    console.log('✅ Row highlighted:', row);
  }
}

/**
 * Remove highlight from row
 */
function unhighlightSelectedRow(checkbox) {
  const row = checkbox.closest('tr');
  if (row) {
    row.classList.remove('penalty-row-selected');
  }
}

/**
 * Update floating bar with selected count
 */
function updateFloatingBarCount() {
  const count = window._bulkPenaltySelections.size;
  let floatingBar = document.getElementById('penalty-floating-bar');
  
  // ✅ إنشاء floating bar فقط عند وجود تحديد
  if (count > 0) {
    if (!floatingBar) {
      floatingBar = document.createElement('div');
      floatingBar.id = 'penalty-floating-bar';
      floatingBar.className = 'penalty-floating-action-bar';
      floatingBar.innerHTML = `
        <div class="floating-bar-info">
          <span class="floating-bar-count" id="penalty-count-badge">0</span>
          <span class="floating-bar-label">خصمية محددة</span>
        </div>
        <div class="floating-bar-actions">
          <button class="floating-action-button approve-btn" onclick="bulkApprovePenalties()">اعتماد الكل</button>
          <button class="floating-action-button pardon-btn" onclick="bulkPardonPenalties()">سماح للكل</button>
          <button class="floating-action-button cancel-btn" onclick="clearAllSelections()">إلغاء</button>
        </div>
      `;
      document.body.appendChild(floatingBar);
      
      // إظهاره بـ animation
      setTimeout(() => {
        floatingBar.classList.add('show');
      }, 10);
    } else {
      floatingBar.classList.add('show');
    }
    
    const countBadge = document.getElementById('penalty-count-badge');
    if (countBadge) {
      countBadge.textContent = count;
      // ✅ تأثير pulse عند التغيير
      countBadge.style.transform = 'scale(1.2)';
      setTimeout(() => {
        countBadge.style.transform = 'scale(1)';
      }, 150);
    }
  } else {
    // ✅ إخفاء وحذف floating bar عند عدم وجود تحديد
    if (floatingBar) {
      floatingBar.classList.remove('show');
      setTimeout(() => {
        floatingBar.remove();
      }, 300);
    }
  }
}

/**
 * Bulk approve selected penalties
 */
window.bulkApprovePenalties = async function() {
  if (window._bulkPenaltySelections.size === 0) {
    alert('⚠️ الرجاء تحديد خصميات أولاً');
    return;
  }
  
  const confirmMsg = `هل أنت متأكد من اعتماد ${window._bulkPenaltySelections.size} خصمية؟`;
  if (!confirm(confirmMsg)) return;
  
  // Show loading
  showBulkActionLoading('جاري اعتماد الخصميات...', window._bulkPenaltySelections.size);
  
  try {
    let successCount = 0;
    let failCount = 0;
    
    // Process each penalty
    for (const penaltyKey of window._bulkPenaltySelections) {
      const [staffId, date, type, shiftId] = penaltyKey.split('|');
      
      try {
        await updatePenaltyStatusSilent(staffId, date, type, 'approved', shiftId || null);
        successCount++;
      } catch (error) {
        console.error(`Failed to approve penalty ${penaltyKey}:`, error);
        failCount++;
      }
    }
    
    // Hide loading
    hideBulkActionLoading();
    
    // Show result
    alert(`✅ تم اعتماد ${successCount} خصمية بنجاح${failCount > 0 ? `\n❌ فشل ${failCount}` : ''}`);
    
    // ✅ Exit selection mode BEFORE refresh (so table rebuilds with onclick handlers)
    exitBulkSelectionMode();
    
    // Refresh modal data
    await window.refreshAttendanceModal();
    
  } catch (error) {
    console.error('Error in bulk approve:', error);
    hideBulkActionLoading();
    alert('❌ حدث خطأ أثناء العملية');
  }
};

/**
 * Bulk pardon selected penalties
 */
window.bulkPardonPenalties = async function() {
  if (window._bulkPenaltySelections.size === 0) {
    alert('⚠️ الرجاء تحديد خصميات أولاً');
    return;
  }
  
  const confirmMsg = `هل أنت متأكد من السماح لـ ${window._bulkPenaltySelections.size} خصمية؟\n(سيتم إلغاء الخصميات)`;
  if (!confirm(confirmMsg)) return;
  
  // Show loading
  showBulkActionLoading('جاري السماح للخصميات...', window._bulkPenaltySelections.size);
  
  try {
    let successCount = 0;
    let failCount = 0;
    
    // Process each penalty
    for (const penaltyKey of window._bulkPenaltySelections) {
      const [staffId, date, type, shiftId] = penaltyKey.split('|');
      
      try {
        await updatePenaltyStatusSilent(staffId, date, type, 'pardoned', shiftId || null);
        successCount++;
      } catch (error) {
        console.error(`Failed to pardon penalty ${penaltyKey}:`, error);
        failCount++;
      }
    }
    
    // Hide loading
    hideBulkActionLoading();
    
    // Show result
    alert(`✅ تم السماح لـ ${successCount} خصمية بنجاح${failCount > 0 ? `\n❌ فشل ${failCount}` : ''}`);
    
    // ✅ Exit selection mode BEFORE refresh (so table rebuilds with onclick handlers)
    exitBulkSelectionMode();
    
    // Refresh modal data
    await window.refreshAttendanceModal();
    
  } catch (error) {
    console.error('Error in bulk pardon:', error);
    hideBulkActionLoading();
    alert('❌ حدث خطأ أثناء العملية');
  }
};

/**
 * Update penalty status silently (without UI feedback)
 */
async function updatePenaltyStatusSilent(staffId, date, type, status, shiftId = null) {
  const docRef = doc(db, 'teacherAttendance', `${staffId}_${date}`);
  
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) {
    throw new Error('Record not found');
  }
  
  const currentData = docSnap.data();
  const penaltyData = shiftId ? currentData.shifts?.[shiftId] : currentData;
  if (!penaltyData) throw new Error('Shift record not found');
  const updateData = {};

  const fields = {
    late: { amount: 'lateDeduction', original: 'lateDeductionOriginal', approval: 'lateApprovalStatus' },
    earlyLeave: { amount: 'earlyLeaveDeduction', original: 'earlyLeaveDeductionOriginal', approval: 'earlyLeaveApprovalStatus' },
    absence: { amount: 'absenceDeduction', original: 'absenceDeductionOriginal', approval: 'absenceApprovalStatus' }
  }[type];
  if (!fields) throw new Error('Unknown penalty type');

  const fieldPrefix = shiftId ? `shifts.${shiftId}.` : '';
  const amount = Number(penaltyData[fields.amount]) || 0;
  const originalAmount = Number(penaltyData[fields.original]) || 0;
  updateData[`${fieldPrefix}${fields.approval}`] = status;
  if (status === 'pardoned') {
    if (!originalAmount && amount > 0) updateData[`${fieldPrefix}${fields.original}`] = amount;
    updateData[`${fieldPrefix}${fields.amount}`] = 0;
  } else if (status === 'approved' && originalAmount > 0) {
    updateData[`${fieldPrefix}${fields.amount}`] = originalAmount;
    updateData[`${fieldPrefix}${fields.original}`] = null;
  }
  
  updateData.updatedAt = serverTimestamp();
  updateData.updatedBy = 'admin_bulk';
  
  await updateDoc(docRef, updateData);
}

/**
 * Show bulk action loading overlay
 */
function showBulkActionLoading(message, count) {
  let loadingOverlay = document.getElementById('bulk-action-loading');
  
  if (!loadingOverlay) {
    loadingOverlay = document.createElement('div');
    loadingOverlay.id = 'bulk-action-loading';
    loadingOverlay.className = 'bulk-action-loading';
    loadingOverlay.innerHTML = `
      <div class="bulk-loading-content">
        <div class="bulk-loading-spinner"></div>
        <div class="bulk-loading-text" id="bulk-loading-text"></div>
        <div class="bulk-loading-subtext" id="bulk-loading-subtext"></div>
      </div>
    `;
    document.body.appendChild(loadingOverlay);
  }
  
  document.getElementById('bulk-loading-text').textContent = message;
  document.getElementById('bulk-loading-subtext').textContent = `معالجة ${count} خصمية`;
  loadingOverlay.classList.add('show');
}

/**
 * Hide bulk action loading overlay
 */
function hideBulkActionLoading() {
  const loadingOverlay = document.getElementById('bulk-action-loading');
  if (loadingOverlay) {
    loadingOverlay.classList.remove('show');
  }
}

console.log('✅ New teacher design functions loaded');
