const COUNT_TIME_ZONE = 'Asia/Shanghai';
const COUNT_KEYS = new Set([
  'home',
  'aMao.apkManager',
  'com.amao.chesstable',
  'com.amao.dash',
  'com.amao.gomoku',
  'com.amao.gopad',
  'com.amao.jungletable',
  'com.amao.junqi',
  'com.amao.origami',
  'com.amao.paperboatpost',
  'com.amao.paperplanes',
  'com.amao.pipuzzle',
  'com.amao.returnpocket',
  'com.amao.scanbridge',
  'aMao.flashlight',
  'com.amao.reversi',
  'com.amao.teabanqi',
  'com.amao.tidepost',
  'com.amao.xiangqi',
  'cycling.rideledger.app',
]);

function calendarDay_(date) {
  return Utilities.formatDate(date, COUNT_TIME_ZONE, 'yyyy-MM-dd');
}

function output_(status) {
  return ContentService.createTextOutput(JSON.stringify({ status }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return output_('ready');
}

function doPost(event) {
  const body = event?.postData?.contents;
  if (typeof body !== 'string' || body.length > 96) return output_('ignored');
  const [scope, page, extra] = body.split(':');
  if ((scope !== 'site' && scope !== 'test') || !COUNT_KEYS.has(page) || extra !== undefined) {
    return output_('ignored');
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1500)) return output_('busy');
  try {
    const now = new Date();
    const day = calendarDay_(now);
    const key = scope + ':' + day;
    const storage = PropertiesService.getScriptProperties();
    const previous = storage.getProperty(key);
    const counts = JSON.parse(previous || '{}');
    counts[page] = (counts[page] || 0) + 1;
    storage.setProperty(key, JSON.stringify(counts));
    if (!previous) {
      const oldest = calendarDay_(new Date(now.getTime() - 364 * 86400000));
      for (const name of storage.getKeys()) {
        if (/^(site|test):\d{4}-\d{2}-\d{2}$/.test(name) && name.split(':')[1] < oldest) {
          storage.deleteProperty(name);
        }
      }
    }
  } finally {
    lock.releaseLock();
  }
  return output_('counted');
}

function countReport_(days, scope) {
  const now = Date.now();
  const storage = PropertiesService.getScriptProperties();
  return Array.from({ length: days }, (_, offset) => {
    const day = calendarDay_(new Date(now - offset * 86400000));
    const pages = JSON.parse(storage.getProperty(scope + ':' + day) || '{}');
    const total = Object.values(pages).reduce((sum, count) => sum + count, 0);
    return { day, total, pages };
  });
}

// Run from the owner-only editor. The public web endpoint only accepts increments.
function reportToday() {
  console.log(JSON.stringify({
    timeZone: COUNT_TIME_ZONE,
    today: countReport_(1, 'site')[0],
    acceptance: countReport_(1, 'test')[0],
  }, null, 2));
}

function reportLast30Days() {
  console.log(JSON.stringify(countReport_(30, 'site'), null, 2));
}
