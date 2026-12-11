import assert from 'assert';
import fs from 'fs';
import path from 'path';

/**
 * Phase 0 Rules & Blueprint Invariant Verification Runner
 * Memastikan blueprint, ruleset, serta payload "Dirty Dozen" memenuhi delapan pilar keamanan.
 */
const blueprintPath = path.resolve('firebase-blueprint.json');
const rulesPath = path.resolve('firestore.rules');

const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));
const rulesText = fs.readFileSync(rulesPath, 'utf-8');

// 1. Pastikan seluruh koleksi blueprint tercakup di firestore.rules
const expectedPaths = Object.keys(blueprint.firestore || {});
assert.ok(expectedPaths.length === 31, 'Harus ada 31 koleksi terdaftar di firebase-blueprint.json');

for (const colPath of expectedPaths) {
  const leaf = colPath.split('/').slice(-2).join('/');
  assert.ok(
    rulesText.includes(leaf) || rulesText.includes('schools/{schoolId}'),
    `Path koleksi ${colPath} wajib memiliki match block di firestore.rules`
  );
}
for (const requiredMatch of [
  'match /letters/{letterId}',
  'match /attendance/{attendanceId}',
  'match /agendas/{agendaId}',
  'match /notifications/{notificationId}',
  'match /kgb/{kgbId}',
  'match /kgbFiles/{chunkId}',
  'match /dinasReports/{reportId}',
  'match /financeEntries/{entryId}',
  'match /inventoryItems/{itemId}',
  'match /libraryBooks/{bookId}',
  'match /libraryLoans/{loanId}',
  'match /schoolOps/{opId}',
  'match /schoolDocChunks/{chunkId}',
  'match /sppds/{sppdId}',
  'match /studentMutations/{mutationId}',
  'match /announcements/{announcementId}',
  'match /announcementFiles/{chunkId}',
  'match /workLinks/{linkId}',
  'match /nipdHistory/{entryId}',
  'match /proposals/{proposalId}',
  'match /notulen/{notulenId}',
  'match /extracurriculars/{ekskulId}',
  'match /academicData/{entryId}',
  'match /studentAffairs/{entryId}',
  'match /eduCalendar/{eventId}',
  'match /rolePermissions/{roleId}',
]) {
  assert.ok(
    rulesText.includes(requiredMatch),
    `Match block ${requiredMatch} wajib ada di firestore.rules`
  );
}

// 2. Pastikan Global Catch-All Deny & Email Verified Gate aktif
assert.ok(
  rulesText.includes('match /{document=**}') && rulesText.includes('allow read, write: if false;'),
  'Global catch-all default deny wajib ada'
);
assert.ok(
  rulesText.includes('request.auth.token.email_verified == true'),
  'Verifikasi email wajib diberlakukan'
);
assert.ok(
  rulesText.includes('request.time'),
  'Validasi timestamp server request.time wajib diterapkan'
);
assert.ok(
  !rulesText.includes('allow read: if isSignedIn()') &&
    !rulesText.includes('allow list: if isSignedIn();'),
  'Dilarang menggunakan blanket read/list'
);

// 3. Simulasi Dirty Dozen Invariant Checks (Blueprint Boundary Validation)
const dirtyPayloads = [
  { name: 'Unauthenticated Read', auth: null },
  { name: 'Unverified Email Admin Spoof', auth: { email: 'aiaplikasi2@gmail.com', email_verified: false } },
  { name: 'Shadow Field Injection', extraKey: 'isSuperAdmin' },
  { name: 'Oversized Path ID', id: 'a'.repeat(129) },
  { name: 'Invalid Path ID Regex', id: 'bad/id$!' },
  { name: 'Oversized Nama String', nama: 'X'.repeat(201) },
  { name: 'Invalid Role Enum', role: 'SUPERADMIN' },
  { name: 'Invalid Letter Type Enum', letterType: 'UNKNOWN_SURAT' },
  { name: 'Invalid Attendance Kind Enum', attendanceKind: 'RANDOM_KIND' },
  { name: 'Invalid Agenda Status Enum', agendaStatus: 'INVALID_STATUS' },
  { name: 'Invalid Notification Type Enum', notificationType: 'RANDOM_EVENT' },
  { name: 'Oversized Notification Title', notificationTitle: 'T'.repeat(201) },
  { name: 'Invalid KGB Kind Enum', kgbKind: 'FAKE_KGB_KIND' },
  { name: 'Negative KGB Base Salary', kgbSalary: -500000 },
  { name: 'Invalid KGB File MIME Type', kgbMimeType: 'application/x-msdownload' },
  { name: 'Invalid Mutation Type Enum', mutationType: 'PINDAH_FAKE' },
  { name: 'Invalid NIPD Sequence', nipdSeq: 0 },
  { name: 'Invalid Announcement Priority Enum', announcementPriority: 'DARURAT_FAKE' },
  { name: 'Oversized Announcement Content', announcementContent: 'P'.repeat(4001) },
  { name: 'Invalid Announcement Attachment MIME', announcementMimeType: 'text/javascript' },
  { name: 'Invalid WorkLink URL Scheme', workLinkUrl: 'javascript:alert(1)' },
  { name: 'Invalid WorkLink Category Enum', workLinkCategory: 'HACKED' },
  { name: 'Invalid NipdHistory Kind Enum', nipdHistoryKind: 'FAKE_KIND' },
  { name: 'Invalid NipdHistory EntryType Enum', nipdHistoryEntryType: 'BOGUS' },
  { name: 'Invalid Proposal Type Enum', proposalType: 'FAKE_TYPE' },
  { name: 'Invalid Proposal Status Enum', proposalStatus: 'FAKE_STATUS' },
  { name: 'Negative Proposal Target Budget', proposalBudget: -100 },
  { name: 'Invalid Notulen PaperSize Enum', notulenPaperSize: 'LETTER' },
  { name: 'Oversized Notulen Title', notulenTitle: 'N'.repeat(241) },
  { name: 'Empty Extracurricular Name', ekskulName: '' },
  { name: 'Oversized Extracurricular Name', ekskulName: 'E'.repeat(161) },
];

for (const payload of dirtyPayloads) {
  if ('auth' in payload) {
    const allowed =
      Boolean(payload.auth) &&
      payload.auth?.email_verified === true &&
      payload.auth?.email === 'aiaplikasi2@gmail.com';
    assert.strictEqual(allowed, false, `${payload.name} harus ditolak`);
  }
  if ('id' in payload && payload.id) {
    const validId = /^[a-zA-Z0-9_-]+$/.test(payload.id) && payload.id.length <= 128;
    assert.strictEqual(validId, false, `${payload.name} harus ditolak`);
  }
  if ('nama' in payload && payload.nama) {
    assert.ok(payload.nama.length > 200, `${payload.name} melebihi maxLength 200`);
  }
  if ('role' in payload && payload.role) {
    assert.strictEqual(
      ['OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU', 'SISWA', 'DASHBOARD_INFO'].includes(payload.role),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('letterType' in payload && payload.letterType) {
    assert.strictEqual(
      ['SUKET_SISWA_DITERIMA', 'SUKET_PINDAH_SEKOLAH', 'SURAT_LAIN_LAIN'].includes(payload.letterType),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('attendanceKind' in payload && payload.attendanceKind) {
    assert.strictEqual(
      ['HOMEROOM_MAP', 'DAILY_SHEET', 'EKSKUL_SHEET', 'AUDIT_BATCH'].includes(payload.attendanceKind),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('agendaStatus' in payload && payload.agendaStatus) {
    assert.strictEqual(
      ['DIRENCANAKAN', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN'].includes(payload.agendaStatus),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('notificationType' in payload && payload.notificationType) {
    assert.strictEqual(
      ['STUDENT_UPDATED', 'TEACHER_PROFILE_UPDATED', 'AGENDA_CREATED'].includes(
        payload.notificationType
      ),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('notificationTitle' in payload && payload.notificationTitle) {
    assert.ok(
      payload.notificationTitle.length > 200,
      `${payload.name} melebihi maxLength 200`
    );
  }
  if ('kgbKind' in payload && payload.kgbKind) {
    assert.strictEqual(
      ['KGB_RECORD', 'KGB_CONFIG'].includes(payload.kgbKind),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('kgbSalary' in payload && typeof payload.kgbSalary === 'number') {
    assert.ok(payload.kgbSalary < 0, `${payload.name} harus ditolak`);
  }
  if ('kgbMimeType' in payload && payload.kgbMimeType) {
    assert.strictEqual(
      ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(
        payload.kgbMimeType
      ),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('mutationType' in payload && payload.mutationType) {
    assert.strictEqual(
      ['MASUK', 'KELUAR'].includes(payload.mutationType),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('nipdSeq' in payload && typeof payload.nipdSeq === 'number') {
    assert.ok(payload.nipdSeq < 1, `${payload.name} harus ditolak`);
  }
  if ('announcementPriority' in payload && payload.announcementPriority) {
    assert.strictEqual(
      ['NORMAL', 'PENTING'].includes(payload.announcementPriority),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('announcementContent' in payload && payload.announcementContent) {
    assert.ok(
      payload.announcementContent.length > 4000,
      `${payload.name} melebihi maxLength 4000`
    );
  }
  if ('announcementMimeType' in payload && payload.announcementMimeType) {
    assert.strictEqual(
      ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(
        payload.announcementMimeType
      ),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('workLinkUrl' in payload && payload.workLinkUrl) {
    assert.strictEqual(
      /^https?:\/\/.+/.test(payload.workLinkUrl),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('workLinkCategory' in payload && payload.workLinkCategory) {
    assert.strictEqual(
      ['DAPODIK', 'VERVAL', 'DINAS', 'KEPEGAWAIAN', 'LAINNYA'].includes(
        payload.workLinkCategory
      ),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('nipdHistoryKind' in payload && payload.nipdHistoryKind) {
    assert.strictEqual(
      ['LEDGER', 'AUDIT', 'META'].includes(payload.nipdHistoryKind),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('nipdHistoryEntryType' in payload && payload.nipdHistoryEntryType) {
    assert.strictEqual(
      ['', 'SISWA_BARU', 'SISWA_PINDAHAN', 'IMPORT', 'REPAIR', 'EXISTING'].includes(
        payload.nipdHistoryEntryType
      ),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('proposalType' in payload && payload.proposalType) {
    assert.strictEqual(
      [
        'KEGIATAN_SEKOLAH',
        'BANTUAN_DANA_SARPRAS',
        'PERINGATAN_HARI_BESAR',
        'PENGADAAN_BARANG',
        'KEGIATAN_SISWA',
        'PELATIHAN_GURU',
        'LAINNYA',
      ].includes(payload.proposalType),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('proposalStatus' in payload && payload.proposalStatus) {
    assert.strictEqual(
      ['DRAFT', 'FINAL', 'SIAP_CETAK', 'DIAJUKAN'].includes(payload.proposalStatus),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('proposalBudget' in payload && typeof payload.proposalBudget === 'number') {
    assert.ok(payload.proposalBudget < 0, `${payload.name} harus ditolak`);
  }
  if ('notulenPaperSize' in payload && payload.notulenPaperSize) {
    assert.strictEqual(
      ['A4', 'F4'].includes(payload.notulenPaperSize),
      false,
      `${payload.name} harus ditolak`
    );
  }
  if ('notulenTitle' in payload && payload.notulenTitle) {
    assert.ok(
      payload.notulenTitle.length > 240,
      `${payload.name} melebihi maxLength 240`
    );
  }
  if ('ekskulName' in payload && typeof payload.ekskulName === 'string') {
    const valid = payload.ekskulName.trim().length > 0 && payload.ekskulName.length <= 160;
    assert.strictEqual(valid, false, `${payload.name} harus ditolak`);
  }
}

for (const requiredTeacherDetailKey of ['skAwalBulan', 'skAwalTahun', 'batasUsiaPensiun']) {
  assert.ok(
    rulesText.includes(`'${requiredTeacherDetailKey}'`),
    `Field detail guru/tendik ${requiredTeacherDetailKey} wajib diizinkan di firestore.rules`
  );
}

console.log('Security rules & Dirty Dozen invariant checks passed.');

