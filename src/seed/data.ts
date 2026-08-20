/**
 * Seed content, transcribed from the client mockups.
 *
 * Every string here originates in reference/chindo-date-visual.html or
 * reference/Chindo_Date_Prototype.html. The point of seeding is that the client
 * opens the admin panel and immediately sees their own words, not lorem ipsum.
 *
 * Where the two mockups disagree the richer visual mockup wins and the difference is
 * noted inline, because it is the client's call to settle.
 */

/** Minimal valid Lexical document for a run of plain paragraphs. */
export function lexicalParagraphs(paragraphs: string[]) {
  return {
    root: {
      type: 'root',
      format: '' as const,
      indent: 0,
      version: 1,
      direction: 'ltr' as const,
      children: paragraphs.map((text) => ({
        type: 'paragraph',
        format: '' as const,
        indent: 0,
        version: 1,
        direction: 'ltr' as const,
        textFormat: 0,
        children: [
          {
            type: 'text',
            text,
            format: 0,
            style: '',
            mode: 'normal' as const,
            detail: 0,
            version: 1,
          },
        ],
      })),
    },
  }
}

// ---------------------------------------------------------------------------
// Packages — prices identical in both mockups, so treated as settled.
// ---------------------------------------------------------------------------

export const packages = [
  {
    nameZh: '初见',
    namePinyin: 'Chūjiàn',
    tier: 'Percobaan',
    slug: 'chujian',
    tagline: 'Pertemuan pertama — coba dulu, tidak pernah rugi.',
    durationMonths: 1,
    priceMember: 98_000,
    priceNonMember: 148_000,
    savingsLabel: null,
    introductionQuota: 0,
    guaranteeDays: 0,
    recommended: false,
    order: 1,
    features: [
      'Katalog Jodoh + 1 grup area',
      'Kredit Upgrade 30 hari',
      'Verifikasi KTP + wawancara',
    ],
  },
  {
    nameZh: '缘',
    namePinyin: 'Yuán',
    tier: 'Starter',
    slug: 'yuan',
    tagline: 'Takdir pertemuan — untuk yang mulai serius mencari.',
    durationMonths: 3,
    priceMember: 278_000,
    priceNonMember: 398_000,
    savingsLabel: 'Hemat 8%',
    introductionQuota: 1,
    guaranteeDays: 0,
    recommended: false,
    order: 2,
    features: [
      'Semua benefit Chūjiàn',
      '1x perkenalan terkurasi',
      'Diskon 10% untuk 1 event',
    ],
  },
  {
    nameZh: '红线',
    namePinyin: 'Hóngxiàn',
    tier: 'Reguler',
    slug: 'hongxian',
    tagline: 'Benang merah jodoh — pilihan paling seimbang.',
    durationMonths: 6,
    priceMember: 498_000,
    priceNonMember: 598_000,
    savingsLabel: 'Hemat 16%',
    introductionQuota: 3,
    guaranteeDays: 90,
    recommended: true,
    order: 3,
    features: [
      'Semua benefit Yuán + semua grup',
      '3x perkenalan terkurasi',
      'Coaching profil + pendampingan pasca',
      'Jaminan Rekomendasi Match 90 Hari',
    ],
  },
  {
    nameZh: '双喜',
    namePinyin: 'Shuāngxǐ',
    tier: 'Premium',
    slug: 'shuangxi',
    tagline: 'Kebahagiaan ganda — pendampingan penuh & personal.',
    durationMonths: 12,
    priceMember: 798_000,
    priceNonMember: 998_000,
    savingsLabel: 'Hemat 33%',
    introductionQuota: 6,
    guaranteeDays: 90,
    recommended: false,
    order: 4,
    features: [
      'Semua benefit Hóngxiàn',
      '6x perkenalan + pencarian aktif',
      'First Date Concierge gratis',
    ],
  },
]

// ---------------------------------------------------------------------------
// Bundles — prices from reference/Chindo_Date_Prototype.html .gerbang.
// The Bundles beforeChange hook compares each of these against KCI lifetime plus the
// member price on seed, and logs the arithmetic where the bundle is not lower.
// There is no Gerbang Chūjiàn in the design reference.
// ---------------------------------------------------------------------------

export const bundles = [
  { name: 'Gerbang Yuán', slug: 'gerbang-yuan', packageSlug: 'yuan', price: 598_000, order: 1 },
  {
    name: 'Gerbang Hóngxiàn',
    slug: 'gerbang-hongxian',
    packageSlug: 'hongxian',
    price: 768_000,
    order: 2,
  },
  {
    name: 'Gerbang Shuāngxǐ',
    slug: 'gerbang-shuangxi',
    packageSlug: 'shuangxi',
    price: 1_148_000,
    order: 3,
  },
]

// ---------------------------------------------------------------------------
// Catalog profiles — DEMO ONLY. reference/chindo-date-visual.html labels these
// "Demo Data" and the collection enforces isDemo on public reads.
//
// `displayAge` is not a column. Age is derived from a birth date on every read
// (ADR-0014), so the seed converts these into birth dates that produce exactly the
// ages the mockup shows. Keeping the mockup's numbers here is what makes the
// seeded site comparable to the design reference.
// ---------------------------------------------------------------------------

export const catalogProfiles = [
  {
    code: 'CD-0142',
    honorific: 'Ko',
    displayAge: 31,
    city: 'Jakarta',
    profession: 'Business Owner',
    relationshipGoal: 'marriage',
    verified: true,
    isDemo: true,
    order: 1,
  },
  {
    code: 'CD-0287',
    honorific: 'Ci',
    displayAge: 27,
    city: 'Surabaya',
    profession: 'Dokter',
    relationshipGoal: 'serious',
    verified: true,
    isDemo: true,
    order: 2,
  },
  {
    code: 'CD-0359',
    honorific: 'Ko',
    displayAge: 29,
    city: 'Yogyakarta',
    profession: 'Architect',
    relationshipGoal: 'marriage',
    verified: true,
    isDemo: true,
    order: 3,
  },
  {
    code: 'CD-0410',
    honorific: 'Ci',
    displayAge: 33,
    city: 'Bandung',
    profession: 'Entrepreneur',
    relationshipGoal: 'serious',
    verified: true,
    isDemo: true,
    order: 4,
  },
]

// ---------------------------------------------------------------------------
// Success stories — seeded UNPUBLISHED with no consent recorded. The design
// reference labels them "Demo Data": placeholder copy, not real testimonials, so
// they must not go live as-is.
// ---------------------------------------------------------------------------

export const successStories = [
  {
    quote:
      'Bertemu lewat 3x perkenalan terkurasi di paket Hóngxiàn, kini bersiap menikah tahun depan.',
    memberCodes: 'CD-0021 & CD-0088',
    city: 'Yogyakarta',
    consentOnFile: false,
    published: false,
    order: 1,
  },
  {
    quote:
      'Proses wawancara membuat kami merasa aman sejak awal — perkenalan terasa serius, bukan sekadar chat biasa.',
    memberCodes: 'CD-0154 & CD-0201',
    city: 'Jakarta',
    consentOnFile: false,
    published: false,
    order: 2,
  },
  {
    quote:
      'First Date Concierge sangat membantu mengatur kencan pertama yang nyaman untuk kami berdua.',
    memberCodes: 'CD-0309 & CD-0342',
    city: 'Surabaya',
    consentOnFile: false,
    published: false,
    order: 3,
  },
]

// ---------------------------------------------------------------------------
// FAQ — union of both mockups' question sets.
// ---------------------------------------------------------------------------

export const faqItems = [
  {
    question: 'Apa itu Chindo Date?',
    answer:
      'Chindo Date adalah layanan perjodohan terkurasi untuk komunitas Tionghoa-Indonesia, di bawah naungan Komunitas Chinese Indonesia (KCI), berbasis di Yogyakarta dengan jangkauan seluruh Indonesia.',
    order: 1,
  },
  {
    question: 'Apakah Chindo Date gratis?',
    answer:
      'Tidak. Chindo Date adalah layanan berbayar dengan empat tingkatan paket (Chūjiàn, Yuán, Hóngxiàn, Shuāngxǐ) sesuai kebutuhan dan kesiapanmu.',
    order: 2,
  },
  {
    question: 'Apakah saya wajib menjadi anggota KCI?',
    answer:
      'Tidak wajib. Non-anggota tetap bisa mendaftar dengan harga non-member, atau memilih Paket Gerbang yang membundel keanggotaan KCI seumur hidup dengan paket Chindo Date pilihanmu.',
    order: 3,
  },
  {
    question: 'Apakah foto saya dipublikasikan?',
    answer:
      'Tidak. Materi publik hanya kode member dan siluet. Foto dibagikan hanya kepada kandidat tertentu atas persetujuanmu.',
    order: 4,
  },
  {
    question: 'Bagaimana sistem matchmaking bekerja?',
    answer:
      'Pencocokan dilakukan secara manual dan personal oleh tim matchmaker berdasarkan biodata, preferensi, dan kompatibilitas nilai — bukan algoritma otomatis semata.',
    order: 5,
  },
  {
    question: 'Bagaimana proses perkenalan berlangsung?',
    answer:
      'Perkenalan bersifat dua arah dan difasilitasi admin — kontak baru ditukar bila kedua pihak setuju.',
    order: 6,
  },
  {
    question: 'Apa itu Jaminan Rekomendasi Match 90 Hari?',
    answer:
      'Berlaku untuk paket Hóngxiàn dan Shuāngxǐ — dana kembali 100% bila tidak ada rekomendasi sesuai kriteria yang disepakati dalam 90 hari.',
    order: 7,
  },
  {
    question: 'Apakah data pribadi aman?',
    answer:
      'Ya, sesuai UU No. 27/2022 tentang Pelindungan Data Pribadi. Data tidak dijual atau dibagikan ke pihak ketiga di luar keperluan layanan.',
    order: 8,
  },
]

// ---------------------------------------------------------------------------
// Legal pages — seeded UNPUBLISHED with a placeholder telling whoever opens the
// admin panel what is required. No legal text is invented here.
// ---------------------------------------------------------------------------

const legalPlaceholder = (subject: string) => [
  `Teks ${subject} belum tersedia.`,
  'Dokumen ini harus disediakan atau disetujui oleh klien sebelum ditayangkan. Selama halaman ini belum ditayangkan, tautannya tidak muncul di footer situs.',
]

export const pages = [
  {
    title: 'Syarat & Ketentuan',
    slug: 'syarat-ketentuan',
    content: lexicalParagraphs(legalPlaceholder('Syarat & Ketentuan')),
    published: false,
  },
  {
    title: 'Kebijakan Privasi',
    slug: 'kebijakan-privasi',
    content: lexicalParagraphs([
      ...legalPlaceholder('Kebijakan Privasi'),
      'Prioritas tinggi: Fase 2 akan memproses verifikasi KTP dan data pribadi lain, sehingga kebijakan ini wajib final sebelum fitur tersebut dibangun (UU No. 27/2022 tentang Pelindungan Data Pribadi).',
    ]),
    published: false,
  },
  {
    title: 'Pedoman Komunitas',
    slug: 'pedoman-komunitas',
    content: lexicalParagraphs(legalPlaceholder('Pedoman Komunitas')),
    published: false,
  },
]

// ---------------------------------------------------------------------------
// Landing page blocks — the superset agreed in the plan.
// ---------------------------------------------------------------------------

export const landingBlocks = [
  {
    blockType: 'hero',
    eyebrowZh: '红线牵姻缘',
    eyebrowId: 'Benang Merah Menjalin Jodoh',
    // Prototype's alternative headline: "Temukan Jodoh yang Tepat, Bukan Sekadar Swipe."
    heading: 'Temukan Pasangan yang Tepat, Bersama Chindo Date.',
    lede: 'Platform matchmaking untuk Chinese Indonesian yang ingin menemukan hubungan serius, bermakna, dan menuju masa depan bersama — didampingi tim yang benar-benar mengenal Anda.',
    primaryCtaLabel: 'Mulai Konsultasi Awal',
    secondaryCtaLabel: 'Lihat Katalog Jodoh',
    trustBadges: [
      { text: 'Verified Members' },
      { text: 'Private & Secure' },
      { text: 'Serious Relationship' },
      { text: 'Chinese Indonesian Community' },
    ],
  },
  {
    blockType: 'stats',
    // Left unverified on purpose — the block does not render until the client
    // confirms these figures are real.
    verified: false,
    items: [
      { value: '1.242+', label: 'Pendaftar Terverifikasi' },
      { value: '4', label: 'Tingkat Membership' },
      { value: '90', label: 'Hari Jaminan Rekomendasi Match' },
      { value: '100%', label: 'Kontak Ditukar Atas Persetujuan' },
    ],
  },
  {
    blockType: 'featureGrid',
    kicker: 'Kenapa Chindo Date',
    heading: 'Bukan Aplikasi Dating Biasa',
    style: 'rule',
    cards: [
      {
        title: 'Khusus Chinese Indonesian',
        body: 'Dirancang untuk komunitas Tionghoa-Indonesia — memahami nilai keluarga, budaya, dan harapan yang relevan bagimu.',
      },
      {
        title: 'Fokus Hubungan Serius',
        body: 'Bukan sekadar swipe kasual. Setiap perkenalan diarahkan menuju hubungan bermakna dan berorientasi jangka panjang.',
      },
      {
        title: 'Verifikasi Member',
        body: 'Verifikasi KTP + wawancara screening 20–30 menit — setiap profil nyata, bukan sekadar foto.',
      },
      {
        title: 'Matchmaking Personal',
        body: 'Dicocokkan secara manual oleh tim matchmaker berdasarkan nilai, kepribadian, dan kriteria yang kamu tetapkan.',
      },
      {
        title: 'Privacy & Security',
        body: 'Katalog anonim berbasis kode member & siluet. Kontak hanya ditukar bila kedua pihak setuju.',
      },
      {
        title: 'Community-Based Trust',
        body: 'Beroperasi di bawah naungan Komunitas Chinese Indonesia (KCI) — dibangun di atas kepercayaan komunitas.',
      },
    ],
  },
  {
    blockType: 'steps',
    kicker: 'Cara Kerja',
    heading: 'Lima Langkah Menuju Perkenalan Bermakna',
    // Prototype has a 4-step version; the client picks which to keep.
    steps: [
      { title: 'Create Profile', body: 'Daftar dan isi biodata sesuai template resmi.' },
      {
        title: 'Tell Us Your Preferences',
        body: 'Sampaikan kriteria usia, domisili, nilai, dan tujuan hubungan.',
      },
      {
        title: 'Discover Matches',
        body: 'Jelajahi Katalog Jodoh anonim atau terima rekomendasi matchmaker.',
      },
      { title: 'Connect', body: 'Kontak ditukar hanya bila kedua pihak setuju.' },
      {
        title: 'Build Relationship',
        body: 'Pendampingan pasca-perkenalan hingga First Date Concierge.',
      },
    ],
  },
  {
    blockType: 'catalog',
    kicker: 'Katalog Jodoh',
    heading: 'Beberapa Member Kami',
    note: 'Data contoh — profil ditampilkan anonim dengan kode member & siluet untuk menjaga privasi.',
  },
  {
    blockType: 'matchmaking',
    kicker: 'Sistem Matchmaking',
    heading: 'Bukan Sekadar Swipe. Kami Membantu Anda Menemukan Kecocokan.',
    body: 'Compatibility score kami mempertimbangkan lebih dari selera — mulai dari fase hidup hingga nilai keluarga, dicocokkan secara personal oleh tim matchmaker.',
    criteria: [
      { text: 'Usia' },
      { text: 'Domisili' },
      { text: 'Tujuan Hubungan' },
      { text: 'Pendidikan' },
      { text: 'Karier' },
      { text: 'Nilai Keluarga' },
      { text: 'Kesiapan Menikah' },
    ],
    exampleScore: '87% Compatible',
    exampleBody:
      'Anda cocok karena sama-sama tinggal di Yogyakarta, menyukai kuliner, dan mencari hubungan serius.',
  },
  {
    blockType: 'featureGrid',
    kicker: 'Keamanan & Verifikasi',
    heading: 'Privasi dan Keamanan Anda adalah Prioritas',
    style: 'card',
    cards: [
      { title: 'Profile Verification', body: 'Verifikasi KTP + wawancara sebelum profil aktif.' },
      {
        title: 'Privacy Controls',
        body: 'Atur informasi mana yang publik, members-only, atau privat.',
      },
      { title: 'Report & Block', body: 'Laporkan dan blokir member lain kapan saja.' },
      { title: 'Moderation', body: 'Tim admin meninjau setiap laporan sesuai kode etik.' },
      { title: 'Secure Authentication', body: 'Login aman dengan verifikasi email & OTP.' },
      {
        title: 'Data Protection',
        body: 'Tunduk pada UU No. 27/2022 tentang Pelindungan Data Pribadi.',
      },
    ],
  },
  {
    blockType: 'packages',
    kicker: 'Struktur Membership',
    heading: 'Pilih Paket Sesuai Kesiapanmu',
    intro: 'Harga khusus untuk anggota KCI, dan harga umum untuk non-anggota.',
    bundleHeading: 'Belum Anggota KCI? Sekalian Aja — Paket Gerbang',
    bundleBody:
      'Keanggotaan KCI Lifetime dibundel dengan paket Chindo Date pilihanmu dalam satu harga.',
  },
  {
    blockType: 'stories',
    kicker: 'Success Stories',
    heading: 'Kisah dari Member Kami',
    intro: 'Identitas ditampilkan dengan kode member sesuai kebijakan privasi.',
  },
  {
    blockType: 'cities',
    kicker: 'Jangkauan Komunitas',
    heading: 'Tersebar di Kota-Kota Besar Indonesia',
    cities: [
      { name: 'Yogyakarta' },
      { name: 'Jakarta' },
      { name: 'Surabaya' },
      { name: 'Semarang' },
      { name: 'Bandung' },
      { name: 'Medan' },
      { name: 'Bali' },
      { name: 'Makassar' },
      { name: '& kota lainnya' },
    ],
  },
  {
    blockType: 'faq',
    kicker: 'FAQ',
    heading: 'Pertanyaan yang Sering Ditanyakan',
  },
  {
    blockType: 'cta',
    heading: 'Mungkin Orang yang Anda Cari Ada di Sini.',
    body: 'Bergabung dengan komunitas Chinese Indonesian yang sedang mencari hubungan serius.',
    primaryCtaLabel: 'Daftar di Chindo Date',
    secondaryCtaLabel: 'Hubungi Admin via WhatsApp',
  },
]
