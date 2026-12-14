-- Jalankan seluruh isi file ini di Supabase: SQL Editor > New query > Run

create table services (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  harga integer not null check (harga >= 0),
  durasi_menit integer not null default 30,
  aktif boolean not null default true,
  created_at timestamptz default now()
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  telepon text not null,
  layanan_id uuid references services(id),
  tanggal date not null,
  jam time not null,
  status text not null default 'menunggu' check (status in ('menunggu', 'selesai', 'batal')),
  created_at timestamptz default now()
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id),
  customer_name text not null,
  customer_phone text,
  items jsonb not null default '[]',
  total integer not null,
  metode text not null,
  created_at timestamptz default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  stok integer not null default 0,
  min_stok integer not null default 3,
  harga integer not null default 0,
  created_at timestamptz default now()
);

-- Keamanan: aktifkan RLS
alter table services enable row level security;
alter table bookings enable row level security;
alter table transactions enable row level security;
alter table products enable row level security;

-- Kebijakan AWAL untuk uji coba: semua boleh akses.
-- SEBELUM DIRILIS: batasi akses (lihat catatan di bawah).
create policy "uji_coba_services" on services for all using (true) with check (true);
create policy "uji_coba_bookings" on bookings for all using (true) with check (true);
create policy "uji_coba_transactions" on transactions for all using (true) with check (true);
create policy "uji_coba_products" on products for all using (true) with check (true);

-- Contoh data awal
insert into services (nama, harga, durasi_menit) values
  ('Potong Rambut', 40000, 30),
  ('Cukur Jenggot', 20000, 15),
  ('Potong + Cukur', 55000, 45);
