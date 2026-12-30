import {
  db,
  storage,
  ref,
  uploadBytes,
  getDownloadURL,
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  setDoc,
  updateDoc,
  serverTimestamp,
  runTransaction
} from '../firebase-config.js';

import { accurateHijriToGregorian } from './accurate-hijri-dates.js';

const TEMPLATE_VERSION = 'hamda-thani-certificate-v1';
const HIJRI_MONTHS = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الثاني', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
];

let certificateBusy = false;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getCertificateStorageError(error) {
  const code = error?.code || '';
  const message = error?.message || '';
  if (code === 'storage/unknown' || code === 'storage/server-file-wrong-size') {
    return 'تعذر الاتصال بحاوية Firebase Storage أو لم يتم تفعيلها للمشروع. افتح Firebase Console > Storage وتأكد من إنشاء الحاوية وإضافة حاوية التخزين الصحيحة في إعدادات المشروع.';
  }
  if (code === 'storage/unauthorized') {
    return 'لا توجد صلاحية رفع ملف الشهادة. راجع قواعد Firebase Storage للسماح للمستخدم المخوّل برفع الملفات.';
  }
  if (code === 'storage/canceled') {
    return 'تم إلغاء عملية رفع ملف الشهادة.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'تم تجاوز حصة Firebase Storage المتاحة.';
  }
  return message || 'حدث خطأ غير متوقع أثناء رفع ملف الشهادة.';
}

function formatHijriDate(hijriDate) {
  if (!hijriDate) return '—';
  const parts = String(hijriDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return hijriDate;
  const [year, month, day] = parts;
  return `${day} ${HIJRI_MONTHS[Math.max(0, month - 1)] || month} ${year} هـ`;
}

function formatGregorianDate(hijriDate) {
  try {
    const gregorian = accurateHijriToGregorian(hijriDate);
    if (!(gregorian instanceof Date) || Number.isNaN(gregorian.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(gregorian);
  } catch (error) {
    return '—';
  }
}

function getHijriYear(hijriDate) {
  const year = Number(String(hijriDate || '').split('-')[0]);
  return Number.isFinite(year) && year > 0 ? year : new Date().getFullYear();
}

async function findExistingCertificate(stageRecordId, finalAttemptId) {
  const duplicateQuery = query(
    collection(db, 'certificates'),
    where('stageRecordId', '==', stageRecordId),
    where('finalAttemptId', '==', finalAttemptId)
  );
  const snapshot = await getDocs(duplicateQuery);
  if (snapshot.empty) return null;
  const records = snapshot.docs
    .map(docSnapshot => ({ id: docSnapshot.id, ...docSnapshot.data() }))
    .filter(record => record.status !== 'superseded');
  return records[0] || null;
}

async function allocateSerial(hijriYear) {
  const counterRef = doc(db, 'certificateCounters', String(hijriYear));
  return runTransaction(db, async transaction => {
    const counterSnapshot = await transaction.get(counterRef);
    const current = counterSnapshot.exists() ? Number(counterSnapshot.data().lastNumber || 0) : 0;
    const next = current + 1;
    transaction.set(counterRef, {
      hijriYear,
      lastNumber: next,
      updatedAt: serverTimestamp()
    }, { merge: true });
    return `QH-${hijriYear}-${String(next).padStart(4, '0')}`;
  });
}

function buildCertificateHtml(data) {
  const studentName = escapeHtml(data.studentNameSnapshot);
  const stageName = escapeHtml(data.stageNameSnapshot);
  const memorizedRange = escapeHtml(data.memorizedRangeSnapshot);
  const score = escapeHtml(data.finalScore);
  const total = escapeHtml(data.totalScore);
  const hijriDate = escapeHtml(data.hijriExamDateText);
  const gregorianDate = escapeHtml(data.gregorianExamDateText);
  const serial = escapeHtml(data.serialNumber);

  return `
    <div id="generatedCertificate" dir="rtl" style="
      width: 1122px; height: 794px; position: relative; overflow: hidden; box-sizing: border-box;
      background:
        radial-gradient(circle at 50% 43%, rgba(197,164,91,.10), transparent 31%),
        linear-gradient(135deg, #fffdf7 0%, #fff 52%, #fbf7ee 100%);
      color: #18384a; font-family: 'Noto Naskh Arabic', Tahoma, Arial, sans-serif;
      border: 20px solid #fffdf8; box-shadow: inset 0 0 0 3px #c0a15a, inset 0 0 0 9px #18384a;
    ">
      <div style="position:absolute; inset:30px; border:1px solid rgba(192,161,90,.72); pointer-events:none;"></div>
      <div style="position:absolute; inset:44px 44px 44px 44px; opacity:.055; pointer-events:none;
        background-image: repeating-linear-gradient(45deg, #1f3b61 0, #1f3b61 2px, transparent 2px, transparent 18px),
        repeating-linear-gradient(-45deg, #b69245 0, #b69245 1px, transparent 1px, transparent 22px);"></div>

      <div style="position:relative; z-index:2; height:100%; box-sizing:border-box; padding:42px 78px 34px;">
        <div style="display:flex; align-items:flex-start; justify-content:space-between;">
          <div style="width:125px; text-align:right;">
            <div style="font-size:10px; color:#71818a;">رقم الشهادة</div>
            <div style="font-size:13px; color:#17384a; font-weight:800; direction:ltr;">${serial}</div>
          </div>
          <img src="assets/hamda-thani-logo.jpeg" alt="شعار جامع حمدة آل ثاني"
               style="width:160px; height:160px; object-fit:contain;" crossorigin="anonymous">
          <div style="width:125px;"></div>
        </div>

        <div style="text-align:center; margin-top:-12px;">
          <div style="font-size:24px; color:#18384a; font-weight:800; letter-spacing:.2px;">حلقات جامع حمدة آل ثاني</div>
          <div style="margin:8px auto 6px; width:310px; height:2px; background:linear-gradient(90deg, transparent, #c0a15a, transparent);"></div>
          <h1 style="margin:4px 0 0; font-size:52px; line-height:1.15; color:#1b3151; font-weight:900;">شهادة تهنئة واجتياز</h1>
        </div>

        <div style="text-align:center; margin:18px auto 0; max-width:910px;">
          <div style="font-size:21px; line-height:1.8; color:#485963;">
            تُبارك إدارة <strong style="color:#18384a;">حلقات جامع حمدة آل ثاني</strong> للطالب:
          </div>
          <div style="display:inline-block; min-width:520px; margin:2px 0 8px; padding:4px 28px 8px;
                      border-bottom:2px solid #c0a15a; color:#182f50; font-size:46px; line-height:1.25; font-weight:900;">
            ${studentName}
          </div>
          <div style="font-size:24px; line-height:1.75; color:#465860;">
            اجتياز المرحلة القرآنية بنجاح، وذلك بعد إتمام حفظ
            <strong style="color:#9b7b35;">${memorizedRange}</strong>
            <br>
            وتحقيق درجة
            <strong style="color:#18384a; font-size:34px;">${score} / ${total}</strong>
            في الاختبار النهائي.
          </div>
        </div>

        <div style="max-width:760px; margin:14px auto 0; text-align:center; color:#67777d;
                    font-size:16px; line-height:1.65;">
          نسأل الله أن يجعل القرآن العظيم ربيع قلبه، ونور صدره، وجلاء همه، وأن يبارك فيه وينفع به،
          ويجعله من أهل القرآن الذين هم أهل الله وخاصته.
        </div>

        <div style="position:absolute; right:86px; bottom:48px; left:86px; display:flex; align-items:flex-end; justify-content:space-between;">
          <div style="text-align:right;">
            <div style="font-size:13px; color:#71818a;">التاريخ</div>
            <div style="font-size:18px; color:#18384a; font-weight:800;">${hijriDate}</div>
            <div style="font-size:13px; color:#71818a; direction:ltr;">${gregorianDate}</div>
          </div>
          <div style="text-align:center; min-width:220px;">
            <div style="width:180px; height:1px; background:#9e9a8f; margin:0 auto 8px;"></div>
            <div style="font-size:18px; color:#18384a; font-weight:900;">المدير العام</div>
            <div style="font-size:19px; color:#4c5d65; font-weight:800;">الأستاذ/ حمزة حنيف</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function closeCertificateModal() {
  document.getElementById('certificatePreviewOverlay')?.remove();
  certificateBusy = false;
}

async function renderCertificatePdf(element) {
  if (!window.html2canvas || !window.jspdf) {
    throw new Error('مكتبات توليد PDF غير متاحة');
  }
  await document.fonts?.ready;
  const canvas = await window.html2canvas(element, {
    scale: 3,
    useCORS: true,
    backgroundColor: '#fffdf8',
    width: 1122,
    height: 794,
    windowWidth: 1122,
    windowHeight: 794
  });
  const imageData = canvas.toDataURL('image/jpeg', 0.98);
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  pdf.addImage(imageData, 'JPEG', 0, 0, 297, 210);
  return pdf.output('blob');
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function saveLocalCertificatePdf(serialNumber, pdfBlob) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hamdaThaniCertificates', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('pdfFiles')) {
        database.createObjectStore('pdfFiles');
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('pdfFiles', 'readwrite');
      transaction.objectStore('pdfFiles').put(pdfBlob, serialNumber);
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => {
        database.close();
        reject(transaction.error);
      };
    };
  });
}

async function getLocalCertificatePdf(serialNumber) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hamdaThaniCertificates', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('pdfFiles')) {
        database.createObjectStore('pdfFiles');
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('pdfFiles', 'readonly');
      const readRequest = transaction.objectStore('pdfFiles').get(serialNumber);
      readRequest.onsuccess = () => {
        database.close();
        resolve(readRequest.result || null);
      };
      readRequest.onerror = () => {
        database.close();
        reject(readRequest.error);
      };
    };
  });
}

function applyCertificatePreviewScale() {
  const viewport = document.getElementById('certificatePreviewCanvasViewport');
  const canvas = document.getElementById('certificatePreviewCanvas');
  if (!viewport || !canvas) return;
  const availableWidth = Math.max(320, viewport.clientWidth - 28);
  const scale = Math.min(1, availableWidth / 1122);
  canvas.style.width = '1122px';
  canvas.style.height = '794px';
  canvas.style.transform = `scale(${scale})`;
  canvas.style.transformOrigin = 'top right';
  viewport.style.height = `${794 * scale + 28}px`;
  viewport.style.width = '100%';
  viewport.style.direction = 'rtl';
}

async function openExistingCertificate(certificate) {
  const localPdf = await getLocalCertificatePdf(certificate.serialNumber);
  if (localPdf) {
    downloadBlob(localPdf, `${certificate.serialNumber}-${certificate.studentNameSnapshot}.pdf`);
    return;
  }
  if (!certificate.pdfDownloadUrl) {
    alert('⚠️ ملف الشهادة غير متاح في هذا الجهاز. سيظهر مجددًا للتنزيل عند تفعيل Firebase Storage.\nرقم الشهادة: ' + certificate.serialNumber);
    return;
  }
  window.open(certificate.pdfDownloadUrl, '_blank', 'noopener,noreferrer');
}

async function shareCertificatePdf(pdfBlob, filename, serialNumber, studentName) {
  if (navigator.share) {
    try {
      const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [pdfFile] })) {
        await navigator.share({
          title: `شهادة اجتياز ${studentName}`,
          text: `شهادة اجتياز المرحلة القرآنية - ${serialNumber}`,
          files: [pdfFile]
        });
        return true;
      }
    } catch (shareError) {
      if (shareError?.name === 'AbortError') return false;
      console.warn('Certificate file sharing failed:', shareError);
    }
  }

  const message = encodeURIComponent(
    `شهادة اجتياز المرحلة القرآنية\nالطالب: ${studentName}\nرقم الشهادة: ${serialNumber}\nتم تنزيل ملف PDF، ويمكن إرفاقه من جهازك إلى واتساب.`
  );
  window.open(`https://wa.me/?text=${message}`, '_blank', 'noopener,noreferrer');
  return false;
}

function showCertificateSuccessActions(pdfBlob, filename, serialNumber, studentName) {
  document.getElementById('certificateSuccessOverlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'certificateSuccessOverlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:10060;display:grid;place-items:center;padding:16px;background:rgba(20,35,44,.72);backdrop-filter:blur(5px);direction:rtl;';
  overlay.innerHTML = `
    <div style="width:min(92vw,430px);padding:22px;border-radius:16px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.28);text-align:center;">
      <div style="font-size:34px;">✅</div>
      <h2 style="margin:8px 0 5px;color:#17384a;font-size:19px;">تم إصدار الشهادة بنجاح</h2>
      <div style="color:#718087;font-size:13px;direction:ltr;">${serialNumber}</div>
      <div style="display:grid;gap:8px;margin-top:16px;">
        <button type="button" data-certificate-download style="padding:12px;border:0;border-radius:9px;background:#17384a;color:#fff;font-family:inherit;font-size:14px;font-weight:900;cursor:pointer;">تحميل الشهادة PDF</button>
        <button type="button" data-certificate-share style="padding:12px;border:1px solid #4c8b6d;border-radius:9px;background:#eef8f2;color:#246b48;font-family:inherit;font-size:14px;font-weight:900;cursor:pointer;">مشاركة الملف</button>
        <button type="button" data-certificate-whatsapp style="padding:12px;border:1px solid #1fa855;border-radius:9px;background:#f1fbf4;color:#18763b;font-family:inherit;font-size:14px;font-weight:900;cursor:pointer;">مشاركة عبر واتساب</button>
        <button type="button" data-certificate-close style="padding:10px;border:1px solid #d7e0e2;border-radius:9px;background:#fff;color:#53656e;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;">إغلاق</button>
      </div>
      <div style="margin-top:10px;color:#87949a;font-size:11px;">يمكن مشاركة ملف PDF مباشرة على الجوال عبر زر المشاركة.</div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('[data-certificate-download]').addEventListener('click', () => downloadBlob(pdfBlob, filename));
  overlay.querySelector('[data-certificate-share]').addEventListener('click', () => shareCertificatePdf(pdfBlob, filename, serialNumber, studentName));
  overlay.querySelector('[data-certificate-whatsapp]').addEventListener('click', () => shareCertificatePdf(pdfBlob, filename, serialNumber, studentName));
  overlay.querySelector('[data-certificate-close]').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', event => {
    if (event.target === overlay) overlay.remove();
  });
}

async function issueCertificate(reportId, finalAttemptId) {
  if (certificateBusy) return;
  certificateBusy = true;

  const confirmButton = document.getElementById('certificateConfirmIssue');
  if (confirmButton) {
    confirmButton.disabled = true;
    confirmButton.textContent = '⏳ جاري إنشاء الشهادة...';
  }

  try {
    const reportSnapshot = await getDoc(doc(db, 'stageDisplays', reportId));
    if (!reportSnapshot.exists()) throw new Error('سجل المرحلة غير موجود');
    const stageData = reportSnapshot.data();
    const dabtState = stageData.status === 'completed';
    if (!dabtState) throw new Error('لا يمكن إصدار الشهادة قبل اعتماد اجتياز الاختبار النهائي');

    const existing = await findExistingCertificate(reportId, finalAttemptId);
    if (existing) {
      closeCertificateModal();
      if (confirm('الشهادة موجودة بالفعل لهذه المحاولة.\nهل تريد فتح الشهادة السابقة؟')) {
        await openExistingCertificate(existing);
      }
      return;
    }

    const finalAttempts = Array.isArray(stageData.finalExams) ? stageData.finalExams : [];
    let finalAttempt = finalAttempts.find(attempt =>
      finalAttemptId === (attempt.attemptId || `${reportId}-final-${attempt.attemptNumber}`)
    );
    if (!finalAttempt) finalAttempt = [...finalAttempts].reverse().find(attempt => attempt.passed);
    if (!finalAttempt || !finalAttempt.passed) throw new Error('محاولة الاجتياز المحددة غير صحيحة');

    const finalAttemptStableId = finalAttempt.attemptId || `${reportId}-final-${finalAttempt.attemptNumber || finalAttempts.indexOf(finalAttempt) + 1}`;
    const hijriExamDate = finalAttempt.date || stageData.displayDate || '';
    const hijriYear = getHijriYear(hijriExamDate);
    const serialNumber = await allocateSerial(hijriYear);

    const studentNameSnapshot = stageData.studentName || 'غير محدد';
    const stageNameSnapshot = stageData.stageTitle || `المرحلة ${stageData.stageNumber || ''}`;
    const memorizedRangeSnapshot = stageData.stageDescription ||
      (stageData.juzCount ? `${stageData.juzCount} أجزاء قرآنية` : stageNameSnapshot);

    const certificateData = {
      certificateId: serialNumber,
      serialNumber,
      studentNameSnapshot,
      studentId: stageData.studentId || '',
      stageNameSnapshot,
      stageId: stageData.stageId || '',
      stageRecordId: reportId,
      memorizedRangeSnapshot,
      finalScore: Number(finalAttempt.score),
      totalScore: 100,
      finalExamDate: finalAttempt.date || stageData.displayDate || '',
      finalAttemptId: finalAttemptStableId,
      certificateIssuedAt: serverTimestamp(),
      issuedHijriDate: hijriExamDate,
      issuedGregorianDate: formatGregorianDate(hijriExamDate),
      managerName: 'حمزة حنيف',
      teacherNameSnapshot: stageData.teacherName || 'غير محدد',
      teacherId: stageData.teacherId || '',
      classNameSnapshot: stageData.className || stageData.teacherName || 'غير محدد',
      pdfDownloadUrl: '',
      storagePath: '',
      fileStatus: 'generating',
      fileCreatedAt: null,
      templateVersion: TEMPLATE_VERSION,
      status: 'active',
      correctionCount: 0,
      corrections: [],
      replacedCertificateId: null,
      createdByRole: sessionStorage.getItem('loggedInStaffRole') || 'viewer',
      createdByStaffId: sessionStorage.getItem('loggedInTeacher') || '',
      createdByStaffName: sessionStorage.getItem('loggedInTeacherName') || ''
    };

    const certificateElement = document.getElementById('generatedCertificate');
    if (!certificateElement) throw new Error('معاينة الشهادة غير متاحة');
    const pdfBlob = await renderCertificatePdf(certificateElement);
    try {
      await saveLocalCertificatePdf(serialNumber, pdfBlob);
    } catch (localStorageError) {
      console.warn('Certificate PDF could not be cached locally:', localStorageError);
    }

    const storagePath = `certificates/${hijriYear}/${serialNumber}.pdf`;
    let pdfDownloadUrl = '';
    try {
      const pdfRef = ref(storage, storagePath);
      await uploadBytes(pdfRef, pdfBlob, {
        contentType: 'application/pdf',
        cacheControl: 'public,max-age=31536000'
      });
      pdfDownloadUrl = await getDownloadURL(pdfRef);
      certificateData.pdfDownloadUrl = pdfDownloadUrl;
      certificateData.storagePath = storagePath;
      certificateData.fileStatus = 'ready';
      certificateData.fileCreatedAt = serverTimestamp();
    } catch (storageError) {
      console.warn('Firebase Storage unavailable; certificate remains available locally:', storageError);
      certificateData.pdfDownloadUrl = '';
      certificateData.storagePath = '';
      certificateData.fileStatus = 'local_fallback';
      certificateData.fileCreatedAt = serverTimestamp();
      certificateData.storageFallback = true;
    }

    await setDoc(doc(db, 'certificates', serialNumber), certificateData);

    closeCertificateModal();
    const filename = `${serialNumber}-${studentNameSnapshot}.pdf`;
    showCertificateSuccessActions(pdfBlob, filename, serialNumber, studentNameSnapshot);
  } catch (error) {
    console.error('Certificate issue failed:', error);
    certificateBusy = false;
    if (confirmButton) {
      confirmButton.disabled = false;
      confirmButton.textContent = 'تأكيد إصدار الشهادة';
    }
    alert('❌ تعذر إصدار الشهادة:\n' + getCertificateStorageError(error));
  }
}

window.openCertificatePreview = async function(reportId, finalAttemptId) {
  if (certificateBusy) return;
  try {
    const reportSnapshot = await getDoc(doc(db, 'stageDisplays', reportId));
    if (!reportSnapshot.exists()) throw new Error('سجل المرحلة غير موجود');
    const stageData = reportSnapshot.data();
    const stPassed = stageData.status === 'completed';
    if (!stPassed) throw new Error('لا تتوفر شهادة قبل اعتماد اجتياز الاختبار النهائي');

    const attempts = Array.isArray(stageData.finalExams) ? stageData.finalExams : [];
    let finalAttempt = attempts.find(attempt =>
      finalAttemptId === (attempt.attemptId || `${reportId}-final-${attempt.attemptNumber}`)
    );
    if (!finalAttempt) finalAttempt = [...attempts].reverse().find(attempt => attempt.passed);
    if (!finalAttempt || !finalAttempt.passed) throw new Error('محاولة الاجتياز غير موجودة');

    const stableAttemptId = finalAttempt.attemptId || `${reportId}-final-${finalAttempt.attemptNumber || attempts.indexOf(finalAttempt) + 1}`;
    const existing = await findExistingCertificate(reportId, stableAttemptId);

    if (existing) {
      if (confirm('سبق إصدار شهادة لهذه المحاولة.\nهل تريد فتح الشهادة السابقة؟')) {
        await openExistingCertificate(existing);
      }
      return;
    }

    const hijriExamDate = finalAttempt.date || stageData.displayDate || '';
    const previewData = {
      studentNameSnapshot: stageData.studentName || 'غير محدد',
      stageNameSnapshot: stageData.stageTitle || `المرحلة ${stageData.stageNumber || ''}`,
      memorizedRangeSnapshot: stageData.stageDescription ||
        (stageData.juzCount ? `${stageData.juzCount} أجزاء قرآنية` : stageData.stageTitle || ''),
      finalScore: Number(finalAttempt.score),
      totalScore: 100,
      hijriExamDateText: formatHijriDate(hijriExamDate),
      gregorianExamDateText: formatGregorianDate(hijriExamDate),
      serialNumber: 'سيحدد عند التأكيد'
    };

    document.getElementById('certificatePreviewOverlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'certificatePreviewOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,35,44,.72);backdrop-filter:blur(5px);direction:rtl;';
    overlay.innerHTML = `
      <div style="width:min(96vw,1180px);max-height:94vh;overflow:auto;border-radius:16px;background:#eef2f3;box-shadow:0 24px 70px rgba(0,0,0,.32);">
        <div style="position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 18px;background:#fff;border-bottom:1px solid #dde5e7;">
          <div>
            <h2 style="margin:0;color:#17384a;font-size:18px;">معاينة الشهادة</h2>
            <div style="color:#718087;font-size:12px;margin-top:3px;">راجع البيانات قبل الاعتماد الرسمي</div>
          </div>
          <button type="button" onclick="window.closeCertificatePreview()" style="border:1px solid #d7e0e2;border-radius:8px;background:#fff;color:#53656e;padding:8px 12px;font-family:inherit;cursor:pointer;">إغلاق</button>
        </div>
        <div id="certificatePreviewCanvasViewport" style="overflow:hidden;padding:14px;background:#dfe7e9;display:flex;justify-content:center;align-items:flex-start;">
          <div id="certificatePreviewCanvas" style="width:1122px;height:794px;flex:0 0 1122px;transform-origin:top right;box-shadow:0 12px 35px rgba(30,55,68,.18);">
            ${buildCertificateHtml(previewData)}
          </div>
        </div>
        <div style="position:sticky;bottom:0;z-index:3;display:flex;justify-content:flex-end;gap:10px;padding:12px 18px;background:#fff;border-top:1px solid #dde5e7;">
          <button type="button" onclick="window.closeCertificatePreview()" style="min-width:150px;padding:11px 14px;border:1px solid #cbd8da;border-radius:9px;background:#fff;color:#53656e;font-family:inherit;font-weight:800;cursor:pointer;">إلغاء والعودة</button>
          <button id="certificateConfirmIssue" type="button" onclick="window.confirmCertificateIssue('${reportId}','${stableAttemptId}')" style="min-width:190px;padding:11px 16px;border:0;border-radius:9px;background:linear-gradient(135deg,#17384a,#235b70);color:#fff;font-family:inherit;font-weight:900;cursor:pointer;">تأكيد إصدار الشهادة</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    applyCertificatePreviewScale();
    window.addEventListener('resize', applyCertificatePreviewScale);
  } catch (error) {
    console.error('Certificate preview failed:', error);
    alert('❌ تعذر فتح معاينة الشهادة:\n' + error.message);
  }
};

window.confirmCertificateIssue = issueCertificate;
window.closeCertificatePreview = closeCertificateModal;
