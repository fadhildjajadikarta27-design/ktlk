export const careers = [
  {
    "id": "cleaning",
    "name": "Cleaning Service",
    "wage": 30000,
    "duration": 120,
    "skill": "Cleaning"
  },
  {
    "id": "security",
    "name": "Security",
    "wage": 40000,
    "duration": 180,
    "skill": "Security"
  },
  {
    "id": "farming",
    "name": "Petani",
    "wage": 45000,
    "duration": 180,
    "skill": "Farming"
  },
  {
    "id": "fishing",
    "name": "Nelayan",
    "wage": 50000,
    "duration": 180,
    "skill": "Fishing"
  },
  {
    "id": "cashier",
    "name": "Kasir",
    "wage": 55000,
    "duration": 180,
    "skill": "Cashier"
  },
  {
    "id": "courier",
    "name": "Kurir",
    "wage": 60000,
    "duration": 240,
    "skill": "Logistics"
  },
  {
    "id": "barista",
    "name": "Barista",
    "wage": 65000,
    "duration": 240,
    "skill": "Brewing"
  },
  {
    "id": "shopkeeper",
    "name": "Shopkeeper",
    "wage": 75000,
    "duration": 240,
    "skill": "Retail"
  },
  {
    "id": "driver",
    "name": "Ojek Online",
    "wage": 80000,
    "duration": 300,
    "skill": "Driving"
  },
  {
    "id": "chef",
    "name": "Chef",
    "wage": 90000,
    "duration": 300,
    "skill": "Cooking"
  }
] as const;
export type CareerId = typeof careers[number]['id'];
export type CareerProgress = { xp: number; shifts: number };
export function careerRank(xp: number) {
  const level = 1 + Math.floor(Math.max(0,xp)/100);
  const [title,multiplier] = level >= 50 ? ['Expert',2.5] as const : level >= 35 ? ['Manager',2.2] as const : level >= 20 ? ['Supervisor',1.8] as const : level >= 10 ? ['Senior',1.5] as const : level >= 5 ? ['Junior',1.2] as const : ['Trainee',1] as const;
  return {level,title,multiplier};
}
export function careerDefinition(id: unknown) { return careers.find(job => job.id === id); }

export const publicJobs = [
  {
    "id": "cleaning",
    "place": "Taman Kota",
    "x": 12,
    "y": 55,
    "tasks": [
      {
        "title": "Pilah sampah",
        "clue": "Pilih Organik.",
        "correct": "Organik",
        "options": [
          "Organik",
          "Plastik",
          "Lewati tugas"
        ]
      },
      {
        "title": "Sapu jalur",
        "clue": "Pilih Daun kering.",
        "correct": "Daun kering",
        "options": [
          "Daun kering",
          "Batu",
          "Lewati tugas"
        ]
      },
      {
        "title": "Bersihkan bangku",
        "clue": "Pilih Lap basah.",
        "correct": "Lap basah",
        "options": [
          "Lap basah",
          "Kertas",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "security",
    "place": "Pos Keamanan",
    "x": 30,
    "y": 55,
    "tasks": [
      {
        "title": "Cek akses",
        "clue": "Pilih Kartu izin.",
        "correct": "Kartu izin",
        "options": [
          "Kartu izin",
          "Struk",
          "Lewati tugas"
        ]
      },
      {
        "title": "Patroli",
        "clue": "Pilih Pintu utama.",
        "correct": "Pintu utama",
        "options": [
          "Pintu utama",
          "Gudang",
          "Lewati tugas"
        ]
      },
      {
        "title": "Catat laporan",
        "clue": "Pilih Buku log.",
        "correct": "Buku log",
        "options": [
          "Buku log",
          "Katalog",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "farming",
    "place": "Kebun Melati",
    "x": 12,
    "y": 72,
    "tasks": [
      {
        "title": "Pilih benih",
        "clue": "Pilih Benih cabai.",
        "correct": "Benih cabai",
        "options": [
          "Benih cabai",
          "Kerikil",
          "Lewati tugas"
        ]
      },
      {
        "title": "Siram tanaman",
        "clue": "Pilih Air bersih.",
        "correct": "Air bersih",
        "options": [
          "Air bersih",
          "Minyak",
          "Lewati tugas"
        ]
      },
      {
        "title": "Panen",
        "clue": "Pilih Cabai matang.",
        "correct": "Cabai matang",
        "options": [
          "Cabai matang",
          "Daun kering",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "fishing",
    "place": "Kolam Warga",
    "x": 30,
    "y": 72,
    "tasks": [
      {
        "title": "Siapkan umpan",
        "clue": "Pilih Cacing.",
        "correct": "Cacing",
        "options": [
          "Cacing",
          "Batu",
          "Lewati tugas"
        ]
      },
      {
        "title": "Pilih alat",
        "clue": "Pilih Kail.",
        "correct": "Kail",
        "options": [
          "Kail",
          "Palang",
          "Lewati tugas"
        ]
      },
      {
        "title": "Sortir tangkapan",
        "clue": "Pilih Ikan layak.",
        "correct": "Ikan layak",
        "options": [
          "Ikan layak",
          "Sampah",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "cashier",
    "place": "Pasar Warga",
    "x": 12,
    "y": 89,
    "tasks": [
      {
        "title": "Pindai barang",
        "clue": "Pilih Barcode.",
        "correct": "Barcode",
        "options": [
          "Barcode",
          "Logo",
          "Lewati tugas"
        ]
      },
      {
        "title": "Hitung total",
        "clue": "Pilih KC 15.000.",
        "correct": "KC 15.000",
        "options": [
          "KC 15.000",
          "KC 5.000",
          "Lewati tugas"
        ]
      },
      {
        "title": "Beri struk",
        "clue": "Pilih Struk.",
        "correct": "Struk",
        "options": [
          "Struk",
          "Kartu nama",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "courier",
    "place": "Pusat Logistik",
    "x": 30,
    "y": 89,
    "tasks": [
      {
        "title": "Sortir paket",
        "clue": "Pilih Paket A.",
        "correct": "Paket A",
        "options": [
          "Paket A",
          "Paket C",
          "Lewati tugas"
        ]
      },
      {
        "title": "Periksa alamat",
        "clue": "Pilih Blok B.",
        "correct": "Blok B",
        "options": [
          "Blok B",
          "Blok D",
          "Lewati tugas"
        ]
      },
      {
        "title": "Serahkan paket",
        "clue": "Pilih Bukti terima.",
        "correct": "Bukti terima",
        "options": [
          "Bukti terima",
          "Iklan",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "barista",
    "place": "Kedai Kopi Warga",
    "x": 12,
    "y": 106,
    "tasks": [
      {
        "title": "Pilih biji",
        "clue": "Pilih Arabika.",
        "correct": "Arabika",
        "options": [
          "Arabika",
          "Beras",
          "Lewati tugas"
        ]
      },
      {
        "title": "Seduh kopi",
        "clue": "Pilih Air panas.",
        "correct": "Air panas",
        "options": [
          "Air panas",
          "Minyak",
          "Lewati tugas"
        ]
      },
      {
        "title": "Sajikan",
        "clue": "Pilih Cangkir.",
        "correct": "Cangkir",
        "options": [
          "Cangkir",
          "Piring",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "driver",
    "place": "Pangkalan Ojek",
    "x": 30,
    "y": 106,
    "tasks": [
      {
        "title": "Cek tujuan",
        "clue": "Pilih Pasar.",
        "correct": "Pasar",
        "options": [
          "Pasar",
          "Gudang",
          "Lewati tugas"
        ]
      },
      {
        "title": "Siapkan kendaraan",
        "clue": "Pilih Helm.",
        "correct": "Helm",
        "options": [
          "Helm",
          "Payung",
          "Lewati tugas"
        ]
      },
      {
        "title": "Konfirmasi tiba",
        "clue": "Pilih Tujuan benar.",
        "correct": "Tujuan benar",
        "options": [
          "Tujuan benar",
          "Tujuan salah",
          "Lewati tugas"
        ]
      }
    ]
  },
  {
    "id": "chef",
    "place": "Dapur Komunitas",
    "x": 12,
    "y": 123,
    "tasks": [
      {
        "title": "Pilih bahan",
        "clue": "Pilih Sayur segar.",
        "correct": "Sayur segar",
        "options": [
          "Sayur segar",
          "Bahan basi",
          "Lewati tugas"
        ]
      },
      {
        "title": "Masak",
        "clue": "Pilih Api sedang.",
        "correct": "Api sedang",
        "options": [
          "Api sedang",
          "Api mati",
          "Lewati tugas"
        ]
      },
      {
        "title": "Sajikan",
        "clue": "Pilih Porsi matang.",
        "correct": "Porsi matang",
        "options": [
          "Porsi matang",
          "Porsi mentah",
          "Lewati tugas"
        ]
      }
    ]
  }
] as const;
export function publicJob(id: unknown) { return publicJobs.find(job=>job.id===id); }
