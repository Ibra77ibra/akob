const S = {
  appName: ['اكوب', 'Akob'], tagline: ['صورة شخصية مضبوطة بخلفية بيضاء', 'ID photos, straightened on white'],
  take: ['التقاط صورة', 'Take photo'], pick: ['اختيار من الصور', 'Choose from library'],
  private: ['تتم المعالجة على جهازك فقط. لا تُرفع صورك إلى أي خادم.', 'Everything runs on your device. Photos are never uploaded.'],
  recent: ['صوري المحفوظة', 'Saved photos'], empty: ['لا توجد صور محفوظة بعد.', 'No saved photos yet.'],
  settings: ['الإعدادات', 'Settings'], back: ['رجوع', 'Back'], install: ['تثبيت التطبيق', 'Install app'],
  offline: ['أنت غير متصل بالإنترنت. المعالجة والحفظ يعملان، أما التحقق من التحديثات فيحتاج اتصالًا.', 'You are offline. Editing and saving work; update checks need a connection.'],
  updateReady: ['يتوفر تحديث جديد', 'A new version is ready'], updateNow: ['تحديث الآن', 'Update now'],
  processing: ['جارٍ المعالجة…', 'Processing…'], compare: ['اضغط مطولًا لرؤية الأصل', 'Hold to see the original'],
  tabSize: ['المقاس', 'Size'], tabPos: ['الموضع', 'Position'], tabBg: ['الخلفية', 'Background'], tabFix: ['التحسين', 'Enhance'],
  custom: ['مخصص', 'Custom'], width: ['العرض (مم)', 'Width (mm)'], height: ['الارتفاع (مم)', 'Height (mm)'], apply: ['تطبيق', 'Apply'],
  sizeNote: ['تختلف شروط الصور بين الجهات؛ تأكد من المقاس المطلوب قبل الطباعة.', 'Requirements differ between authorities; check the required size before printing.'],
  zoom: ['التكبير', 'Zoom'], rotate: ['الدوران', 'Rotate'], dx: ['أفقي', 'Horizontal'], dy: ['رأسي', 'Vertical'], reset: ['إعادة الضبط', 'Reset'],
  dragHint: ['يمكنك أيضًا سحب الصورة لتحريكها.', 'You can also drag the photo to move it.'],
  bgWhite: ['أبيض', 'White'], bgGray: ['رمادي فاتح', 'Light gray'], bgBlue: ['أزرق فاتح', 'Light blue'], bgKeep: ['الأصلية', 'Original'],
  brush: ['تصحيح يدوي للخلفية', 'Fix background by hand'], brushOff: ['إيقاف', 'Off'], brushAdd: ['استرجاع', 'Restore'], brushErase: ['مسح', 'Erase'], brushSize: ['حجم الفرشاة', 'Brush size'], brushClear: ['إلغاء التصحيح', 'Clear fixes'],
  auto: ['تحسين تلقائي', 'Auto enhance'], brightness: ['السطوع', 'Brightness'], contrast: ['التباين', 'Contrast'], warmth: ['دفء الألوان', 'Warmth'], sharpen: ['الحدّة', 'Sharpen'], denoise: ['تقليل التشويش', 'Reduce noise'],
  save: ['حفظ الصورة', 'Save photo'], sheet10: ['ورقة طباعة 10×15', '10×15 cm print sheet'], sheetA4: ['ورقة A4', 'A4 sheet'], dpi: ['دقة التصدير', 'Export resolution'], realRes: ['دقة الأصل داخل الإطار (بكسل):', 'Original pixels inside the frame:'], upscaleNote: ['تصدير 4K سيكبّرها، والتكبير لا يضيف تفاصيل. للأفضل استخدم «كاميرا الجهاز» أو صورة أقرب.', '4K export will enlarge it, which adds no detail. For best results use “Device camera” or a closer photo.'],
  saved: ['تم الحفظ في «صوري».', 'Saved to your photos.'], savedDup: ['هذه الصورة محفوظة مسبقًا.', 'This photo is already saved.'],
  holdSave: ['اضغط مطولًا على الصورة ثم اختر «حفظ الصورة»، أو استخدم زر المشاركة.', 'Long-press the image and choose “Save”, or use Share.'],
  share: ['مشاركة أو حفظ', 'Share or save'], download: ['تنزيل', 'Download'], close: ['إغلاق', 'Close'], del: ['حذف', 'Delete'], confirmDel: ['حذف هذه الصورة نهائيًا؟', 'Delete this photo permanently?'],
  errImage: ['تعذّر فتح الملف. اختر صورة JPG أو PNG أو HEIC.', 'Could not open the file. Choose a JPG, PNG or HEIC image.'],
  errProc: ['تعذّرت معالجة الصورة. حاول مرة أخرى.', 'Processing failed. Please try again.'],
  errSave: ['تعذّر الحفظ. قد تكون مساحة التخزين ممتلئة.', 'Could not save. Storage may be full.'],
  noFace: ['لم يُعثر على وجه. اضبط الإطار يدويًا من «الموضع».', 'No face found. Frame it manually under “Position”.'],
  manyFaces: ['توجد عدة وجوه؛ اختير الأوضح والأكبر.', 'Several faces found; the most prominent one was used.'],
  turned: ['الرأس ملتفت جانبًا. لا يمكن تدوير الوجه دون تغيير ملامحك، لذا يُفضّل إعادة الالتقاط والنظر للكاميرا مباشرة.', 'Your head is turned. The face cannot be rotated without altering your features, so retake it facing the camera.'],
  tilted: ['الرأس مرفوع أو منخفض. يُفضّل إعادة الالتقاط والكاميرا بمستوى العينين.', 'Head is tilted up or down. Retake with the camera at eye level.'],
  blurry: ['الصورة غير حادة؛ التحسين لا يعيد التفاصيل المفقودة.', 'The photo is blurry; enhancement cannot restore lost detail.'],
  lowRes: ['دقة الوجه منخفضة وقد تظهر الطباعة غير واضحة.', 'The face has low resolution and may print soft.'],
  dark: ['الصورة معتمة. صوّر في إضاءة أمامية أفضل إن أمكن.', 'Photo is dark. Use better front lighting if possible.'],
  bright: ['الإضاءة قوية جدًا.', 'Photo is overexposed.'],
  cutoff: ['الأصل لا يحوي مساحة كافية حول الكتفين؛ صغّر البعد عن الكاميرا أو كبّر الإطار.', 'The original lacks room around the shoulders; zoom in or retake from further back.'],
  good: ['تبدو الصورة مناسبة. راجع الحواف قبل الطباعة.', 'Looks good. Check the edges before printing.'],
  camDenied: ['تعذّر فتح الكاميرا. اسمح بالوصول من إعدادات الجهاز، أو استخدم زر كاميرا الجهاز.', 'Camera unavailable. Allow access in settings, or use the device camera button.'],
  camNative: ['كاميرا الجهاز', 'Device camera'], flip: ['تبديل الكاميرا', 'Flip camera'], shutter: ['التقاط', 'Capture'], autoShot: ['التقاط تلقائي', 'Auto capture'],
  gNone: ['ضع وجهك داخل الإطار', 'Place your face in the frame'], gCloser: ['اقترب قليلًا', 'Move closer'], gFarther: ['ابتعد قليلًا', 'Move back'], gCenter: ['توسّط في الإطار', 'Center your face'], gLevel: ['عدّل ميل رأسك', 'Level your head'], gFront: ['انظر إلى الكاميرا مباشرة', 'Look straight at the camera'], gEye: ['اجعل الكاميرا بمستوى عينيك', 'Hold the camera at eye level'], gOk: ['ممتاز، اثبت', 'Great, hold still'],
  language: ['اللغة', 'Language'], theme: ['المظهر', 'Appearance'], themeAuto: ['تلقائي', 'Auto'], themeLight: ['نهاري', 'Light'], themeDark: ['ليلي', 'Dark'],
  version: ['الإصدار', 'Version'], checkUpdate: ['التحقق من التحديثات', 'Check for updates'], upToDate: ['لديك أحدث إصدار.', 'You have the latest version.'], checkFail: ['تعذّر التحقق. تأكد من الاتصال.', 'Could not check. Check your connection.'],
  changelog: ['سجل التحديثات', 'Changelog'], rollback: ['الرجوع إلى الإصدار السابق', 'Return to previous version'], restoreLatest: ['العودة إلى أحدث إصدار', 'Return to latest version'],
  data: ['البيانات', 'Data'], export: ['تصدير نسخة احتياطية', 'Export backup'], import: ['استعادة نسخة احتياطية', 'Restore backup'], wipe: ['حذف كل الصور', 'Delete all photos'], confirmWipe: ['سيتم حذف كل الصور المحفوظة نهائيًا. متابعة؟', 'All saved photos will be permanently deleted. Continue?'],
  backupNote: ['النسخة الاحتياطية ملف غير مشفّر يحوي صورك؛ احفظه في مكان خاص.', 'The backup is an unencrypted file containing your photos; keep it private.'],
  imported: ['تمت الاستعادة. صور جديدة:', 'Restored. New photos:'], badBackup: ['ملف النسخة غير صالح.', 'Invalid backup file.'], done: ['تم.', 'Done.'],
  iosT: ['آيفون وآيباد (Safari)', 'iPhone and iPad (Safari)'], ios1: ['افتح رابط التطبيق في Safari.', 'Open the app link in Safari.'], ios2: ['اضغط زر المشاركة (قد يكون داخل قائمة ⋯).', 'Tap Share (it may be inside the ⋯ menu).'], ios3: ['اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».', 'Choose “Add to Home Screen”, then “Add”.'],
  andT: ['أندرويد (Chrome)', 'Android (Chrome)'], and1: ['من قائمة المتصفح اختر «تثبيت التطبيق».', 'In the browser menu choose “Install app”.'],
  pcT: ['الكمبيوتر (Chrome أو Edge)', 'Computer (Chrome or Edge)'], pc1: ['اضغط أيقونة التثبيت في شريط العنوان.', 'Click the install icon in the address bar.'],
  installNow: ['تثبيت الآن', 'Install now'], iosNote: ['للتطبيق المثبّت على iOS تخزين مستقل عن Safari، لذا ثبّته قبل حفظ صورك.', 'On iOS the installed app has its own storage, separate from Safari, so install before saving photos.']
};
export let lang = 'ar';
export const t = k => S[k] ? S[k][lang === 'ar' ? 0 : 1] : k;
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'ar';
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
}
