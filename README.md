# TokenGO Auto Login

Bot otomatis untuk register/login ke [TokenGO Dashboard](https://dashboard.tokengo.com/sign-up?aff=LCpV) via Google OAuth, lalu otomatis membuat API key dan menyimpannya.

## Fitur

- Register akun TokenGO via Google OAuth (sign-up with referral)
- Login Google otomatis (email + password)
- Handle consent, account chooser, "I Understand", dan tombol Continue
- Auto retry jika **Authorization failed** (spam klik Google button)
- Auto retry jika **429 Rate Limit**
- Otomatis buat API key setelah login berhasil
- Simpan API key ke `apikey.txt` dan `account.json`
- Proses 1 akun per sesi, akun berhasil dihapus dari list, akun gagal tetap di list
- Browser Chromium visible (non-headless)

## Persyaratan

- Node.js v18+
- npm

## Instalasi

```bash
git clone https://github.com/username/tokengo-auto-login.git
cd tokengo-auto-login
npm install
```

## Konfigurasi

### 1. Isi `akun.txt`

Format: `email|password` (1 akun per baris)

```
emailkamu@gmail.com|password123
emailkedua@gmail.com|password456
```

### 2. Jalankan

```bash
npm start
```

## Output

### `apikey.txt`
Berisi API key yang berhasil dibuat (1 per baris, akumulasi).

### `account.json`
Berisi detail akun terakhir yang berhasil:
```json
{
  "email": "emailkamu@gmail.com",
  "apiKeyName": "AutoKey-1234567890",
  "apiKey": "Yp3Dl4mP3VwSJU02dCfPRGEPwfRrvsfLc8ZtQuWwhBxccAae",
  "createdAt": "2026-07-16T10:00:00.000Z"
}
```

## Alur Bot

1. Buka browser Chromium
2. Navigasi ke `https://dashboard.tokengo.com/sign-up?aff=LCpV`
3. Spam klik tombol "Continue with Google" sampai masuk halaman Google login
4. Input email dari `akun.txt`
5. Input password
6. Handle consent, account chooser, "I Understand", Continue
7. Jika **Authorization failed** → auto retry dari sign-up
8. Jika login berhasil → buka `/api-keys`
9. Klik "New API Key" → isi nama → klik Create
10. Copy API key dari tabel → simpan ke `apikey.txt` + `account.json`
11. Hapus akun dari `akun.txt`
12. Lanjut akun berikutnya

## Catatan

- Browser **tidak headless** karena Google memblokir headless automation
- Jika akun gagal, **tetap ada di `akun.txt`** dan akan dicoba lagi
- Delay antar retry sudah diatur untuk menghindari rate limit
- Semua navigasi menggunakan retry 5x untuk menghindari timeout

## License

MIT