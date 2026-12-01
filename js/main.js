// Main JavaScript - Role Selection and Navigation
import { initAdmin } from './admin.js';
import { initTeacher, stopNotificationsListener } from './teacher.js';
import { initViewer, stopViewerNotificationsListener } from './viewer.js';
import { initStudent, stopStudentNotificationsListener } from './student.js';
import { db, collection, getDocs, getDoc, doc, query, where, setDoc, addDoc, serverTimestamp } from '../firebase-config.js';
import { formatAccurateHijriDate, getTodayAccurateHijri } from './accurate-hijri-dates.js';

console.log('✅ Main.js is loading - defining window.selectRole');

// Global role selection function - defined immediately
window.selectRole = function(role) {
  // Hide role selection
  document.getElementById('roleSelection').style.display = 'none';
  
  // Hide all sections first
  document.getElementById('adminSection').style.display = 'none';
  document.getElementById('teacherSection').style.display = 'none';
  document.getElementById('studentSection').style.display = 'none';
  document.getElementById('viewerSection').style.display = 'none';
  
  // Hide new viewer design
  const newViewerDesign = document.getElementById('newViewerDesign');
  if (newViewerDesign) {
    newViewerDesign.style.display = 'none';
  }
  
  if (role === 'admin') {
    // Admin password verification
    const password = prompt('🔒 أدخل كلمة السر للمدير:');
    if (password !== 'admin123') {
      alert('❌ كلمة السر خاطئة!');
      document.getElementById('roleSelection').style.display = 'flex';
      return;
    }
    
    // Save admin session
    sessionStorage.setItem('loggedInAdmin', 'true');
    
    document.getElementById('adminSection').style.display = 'block';
    updateDateTime();
    initAdmin();
    
    // Initialize new mobile-first design (wait for DOM and modules to load)
    setTimeout(async () => {
      if (window.initNewAdminDesign) {
        await window.initNewAdminDesign();
      } else {
        console.error('❌ initNewAdminDesign not found!');
      }
    }, 100);
  } else if (role === 'teacher') {
    console.log('👨‍🏫 Teacher role selected');
    
    const teacherSection = document.getElementById('teacherSection');
    const teacherLogin = document.getElementById('teacherLogin');
    const teacherDashboard = document.getElementById('teacherDashboard');
    const newTeacherDesign = document.getElementById('newTeacherDesign');
    const oldTeacherDesign = document.getElementById('oldTeacherDesign');
    
    console.log('🔍 TEACHER - teacherSection found:', !!teacherSection);
    console.log('🔍 TEACHER - teacherLogin found:', !!teacherLogin);
    console.log('🔍 TEACHER - teacherDashboard found:', !!teacherDashboard);
    console.log('🔍 TEACHER - newTeacherDesign found:', !!newTeacherDesign);
    
    if (teacherSection) {
      teacherSection.style.display = 'block';
      teacherSection.style.visibility = 'visible';
    }
    
    if (teacherLogin) {
      teacherLogin.style.display = 'block';
    }
    
    if (teacherDashboard) {
      teacherDashboard.style.display = 'none';
    }
    
    if (newTeacherDesign) {
      newTeacherDesign.style.display = 'none';
    }
    
    if (oldTeacherDesign) {
      oldTeacherDesign.style.display = 'none';
    }
    
    loadStaffForLogin(); // Load all staff members (teachers + viewers + admins)
    console.log('✅ Teacher login screen displayed');
  } else if (role === 'student') {
    const studentSection = document.getElementById('studentSection');
    const studentLogin = document.getElementById('studentLogin');
    const studentDashboard = document.getElementById('studentDashboard');
    
    studentSection.style.display = 'block';
    studentLogin.style.display = 'block';
    studentDashboard.style.display = 'none';
    
    loadTeachersForStudent(); // Load teachers list
  } else if (role === 'viewer') {
    const viewerSection = document.getElementById('viewerSection');
    const viewerLogin = document.getElementById('viewerLogin');
    const viewerDashboard = document.getElementById('viewerDashboard');
    const newViewerDesign = document.getElementById('newViewerDesign');
    
    viewerSection.style.display = 'block';
    viewerLogin.style.display = 'block';
    viewerDashboard.style.display = 'none';
    
    // Hide new design until login
    if (newViewerDesign) {
      newViewerDesign.style.display = 'none';
    }
  }
};

// Mark that selectRole is ready (for the stub function in index.html)
window.selectRoleReady = true;

// Initialize date and time display with Hijri calendar
function updateDateTime() {
  const now = new Date();
  
  // Get accurate Hijri date
  const hijriData = getTodayAccurateHijri();
  const hijriDateFormatted = formatAccurateHijriDate(hijriData);
  
  // Get day name in Arabic
  const dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(now);
  
  // Get time
  const timeOptions = { 
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  };
  const time = now.toLocaleTimeString('ar-SA', timeOptions);
  
  // Combine: "الأربعاء 13 جمادى الآخرة 1447 هـ - 20:30"
  const fullDateTime = `${dayName} ${hijriDateFormatted} - ${time}`;
  
  // Update all date-time displays
  const adminDateTime = document.getElementById('adminDateTime');
  const teacherDateTime = document.getElementById('teacherDateTime');
  const studentDateTime = document.getElementById('studentDateTime');
  const viewerDateTime = document.getElementById('viewerDateTime');
  
  if (adminDateTime) adminDateTime.textContent = fullDateTime;
  if (teacherDateTime) teacherDateTime.textContent = fullDateTime;
  if (studentDateTime) studentDateTime.textContent = fullDateTime;
  if (viewerDateTime) viewerDateTime.textContent = fullDateTime;
}

// Update time every minute
setInterval(updateDateTime, 60000);

// Show role selection page
window.showRoleSelection = function() {
  console.log('🔄 showRoleSelection() called');
  console.trace('Call stack:'); // Show who called this function
  
  const roleSelection = document.getElementById('roleSelection');
  const adminSection = document.getElementById('adminSection');
  const teacherSection = document.getElementById('teacherSection');
  const studentSection = document.getElementById('studentSection');
  const viewerSection = document.getElementById('viewerSection');
  const teacherLogin = document.getElementById('teacherLogin');
  const teacherDashboard = document.getElementById('teacherDashboard');
  const newTeacherDesign = document.getElementById('newTeacherDesign');
  const oldTeacherDesign = document.getElementById('oldTeacherDesign');
  
  // Show roleSelection with !important to override any previous !important
  if (roleSelection) {
    roleSelection.style.setProperty('display', 'flex', 'important');
    roleSelection.style.setProperty('visibility', 'visible', 'important');
  }
  
  // Hide all sections with !important
  if (adminSection) adminSection.style.setProperty('display', 'none', 'important');
  if (teacherSection) teacherSection.style.setProperty('display', 'none', 'important');
  if (studentSection) studentSection.style.setProperty('display', 'none', 'important');
  if (viewerSection) viewerSection.style.setProperty('display', 'none', 'important');
  if (teacherLogin) teacherLogin.style.setProperty('display', 'none', 'important');
  if (teacherDashboard) teacherDashboard.style.setProperty('display', 'none', 'important');
  if (newTeacherDesign) newTeacherDesign.style.setProperty('display', 'none', 'important');
  if (oldTeacherDesign) oldTeacherDesign.style.setProperty('display', 'none', 'important');
  
  const studentLogin = document.getElementById('studentLogin');
  const studentDashboard = document.getElementById('studentDashboard');
  if (studentLogin) studentLogin.style.setProperty('display', 'none', 'important');
  if (studentDashboard) studentDashboard.style.setProperty('display', 'none', 'important');
  
  // Hide new viewer design
  const newViewerDesign = document.getElementById('newViewerDesign');
  if (newViewerDesign) {
    newViewerDesign.style.setProperty('display', 'none', 'important');
  }
  
  console.log('✅ Role selection shown');
};

// Logout function
window.logout = function() {
  sessionStorage.clear();
  stopNotificationsListener(); // Stop teacher notifications listener
  stopViewerNotificationsListener(); // Stop viewer notifications listener
  stopStudentNotificationsListener(); // Stop student notifications listener
  window.showRoleSelection();
};

// Load teachers list for student login
// ============================================
// Load all staff (teachers + viewers + admins) for login
// ============================================
window.staffMembersCache = {}; // Global cache for staff members

async function loadStaffForLogin() {
  const staffSelect = document.getElementById('teacherIdSelect');
  
  try {
    staffSelect.innerHTML = '<option value="">🔄 جاري التحميل...</option>';
    
    // Fetch all staff from classes collection
    const classesSnapshot = await getDocs(collection(db, 'classes'));
    
    if (classesSnapshot.empty) {
      staffSelect.innerHTML = '<option value="">⚠️ لا يوجد موظفين في النظام</option>';
      return;
    }
    
    // Clear cache and rebuild
    window.staffMembersCache = {};
    const staffList = [];
    
    classesSnapshot.forEach(doc => {
      const data = doc.data();
      const staffId = doc.id;
      const staffName = data.teacherName || data.presenterName || data.adminName || data.className || 'بدون اسم';
      const role = data.role || 'غير محدد';
      
      // Store in cache
      window.staffMembersCache[staffId] = {
        name: staffName,
        role: role
      };
      
      // Add to list
      staffList.push({ id: staffId, name: staffName, role: role });
    });
    
    // Sort by name
    staffList.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    
    // Populate dropdown
    staffSelect.innerHTML = '<option value="">-- اختر اسمك من القائمة --</option>';
    
    staffList.forEach(staff => {
      const option = document.createElement('option');
      option.value = staff.id;
      
      // Add role icon
      let roleIcon = '';
      if (staff.role === 'teacher') roleIcon = '👨‍🏫';
      else if (staff.role === 'viewer') roleIcon = '👁️';
      else if (staff.role === 'admin') roleIcon = '⚙️';
      else if (staff.role === 'presenter') roleIcon = '🎤';
      
      option.textContent = `${roleIcon} ${staff.name} (${staff.id})`;
      staffSelect.appendChild(option);
    });
    
    console.log('✅ Loaded', staffList.length, 'staff members');
    
  } catch (error) {
    console.error('❌ Error loading staff:', error);
    staffSelect.innerHTML = '<option value="">⚠️ خطأ في تحميل القائمة</option>';
  }
}

async function loadTeachersForStudent() {
  const teacherSelect = document.getElementById('studentTeacherSelect');
  const studentSelect = document.getElementById('studentNameSelect');
  
  // Hard-coded teacher list (same as in teacher login)
  const teachersList = {
    'ABD01': 'عبدالرحمن السيسي',
    'AMR01': 'عامر هوساوي',
    'ANS01': 'الأستاذ أنس',
    'FSL01': 'فيصل جاويد',
    'HRT01': 'حارث',
    'IBR01': 'إبراهيم الطارقي',
    'JHD01': 'الأستاذ جهاد',
    'JWD01': 'عبدالرحمن جاويد',
    'MZB01': 'مازن البلوشي',
    'MZN01': 'الأستاذ مازن',
    'NBL01': 'الأستاذ نبيل',
    'OMR01': 'الأستاذ عمر',
    'OSM01': 'أسامة حبيب',
    'SLM01': 'سلمان رفيق'
  };
  
  try {
    teacherSelect.innerHTML = '<option value="">-- اختر المعلم --</option>';
    
    // Add all teachers to dropdown
    Object.keys(teachersList).forEach(teacherId => {
      const option = document.createElement('option');
      option.value = teacherId;
      option.textContent = teachersList[teacherId];
      teacherSelect.appendChild(option);
    });
    
    // When teacher is selected, load students
    teacherSelect.addEventListener('change', async (e) => {
      const teacherId = e.target.value;
      studentSelect.innerHTML = '<option value="">-- اختر اسمك --</option>';
      
      if (!teacherId) {
        studentSelect.disabled = true;
        return;
      }
      
      try {
        // Teacher ID is the same as classId (e.g., AMR01, ANS01)
        const classId = teacherId;
        
        // Load students in this class
        const studentsSnap = await getDocs(query(
          collection(db, 'users'),
          where('role', '==', 'student'),
          where('classId', '==', classId)
        ));
        
        if (studentsSnap.empty) {
          studentSelect.innerHTML = '<option value="">-- لا يوجد طلاب في هذه الحلقة --</option>';
          studentSelect.disabled = true;
          return;
        }
        
        studentsSnap.forEach(doc => {
          const student = doc.data();
          const option = document.createElement('option');
          option.value = doc.id;
          option.textContent = student.name || doc.id;
          studentSelect.appendChild(option);
        });
        
        studentSelect.disabled = false;
      } catch (error) {
        console.error('Error loading students:', error);
        studentSelect.innerHTML = '<option value="">-- خطأ في تحميل الطلاب --</option>';
        studentSelect.disabled = true;
      }
    });
    
  } catch (error) {
    console.error('Error loading teachers:', error);
    teacherSelect.innerHTML = '<option value="">-- خطأ في تحميل المعلمين --</option>';
  }
}

// Student login function
window.loginStudent = async function() {
  const studentSelect = document.getElementById('studentNameSelect');
  const studentId = studentSelect.value;
  const studentName = studentSelect.options[studentSelect.selectedIndex].text;
  const password = document.getElementById('studentPasswordInput').value;
  const errorDiv = document.getElementById('studentLoginError');
  
  if (!studentId || studentId === '') {
    errorDiv.textContent = 'يرجى اختيار اسمك من القائمة';
    errorDiv.style.display = 'block';
    return;
  }
  
  if (!password) {
    errorDiv.textContent = 'يرجى إدخال الرقم السري';
    errorDiv.style.display = 'block';
    return;
  }
  
  // Validate password
  if (password === 's12345') {
    // Save student info in session
    sessionStorage.setItem('loggedInStudent', studentId);
    sessionStorage.setItem('loggedInStudentName', studentName);
    
    const studentLogin = document.getElementById('studentLogin');
    const studentDashboard = document.getElementById('studentDashboard');
    
    // Hide login with multiple methods to ensure it works
    studentLogin.style.display = 'none';
    studentLogin.style.visibility = 'hidden';
    studentLogin.style.position = 'absolute';
    studentLogin.style.top = '-9999px';
    studentLogin.style.zIndex = '-1';
    studentLogin.style.opacity = '0';
    studentLogin.style.pointerEvents = 'none';
    
    // Show dashboard
    studentDashboard.style.display = 'block';
    studentDashboard.style.visibility = 'visible';
    studentDashboard.style.position = 'relative';
    studentDashboard.style.zIndex = '1';
    studentDashboard.style.opacity = '1';
    
    // Scroll to top
    window.scrollTo(0, 0);
    
    updateDateTime();
    
    // Initialize student dashboard
    initStudent();
  } else {
    errorDiv.textContent = 'الرقم السري غير صحيح';
    errorDiv.style.display = 'block';
  }
};

// Teacher/Staff login function
window.loginTeacher = async function() {
  const staffSelect = document.getElementById('teacherIdSelect');
  const staffId = staffSelect.value;
  const password = document.getElementById('teacherPasswordInput').value;
  const errorDiv = document.getElementById('loginError');
  
  if (!staffId || !password) {
    errorDiv.textContent = 'الرجاء اختيار الاسم وإدخال الرقم السري';
    errorDiv.classList.add('show');
    return;
  }
  
  // Get staff info from cache
  const staffInfo = window.staffMembersCache[staffId];
  if (!staffInfo) {
    errorDiv.textContent = 'خطأ: لم يتم العثور على بيانات الموظف';
    errorDiv.classList.add('show');
    return;
  }
  
  const staffName = staffInfo.name;
  const staffRole = staffInfo.role;
  
  // ✅ أرقام سرية خاصة لكل معلم
  const staffPasswords = {
    'ANS01': 'ans@12',
    'IBR01': 'ibr@13',
    'OSM01': 'osm@11',
    'HRT01': 'hrt@10',
    'BDR01': 'bdr@33',
    'JHD01': 'jhd@39',
    'SLM01': 'slm@99',
    'SMM01': 'smm@55',
    'AMR01': 'amr@63',
    'ABD01': 'abd@45',
    'OMR01': 'omr@32',
    'FAD01': 'fad@54',
    'MZB01': 'mzb@22',
    'MZN01': 'mzn@87',
    'MOT': 'mot123',
    'NBL01': 'nbl@00',
    'FSL01': 'fsl50',
    'ABM01': 'abm35',
    'HMD01': 'hmd0104',
    'IDR01': 'idr123',
    // JWD01 (عبدالرحمن جاويد) - منقطع، لا يحتاج رقم سري
    // باقي الأعضاء - رقم سري افتراضي
    'default': 't12345'
  };
  
  // التحقق من الرقم السري
  const correctPassword = staffPasswords[staffId] || staffPasswords['default'];
  
  if (password !== correctPassword) {
    errorDiv.textContent = 'الرقم السري غير صحيح';
    errorDiv.classList.add('show');
    return;
  }
  
  // Login successful
  errorDiv.classList.remove('show');
  
  const teacherLogin = document.getElementById('teacherLogin');
  const newTeacherDesign = document.getElementById('newTeacherDesign');
  const oldTeacherDesign = document.getElementById('oldTeacherDesign');
  
  // Hide login with multiple methods to ensure it works
  teacherLogin.style.display = 'none';
  teacherLogin.style.visibility = 'hidden';
  teacherLogin.style.position = 'absolute';
  teacherLogin.style.top = '-9999px';
  teacherLogin.style.zIndex = '-1';
  teacherLogin.style.opacity = '0';
  teacherLogin.style.pointerEvents = 'none';
  
  // Show NEW design
  newTeacherDesign.style.display = 'block';
  newTeacherDesign.style.visibility = 'visible';
  newTeacherDesign.style.position = 'relative';
  newTeacherDesign.style.zIndex = '1';
  newTeacherDesign.style.opacity = '1';
  
  // Hide old design
  oldTeacherDesign.style.display = 'none';
  
  // Scroll to top
  window.scrollTo(0, 0);
  
  // Update staff name in header
  const teacherNameHeader = document.getElementById('teacherNameHeader');
  if (teacherNameHeader) {
    teacherNameHeader.textContent = staffName || staffId;
  }
  
  // OLD CODE (preserved but hidden)
  document.getElementById('teacherDashboard').style.display = 'block';
  document.getElementById('teacherClassDisplay').textContent = staffId;
  document.getElementById('teacherNameDisplay').textContent = staffName;
  
  // Update date and time
  updateDateTime();
  
  // Store logged in staff member (using teacher keys for compatibility)
  sessionStorage.setItem('loggedInTeacher', staffId);
  sessionStorage.setItem('loggedInTeacherName', staffName);
  sessionStorage.setItem('loggedInStaffRole', staffRole);
  
  // Initialize staff member with this ID (works for all roles)
  initTeacher(staffId);
  
  // Load home section for new design
  setTimeout(() => {
    if (typeof window.switchTeacherSection === 'function') {
      window.switchTeacherSection('home');
    }
  }, 100);
  
  // Check if cleanup button should be shown
  if (typeof window.checkCleanupButton === 'function') {
    window.checkCleanupButton();
  }
};

// Teacher logout function
window.logoutTeacher = function() {
  console.log('🚪 Teacher logout initiated');
  
  stopNotificationsListener(); // Stop listening for notifications
  
  // Clear session storage
  sessionStorage.removeItem('loggedInTeacher');
  sessionStorage.removeItem('loggedInTeacherName');
  
  // Clear login form
  const teacherIdSelect = document.getElementById('teacherIdSelect');
  const teacherPasswordInput = document.getElementById('teacherPasswordInput');
  if (teacherIdSelect) teacherIdSelect.value = '';
  if (teacherPasswordInput) teacherPasswordInput.value = '';
  
  // Hide all teacher designs with !important
  const newTeacherDesign = document.getElementById('newTeacherDesign');
  const oldTeacherDesign = document.getElementById('oldTeacherDesign');
  const teacherSection = document.getElementById('teacherSection');
  
  if (newTeacherDesign) newTeacherDesign.style.setProperty('display', 'none', 'important');
  if (oldTeacherDesign) oldTeacherDesign.style.setProperty('display', 'none', 'important');
  if (teacherSection) teacherSection.style.setProperty('display', 'none', 'important');
  
  console.log('✅ Teacher logged out successfully');
  
  // Show role selection
  window.showRoleSelection();
};

// Switch tabs function
window.switchTab = function(tabName) {
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  
  document.getElementById(tabName + 'Tab').classList.add('active');
  event.target.classList.add('active');
  
  // Save active tab to sessionStorage
  sessionStorage.setItem('activeTab', tabName);
};

// Restore active tab
function restoreActiveTab() {
  const activeTab = sessionStorage.getItem('activeTab');
  if (activeTab) {
    console.log('🔄 Restoring active tab:', activeTab);
    
    // Remove active class from all tabs and contents
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    
    // Activate saved tab
    const tabContent = document.getElementById(activeTab + 'Tab');
    if (tabContent) {
      tabContent.classList.add('active');
    }
    
    // Activate corresponding button
    document.querySelectorAll('.tab').forEach(tab => {
      if (tab.getAttribute('onclick')?.includes(`'${activeTab}'`)) {
        tab.classList.add('active');
      }
    });
  }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', async function() {
  updateDateTime();
  console.log('Main.js loaded successfully');
  
  // Check if user is already logged in and restore their session
  await restoreUserSession();
});

// Restore user session on page reload
async function restoreUserSession() {
  // Check for Admin session
  const loggedInAdmin = sessionStorage.getItem('loggedInAdmin');
  
  if (loggedInAdmin === 'true') {
    console.log('🔄 Restoring admin session');
    
    // Hide role selection and show admin section
    document.getElementById('roleSelection').style.display = 'none';
    document.getElementById('adminSection').style.display = 'block';
    
    // Initialize admin dashboard
    updateDateTime();
    await initAdmin();
    console.log('✅ initAdmin() completed');
    
    // Initialize new admin design after ensuring everything is ready
    setTimeout(async () => {
      if (window.initNewAdminDesign) {
        console.log('✅ Calling initNewAdminDesign after session restore');
        await window.initNewAdminDesign();
        console.log('✅ initNewAdminDesign() completed');
      } else {
        console.error('❌ initNewAdminDesign not found after session restore!');
      }
    }, 300);
    
    // Restore active tab after a small delay to ensure DOM is ready
    setTimeout(() => restoreActiveTab(), 100);
    
    return; // Exit early
  }
  
  // Check for Teacher session
  const loggedInTeacher = sessionStorage.getItem('loggedInTeacher');
  const loggedInTeacherName = sessionStorage.getItem('loggedInTeacherName');
  
  console.log('🔍 Checking teacher session...');
  console.log('  - loggedInTeacher:', loggedInTeacher);
  console.log('  - loggedInTeacherName:', loggedInTeacherName);
  
  if (loggedInTeacher && loggedInTeacherName) {
    console.log('✅ Teacher session found! Restoring...', loggedInTeacher);
    
    // Get elements
    const roleSelection = document.getElementById('roleSelection');
    const teacherSection = document.getElementById('teacherSection');
    const teacherLogin = document.getElementById('teacherLogin');
    const newTeacherDesign = document.getElementById('newTeacherDesign');
    const oldTeacherDesign = document.getElementById('oldTeacherDesign');
    const teacherDashboard = document.getElementById('teacherDashboard');
    
    console.log('📋 Elements check:');
    console.log('  - roleSelection:', !!roleSelection);
    console.log('  - teacherSection:', !!teacherSection);
    console.log('  - teacherLogin:', !!teacherLogin);
    console.log('  - newTeacherDesign:', !!newTeacherDesign);
    
    // Hide role selection FIRST
    if (roleSelection) {
      roleSelection.style.setProperty('display', 'none', 'important');
      roleSelection.style.setProperty('visibility', 'hidden', 'important');
      console.log('✓ roleSelection hidden with !important');
    }
    
    // Show teacher section
    if (teacherSection) {
      teacherSection.style.setProperty('display', 'block', 'important');
      teacherSection.style.setProperty('visibility', 'visible', 'important');
      console.log('✓ teacherSection shown');
    }
    
    // Hide teacher login
    if (teacherLogin) {
      teacherLogin.style.setProperty('display', 'none', 'important');
      teacherLogin.style.setProperty('visibility', 'hidden', 'important');
      teacherLogin.style.setProperty('opacity', '0', 'important');
      console.log('✓ teacherLogin hidden with !important');
    }
    
    // Show NEW design instead of old
    if (newTeacherDesign) {
      newTeacherDesign.style.setProperty('display', 'block', 'important');
      newTeacherDesign.style.setProperty('visibility', 'visible', 'important');
      console.log('✓ newTeacherDesign shown with !important');
    }
    
    if (oldTeacherDesign) {
      oldTeacherDesign.style.display = 'none';
    }
    
    // OLD design (preserved but hidden)
    if (teacherDashboard) {
      teacherDashboard.style.display = 'block';
    }
    
    // Restore teacher info in OLD design
    const teacherClassDisplay = document.getElementById('teacherClassDisplay');
    const teacherNameDisplay = document.getElementById('teacherNameDisplay');
    if (teacherClassDisplay) teacherClassDisplay.textContent = loggedInTeacher;
    if (teacherNameDisplay) teacherNameDisplay.textContent = loggedInTeacherName;
    
    // Update teacher name in NEW design header
    const teacherNameHeader = document.getElementById('teacherNameHeader');
    if (teacherNameHeader) {
      teacherNameHeader.textContent = loggedInTeacherName;
      console.log('✓ teacherNameHeader updated');
    }
    
    // Initialize teacher dashboard
    updateDateTime();
    console.log('🔧 Calling initTeacher...');
    initTeacher(loggedInTeacher);
    console.log('✅ initTeacher completed');
    
    if (typeof window.checkCleanupButton === 'function') {
      window.checkCleanupButton();
    }
    
    // Load home section for new design with longer delay (like admin)
    setTimeout(() => {
      console.log('🏠 Loading teacher home section...');
      if (typeof window.switchTeacherSection === 'function') {
        window.switchTeacherSection('home');
        console.log('✅ Home section loaded');
      } else {
        console.error('❌ switchTeacherSection not found!');
      }
    }, 300); // Increased to 300ms like admin
    
    console.log('✅ Teacher session restore complete!');
    return; // Exit early
  }
  
  // Check for Student session
  const loggedInStudent = sessionStorage.getItem('loggedInStudent');
  const loggedInStudentName = sessionStorage.getItem('loggedInStudentName');
  
  if (loggedInStudent && loggedInStudentName) {
    console.log('🔄 Restoring student session:', loggedInStudent);
    
    // Hide role selection and show student dashboard
    document.getElementById('roleSelection').style.display = 'none';
    document.getElementById('studentSection').style.display = 'block';
    document.getElementById('studentLogin').style.display = 'none';
    document.getElementById('studentDashboard').style.display = 'block';
    
    // Initialize student dashboard
    updateDateTime();
    initStudent();
    
    return; // Exit early
  }
  
  // Check for Viewer session
  const loggedInViewer = sessionStorage.getItem('loggedInViewer');
  const loggedInViewerName = sessionStorage.getItem('loggedInViewerName');
  
  if (loggedInViewer && loggedInViewerName) {
    console.log('🔄 Restoring viewer session:', loggedInViewer);
    
    // Hide role selection and show viewer section
    document.getElementById('roleSelection').style.display = 'none';
    document.getElementById('viewerSection').style.display = 'block';
    document.getElementById('viewerLogin').style.display = 'none';
    
    // Show new design
    const newViewerDesign = document.getElementById('newViewerDesign');
    if (newViewerDesign) {
      newViewerDesign.style.display = 'block';
    }
    
    // Update Hijri date
    updateViewerHijriDate();
    
    // Initialize viewer dashboard
    initViewer();
    
    return; // Exit early
  }
  
  // No session found - show role selection
  console.log('👤 No active session - showing role selection');
  const roleSelection = document.getElementById('roleSelection');
  if (roleSelection) {
    roleSelection.style.display = 'flex';
    roleSelection.style.visibility = 'visible';
  }
}

// Double-check that roleSelection stays hidden after restore
setTimeout(() => {
  const loggedInTeacher = sessionStorage.getItem('loggedInTeacher');
  const loggedInAdmin = sessionStorage.getItem('loggedInAdmin');
  const loggedInStudent = sessionStorage.getItem('loggedInStudent');
  const loggedInViewer = sessionStorage.getItem('loggedInViewer');
  
  if (loggedInTeacher || loggedInAdmin || loggedInStudent || loggedInViewer) {
    const roleSelection = document.getElementById('roleSelection');
    if (roleSelection && roleSelection.style.display !== 'none') {
      console.warn('⚠️ roleSelection was visible - forcing hide!');
      roleSelection.style.display = 'none';
      roleSelection.style.visibility = 'hidden';
    }
  }
}, 500);

// ===== Viewer Functions =====

// Viewer login function
window.loginViewer = function() {
  console.log('🎯 loginViewer called');
  const viewerId = document.getElementById('viewerIdInput').value;
  const password = document.getElementById('viewerPasswordInput').value;
  const errorDiv = document.getElementById('viewerLoginError');
  
  console.log('📝 ViewerId:', viewerId);
  console.log('📝 Password:', password ? '***' : '(empty)');
  
  if (!password) {
    console.log('❌ No password entered');
    errorDiv.textContent = 'الرجاء إدخال الرقم السري';
    errorDiv.style.display = 'block';
    return;
  }
  
  if (password !== 'v12345') {
    console.log('❌ Wrong password');
    errorDiv.textContent = 'الرقم السري غير صحيح';
    errorDiv.style.display = 'block';
    return;
  }
  
  console.log('✅ Password correct - logging in...');
  
  // Login successful
  errorDiv.style.display = 'none';
  
  const viewerLogin = document.getElementById('viewerLogin');
  const newViewerDesign = document.getElementById('newViewerDesign');
  
  console.log('🔍 Before hiding:');
  console.log('  - viewerLogin display:', viewerLogin.style.display);
  console.log('  - viewerLogin offsetHeight:', viewerLogin.offsetHeight);
  console.log('  - newViewerDesign display:', newViewerDesign.style.display);
  
  // Hide login with multiple methods to ensure it works
  viewerLogin.style.display = 'none';
  viewerLogin.style.visibility = 'hidden';
  viewerLogin.style.position = 'absolute';
  viewerLogin.style.top = '-9999px';
  viewerLogin.style.zIndex = '-1';
  viewerLogin.style.opacity = '0';
  viewerLogin.style.pointerEvents = 'none';
  
  newViewerDesign.style.display = 'block';
  newViewerDesign.style.visibility = 'visible';
  newViewerDesign.style.position = 'relative';
  newViewerDesign.style.zIndex = '1';
  newViewerDesign.style.opacity = '1';
  
  console.log('🔍 After hiding:');
  console.log('  - viewerLogin display:', viewerLogin.style.display);
  console.log('  - viewerLogin visibility:', viewerLogin.style.visibility);
  console.log('  - viewerLogin position:', viewerLogin.style.position);
  console.log('  - viewerLogin offsetHeight:', viewerLogin.offsetHeight);
  console.log('  - newViewerDesign display:', newViewerDesign.style.display);
  console.log('  - newViewerDesign visibility:', newViewerDesign.style.visibility);
  console.log('  - newViewerDesign offsetHeight:', newViewerDesign.offsetHeight);
  
  // Show bottom navigation
  const bottomNav = document.getElementById('viewerBottomNav');
  if (bottomNav) {
    bottomNav.style.display = 'flex';
    console.log('✅ Bottom nav shown');
  }
  
  // Scroll to top to show dashboard
  window.scrollTo(0, 0);
  console.log('✅ Scrolled to top');
  
  // Update Hijri date
  updateViewerHijriDate();
  
  // Initialize viewer
  initViewer();
  
  // Store logged in viewer
  sessionStorage.setItem('loggedInViewer', viewerId);
  sessionStorage.setItem('loggedInViewerName', 'مازن البلوشي');
};

// Update Viewer Hijri Date
function updateViewerHijriDate() {
  const dateText = document.getElementById('viewerHijriDateText');
  if (!dateText) return;
  
  try {
    const today = new Date();
    const formatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Riyadh'
    });
    dateText.textContent = formatter.format(today);
  } catch (error) {
    console.error('Error formatting Hijri date:', error);
    dateText.textContent = 'التاريخ الهجري';
  }
}

// Switch Viewer Section
window.switchViewerSection = function(section) {
  console.log('🔍 switchViewerSection called with:', section);
  
  // Hide all sections
  const sections = document.querySelectorAll('.viewer-main-section');
  console.log('📊 Total viewer sections found:', sections.length);
  sections.forEach(s => s.classList.remove('active-section'));
  
  // Show selected section
  const sectionMap = {
    'home': 'viewerHomeSection',
    'reports': 'viewerReportsSection',
    'register': 'viewerRegisterSection',
    'tasks': 'viewerTasksSection',
    'more': 'viewerMoreSection',
    'exams': 'viewerExamsSection',
    'honor': 'viewerHonorSection',
    'goals': 'viewerGoalsSection'
  };
  
  const sectionId = sectionMap[section];
  console.log('🎯 Looking for section ID:', sectionId);
  
  const targetSection = document.getElementById(sectionId);
  console.log('📍 Target section found:', targetSection ? 'YES ✅' : 'NO ❌');
  
  if (targetSection) {
    targetSection.classList.add('active-section');
    console.log('✅ Added active-section class to:', sectionId);
  } else {
    console.error('❌ ERROR: Section not found in DOM:', sectionId);
  }
  
  // Update nav buttons
  const navButtons = document.querySelectorAll('.bottom-nav-bar .nav-item');
  navButtons.forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('data-section') === section) {
      btn.classList.add('active');
    }
  });
  
  // Load section-specific data
  if (section === 'home') {
    // Initialize queue tabs and load first tab (Hizb)
    window.switchQueueType('hizb');
  } else if (section === 'register') {
    // Initialize registration form
    window.switchRegistrationType('hizb');
  } else if (section === 'reports') {
    // Load reports if needed
    if (typeof window.loadViewerReports === 'function') {
      window.loadViewerReports();
    }
  } else if (section === 'exams') {
    // Initialize exams section
    if (typeof window.initExamsSection === 'function') {
      window.initExamsSection();
    }
  } else if (section === 'honor') {
    console.log('🏆 Initializing Honor System...');
    // Initialize honor system
    if (typeof window.initHonorSystem === 'function') {
      console.log('✅ window.initHonorSystem function exists, calling it...');
      window.initHonorSystem();
    } else {
      console.error('❌ ERROR: window.initHonorSystem function NOT FOUND!');
    }
  } else if (section === 'goals') {
    // Initialize student goals section
    if (typeof window.initStudentGoals === 'function') {
      window.initStudentGoals();
    } else {
      console.error('❌ ERROR: window.initStudentGoals function NOT FOUND!');
    }
  }
};

// Show Juz List
window.viewerShowJuzList = function() {
  const displayArea = document.getElementById('viewerDisplayArea');
  
  let html = '<h3 style="color: #667eea; margin: 0 0 20px 0; border-bottom: 2px solid #667eea; padding-bottom: 10px;">📖 قائمة الأجزاء القرآنية</h3>';
  html += '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 15px;">';
  
  for (let i = 1; i <= 30; i++) {
    html += `
      <div style="padding: 20px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 10px; color: white; text-align: center; box-shadow: 0 3px 8px rgba(0,0,0,0.15);">
        <div style="font-size: 32px; font-weight: bold; margin-bottom: 5px;">${i}</div>
        <div style="font-size: 14px; opacity: 0.9;">الجزء ${i}</div>
      </div>
    `;
  }
  
  html += '</div>';
  displayArea.innerHTML = html;
};

// Show Surah List
window.viewerShowSurahList = async function() {
  const displayArea = document.getElementById('viewerDisplayArea');
  
  // Import quran data
  const { default: surahData } = await import('./quran-data.js');
  
  let html = '<h3 style="color: #667eea; margin: 0 0 20px 0; border-bottom: 2px solid #667eea; padding-bottom: 10px;">📋 قائمة سور القرآن الكريم</h3>';
  html += '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 15px;">';
  
  surahData.forEach((surah, index) => {
    const gradient = index % 3 === 0 ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' : 
                     index % 3 === 1 ? 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' :
                     'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)';
    
    html += `
      <div style="padding: 15px; background: ${gradient}; border-radius: 10px; color: white; box-shadow: 0 3px 8px rgba(0,0,0,0.15);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <span style="font-size: 20px; font-weight: bold;">${surah.number}</span>
          <span style="font-size: 14px; opacity: 0.9;">${surah.verses} آية</span>
        </div>
        <div style="font-size: 18px; font-weight: bold; margin-bottom: 5px;">${surah.name}</div>
        <div style="font-size: 14px; opacity: 0.9;">${surah.englishName}</div>
      </div>
    `;
  });
  
  html += '</div>';
  displayArea.innerHTML = html;
};

// Show Statistics
window.viewerShowStats = function() {
  const displayArea = document.getElementById('viewerDisplayArea');
  
  const stats = [
    { title: 'عدد السور', value: '114', icon: '📋', color: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
    { title: 'عدد الأجزاء', value: '30', icon: '📖', color: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' },
    { title: 'عدد الآيات', value: '6236', icon: '📝', color: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)' },
    { title: 'عدد الأحزاب', value: '60', icon: '📚', color: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)' },
    { title: 'السور المكية', value: '86', icon: '🕋', color: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)' },
    { title: 'السور المدنية', value: '28', icon: '🕌', color: 'linear-gradient(135deg, #30cfd0 0%, #330867 100%)' }
  ];
  
  let html = '<h3 style="color: #667eea; margin: 0 0 20px 0; border-bottom: 2px solid #667eea; padding-bottom: 10px;">📊 إحصائيات القرآن الكريم</h3>';
  html += '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px;">';
  
  stats.forEach(stat => {
    html += `
      <div style="padding: 25px; background: ${stat.color}; border-radius: 12px; color: white; text-align: center; box-shadow: 0 4px 10px rgba(0,0,0,0.15);">
        <div style="font-size: 50px; margin-bottom: 10px;">${stat.icon}</div>
        <div style="font-size: 36px; font-weight: bold; margin-bottom: 5px;">${stat.value}</div>
        <div style="font-size: 16px; opacity: 0.95;">${stat.title}</div>
      </div>
    `;
  });
  
  html += '</div>';
  
  html += `
    <div style="margin-top: 30px; padding: 25px; background: white; border: 2px solid #667eea; border-radius: 12px;">
      <h4 style="color: #667eea; margin: 0 0 15px 0;">ℹ️ معلومات إضافية</h4>
      <ul style="list-style: none; padding: 0; margin: 0;">
        <li style="padding: 10px; border-bottom: 1px solid #eee;">📌 أطول سورة: البقرة (286 آية)</li>
        <li style="padding: 10px; border-bottom: 1px solid #eee;">📌 أقصر سورة: الكوثر (3 آيات)</li>
        <li style="padding: 10px; border-bottom: 1px solid #eee;">📌 عدد الصفحات: 604 صفحة</li>
        <li style="padding: 10px;">📌 عدد الكلمات: تقريباً 77,439 كلمة</li>
      </ul>
    </div>
  `;
  
  displayArea.innerHTML = html;
};

// =====================================================
// REGISTRATION SECTION - NEW FUNCTIONS
// =====================================================

/**
 * Switch between registration types (Hizb, Juz, Stage)
 */
window.switchRegistrationType = function(type) {
  console.log('🔄 Switching registration type to:', type);
  
  // Update tab active states
  document.querySelectorAll('.reg-type-tab').forEach(tab => {
    tab.classList.remove('active');
    if (tab.dataset.type === type) {
      tab.classList.add('active');
    }
  });
  
  // Update form visibility
  document.querySelectorAll('.reg-form').forEach(form => {
    form.classList.remove('active');
  });
  
  const activeForm = document.getElementById(`regForm${type.charAt(0).toUpperCase() + type.slice(1)}`);
  if (activeForm) {
    activeForm.classList.add('active');
  }
  
  // Load initial data for the selected form
  initializeRegistrationForm(type);
};

/**
 * Switch Queue Type (Hizb, Juz, Stage)
 */
window.switchQueueType = function(type) {
  console.log('🔄 Switching queue type to:', type);
  
  // Update tab active states
  document.querySelectorAll('.queue-type-tab').forEach(tab => {
    tab.classList.remove('active');
    if (tab.dataset.type === type) {
      tab.classList.add('active');
    }
  });
  
  // Update table visibility
  document.querySelectorAll('.queue-table-container').forEach(container => {
    container.classList.remove('active');
  });
  
  const activeContainer = document.getElementById(`queueTable${type.charAt(0).toUpperCase() + type.slice(1)}`);
  if (activeContainer) {
    activeContainer.classList.add('active');
  }
  
  // Load queue data based on type
  if (type === 'hizb') {
    // Check if hizbQueueContainer is empty or has only loading message
    const hizbContainer = document.getElementById('hizbQueueContainer');
    if (hizbContainer && (hizbContainer.children.length === 0 || 
        hizbContainer.querySelector('.loading-message') || 
        hizbContainer.textContent.includes('جاري تحميل'))) {
      if (typeof window.loadHizbQueue === 'function') {
        window.loadHizbQueue();
      } else {
        console.warn('⚠️ loadHizbQueue function not yet implemented');
        hizbContainer.innerHTML = `
          <div style="text-align: center; padding: 40px 20px;">
            <p style="color: #999; font-size: 15px;">نظام عرض الأحزاب قيد التطوير 🔧</p>
          </div>
        `;
      }
    }
  } else if (type === 'juz') {
    // Load Juz queue if not already loaded
    const juzContainer = document.getElementById('dailyQueueContainer');
    if (juzContainer && (juzContainer.children.length === 0 || 
        juzContainer.textContent.includes('جاري التحميل'))) {
      if (typeof window.loadDailyQueue === 'function') {
        window.loadDailyQueue();
      }
    }
  } else if (type === 'stage') {
    // Load Stage queue if not already loaded
    const stageContainer = document.getElementById('stageQueueContainer');
    if (stageContainer && (stageContainer.children.length === 0 || 
        stageContainer.textContent.includes('جاري التحميل'))) {
      if (typeof window.loadStageQueue === 'function') {
        window.loadStageQueue();
      }
    }
  }
};

/**
 * Initialize registration form data
 */
async function initializeRegistrationForm(type) {
  console.log('📝 Initializing registration form for:', type);
  
  // Load teachers
  await loadTeachersForRegistration(type);
  
  // Load Hizb numbers (1-60)
  if (type === 'hizb') {
    loadHizbNumbers();
  }
  
  // Load Juz numbers (1-30)
  if (type === 'juz') {
    loadJuzNumbersForReg();
  }
  
  // Load Hijri date dropdowns (smart + auto-fill today's date)
  await loadHijriDateDropdowns(type);
}

/**
 * Load teachers into registration form
 */
async function loadTeachersForRegistration(type) {
  const selectId = `reg${type.charAt(0).toUpperCase() + type.slice(1)}Teacher`;
  const teacherSelect = document.getElementById(selectId);
  
  if (!teacherSelect) return;
  
  const teachersList = {
    'ABD01': 'عبدالرحمن السيسي',
    'AMR01': 'عامر هوساوي',
    'ANS01': 'الأستاذ أنس',
    'FSL01': 'فيصل جاويد',
    'HRT01': 'حارث',
    'IBR01': 'إبراهيم الطارقي',
    'JHD01': 'الأستاذ جهاد',
    'JWD01': 'عبدالرحمن جاويد',
    'MZB01': 'مازن البلوشي',
    'MZN01': 'الأستاذ مازن',
    'NBL01': 'الأستاذ نبيل',
    'OMR01': 'الأستاذ عمر',
    'OSM01': 'أسامة حبيب',
    'SLM01': 'سلمان رفيق'
  };
  
  teacherSelect.innerHTML = '<option value="">-- اختر المعلم --</option>';
  
  Object.keys(teachersList).forEach(teacherId => {
    const option = document.createElement('option');
    option.value = teacherId;
    option.textContent = teachersList[teacherId];
    teacherSelect.appendChild(option);
  });
}

/**
 * Load students when teacher is selected
 */
window.loadStudentsForReg = async function(type) {
  const teacherSelectId = `reg${type.charAt(0).toUpperCase() + type.slice(1)}Teacher`;
  const studentSelectId = `reg${type.charAt(0).toUpperCase() + type.slice(1)}Student`;
  
  const teacherId = document.getElementById(teacherSelectId)?.value;
  const studentSelect = document.getElementById(studentSelectId);
  
  if (!teacherId || !studentSelect) {
    if (studentSelect) {
      studentSelect.innerHTML = '<option value="">-- اختر المعلم أولاً --</option>';
    }
    return;
  }
  
  try {
    studentSelect.innerHTML = '<option value="">⏳ جاري التحميل...</option>';
    
    const studentsSnap = await getDocs(query(
      collection(db, 'users'),
      where('role', '==', 'student'),
      where('classId', '==', teacherId)
    ));
    
    studentSelect.innerHTML = '<option value="">-- اختر الطالب --</option>';
    
    studentsSnap.forEach(doc => {
      const student = doc.data();
      const option = document.createElement('option');
      option.value = doc.id;
      option.textContent = student.name;
      studentSelect.appendChild(option);
    });
    
    if (studentsSnap.empty) {
      studentSelect.innerHTML = '<option value="">لا يوجد طلاب</option>';
    }
  } catch (error) {
    console.error('Error loading students:', error);
    studentSelect.innerHTML = '<option value="">خطأ في التحميل</option>';
  }
};

/**
 * Load Hizb numbers (1-60)
 */
function loadHizbNumbers() {
  const hizbSelect = document.getElementById('regHizbNumber');
  if (!hizbSelect) return;
  
  hizbSelect.innerHTML = '<option value="">-- اختر الحزب --</option>';
  
  for (let i = 1; i <= 60; i++) {
    const option = document.createElement('option');
    option.value = i;
    option.textContent = `الحزب ${i}`;
    hizbSelect.appendChild(option);
  }
}

/**
 * Load Juz numbers (1-30)
 */
function loadJuzNumbersForReg() {
  const juzSelect = document.getElementById('regJuzNumber');
  if (!juzSelect) return;
  
  juzSelect.innerHTML = '<option value="">-- اختر الجزء --</option>';
  
  for (let i = 1; i <= 30; i++) {
    const option = document.createElement('option');
    option.value = i;
    option.textContent = `الجزء ${i}`;
    juzSelect.appendChild(option);
  }
}

/**
 * Load stages dynamically based on selected pathway
 */
window.loadStagesByPathway = async function() {
  const pathwaySelect = document.getElementById('regStagePathway');
  const stageSelect = document.getElementById('regStageLevel');
  
  if (!pathwaySelect || !stageSelect) return;
  
  const pathway = pathwaySelect.value;
  
  if (!pathway) {
    stageSelect.innerHTML = '<option value="">-- اختر المسار أولاً --</option>';
    return;
  }
  
  try {
    // Import marahil data
    const { getMarahilByPathway } = await import('./quran-marahil.js');
    const marahil = getMarahilByPathway(pathway);
    
    stageSelect.innerHTML = '<option value="">-- اختر المرحلة --</option>';
    
    marahil.forEach(marhalah => {
      const option = document.createElement('option');
      option.value = marhalah.id;
      option.textContent = `${marhalah.icon} ${marhalah.description} (${marhalah.juzCount} أجزاء)`;
      stageSelect.appendChild(option);
    });
    
  } catch (error) {
    console.error('Error loading stages:', error);
    stageSelect.innerHTML = '<option value="">خطأ في التحميل</option>';
  }
};

/**
 * Load Hijri date dropdowns (Day, Month, Year) - SMART version from accurateHijriDates
 */
async function loadHijriDateDropdowns(type) {
  const prefix = `reg${type.charAt(0).toUpperCase() + type.slice(1)}`;
  
  const daySelect = document.getElementById(`${prefix}Day`);
  const monthSelect = document.getElementById(`${prefix}Month`);
  const yearSelect = document.getElementById(`${prefix}Year`);
  
  if (!daySelect || !monthSelect || !yearSelect) return;
  
  try {
    const { accurateHijriDates } = await import('./accurate-hijri-dates.js');
    
    // Extract unique months and years from accurateHijriDates
    const uniqueMonths = new Set();
    const uniqueYears = new Set();
    const monthYearCombinations = new Map(); // Store month-year pairs with their names
    
    accurateHijriDates.forEach(entry => {
      uniqueMonths.add(entry.hijriMonth);
      uniqueYears.add(entry.hijriYear);
      const key = `${entry.hijriYear}-${entry.hijriMonth}`;
      if (!monthYearCombinations.has(key)) {
        monthYearCombinations.set(key, {
          month: entry.hijriMonth,
          year: entry.hijriYear
        });
      }
    });
    
    // Load days (1-30)
    daySelect.innerHTML = '<option value="">اليوم</option>';
    for (let i = 1; i <= 30; i++) {
      const option = document.createElement('option');
      option.value = i;
      option.textContent = i;
      daySelect.appendChild(option);
    }
    
    // Load months - only available ones
    monthSelect.innerHTML = '<option value="">الشهر</option>';
    const monthNames = [
      'محرم', 'صفر', 'ربيع الأول', 'ربيع الثاني',
      'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان',
      'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
    ];
    
    // Sort months and add them
    const sortedMonths = Array.from(uniqueMonths).sort((a, b) => a - b);
    sortedMonths.forEach(monthNum => {
      const option = document.createElement('option');
      option.value = monthNum;
      option.textContent = `${monthNum} - ${monthNames[monthNum - 1]}`;
      monthSelect.appendChild(option);
    });
    
    // Load years - only available ones
    yearSelect.innerHTML = '<option value="">السنة</option>';
    const sortedYears = Array.from(uniqueYears).sort((a, b) => a - b);
    sortedYears.forEach(year => {
      const option = document.createElement('option');
      option.value = year;
      option.textContent = year;
      yearSelect.appendChild(option);
    });
    
    // After loading dropdowns, load today's date automatically
    await setTodayDateForReg(type);
    
  } catch (error) {
    console.error('Error loading smart Hijri date dropdowns:', error);
    
    // Fallback: Load basic options
    daySelect.innerHTML = '<option value="">اليوم</option>';
    for (let i = 1; i <= 30; i++) {
      daySelect.innerHTML += `<option value="${i}">${i}</option>`;
    }
    
    monthSelect.innerHTML = '<option value="">الشهر</option>';
    for (let i = 1; i <= 12; i++) {
      monthSelect.innerHTML += `<option value="${i}">${i}</option>`;
    }
    
    yearSelect.innerHTML = '<option value="">السنة</option>';
    for (let i = 1447; i <= 1448; i++) {
      yearSelect.innerHTML += `<option value="${i}">${i}</option>`;
    }
  }
}

/**
 * Set today's Hijri date in the form
 */
window.setTodayDateForReg = async function(type) {
  const prefix = `reg${type.charAt(0).toUpperCase() + type.slice(1)}`;
  
  try {
    const { getTodayAccurateHijri } = await import('./accurate-hijri-dates.js');
    const today = getTodayAccurateHijri();
    
    if (today) {
      // today is an object with: hijriDay, hijriMonth, hijriYear
      const day = today.hijriDay;
      const month = today.hijriMonth;
      const year = today.hijriYear;
      
      const daySelect = document.getElementById(`${prefix}Day`);
      const monthSelect = document.getElementById(`${prefix}Month`);
      const yearSelect = document.getElementById(`${prefix}Year`);
      
      if (daySelect) daySelect.value = day;
      if (monthSelect) monthSelect.value = month;
      if (yearSelect) yearSelect.value = year;
      
      console.log(`✅ تم تعيين التاريخ الهجري: ${day}/${month}/${year}`);
    }
  } catch (error) {
    console.error('Error setting today date:', error);
    alert('خطأ في تعيين تاريخ اليوم');
  }
};

/**
 * Save Hizb Registration
 */
window.saveHizbRegistration = async function() {
  const teacherId = document.getElementById('regHizbTeacher')?.value;
  const studentId = document.getElementById('regHizbStudent')?.value;
  const hizbNumber = parseInt(document.getElementById('regHizbNumber')?.value);
  const day = document.getElementById('regHizbDay')?.value;
  const month = document.getElementById('regHizbMonth')?.value;
  const year = document.getElementById('regHizbYear')?.value;
  
  const messageBox = document.getElementById('regHizbMessage');
  
  // Validation
  if (!teacherId || !studentId || !hizbNumber || !day || !month || !year) {
    messageBox.textContent = '⚠️ يرجى ملء جميع الحقول';
    messageBox.className = 'reg-message error';
    messageBox.style.display = 'block';
    return;
  }
  
  const hijriDate = `${year}-${month}-${day}`; // Format: YYYY-MM-DD for storage
  
  try {
    // Get student and teacher names
    const teacherSelect = document.getElementById('regHizbTeacher');
    const studentSelect = document.getElementById('regHizbStudent');
    const teacherName = teacherSelect.options[teacherSelect.selectedIndex]?.text || 'غير محدد';
    const studentName = studentSelect.options[studentSelect.selectedIndex]?.text || 'غير محدد';
    
    console.log('💾 Saving Hizb registration:', {
      studentId, studentName, teacherId, teacherName, hizbNumber, hijriDate
    });
    
    // Check for existing registration (prevent duplicates)
    const existingQuery = query(
      collection(db, 'hizbDisplays'),
      where('studentId', '==', studentId),
      where('hizbNumber', '==', hizbNumber)
    );
    
    const existingSnapshot = await getDocs(existingQuery);
    
    if (!existingSnapshot.empty) {
      // Found existing registration
      const existingDoc = existingSnapshot.docs[0];
      const existingData = existingDoc.data();
      const statusText = existingData.status === 'completed' ? 'وقد اجتازه' : 'ولم يجتازه بعد';
      const dateText = existingData.status === 'completed' && existingData.displayDate 
        ? ` في تاريخ ${existingData.displayDate}` 
        : '';
      
      messageBox.textContent = `⚠️ الطالب ${studentName} مسجل بالفعل للحزب ${hizbNumber} ${statusText}${dateText}`;
      messageBox.className = 'reg-message error';
      messageBox.style.display = 'block';
      return;
    }
    
    // Create hizbDisplay document for display queue
    const hizbDisplayData = {
      studentId: studentId,
      studentName: studentName,
      teacherId: teacherId,
      teacherName: teacherName,
      hizbNumber: hizbNumber,
      lastLessonDate: hijriDate,
      lastAttemptDate: null,
      displayDate: '', // Empty until viewer completes
      viewerName: '',
      viewerId: '',
      status: 'incomplete',
      failedAttempts: [],
      notes: [],
      createdAt: serverTimestamp(),
      createdFromRegistration: true
    };
    
    // Save to Firestore hizbDisplays collection
    await addDoc(collection(db, 'hizbDisplays'), hizbDisplayData);
    
    console.log('✅ Hizb display created successfully');
    
    messageBox.textContent = `✅ تم حفظ تسجيل الحزب ${hizbNumber} بنجاح وإضافته لجدول العرض`;
    messageBox.className = 'reg-message success';
    messageBox.style.display = 'block';
    
    // Reload Hizb queue if it's visible
    if (typeof window.loadHizbQueue === 'function') {
      setTimeout(() => window.loadHizbQueue(), 500);
    }
    
    // Clear form after 2 seconds
    setTimeout(() => {
      document.getElementById('regHizbStudent').value = '';
      document.getElementById('regHizbNumber').value = '';
      document.getElementById('regHizbDay').value = '';
      document.getElementById('regHizbMonth').value = '';
      document.getElementById('regHizbYear').value = '';
      messageBox.style.display = 'none';
    }, 2000);
    
  } catch (error) {
    console.error('❌ Error saving Hizb registration:', error);
    messageBox.textContent = '❌ خطأ في حفظ التسجيل: ' + error.message;
    messageBox.className = 'reg-message error';
    messageBox.style.display = 'block';
  }
};

/**
 * Save Juz Registration
 */
window.saveJuzRegistration = async function() {
  const teacherId = document.getElementById('regJuzTeacher')?.value;
  const studentId = document.getElementById('regJuzStudent')?.value;
  const juzNumber = parseInt(document.getElementById('regJuzNumber')?.value);
  const day = document.getElementById('regJuzDay')?.value;
  const month = document.getElementById('regJuzMonth')?.value;
  const year = document.getElementById('regJuzYear')?.value;
  
  const messageBox = document.getElementById('regJuzMessage');
  
  // Validation
  if (!teacherId || !studentId || !juzNumber || !day || !month || !year) {
    messageBox.textContent = '⚠️ يرجى ملء جميع الحقول';
    messageBox.className = 'reg-message error';
    messageBox.style.display = 'block';
    return;
  }
  
  const hijriDate = `${year}-${month}-${day}`; // Format: YYYY-MM-DD for storage
  
  try {
    // Get student and teacher names
    const teacherSelect = document.getElementById('regJuzTeacher');
    const studentSelect = document.getElementById('regJuzStudent');
    const teacherName = teacherSelect.options[teacherSelect.selectedIndex]?.text || 'غير محدد';
    const studentName = studentSelect.options[studentSelect.selectedIndex]?.text || 'غير محدد';
    
    console.log('💾 Saving Juz registration:', {
      studentId, studentName, teacherId, teacherName, juzNumber, hijriDate
    });
    
    // Check for existing registration (prevent duplicates)
    const existingQuery = query(
      collection(db, 'juzDisplays'),
      where('studentId', '==', studentId),
      where('juzNumber', '==', juzNumber)
    );
    
    const existingSnapshot = await getDocs(existingQuery);
    
    if (!existingSnapshot.empty) {
      // Found existing registration
      const existingDoc = existingSnapshot.docs[0];
      const existingData = existingDoc.data();
      const statusText = existingData.status === 'completed' ? 'وقد اجتازه' : 'ولم يجتازه بعد';
      const dateText = existingData.status === 'completed' && existingData.displayDate 
        ? ` في تاريخ ${existingData.displayDate}` 
        : '';
      
      messageBox.textContent = `⚠️ الطالب ${studentName} مسجل بالفعل للجزء ${juzNumber} ${statusText}${dateText}`;
      messageBox.className = 'reg-message error';
      messageBox.style.display = 'block';
      return;
    }
    
    // Create juzDisplay document for display queue
    const juzDisplayData = {
      studentId: studentId,
      studentName: studentName,
      teacherId: teacherId,
      teacherName: teacherName,
      juzNumber: juzNumber,
      lastLessonDate: hijriDate,
      lastAttemptDate: null,
      displayDate: '', // Empty until viewer completes
      viewerName: '',
      viewerId: '',
      status: 'incomplete',
      failedAttempts: [],
      notes: [],
      createdAt: serverTimestamp(),
      createdFromRegistration: true
    };
    
    // Save to Firestore juzDisplays collection
    await addDoc(collection(db, 'juzDisplays'), juzDisplayData);
    
    console.log('✅ Juz display created successfully');
    
    messageBox.textContent = `✅ تم حفظ تسجيل الجزء ${juzNumber} بنجاح وإضافته لجدول العرض`;
    messageBox.className = 'reg-message success';
    messageBox.style.display = 'block';
    
    // Reload Juz queue if it's visible
    if (typeof window.loadDailyQueue === 'function') {
      setTimeout(() => window.loadDailyQueue(), 500);
    }
    
    // Clear form after 2 seconds
    setTimeout(() => {
      document.getElementById('regJuzStudent').value = '';
      document.getElementById('regJuzNumber').value = '';
      document.getElementById('regJuzDay').value = '';
      document.getElementById('regJuzMonth').value = '';
      document.getElementById('regJuzYear').value = '';
      messageBox.style.display = 'none';
    }, 2000);
    
  } catch (error) {
    console.error('❌ Error saving Juz registration:', error);
    messageBox.textContent = '❌ خطأ في حفظ التسجيل: ' + error.message;
    messageBox.className = 'reg-message error';
    messageBox.style.display = 'block';
  }
};

/**
 * Save Stage Registration
 */
window.saveStageRegistration = async function() {
  const teacherId = document.getElementById('regStageTeacher')?.value;
  const studentId = document.getElementById('regStageStudent')?.value;
  const pathway = document.getElementById('regStagePathway')?.value;
  const stageId = document.getElementById('regStageLevel')?.value;
  const day = document.getElementById('regStageDay')?.value;
  const month = document.getElementById('regStageMonth')?.value;
  const year = document.getElementById('regStageYear')?.value;
  
  const messageBox = document.getElementById('regStageMessage');
  
  // Validation
  if (!teacherId || !studentId || !pathway || !stageId || !day || !month || !year) {
    messageBox.textContent = '⚠️ يرجى ملء جميع الحقول';
    messageBox.className = 'reg-message error';
    messageBox.style.display = 'block';
    return;
  }
  
  const hijriDate = `${year}-${month}-${day}`; // Format: YYYY-MM-DD for storage (same as Hizb/Juz)
  
  try {
    // Get stage info
    const { getMarhalahById } = await import('./quran-marahil.js');
    const marhalah = getMarhalahById(stageId);
    
    if (!marhalah) {
      messageBox.textContent = '❌ المرحلة المختارة غير صحيحة';
      messageBox.className = 'reg-message error';
      messageBox.style.display = 'block';
      return;
    }
    
    // Get student and teacher names
    const teacherSelect = document.getElementById('regStageTeacher');
    const studentSelect = document.getElementById('regStageStudent');
    const teacherName = teacherSelect.options[teacherSelect.selectedIndex]?.text || 'غير محدد';
    const studentName = studentSelect.options[studentSelect.selectedIndex]?.text || 'غير محدد';
    
    console.log('💾 Saving Stage registration:', {
      studentId, studentName, teacherId, teacherName, stageId, pathway, hijriDate
    });
    
    // Check for existing registration (prevent duplicates)
    const existingQuery = query(
      collection(db, 'stageDisplays'),
      where('studentId', '==', studentId),
      where('stageId', '==', stageId)
    );
    
    const existingSnapshot = await getDocs(existingQuery);
    
    if (!existingSnapshot.empty) {
      const existingData = existingSnapshot.docs[0].data();
      const statusText = existingData.status === 'completed' ? 'وقد اجتازها' : 'ولم يجتزها بعد';
      const dateText = existingData.status === 'completed' && existingData.displayDate 
        ? ` في تاريخ ${existingData.displayDate}` 
        : '';
      
      messageBox.textContent = `⚠️ الطالب ${studentName} مسجل بالفعل لـ${marhalah.title} ${statusText}${dateText}`;
      messageBox.className = 'reg-message error';
      messageBox.style.display = 'block';
      return;
    }
    
    // Create stageDisplay document for display queue
    const stageDisplayData = {
      studentId: studentId,
      studentName: studentName,
      teacherId: teacherId,
      teacherName: teacherName,
      stageId: stageId,
      stageNumber: marhalah.stageNumber,
      stageTitle: marhalah.title,
      pathway: pathway,
      pathwayName: marhalah.pathwayName,
      juzCount: marhalah.juzCount,
      stageDescription: marhalah.description,
      lastLessonDate: hijriDate,
      lastAttemptDate: null,
      displayDate: '', // Empty until final exam is passed
      viewerName: '',
      viewerId: '',
      status: 'incomplete',
      failedAttempts: [],
      notes: [],
      // Dabt (mastery) cycle fields
      laps: [],
      finalExams: [],
      requiredLaps: 5,
      completedLaps: 0,
      currentLap: 0,
      lastTrialScore: null,
      dabtStatus: 'registered',
      dabtStartDate: null,
      createdAt: serverTimestamp(),
      createdFromRegistration: true
    };
    
    // Save to Firestore stageDisplays collection
    await addDoc(collection(db, 'stageDisplays'), stageDisplayData);
    
    console.log('✅ Stage display created successfully');
    
    messageBox.textContent = `✅ تم حفظ تسجيل ${marhalah.title} (${marhalah.juzCount} أجزاء) بنجاح وإضافته لجدول العرض`;
    messageBox.className = 'reg-message success';
    messageBox.style.display = 'block';
    
    // Reload Stage queue if it's visible
    if (typeof window.loadStageQueue === 'function') {
      setTimeout(() => window.loadStageQueue(), 500);
    }
    
    // Clear form after 2 seconds
    setTimeout(() => {
      document.getElementById('regStageStudent').value = '';
      document.getElementById('regStagePathway').value = '';
      document.getElementById('regStageLevel').innerHTML = '<option value="">-- اختر المسار أولاً --</option>';
      messageBox.style.display = 'none';
    }, 2000);
    
  } catch (error) {
    console.error('Error saving Stage registration:', error);
    messageBox.textContent = '❌ خطأ في حفظ التسجيل: ' + error.message;
    messageBox.className = 'reg-message error';
    messageBox.style.display = 'block';
  }
};
