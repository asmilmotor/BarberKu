// ====== KONFIGURASI SUPABASE (WAJIB DIISI) ======
const SUPABASE_URL = "https://ujxysfykezjrmgjlqzdd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Ucy90bXuembXgkbstUbKqw_AxDETkYW";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ====== UTILITAS ======
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const todayISO = () => new Date().toLocaleDateString("sv-SE"); // format YYYY-MM-DD, zona waktu lokal

function waLink(phone, text) {
  let p = String(phone).replace(/\D/g, "");
  if (p.startsWith("0")) p = "62" + p.slice(1);
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

async function run(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

// Dipakai antar-view: booking yang dipilih dari Jadwal lalu dibuka di Kasir
let pendingBookingId = null;

// ====== NAVIGASI ======
const NAV = [
  { id: "booking", label: "Booking", icon: "📅" },
  { id: "jadwal", label: "Jadwal", icon: "🗓️" },
  { id: "layanan", label: "Layanan", icon: "💈" },
  { id: "kasir", label: "Kasir", icon: "💳" },
  { id: "riwayat", label: "Riwayat", icon: "👤" },
  { id: "stok", label: "Stok", icon: "📦" },
];

function renderNav(active) {
  $("#bottomnav").innerHTML = NAV.map(
    (n) => `<a href="#${n.id}" class="${n.id === active ? "active" : ""}"><span>${n.icon}</span>${n.label}</a>`
  ).join("");
  $("#sidebar").innerHTML =
    `<div class="side-title">Barber Shop</div>` +
    NAV.map((n) => `<a href="#${n.id}" class="${n.id === active ? "active" : ""}">${n.icon} ${n.label}</a>`).join("");
}

const views = {
  booking: viewBooking,
  jadwal: viewJadwal,
  layanan: viewLayanan,
  kasir: viewKasir,
  riwayat: viewRiwayat,
  stok: viewStok,
};

async function route() {
  const id = location.hash.slice(1) || "booking";
  const name = views[id] ? id : "booking";
  renderNav(name);
  $("#view").innerHTML = `<p class="muted">Memuat...</p>`;
  try {
    await views[name]();
  } catch (e) {
    $("#view").innerHTML = `<div class="card error">Gagal memuat data: ${esc(e.message)}</div>`;
  }
}

// ====== VIEW: BOOKING (pelanggan) ======
async function viewBooking() {
  const services = await run(db.from("services").select("*").eq("aktif", true).order("nama"));
  $("#view").innerHTML = `
    <section class="card">
      <h2>Booking Jadwal</h2>
      <p class="muted">Pilih layanan, tanggal, dan jam yang Anda inginkan.</p>
      <form id="bookForm" class="form">
        <input name="nama" placeholder="Nama lengkap" required />
        <input name="telepon" type="tel" placeholder="Nomor WhatsApp (08...)" required />
        <select name="layanan_id" required>
          <option value="">Pilih layanan</option>
          ${services.map((s) => `<option value="${s.id}">${esc(s.nama)} — ${rp(s.harga)}</option>`).join("")}
        </select>
        <input name="tanggal" type="date" min="${todayISO()}" required />
        <input name="jam" type="time" required />
        <button class="btn" type="submit">Booking Sekarang</button>
      </form>
    </section>
    ${services.length ? "" : `<div class="empty">Belum ada layanan yang tersedia.</div>`}`;
}

// ====== VIEW: JADWAL (admin) ======
async function viewJadwal(tgl = todayISO()) {
  const rows = await run(
    db.from("bookings").select("*, layanan:services(nama)").eq("tanggal", tgl).order("jam")
  );
  $("#view").innerHTML = `
    <section class="card">
      <h2>Jadwal</h2>
      <input type="date" id="tglJadwal" value="${tgl}" />
    </section>
    <section class="list">
      ${rows.length ? rows.map((b) => {
        const jam = b.jam.slice(0, 5);
        const layanan = b.layanan?.nama ?? "-";
        const pesan = `Halo ${b.nama}, ini pengingat jadwal cukur Anda pada ${tgl} pukul ${jam} untuk layanan ${layanan}. Sampai jumpa!`;
        return `
        <div class="card">
          <div class="item">
            <div>
              <strong>${jam} · ${esc(b.nama)}</strong>
              <div class="muted">${esc(layanan)} · ${esc(b.telepon)}</div>
              <span class="badge ${esc(b.status)}">${esc(b.status)}</span>
            </div>
          </div>
          ${b.status === "menunggu" ? `
          <div class="actions" style="margin-top:10px">
            <a class="btn-ghost" target="_blank" rel="noopener" href="${waLink(b.telepon, pesan)}">Pengingat WA</a>
            <button class="btn-ghost" data-action="toKasir" data-id="${b.id}">Ke Kasir</button>
            <button class="btn-danger" data-action="setStatus" data-id="${b.id}" data-status="batal">Batal</button>
          </div>` : ""}
        </div>`;
      }).join("") : `<div class="empty">Tidak ada jadwal pada tanggal ini.</div>`}
    </section>`;
  $("#tglJadwal").onchange = (e) => viewJadwal(e.target.value);
}

// ====== VIEW: LAYANAN & HARGA (admin) ======
async function viewLayanan() {
  const list = await run(db.from("services").select("*").order("nama"));
  $("#view").innerHTML = `
    <section class="card">
      <h2>Layanan & Harga</h2>
      <form id="svcForm" class="form row">
        <input name="nama" placeholder="Nama layanan (mis. Potong Rambut)" required />
        <input name="harga" type="number" min="0" placeholder="Harga" required />
        <input name="durasi_menit" type="number" min="5" placeholder="Durasi (menit)" required />
        <button class="btn" type="submit">Tambah</button>
      </form>
    </section>
    <section class="list">
      ${list.length ? list.map((s) => `
        <div class="card item">
          <div>
            <strong>${esc(s.nama)}</strong>
            <div class="muted">${rp(s.harga)} · ${s.durasi_menit} menit · ${s.aktif ? "Aktif" : "Nonaktif"}</div>
          </div>
          <div class="actions">
            <button class="btn-ghost" data-action="toggleService" data-id="${s.id}" data-aktif="${s.aktif}">${s.aktif ? "Nonaktifkan" : "Aktifkan"}</button>
            <button class="btn-danger" data-action="delService" data-id="${s.id}">Hapus</button>
          </div>
        </div>`).join("") : `<div class="empty">Belum ada layanan. Tambahkan layanan pertama Anda.</div>`}
    </section>`;
}

// ====== VIEW: KASIR (admin) ======
async function viewKasir() {
  const [services, bookings] = await Promise.all([
    run(db.from("services").select("*").eq("aktif", true).order("nama")),
    run(db.from("bookings").select("*").eq("status", "menunggu").eq("tanggal", todayISO()).order("jam")),
  ]);
  const pre = pendingBookingId;
  pendingBookingId = null;

  $("#view").innerHTML = `
    <section class="card">
      <h2>Kasir</h2>
      <form id="kasirForm" class="form">
        <select name="booking_id">
          <option value="">Walk-in (tanpa booking)</option>
          ${bookings.map((b) => `<option value="${b.id}" ${b.id === pre ? "selected" : ""}>${esc(b.jam.slice(0, 5))} · ${esc(b.nama)}</option>`).join("")}
        </select>
        <input name="nama" placeholder="Nama pelanggan (untuk walk-in)" />
        <input name="telepon" type="tel" placeholder="Nomor WA (opsional)" />
        <fieldset class="checks">
          <legend class="muted">Layanan</legend>
          ${services.map((s) => `
            <label><input type="checkbox" name="svc" value="${s.id}" /> ${esc(s.nama)} <span class="muted">${rp(s.harga)}</span></label>`).join("")}
        </fieldset>
        <select name="metode">
          <option>Tunai</option>
          <option>QRIS</option>
          <option>Transfer</option>
        </select>
        <button class="btn" type="submit">Simpan Transaksi</button>
      </form>
    </section>`;
}

// ====== VIEW: RIWAYAT (admin) ======
async function viewRiwayat() {
  const rows = await run(
    db.from("transactions").select("*").order("created_at", { ascending: false }).limit(200)
  );
  $("#view").innerHTML = `
    <section class="card">
      <h2>Riwayat Cukur</h2>
      <input id="cari" placeholder="Cari nama atau nomor WA" />
    </section>
    <section id="riwayatList" class="list"></section>`;

  const draw = (q = "") => {
    const term = q.toLowerCase();
    const filtered = rows.filter((r) =>
      `${r.customer_name} ${r.customer_phone ?? ""}`.toLowerCase().includes(term)
    );
    $("#riwayatList").innerHTML = filtered.length ? filtered.map((r) => `
      <div class="card item">
        <div>
          <strong>${esc(r.customer_name)}</strong>
          <div class="muted">${new Date(r.created_at).toLocaleString("id-ID")} · ${esc(r.metode)}</div>
          <div class="muted">${(r.items || []).map((i) => esc(i.nama)).join(", ")}</div>
        </div>
        <strong>${rp(r.total)}</strong>
      </div>`).join("") : `<div class="empty">Belum ada riwayat transaksi.</div>`;
  };
  draw();
  $("#cari").oninput = (e) => draw(e.target.value);
}

// ====== VIEW: STOK PRODUK (admin) ======
async function viewStok() {
  const list = await run(db.from("products").select("*").order("nama"));
  $("#view").innerHTML = `
    <section class="card">
      <h2>Stok Produk</h2>
      <form id="prodForm" class="form row">
        <input name="nama" placeholder="Nama produk (mis. Pomade)" required />
        <input name="stok" type="number" min="0" placeholder="Stok awal" required />
        <input name="min_stok" type="number" min="0" placeholder="Batas minimal" value="3" required />
        <input name="harga" type="number" min="0" placeholder="Harga jual" required />
        <button class="btn" type="submit">Tambah</button>
      </form>
    </section>
    <section class="list">
      ${list.length ? list.map((p) => {
        const low = p.stok <= p.min_stok;
        return `
        <div class="card item ${low ? "low" : ""}">
          <div>
            <strong>${esc(p.nama)}</strong>
            <div class="muted">${rp(p.harga)} · Stok ${p.stok}${low ? " · ⚠️ hampir habis" : ""}</div>
          </div>
          <div class="actions">
            <button class="btn-ghost" data-action="stokAdj" data-id="${p.id}" data-delta="-1">−</button>
            <button class="btn-ghost" data-action="stokAdj" data-id="${p.id}" data-delta="1">+</button>
            <button class="btn-danger" data-action="delProduct" data-id="${p.id}">Hapus</button>
          </div>
        </div>`;
      }).join("") : `<div class="empty">Belum ada produk. Tambahkan produk pertama Anda.</div>`}
    </section>`;
}

// ====== AKSI TOMBOL (delegasi klik) ======
const actions = {
  async toggleService({ id, aktif }) {
    await run(db.from("services").update({ aktif: aktif !== "true" }).eq("id", id));
    route();
  },
  async delService({ id }) {
    if (!confirm("Hapus layanan ini?")) return;
    await run(db.from("services").delete().eq("id", id));
    route();
  },
  async setStatus({ id, status }) {
    if (status === "batal" && !confirm("Batalkan booking ini?")) return;
    await run(db.from("bookings").update({ status }).eq("id", id));
    route();
  },
  async toKasir({ id }) {
    pendingBookingId = id;
    location.hash = "kasir";
  },
  async stokAdj({ id, delta }) {
    const p = await run(db.from("products").select("stok").eq("id", id).single());
    await run(db.from("products").update({ stok: Math.max(0, p.stok + Number(delta)) }).eq("id", id));
    route();
  },
  async delProduct({ id }) {
    if (!confirm("Hapus produk ini?")) return;
    await run(db.from("products").delete().eq("id", id));
    route();
  },
};

$("#view").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  try {
    await actions[btn.dataset.action](btn.dataset);
  } catch (err) {
    toast(err.message);
  }
});

// ====== FORM (delegasi submit) ======
const forms = {
  async bookForm(form) {
    const f = Object.fromEntries(new FormData(form));
    const taken = await run(
      db.from("bookings").select("id").eq("tanggal", f.tanggal).eq("jam", f.jam).neq("status", "batal")
    );
    if (taken.length) return toast("Jam tersebut sudah terisi, pilih jam lain.");
    await run(db.from("bookings").insert({
      nama: f.nama, telepon: f.telepon, layanan_id: f.layanan_id, tanggal: f.tanggal, jam: f.jam,
    }));
    form.reset();
    toast("Booking berhasil dikirim!");
  },

  async svcForm(form) {
    const f = Object.fromEntries(new FormData(form));
    await run(db.from("services").insert({
      nama: f.nama, harga: Number(f.harga), durasi_menit: Number(f.durasi_menit),
    }));
    toast("Layanan ditambahkan");
    route();
  },

  async kasirForm(form) {
    const f = Object.fromEntries(new FormData(form));
    const ids = new FormData(form).getAll("svc");
    let nama = f.nama, telepon = f.telepon, bookingRow = null;

    if (f.booking_id) {
      bookingRow = await run(db.from("bookings").select("*").eq("id", f.booking_id).single());
      nama = bookingRow.nama;
      telepon = bookingRow.telepon;
      if (!ids.includes(bookingRow.layanan_id)) ids.push(bookingRow.layanan_id);
    }
    if (!nama) return toast("Isi nama pelanggan");
    if (!ids.length) return toast("Pilih minimal satu layanan");

    // Harga diambil dari database, bukan dari browser
    const svcs = await run(db.from("services").select("id, nama, harga").in("id", ids));
    const total = svcs.reduce((sum, s) => sum + s.harga, 0);
    const items = svcs.map((s) => ({ nama: s.nama, harga: s.harga }));

    await run(db.from("transactions").insert({
      booking_id: bookingRow ? bookingRow.id : null,
      customer_name: nama,
      customer_phone: telepon || null,
      items,
      total,
      metode: f.metode,
    }));
    if (bookingRow) await run(db.from("bookings").update({ status: "selesai" }).eq("id", bookingRow.id));

    toast(`Transaksi tersimpan: ${rp(total)}`);
    route();
  },

  async prodForm(form) {
    const f = Object.fromEntries(new FormData(form));
    await run(db.from("products").insert({
      nama: f.nama, stok: Number(f.stok), min_stok: Number(f.min_stok), harga: Number(f.harga),
    }));
    toast("Produk ditambahkan");
    route();
  },
};

document.addEventListener("submit", async (e) => {
  const fn = forms[e.target.id];
  if (!fn) return;
  e.preventDefault();
  try {
    await fn(e.target);
  } catch (err) {
    toast(err.message);
  }
});

// ====== TEMA (gelap default, bisa terang) ======
function initTheme() {
  document.documentElement.dataset.theme = localStorage.getItem("theme") || "dark";
  $("#themeBtn").onclick = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
  };
}

// ====== STATUS KONEKSI ======
function updateNet() {
  const el = $("#netStatus");
  el.textContent = navigator.onLine ? "Online" : "Offline";
  el.className = "status " + (navigator.onLine ? "on" : "off");
}
window.addEventListener("online", updateNet);
window.addEventListener("offline", updateNet);

// ====== TOMBOL INSTAL PWA ======
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $("#installBtn").classList.remove("hidden");
});
$("#installBtn").onclick = async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $("#installBtn").classList.add("hidden");
};

// ====== INISIALISASI ======
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js");
}
window.addEventListener("hashchange", route);
initTheme();
updateNet();
route();
