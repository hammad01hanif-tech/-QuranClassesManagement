// Accurate Hijri Calendar Data
// Based on official Saudi Umm Al-Qura calendar
//
// Current Coverage: 16 months (443 days total)
// - Jumada Al-Akhir 1447: 29 days (2025-11-22 to 2025-12-20)
// - Rajab 1447: 30 days (2025-12-21 to 2026-01-19)
// - Sha'ban 1447: 29 days (2026-01-20 to 2026-02-17)
// - Ramadan 1447: 30 days (2026-02-18 to 2026-03-19)
// - Shawwal 1447: 29 days (2026-03-20 to 2026-04-17)
// - Dhu al-Qi'dah 1447: 30 days (2026-04-18 to 2026-05-17)
// - Dhu al-Hijjah 1447: 29 days (2026-05-18 to 2026-06-15)
// - Muharram 1448: 29 days (2026-06-16 to 2026-07-14)
// - Safar 1448: 30 days (2026-07-15 to 2026-08-13)
// - Rabi' al-Awwal 1448: 29 days (2026-08-14 to 2026-09-11)
// - Rabi' al-Thani 1448: 30 days (2026-09-12 to 2026-10-11)
// - Jumada al-Ula 1448: 30 days (2026-10-12 to 2026-11-10)
// - Jumada al-Akhirah 1448: 29 days (2026-11-11 to 2026-12-09)
// - Rajab 1448: 30 days (2026-12-10 to 2027-01-08)
// - Sha'ban 1448: 30 days (2027-01-09 to 2027-02-07)
//
// STUDY DAYS SYSTEM (أيام الدراسة):
// This system automatically recognizes study days for ALL months (current and future)
// Study Days: Sunday (0) to Thursday (4) - أحد إلى خميس ✅
// Weekend: Friday (5) and Saturday (6) - جمعة وسبت ❌
//
// All filtering functions use JavaScript's Date.getDay() which returns:
// 0 = Sunday (الأحد), 1 = Monday (الإثنين), 2 = Tuesday (الثلاثاء),
// 3 = Wednesday (الأربعاء), 4 = Thursday (الخميس),
// 5 = Friday (الجمعة), 6 = Saturday (السبت)
//
// The system will continue to work correctly for any future months you add,
// as long as you provide accurate Gregorian dates for each Hijri date.

export const accurateHijriDates = [
  {
    "gregorian": "2025-11-22",
    "hijri": "1447-06-01",
    "hijriDay": 1,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2025-11-23",
    "hijri": "1447-06-02",
    "hijriDay": 2,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2025-11-24",
    "hijri": "1447-06-03",
    "hijriDay": 3,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2025-11-25",
    "hijri": "1447-06-04",
    "hijriDay": 4,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2025-11-26",
    "hijri": "1447-06-05",
    "hijriDay": 5,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2025-11-27",
    "hijri": "1447-06-06",
    "hijriDay": 6,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2025-11-28",
    "hijri": "1447-06-07",
    "hijriDay": 7,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2025-11-29",
    "hijri": "1447-06-08",
    "hijriDay": 8,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2025-11-30",
    "hijri": "1447-06-09",
    "hijriDay": 9,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2025-12-01",
    "hijri": "1447-06-10",
    "hijriDay": 10,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2025-12-02",
    "hijri": "1447-06-11",
    "hijriDay": 11,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2025-12-03",
    "hijri": "1447-06-12",
    "hijriDay": 12,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2025-12-04",
    "hijri": "1447-06-13",
    "hijriDay": 13,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2025-12-05",
    "hijri": "1447-06-14",
    "hijriDay": 14,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2025-12-06",
    "hijri": "1447-06-15",
    "hijriDay": 15,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2025-12-07",
    "hijri": "1447-06-16",
    "hijriDay": 16,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2025-12-08",
    "hijri": "1447-06-17",
    "hijriDay": 17,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2025-12-09",
    "hijri": "1447-06-18",
    "hijriDay": 18,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2025-12-10",
    "hijri": "1447-06-19",
    "hijriDay": 19,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2025-12-11",
    "hijri": "1447-06-20",
    "hijriDay": 20,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2025-12-12",
    "hijri": "1447-06-21",
    "hijriDay": 21,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2025-12-13",
    "hijri": "1447-06-22",
    "hijriDay": 22,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2025-12-14",
    "hijri": "1447-06-23",
    "hijriDay": 23,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2025-12-15",
    "hijri": "1447-06-24",
    "hijriDay": 24,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2025-12-16",
    "hijri": "1447-06-25",
    "hijriDay": 25,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2025-12-17",
    "hijri": "1447-06-26",
    "hijriDay": 26,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2025-12-18",
    "hijri": "1447-06-27",
    "hijriDay": 27,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2025-12-19",
    "hijri": "1447-06-28",
    "hijriDay": 28,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2025-12-20",
    "hijri": "1447-06-29",
    "hijriDay": 29,
    "hijriMonth": 6,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  // شهر رجب 1447 هـ (30 يوم)
  {
    "gregorian": "2025-12-21",
    "hijri": "1447-07-01",
    "hijriDay": 1,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2025-12-22",
    "hijri": "1447-07-02",
    "hijriDay": 2,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2025-12-23",
    "hijri": "1447-07-03",
    "hijriDay": 3,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2025-12-24",
    "hijri": "1447-07-04",
    "hijriDay": 4,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2025-12-25",
    "hijri": "1447-07-05",
    "hijriDay": 5,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2025-12-26",
    "hijri": "1447-07-06",
    "hijriDay": 6,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2025-12-27",
    "hijri": "1447-07-07",
    "hijriDay": 7,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2025-12-28",
    "hijri": "1447-07-08",
    "hijriDay": 8,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2025-12-29",
    "hijri": "1447-07-09",
    "hijriDay": 9,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2025-12-30",
    "hijri": "1447-07-10",
    "hijriDay": 10,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2025-12-31",
    "hijri": "1447-07-11",
    "hijriDay": 11,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-01-01",
    "hijri": "1447-07-12",
    "hijriDay": 12,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-01-02",
    "hijri": "1447-07-13",
    "hijriDay": 13,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-01-03",
    "hijri": "1447-07-14",
    "hijriDay": 14,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-01-04",
    "hijri": "1447-07-15",
    "hijriDay": 15,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-01-05",
    "hijri": "1447-07-16",
    "hijriDay": 16,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-01-06",
    "hijri": "1447-07-17",
    "hijriDay": 17,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-01-07",
    "hijri": "1447-07-18",
    "hijriDay": 18,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-01-08",
    "hijri": "1447-07-19",
    "hijriDay": 19,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-01-09",
    "hijri": "1447-07-20",
    "hijriDay": 20,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-01-10",
    "hijri": "1447-07-21",
    "hijriDay": 21,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-01-11",
    "hijri": "1447-07-22",
    "hijriDay": 22,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-01-12",
    "hijri": "1447-07-23",
    "hijriDay": 23,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-01-13",
    "hijri": "1447-07-24",
    "hijriDay": 24,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-01-14",
    "hijri": "1447-07-25",
    "hijriDay": 25,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-01-15",
    "hijri": "1447-07-26",
    "hijriDay": 26,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-01-16",
    "hijri": "1447-07-27",
    "hijriDay": 27,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-01-17",
    "hijri": "1447-07-28",
    "hijriDay": 28,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-01-18",
    "hijri": "1447-07-29",
    "hijriDay": 29,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-01-19",
    "hijri": "1447-07-30",
    "hijriDay": 30,
    "hijriMonth": 7,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  // شعبان 1447 - Sha'ban 1447 (29 days)
  {
    "gregorian": "2026-01-20",
    "hijri": "1447-08-01",
    "hijriDay": 1,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-01-21",
    "hijri": "1447-08-02",
    "hijriDay": 2,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-01-22",
    "hijri": "1447-08-03",
    "hijriDay": 3,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-01-23",
    "hijri": "1447-08-04",
    "hijriDay": 4,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-01-24",
    "hijri": "1447-08-05",
    "hijriDay": 5,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-01-25",
    "hijri": "1447-08-06",
    "hijriDay": 6,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-01-26",
    "hijri": "1447-08-07",
    "hijriDay": 7,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-01-27",
    "hijri": "1447-08-08",
    "hijriDay": 8,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-01-28",
    "hijri": "1447-08-09",
    "hijriDay": 9,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-01-29",
    "hijri": "1447-08-10",
    "hijriDay": 10,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-01-30",
    "hijri": "1447-08-11",
    "hijriDay": 11,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-01-31",
    "hijri": "1447-08-12",
    "hijriDay": 12,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-02-01",
    "hijri": "1447-08-13",
    "hijriDay": 13,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-02-02",
    "hijri": "1447-08-14",
    "hijriDay": 14,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-02-03",
    "hijri": "1447-08-15",
    "hijriDay": 15,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-02-04",
    "hijri": "1447-08-16",
    "hijriDay": 16,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-02-05",
    "hijri": "1447-08-17",
    "hijriDay": 17,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-02-06",
    "hijri": "1447-08-18",
    "hijriDay": 18,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-02-07",
    "hijri": "1447-08-19",
    "hijriDay": 19,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-02-08",
    "hijri": "1447-08-20",
    "hijriDay": 20,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-02-09",
    "hijri": "1447-08-21",
    "hijriDay": 21,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-02-10",
    "hijri": "1447-08-22",
    "hijriDay": 22,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-02-11",
    "hijri": "1447-08-23",
    "hijriDay": 23,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-02-12",
    "hijri": "1447-08-24",
    "hijriDay": 24,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-02-13",
    "hijri": "1447-08-25",
    "hijriDay": 25,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-02-14",
    "hijri": "1447-08-26",
    "hijriDay": 26,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-02-15",
    "hijri": "1447-08-27",
    "hijriDay": 27,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-02-16",
    "hijri": "1447-08-28",
    "hijriDay": 28,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-02-17",
    "hijri": "1447-08-29",
    "hijriDay": 29,
    "hijriMonth": 8,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-02-18",
    "hijri": "1447-09-01",
    "hijriDay": 1,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-02-19",
    "hijri": "1447-09-02",
    "hijriDay": 2,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-02-20",
    "hijri": "1447-09-03",
    "hijriDay": 3,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-02-21",
    "hijri": "1447-09-04",
    "hijriDay": 4,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-02-22",
    "hijri": "1447-09-05",
    "hijriDay": 5,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-02-23",
    "hijri": "1447-09-06",
    "hijriDay": 6,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-02-24",
    "hijri": "1447-09-07",
    "hijriDay": 7,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-02-25",
    "hijri": "1447-09-08",
    "hijriDay": 8,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-02-26",
    "hijri": "1447-09-09",
    "hijriDay": 9,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-02-27",
    "hijri": "1447-09-10",
    "hijriDay": 10,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-02-28",
    "hijri": "1447-09-11",
    "hijriDay": 11,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-03-01",
    "hijri": "1447-09-12",
    "hijriDay": 12,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-03-02",
    "hijri": "1447-09-13",
    "hijriDay": 13,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-03-03",
    "hijri": "1447-09-14",
    "hijriDay": 14,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-03-04",
    "hijri": "1447-09-15",
    "hijriDay": 15,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-03-05",
    "hijri": "1447-09-16",
    "hijriDay": 16,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-03-06",
    "hijri": "1447-09-17",
    "hijriDay": 17,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-03-07",
    "hijri": "1447-09-18",
    "hijriDay": 18,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-03-08",
    "hijri": "1447-09-19",
    "hijriDay": 19,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-03-09",
    "hijri": "1447-09-20",
    "hijriDay": 20,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-03-10",
    "hijri": "1447-09-21",
    "hijriDay": 21,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-03-11",
    "hijri": "1447-09-22",
    "hijriDay": 22,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-03-12",
    "hijri": "1447-09-23",
    "hijriDay": 23,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-03-13",
    "hijri": "1447-09-24",
    "hijriDay": 24,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-03-14",
    "hijri": "1447-09-25",
    "hijriDay": 25,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-03-15",
    "hijri": "1447-09-26",
    "hijriDay": 26,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-03-16",
    "hijri": "1447-09-27",
    "hijriDay": 27,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-03-17",
    "hijri": "1447-09-28",
    "hijriDay": 28,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-03-18",
    "hijri": "1447-09-29",
    "hijriDay": 29,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-03-19",
    "hijri": "1447-09-30",
    "hijriDay": 30,
    "hijriMonth": 9,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-03-20",
    "hijri": "1447-10-01",
    "hijriDay": 1,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-03-21",
    "hijri": "1447-10-02",
    "hijriDay": 2,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-03-22",
    "hijri": "1447-10-03",
    "hijriDay": 3,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-03-23",
    "hijri": "1447-10-04",
    "hijriDay": 4,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-03-24",
    "hijri": "1447-10-05",
    "hijriDay": 5,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-03-25",
    "hijri": "1447-10-06",
    "hijriDay": 6,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-03-26",
    "hijri": "1447-10-07",
    "hijriDay": 7,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-03-27",
    "hijri": "1447-10-08",
    "hijriDay": 8,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-03-28",
    "hijri": "1447-10-09",
    "hijriDay": 9,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-03-29",
    "hijri": "1447-10-10",
    "hijriDay": 10,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-03-30",
    "hijri": "1447-10-11",
    "hijriDay": 11,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-03-31",
    "hijri": "1447-10-12",
    "hijriDay": 12,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-04-01",
    "hijri": "1447-10-13",
    "hijriDay": 13,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-04-02",
    "hijri": "1447-10-14",
    "hijriDay": 14,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-04-03",
    "hijri": "1447-10-15",
    "hijriDay": 15,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-04-04",
    "hijri": "1447-10-16",
    "hijriDay": 16,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-04-05",
    "hijri": "1447-10-17",
    "hijriDay": 17,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-04-06",
    "hijri": "1447-10-18",
    "hijriDay": 18,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-04-07",
    "hijri": "1447-10-19",
    "hijriDay": 19,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-04-08",
    "hijri": "1447-10-20",
    "hijriDay": 20,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-04-09",
    "hijri": "1447-10-21",
    "hijriDay": 21,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-04-10",
    "hijri": "1447-10-22",
    "hijriDay": 22,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-04-11",
    "hijri": "1447-10-23",
    "hijriDay": 23,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-04-12",
    "hijri": "1447-10-24",
    "hijriDay": 24,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-04-13",
    "hijri": "1447-10-25",
    "hijriDay": 25,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-04-14",
    "hijri": "1447-10-26",
    "hijriDay": 26,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-04-15",
    "hijri": "1447-10-27",
    "hijriDay": 27,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-04-16",
    "hijri": "1447-10-28",
    "hijriDay": 28,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-04-17",
    "hijri": "1447-10-29",
    "hijriDay": 29,
    "hijriMonth": 10,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-04-18",
    "hijri": "1447-11-01",
    "hijriDay": 1,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-04-19",
    "hijri": "1447-11-02",
    "hijriDay": 2,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-04-20",
    "hijri": "1447-11-03",
    "hijriDay": 3,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-04-21",
    "hijri": "1447-11-04",
    "hijriDay": 4,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-04-22",
    "hijri": "1447-11-05",
    "hijriDay": 5,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-04-23",
    "hijri": "1447-11-06",
    "hijriDay": 6,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-04-24",
    "hijri": "1447-11-07",
    "hijriDay": 7,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-04-25",
    "hijri": "1447-11-08",
    "hijriDay": 8,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-04-26",
    "hijri": "1447-11-09",
    "hijriDay": 9,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-04-27",
    "hijri": "1447-11-10",
    "hijriDay": 10,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-04-28",
    "hijri": "1447-11-11",
    "hijriDay": 11,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-04-29",
    "hijri": "1447-11-12",
    "hijriDay": 12,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-04-30",
    "hijri": "1447-11-13",
    "hijriDay": 13,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-05-01",
    "hijri": "1447-11-14",
    "hijriDay": 14,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-05-02",
    "hijri": "1447-11-15",
    "hijriDay": 15,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-05-03",
    "hijri": "1447-11-16",
    "hijriDay": 16,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-05-04",
    "hijri": "1447-11-17",
    "hijriDay": 17,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-05-05",
    "hijri": "1447-11-18",
    "hijriDay": 18,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-05-06",
    "hijri": "1447-11-19",
    "hijriDay": 19,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-05-07",
    "hijri": "1447-11-20",
    "hijriDay": 20,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-05-08",
    "hijri": "1447-11-21",
    "hijriDay": 21,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-05-09",
    "hijri": "1447-11-22",
    "hijriDay": 22,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-05-10",
    "hijri": "1447-11-23",
    "hijriDay": 23,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-05-11",
    "hijri": "1447-11-24",
    "hijriDay": 24,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-05-12",
    "hijri": "1447-11-25",
    "hijriDay": 25,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-05-13",
    "hijri": "1447-11-26",
    "hijriDay": 26,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-05-14",
    "hijri": "1447-11-27",
    "hijriDay": 27,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-05-15",
    "hijri": "1447-11-28",
    "hijriDay": 28,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-05-16",
    "hijri": "1447-11-29",
    "hijriDay": 29,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-05-17",
    "hijri": "1447-11-30",
    "hijriDay": 30,
    "hijriMonth": 11,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-05-18",
    "hijri": "1447-12-01",
    "hijriDay": 1,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-05-19",
    "hijri": "1447-12-02",
    "hijriDay": 2,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-05-20",
    "hijri": "1447-12-03",
    "hijriDay": 3,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-05-21",
    "hijri": "1447-12-04",
    "hijriDay": 4,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-05-22",
    "hijri": "1447-12-05",
    "hijriDay": 5,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-05-23",
    "hijri": "1447-12-06",
    "hijriDay": 6,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-05-24",
    "hijri": "1447-12-07",
    "hijriDay": 7,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-05-25",
    "hijri": "1447-12-08",
    "hijriDay": 8,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-05-26",
    "hijri": "1447-12-09",
    "hijriDay": 9,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-05-27",
    "hijri": "1447-12-10",
    "hijriDay": 10,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-05-28",
    "hijri": "1447-12-11",
    "hijriDay": 11,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-05-29",
    "hijri": "1447-12-12",
    "hijriDay": 12,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-05-30",
    "hijri": "1447-12-13",
    "hijriDay": 13,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-05-31",
    "hijri": "1447-12-14",
    "hijriDay": 14,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-06-01",
    "hijri": "1447-12-15",
    "hijriDay": 15,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-06-02",
    "hijri": "1447-12-16",
    "hijriDay": 16,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-06-03",
    "hijri": "1447-12-17",
    "hijriDay": 17,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-06-04",
    "hijri": "1447-12-18",
    "hijriDay": 18,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-06-05",
    "hijri": "1447-12-19",
    "hijriDay": 19,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-06-06",
    "hijri": "1447-12-20",
    "hijriDay": 20,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-06-07",
    "hijri": "1447-12-21",
    "hijriDay": 21,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-06-08",
    "hijri": "1447-12-22",
    "hijriDay": 22,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-06-09",
    "hijri": "1447-12-23",
    "hijriDay": 23,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-06-10",
    "hijri": "1447-12-24",
    "hijriDay": 24,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-06-11",
    "hijri": "1447-12-25",
    "hijriDay": 25,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-06-12",
    "hijri": "1447-12-26",
    "hijriDay": 26,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-06-13",
    "hijri": "1447-12-27",
    "hijriDay": 27,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-06-14",
    "hijri": "1447-12-28",
    "hijriDay": 28,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-06-15",
    "hijri": "1447-12-29",
    "hijriDay": 29,
    "hijriMonth": 12,
    "hijriYear": 1447,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-06-16",
    "hijri": "1448-01-01",
    "hijriDay": 1,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-06-17",
    "hijri": "1448-01-02",
    "hijriDay": 2,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-06-18",
    "hijri": "1448-01-03",
    "hijriDay": 3,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-06-19",
    "hijri": "1448-01-04",
    "hijriDay": 4,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-06-20",
    "hijri": "1448-01-05",
    "hijriDay": 5,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-06-21",
    "hijri": "1448-01-06",
    "hijriDay": 6,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-06-22",
    "hijri": "1448-01-07",
    "hijriDay": 7,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-06-23",
    "hijri": "1448-01-08",
    "hijriDay": 8,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-06-24",
    "hijri": "1448-01-09",
    "hijriDay": 9,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-06-25",
    "hijri": "1448-01-10",
    "hijriDay": 10,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-06-26",
    "hijri": "1448-01-11",
    "hijriDay": 11,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-06-27",
    "hijri": "1448-01-12",
    "hijriDay": 12,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-06-28",
    "hijri": "1448-01-13",
    "hijriDay": 13,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-06-29",
    "hijri": "1448-01-14",
    "hijriDay": 14,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-06-30",
    "hijri": "1448-01-15",
    "hijriDay": 15,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-07-01",
    "hijri": "1448-01-16",
    "hijriDay": 16,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-07-02",
    "hijri": "1448-01-17",
    "hijriDay": 17,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-07-03",
    "hijri": "1448-01-18",
    "hijriDay": 18,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-07-04",
    "hijri": "1448-01-19",
    "hijriDay": 19,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-07-05",
    "hijri": "1448-01-20",
    "hijriDay": 20,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-07-06",
    "hijri": "1448-01-21",
    "hijriDay": 21,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-07-07",
    "hijri": "1448-01-22",
    "hijriDay": 22,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-07-08",
    "hijri": "1448-01-23",
    "hijriDay": 23,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-07-09",
    "hijri": "1448-01-24",
    "hijriDay": 24,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-07-10",
    "hijri": "1448-01-25",
    "hijriDay": 25,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-07-11",
    "hijri": "1448-01-26",
    "hijriDay": 26,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-07-12",
    "hijri": "1448-01-27",
    "hijriDay": 27,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-07-13",
    "hijri": "1448-01-28",
    "hijriDay": 28,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-07-14",
    "hijri": "1448-01-29",
    "hijriDay": 29,
    "hijriMonth": 1,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-07-15",
    "hijri": "1448-02-01",
    "hijriDay": 1,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-07-16",
    "hijri": "1448-02-02",
    "hijriDay": 2,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-07-17",
    "hijri": "1448-02-03",
    "hijriDay": 3,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-07-18",
    "hijri": "1448-02-04",
    "hijriDay": 4,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-07-19",
    "hijri": "1448-02-05",
    "hijriDay": 5,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-07-20",
    "hijri": "1448-02-06",
    "hijriDay": 6,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-07-21",
    "hijri": "1448-02-07",
    "hijriDay": 7,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-07-22",
    "hijri": "1448-02-08",
    "hijriDay": 8,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-07-23",
    "hijri": "1448-02-09",
    "hijriDay": 9,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-07-24",
    "hijri": "1448-02-10",
    "hijriDay": 10,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-07-25",
    "hijri": "1448-02-11",
    "hijriDay": 11,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-07-26",
    "hijri": "1448-02-12",
    "hijriDay": 12,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-07-27",
    "hijri": "1448-02-13",
    "hijriDay": 13,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-07-28",
    "hijri": "1448-02-14",
    "hijriDay": 14,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-07-29",
    "hijri": "1448-02-15",
    "hijriDay": 15,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-07-30",
    "hijri": "1448-02-16",
    "hijriDay": 16,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-07-31",
    "hijri": "1448-02-17",
    "hijriDay": 17,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-08-01",
    "hijri": "1448-02-18",
    "hijriDay": 18,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-08-02",
    "hijri": "1448-02-19",
    "hijriDay": 19,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-08-03",
    "hijri": "1448-02-20",
    "hijriDay": 20,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-08-04",
    "hijri": "1448-02-21",
    "hijriDay": 21,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-08-05",
    "hijri": "1448-02-22",
    "hijriDay": 22,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-08-06",
    "hijri": "1448-02-23",
    "hijriDay": 23,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-08-07",
    "hijri": "1448-02-24",
    "hijriDay": 24,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-08-08",
    "hijri": "1448-02-25",
    "hijriDay": 25,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-08-09",
    "hijri": "1448-02-26",
    "hijriDay": 26,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-08-10",
    "hijri": "1448-02-27",
    "hijriDay": 27,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-08-11",
    "hijri": "1448-02-28",
    "hijriDay": 28,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-08-12",
    "hijri": "1448-02-29",
    "hijriDay": 29,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-08-13",
    "hijri": "1448-02-30",
    "hijriDay": 30,
    "hijriMonth": 2,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-08-14",
    "hijri": "1448-03-01",
    "hijriDay": 1,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-08-15",
    "hijri": "1448-03-02",
    "hijriDay": 2,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-08-16",
    "hijri": "1448-03-03",
    "hijriDay": 3,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-08-17",
    "hijri": "1448-03-04",
    "hijriDay": 4,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-08-18",
    "hijri": "1448-03-05",
    "hijriDay": 5,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-08-19",
    "hijri": "1448-03-06",
    "hijriDay": 6,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-08-20",
    "hijri": "1448-03-07",
    "hijriDay": 7,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-08-21",
    "hijri": "1448-03-08",
    "hijriDay": 8,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-08-22",
    "hijri": "1448-03-09",
    "hijriDay": 9,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-08-23",
    "hijri": "1448-03-10",
    "hijriDay": 10,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-08-24",
    "hijri": "1448-03-11",
    "hijriDay": 11,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-08-25",
    "hijri": "1448-03-12",
    "hijriDay": 12,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-08-26",
    "hijri": "1448-03-13",
    "hijriDay": 13,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-08-27",
    "hijri": "1448-03-14",
    "hijriDay": 14,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-08-28",
    "hijri": "1448-03-15",
    "hijriDay": 15,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-08-29",
    "hijri": "1448-03-16",
    "hijriDay": 16,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-08-30",
    "hijri": "1448-03-17",
    "hijriDay": 17,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-08-31",
    "hijri": "1448-03-18",
    "hijriDay": 18,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-09-01",
    "hijri": "1448-03-19",
    "hijriDay": 19,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-09-02",
    "hijri": "1448-03-20",
    "hijriDay": 20,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-09-03",
    "hijri": "1448-03-21",
    "hijriDay": 21,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-09-04",
    "hijri": "1448-03-22",
    "hijriDay": 22,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-09-05",
    "hijri": "1448-03-23",
    "hijriDay": 23,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-09-06",
    "hijri": "1448-03-24",
    "hijriDay": 24,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-09-07",
    "hijri": "1448-03-25",
    "hijriDay": 25,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-09-08",
    "hijri": "1448-03-26",
    "hijriDay": 26,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-09-09",
    "hijri": "1448-03-27",
    "hijriDay": 27,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-09-10",
    "hijri": "1448-03-28",
    "hijriDay": 28,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-09-11",
    "hijri": "1448-03-29",
    "hijriDay": 29,
    "hijriMonth": 3,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-09-12",
    "hijri": "1448-04-01",
    "hijriDay": 1,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-09-13",
    "hijri": "1448-04-02",
    "hijriDay": 2,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-09-14",
    "hijri": "1448-04-03",
    "hijriDay": 3,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-09-15",
    "hijri": "1448-04-04",
    "hijriDay": 4,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-09-16",
    "hijri": "1448-04-05",
    "hijriDay": 5,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-09-17",
    "hijri": "1448-04-06",
    "hijriDay": 6,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-09-18",
    "hijri": "1448-04-07",
    "hijriDay": 7,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-09-19",
    "hijri": "1448-04-08",
    "hijriDay": 8,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-09-20",
    "hijri": "1448-04-09",
    "hijriDay": 9,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-09-21",
    "hijri": "1448-04-10",
    "hijriDay": 10,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-09-22",
    "hijri": "1448-04-11",
    "hijriDay": 11,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-09-23",
    "hijri": "1448-04-12",
    "hijriDay": 12,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-09-24",
    "hijri": "1448-04-13",
    "hijriDay": 13,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-09-25",
    "hijri": "1448-04-14",
    "hijriDay": 14,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-09-26",
    "hijri": "1448-04-15",
    "hijriDay": 15,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-09-27",
    "hijri": "1448-04-16",
    "hijriDay": 16,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-09-28",
    "hijri": "1448-04-17",
    "hijriDay": 17,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-09-29",
    "hijri": "1448-04-18",
    "hijriDay": 18,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-09-30",
    "hijri": "1448-04-19",
    "hijriDay": 19,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-10-01",
    "hijri": "1448-04-20",
    "hijriDay": 20,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-10-02",
    "hijri": "1448-04-21",
    "hijriDay": 21,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-10-03",
    "hijri": "1448-04-22",
    "hijriDay": 22,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-10-04",
    "hijri": "1448-04-23",
    "hijriDay": 23,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-10-05",
    "hijri": "1448-04-24",
    "hijriDay": 24,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-10-06",
    "hijri": "1448-04-25",
    "hijriDay": 25,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-10-07",
    "hijri": "1448-04-26",
    "hijriDay": 26,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-10-08",
    "hijri": "1448-04-27",
    "hijriDay": 27,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-10-09",
    "hijri": "1448-04-28",
    "hijriDay": 28,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-10-10",
    "hijri": "1448-04-29",
    "hijriDay": 29,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-10-11",
    "hijri": "1448-04-30",
    "hijriDay": 30,
    "hijriMonth": 4,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-10-12",
    "hijri": "1448-05-01",
    "hijriDay": 1,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-10-13",
    "hijri": "1448-05-02",
    "hijriDay": 2,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-10-14",
    "hijri": "1448-05-03",
    "hijriDay": 3,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-10-15",
    "hijri": "1448-05-04",
    "hijriDay": 4,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-10-16",
    "hijri": "1448-05-05",
    "hijriDay": 5,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-10-17",
    "hijri": "1448-05-06",
    "hijriDay": 6,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-10-18",
    "hijri": "1448-05-07",
    "hijriDay": 7,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-10-19",
    "hijri": "1448-05-08",
    "hijriDay": 8,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-10-20",
    "hijri": "1448-05-09",
    "hijriDay": 9,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-10-21",
    "hijri": "1448-05-10",
    "hijriDay": 10,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-10-22",
    "hijri": "1448-05-11",
    "hijriDay": 11,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-10-23",
    "hijri": "1448-05-12",
    "hijriDay": 12,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-10-24",
    "hijri": "1448-05-13",
    "hijriDay": 13,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-10-25",
    "hijri": "1448-05-14",
    "hijriDay": 14,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-10-26",
    "hijri": "1448-05-15",
    "hijriDay": 15,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-10-27",
    "hijri": "1448-05-16",
    "hijriDay": 16,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-10-28",
    "hijri": "1448-05-17",
    "hijriDay": 17,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-10-29",
    "hijri": "1448-05-18",
    "hijriDay": 18,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-10-30",
    "hijri": "1448-05-19",
    "hijriDay": 19,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-10-31",
    "hijri": "1448-05-20",
    "hijriDay": 20,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-11-01",
    "hijri": "1448-05-21",
    "hijriDay": 21,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-11-02",
    "hijri": "1448-05-22",
    "hijriDay": 22,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-11-03",
    "hijri": "1448-05-23",
    "hijriDay": 23,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-11-04",
    "hijri": "1448-05-24",
    "hijriDay": 24,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-11-05",
    "hijri": "1448-05-25",
    "hijriDay": 25,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-11-06",
    "hijri": "1448-05-26",
    "hijriDay": 26,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-11-07",
    "hijri": "1448-05-27",
    "hijriDay": 27,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-11-08",
    "hijri": "1448-05-28",
    "hijriDay": 28,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-11-09",
    "hijri": "1448-05-29",
    "hijriDay": 29,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-11-10",
    "hijri": "1448-05-30",
    "hijriDay": 30,
    "hijriMonth": 5,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-11-11",
    "hijri": "1448-06-01",
    "hijriDay": 1,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-11-12",
    "hijri": "1448-06-02",
    "hijriDay": 2,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-11-13",
    "hijri": "1448-06-03",
    "hijriDay": 3,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-11-14",
    "hijri": "1448-06-04",
    "hijriDay": 4,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-11-15",
    "hijri": "1448-06-05",
    "hijriDay": 5,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-11-16",
    "hijri": "1448-06-06",
    "hijriDay": 6,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-11-17",
    "hijri": "1448-06-07",
    "hijriDay": 7,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-11-18",
    "hijri": "1448-06-08",
    "hijriDay": 8,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-11-19",
    "hijri": "1448-06-09",
    "hijriDay": 9,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-11-20",
    "hijri": "1448-06-10",
    "hijriDay": 10,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-11-21",
    "hijri": "1448-06-11",
    "hijriDay": 11,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-11-22",
    "hijri": "1448-06-12",
    "hijriDay": 12,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-11-23",
    "hijri": "1448-06-13",
    "hijriDay": 13,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-11-24",
    "hijri": "1448-06-14",
    "hijriDay": 14,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-11-25",
    "hijri": "1448-06-15",
    "hijriDay": 15,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-11-26",
    "hijri": "1448-06-16",
    "hijriDay": 16,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-11-27",
    "hijri": "1448-06-17",
    "hijriDay": 17,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-11-28",
    "hijri": "1448-06-18",
    "hijriDay": 18,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-11-29",
    "hijri": "1448-06-19",
    "hijriDay": 19,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-11-30",
    "hijri": "1448-06-20",
    "hijriDay": 20,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-12-01",
    "hijri": "1448-06-21",
    "hijriDay": 21,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-12-02",
    "hijri": "1448-06-22",
    "hijriDay": 22,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-12-03",
    "hijri": "1448-06-23",
    "hijriDay": 23,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-12-04",
    "hijri": "1448-06-24",
    "hijriDay": 24,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-12-05",
    "hijri": "1448-06-25",
    "hijriDay": 25,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-12-06",
    "hijri": "1448-06-26",
    "hijriDay": 26,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-12-07",
    "hijri": "1448-06-27",
    "hijriDay": 27,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-12-08",
    "hijri": "1448-06-28",
    "hijriDay": 28,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-12-09",
    "hijri": "1448-06-29",
    "hijriDay": 29,
    "hijriMonth": 6,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-12-10",
    "hijri": "1448-07-01",
    "hijriDay": 1,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-12-11",
    "hijri": "1448-07-02",
    "hijriDay": 2,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-12-12",
    "hijri": "1448-07-03",
    "hijriDay": 3,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-12-13",
    "hijri": "1448-07-04",
    "hijriDay": 4,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-12-14",
    "hijri": "1448-07-05",
    "hijriDay": 5,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-12-15",
    "hijri": "1448-07-06",
    "hijriDay": 6,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-12-16",
    "hijri": "1448-07-07",
    "hijriDay": 7,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-12-17",
    "hijri": "1448-07-08",
    "hijriDay": 8,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-12-18",
    "hijri": "1448-07-09",
    "hijriDay": 9,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-12-19",
    "hijri": "1448-07-10",
    "hijriDay": 10,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-12-20",
    "hijri": "1448-07-11",
    "hijriDay": 11,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-12-21",
    "hijri": "1448-07-12",
    "hijriDay": 12,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-12-22",
    "hijri": "1448-07-13",
    "hijriDay": 13,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-12-23",
    "hijri": "1448-07-14",
    "hijriDay": 14,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-12-24",
    "hijri": "1448-07-15",
    "hijriDay": 15,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2026-12-25",
    "hijri": "1448-07-16",
    "hijriDay": 16,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2026-12-26",
    "hijri": "1448-07-17",
    "hijriDay": 17,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2026-12-27",
    "hijri": "1448-07-18",
    "hijriDay": 18,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2026-12-28",
    "hijri": "1448-07-19",
    "hijriDay": 19,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2026-12-29",
    "hijri": "1448-07-20",
    "hijriDay": 20,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2026-12-30",
    "hijri": "1448-07-21",
    "hijriDay": 21,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2026-12-31",
    "hijri": "1448-07-22",
    "hijriDay": 22,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2027-01-01",
    "hijri": "1448-07-23",
    "hijriDay": 23,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2027-01-02",
    "hijri": "1448-07-24",
    "hijriDay": 24,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2027-01-03",
    "hijri": "1448-07-25",
    "hijriDay": 25,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2027-01-04",
    "hijri": "1448-07-26",
    "hijriDay": 26,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2027-01-05",
    "hijri": "1448-07-27",
    "hijriDay": 27,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2027-01-06",
    "hijri": "1448-07-28",
    "hijriDay": 28,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2027-01-07",
    "hijri": "1448-07-29",
    "hijriDay": 29,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2027-01-08",
    "hijri": "1448-07-30",
    "hijriDay": 30,
    "hijriMonth": 7,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2027-01-09",
    "hijri": "1448-08-01",
    "hijriDay": 1,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2027-01-10",
    "hijri": "1448-08-02",
    "hijriDay": 2,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2027-01-11",
    "hijri": "1448-08-03",
    "hijriDay": 3,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2027-01-12",
    "hijri": "1448-08-04",
    "hijriDay": 4,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2027-01-13",
    "hijri": "1448-08-05",
    "hijriDay": 5,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2027-01-14",
    "hijri": "1448-08-06",
    "hijriDay": 6,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2027-01-15",
    "hijri": "1448-08-07",
    "hijriDay": 7,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2027-01-16",
    "hijri": "1448-08-08",
    "hijriDay": 8,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2027-01-17",
    "hijri": "1448-08-09",
    "hijriDay": 9,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2027-01-18",
    "hijri": "1448-08-10",
    "hijriDay": 10,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2027-01-19",
    "hijri": "1448-08-11",
    "hijriDay": 11,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2027-01-20",
    "hijri": "1448-08-12",
    "hijriDay": 12,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2027-01-21",
    "hijri": "1448-08-13",
    "hijriDay": 13,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2027-01-22",
    "hijri": "1448-08-14",
    "hijriDay": 14,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2027-01-23",
    "hijri": "1448-08-15",
    "hijriDay": 15,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2027-01-24",
    "hijri": "1448-08-16",
    "hijriDay": 16,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2027-01-25",
    "hijri": "1448-08-17",
    "hijriDay": 17,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2027-01-26",
    "hijri": "1448-08-18",
    "hijriDay": 18,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2027-01-27",
    "hijri": "1448-08-19",
    "hijriDay": 19,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2027-01-28",
    "hijri": "1448-08-20",
    "hijriDay": 20,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2027-01-29",
    "hijri": "1448-08-21",
    "hijriDay": 21,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2027-01-30",
    "hijri": "1448-08-22",
    "hijriDay": 22,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2027-01-31",
    "hijri": "1448-08-23",
    "hijriDay": 23,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأحد"
  },
  {
    "gregorian": "2027-02-01",
    "hijri": "1448-08-24",
    "hijriDay": 24,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الإثنين"
  },
  {
    "gregorian": "2027-02-02",
    "hijri": "1448-08-25",
    "hijriDay": 25,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الثلاثاء"
  },
  {
    "gregorian": "2027-02-03",
    "hijri": "1448-08-26",
    "hijriDay": 26,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأربعاء"
  },
  {
    "gregorian": "2027-02-04",
    "hijri": "1448-08-27",
    "hijriDay": 27,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الخميس"
  },
  {
    "gregorian": "2027-02-05",
    "hijri": "1448-08-28",
    "hijriDay": 28,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الجمعة"
  },
  {
    "gregorian": "2027-02-06",
    "hijri": "1448-08-29",
    "hijriDay": 29,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "السبت"
  },
  {
    "gregorian": "2027-02-07",
    "hijri": "1448-08-30",
    "hijriDay": 30,
    "hijriMonth": 8,
    "hijriYear": 1448,
    "dayName": "الأحد"
  }
];

// Create lookup maps for fast conversion
const gregorianToHijriMap = new Map();
const hijriToGregorianMap = new Map();

accurateHijriDates.forEach(entry => {
  gregorianToHijriMap.set(entry.gregorian, entry);
  hijriToGregorianMap.set(entry.hijri, entry);
});

// Algorithmic Fallback calculations (Kuwaiti / Umm Al-Qura approximation)
function calculateHijriFallback(date) {
  try {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) {
      throw new Error('Invalid Date');
    }
    const day = d.getDate();
    const month = d.getMonth();
    const year = d.getFullYear();

    let m = month + 1;
    let y = year;
    if (m < 3) {
      y -= 1;
      m += 12;
    }

    let a = Math.floor(y / 100);
    let b = 2 - a + Math.floor(a / 4);
    if (y < 1583) b = 0;
    if (y === 1582) {
      if (m > 10) b = -10;
      if (m === 10) {
        b = 0;
        if (day > 4) b = -10;
      }
    }

    let jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524;
    let z = jd - 1948440 + 10632;
    let n = Math.floor((z - 1) / 10631);
    z = z - 10631 * n + 354;
    let j = (Math.floor((10985 - z) / 5316)) * (Math.floor((50 * z) / 17719)) + (Math.floor(z / 5670)) * (Math.floor((43 * z) / 15238));
    z = z - (Math.floor((30 - j) / 15)) * (Math.floor((17719 * j) / 50)) - (Math.floor(j / 16)) * (Math.floor((15238 * j) / 43)) + 29;
    let hijriMonth = Math.floor((24 * z) / 709);
    let hijriDay = z - Math.floor((709 * hijriMonth) / 24);
    let hijriYear = 30 * n + j - 30;

    const arabicDays = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const dayName = arabicDays[d.getDay()] || 'اليوم';

    return {
      gregorian: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      hijri: `${hijriYear}-${String(hijriMonth).padStart(2, '0')}-${String(hijriDay).padStart(2, '0')}`,
      hijriDay: parseInt(hijriDay),
      hijriMonth: parseInt(hijriMonth),
      hijriYear: parseInt(hijriYear),
      dayName: dayName
    };
  } catch (e) {
    const today = new Date();
    return {
      gregorian: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
      hijri: '1448-01-01',
      hijriDay: 1,
      hijriMonth: 1,
      hijriYear: 1448,
      dayName: 'اليوم'
    };
  }
}

function calculateGregorianFallback(hy, hm, hd) {
  try {
    let jd = Math.floor((11 * hy + 3) / 30) + 354 * hy + 30 * hm - Math.floor((hm - 1) / 2) + hd + 1948440 - 385;
    let l = jd + 68569;
    let n = Math.floor((4 * l) / 146097);
    l = l - Math.floor((146097 * n + 3) / 4);
    let i = Math.floor((4000 * (l + 1)) / 1461001);
    l = l - Math.floor((1461 * i) / 4) + 31;
    let j = Math.floor((80 * l) / 2447);
    let d = l - Math.floor((2447 * j) / 80);
    l = Math.floor(j / 11);
    let m = j + 2 - 12 * l;
    let y = 100 * (n - 49) + i + l;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  } catch (e) {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }
}

/**
 * Convert Gregorian date to accurate Hijri date
 * @param {Date|string} gregorianDate - Date object or YYYY-MM-DD string
 * @returns {Object} Hijri date object with all details
 */
export function gregorianToAccurateHijri(gregorianDate) {
  let dateStr;
  let dateObj;
  
  if (gregorianDate instanceof Date) {
    dateObj = gregorianDate;
    const year = gregorianDate.getFullYear();
    const month = String(gregorianDate.getMonth() + 1).padStart(2, '0');
    const day = String(gregorianDate.getDate()).padStart(2, '0');
    dateStr = `${year}-${month}-${day}`;
  } else if (typeof gregorianDate === 'string' && gregorianDate.trim() !== '') {
    dateStr = gregorianDate.trim();
    dateObj = new Date(dateStr + (dateStr.includes('T') ? '' : 'T12:00:00'));
  } else {
    dateObj = new Date();
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    dateStr = `${year}-${month}-${day}`;
  }
  
  // 1. Tier 1: Look up in exact manual mapping map
  const hijriData = gregorianToHijriMap.get(dateStr);
  if (hijriData) {
    return hijriData;
  }
  
  // 2. Tier 2: Automatic Fallback via Intl.DateTimeFormat (Umm Al-Qura / Islamic calendar)
  try {
    const formatter = new Intl.DateTimeFormat('en-SA-u-ca-islamic-umalqura', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'Asia/Riyadh'
    });
    
    const parts = formatter.formatToParts(dateObj);
    const yearPart = parts.find(p => p.type === 'year');
    const monthPart = parts.find(p => p.type === 'month');
    const dayPart = parts.find(p => p.type === 'day');
    
    if (yearPart && monthPart && dayPart) {
      const year = parseInt(yearPart.value);
      const month = parseInt(monthPart.value);
      const day = parseInt(dayPart.value);
      
      let dayName = 'اليوم';
      try {
        dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(dateObj);
      } catch (e) {
        const arabicDays = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
        dayName = arabicDays[dateObj.getDay()] || 'اليوم';
      }
      
      return {
        gregorian: dateStr,
        hijri: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        hijriDay: day,
        hijriMonth: month,
        hijriYear: year,
        dayName: dayName
      };
    }
  } catch (err) {
    console.warn(`Intl Hijri formatting fallback failed for ${dateStr}, using algorithmic fallback:`, err);
  }
  
  // 3. Tier 3: Mathematical algorithmic fallback
  return calculateHijriFallback(dateObj);
}

/**
 * Convert Hijri date to accurate Gregorian date
 * @param {string} hijriDate - Hijri date string (YYYY-MM-DD)
 * @returns {Object} Gregorian date object
 */
export function accurateHijriToGregorian(hijriDate) {
  if (!hijriDate) return new Date();
  
  const hijriData = hijriToGregorianMap.get(hijriDate);
  if (hijriData) {
    return new Date(hijriData.gregorian + 'T12:00:00');
  }
  
  // Fallback calculation for dates not in accurate table
  try {
    const [hy, hm, hd] = hijriDate.split('-').map(Number);
    if (hy && hm && hd) {
      const gregStr = calculateGregorianFallback(hy, hm, hd);
      return new Date(gregStr + 'T12:00:00');
    }
  } catch (e) {
    console.warn(`Error converting Hijri ${hijriDate} to Gregorian:`, e);
  }
  
  return new Date();
}

/**
 * Get today's accurate Hijri date
 * @returns {Object} Today's Hijri date object
 */
export function getTodayAccurateHijri() {
  const today = new Date();
  return gregorianToAccurateHijri(today);
}

/**
 * Get accurate Hijri date for storage (YYYY-MM-DD format)
 * @param {Date} date - Optional date, defaults to today
 * @returns {string} Hijri date string
 */
export function getAccurateHijriForStorage(date = new Date()) {
  const hijriData = gregorianToAccurateHijri(date);
  return hijriData.hijri;
}

/**
 * Check if a given date is a study day (Sunday-Thursday)
 * This function works for ANY date, present or future, regardless of calendar data availability
 * @param {Date} date - Date to check
 * @returns {boolean} True if study day, false if weekend (Fri/Sat)
 */
export function isStudyDay(date = new Date()) {
  const dayOfWeek = date.getDay(); // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  // Study days: Sunday (0) to Thursday (4)
  // Weekend: Friday (5) and Saturday (6)
  return dayOfWeek >= 0 && dayOfWeek <= 4; // Returns true for Sun-Thu only
}

/**
 * Check if today is a study day
 * @returns {boolean} True if today is a study day
 */
export function isTodayStudyDay() {
  return isStudyDay(new Date());
}

/**
 * Format accurate Hijri date in Arabic
 * @param {string|Date|Object} input - Hijri date string (YYYY-MM-DD), Gregorian date string, Date object, or Hijri object
 * @returns {string} Formatted Arabic date
 */
export function formatAccurateHijriDate(input) {
  const hijriMonths = [
    'المحرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 
    'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 
    'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
  ];
  
  let hijriDate;
  
  // Handle different input types
  if (typeof input === 'string' && input.includes('-')) {
    const firstPart = parseInt(input.split('-')[0]);
    if (firstPart > 1600) {
      // It's a Gregorian string (e.g. "2026-09-12") -> convert to Hijri
      const hijriObj = gregorianToAccurateHijri(input);
      hijriDate = hijriObj.hijri;
    } else {
      // It's already a Hijri string (e.g. "1448-04-01")
      hijriDate = input;
    }
  } else if (input instanceof Date) {
    const hijriObj = gregorianToAccurateHijri(input);
    hijriDate = hijriObj.hijri;
  } else if (input && typeof input === 'object' && input.hijri) {
    hijriDate = input.hijri;
  } else {
    // Fallback: format today's date
    const hijriObj = gregorianToAccurateHijri(new Date());
    hijriDate = hijriObj.hijri;
  }
  
  try {
    const [year, month, day] = hijriDate.split('-').map(Number);
    const monthName = hijriMonths[month - 1] || `شهر ${month}`;
    return `${day} ${monthName} ${year} هـ`;
  } catch (err) {
    const todayHijri = gregorianToAccurateHijri(new Date());
    return `${todayHijri.hijriDay} ${hijriMonths[todayHijri.hijriMonth - 1] || ''} ${todayHijri.hijriYear} هـ`;
  }
}

/**
 * Get all study days (Sun-Thu) for current Hijri month using accurate calendar
 * Automatically filters out Friday and Saturday for ANY month
 * @returns {Array<string>} Array of Hijri date IDs (YYYY-MM-DD format)
 */
export function getAccurateStudyDaysCurrentMonth() {
  const today = new Date();
  const todayHijri = gregorianToAccurateHijri(today);
  const currentMonth = `${todayHijri.hijriYear}-${String(todayHijri.hijriMonth).padStart(2, '0')}`;
  
  return accurateHijriDates
    .filter(entry => {
      const entryMonth = entry.hijri.substring(0, 7); // YYYY-MM
      const dayOfWeek = new Date(entry.gregorian + 'T12:00:00').getDay();
      
      // Include only current month and study days (Sun=0, Mon=1, Tue=2, Wed=3, Thu=4)
      // Exclude weekends (Fri=5, Sat=6)
      return entryMonth === currentMonth && dayOfWeek >= 0 && dayOfWeek <= 4;
    })
    .map(entry => entry.hijri);
}

/**
 * Get all study days for a specific Hijri month
 * Automatically filters out Friday and Saturday for ANY month (current or past)
 * @param {string} monthKey - Month in format YYYY-MM (e.g., "1447-07" for Rajab)
 * @returns {Array<string>} Array of Hijri date IDs (YYYY-MM-DD format)
 */
export function getAccurateStudyDaysForMonth(monthKey) {
  return accurateHijriDates
    .filter(entry => {
      const entryMonth = entry.hijri.substring(0, 7); // YYYY-MM
      const dateObj = new Date(entry.gregorian + 'T12:00:00');
      const dayOfWeek = dateObj.getDay();
      
      // Include only specified month and study days (Sun=0 to Thu=4)
      // Automatically excludes Fri=5 and Sat=6 for ALL months
      return entryMonth === monthKey && dayOfWeek >= 0 && dayOfWeek <= 4;
    })
    .map(entry => entry.hijri);
}
