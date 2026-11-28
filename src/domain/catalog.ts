export const merchant = {
  id: 'rona', name: 'Toko Rona', owner: 'Rona Kriya Melati', city: 'Bandung',
  shipping: 'Contoh pengiriman reguler ke Bandung dan sekitarnya, estimasi 2–4 hari kerja.',
  returns: 'Contoh kebijakan: barang rusak atau salah dapat diajukan dalam 7 hari setelah diterima.',
  shippingFee: 15000,
} as const;

export const products = [
  { id: 'tote', name: 'Tas Kanvas Melati', detail: 'Tas kanvas tebal dengan ilustrasi bunga melati. Jahitan ganda dan kantong dalam.', tint: '#dfc794', variants: [
    { id: 'natural', name: 'Kanvas Natural', price: 79000, stock: 8 },
    { id: 'forest', name: 'Hijau Hutan', price: 89000, stock: 4 },
  ] },
  { id: 'coffee', name: 'Kopi Bukit Pagi', detail: 'Arabika sangrai sedang dari kebun fiktif Bukit Pagi. Kemasan 200 gram.', tint: '#bf8061', variants: [
    { id: 'beans', name: 'Biji Utuh', price: 68000, stock: 6 },
    { id: 'ground', name: 'Giling Sedang', price: 68000, stock: 3 },
  ] },
  { id: 'cup', name: 'Cangkir Rona', detail: 'Cangkir keramik berglasir dengan bentuk membulat. Kapasitas 250 ml.', tint: '#9ea56a', variants: [
    { id: 'moss', name: 'Hijau Lumut', price: 92000, stock: 5 },
    { id: 'clay', name: 'Terakota', price: 92000, stock: 0 },
  ] },
] as const;

export type Quote = {
  mode: 'demo'; id: string; merchant: string; product: string; variant: string; quantity: number;
  subtotal: number; shipping: number; total: number; currency: 'IDR'; expiresAt: number;
};
export const kc = (value: number) => 'KC ' + value.toLocaleString('id-ID');
export const idr = (value: number) => 'Rp ' + value.toLocaleString('id-ID');
