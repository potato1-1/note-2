POTATO NOTE - ung dung desktop cho Windows (thoi khoa bieu, deadline, ghi chu, on thi)
Giao dien co 2 ngon ngu: English va Tieng Viet (doi o man hinh dau tien hoac Settings > Appearance > Language).

A. CHAY THU NGAY (de xem app)
   1. Cai Node.js ban LTS: https://nodejs.org (bam Next den het).
   2. Bam dup run.bat. Lan dau se tai thu vien (can mang, vai phut).

B. TAO FILE CAI DAT Potato-Note-Setup-1.0.0.exe VA FILE Potato Note.exe
   1. Bam dup build-setup.bat va doi (can mang, 5-10 phut lan dau).
   2. Ket qua nam trong thu muc "release":
        release\Potato-Note-Setup-1.0.0.exe        -> bo cai dat (chon thu muc cai, tao shortcut)
        release\win-unpacked\Potato Note.exe      -> ban chay truc tiep, khong can cai
   3. Neu bao loi "Cannot create symbolic link": bat Developer Mode
      (Windows Settings > Privacy & security > For developers) hoac chay build-setup.bat
      bang Run as administrator, roi chay lai.
   4. Windows co the hien canh bao SmartScreen vi app chua ky so:
      bam "More info" roi "Run anyway".

C. LAN DAU MO APP
   App hien man hinh chao: chon ngon ngu, doc va dong y Terms of Use, chon thu muc luu du lieu, nhap ten.
   Co the doi thu muc luu sau do trong Settings > Data & Storage.

D. DU LIEU
   Luu trong thu muc ban chon (tep note-data.json; mac dinh Documents\Potato Note). Moi ngay app tu sao luu
   vao thu muc "backups" (giu 7 ban gan nhat). Sao luu thu cong: Settings > Backup & Restore.
   Go cai dat khong xoa du lieu cua ban.

E. QUET MA QR
   Can thu vien jsqr (tu dong cai khi chay npm install). Neu khong co camera, dung nut
   "Choose image" hoac dan ma chia se vao o ben duoi.

F. LAY FILE .EXE MA KHONG CAN CAI NODE.JS (build tren may chu GitHub, mien phi)
   1. Tao tai khoan GitHub, tao mot repository moi (chon Private cung duoc).
   2. Giai nen file zip, keo tha TOAN BO noi dung ben trong thu muc "Potato-Note" (ke ca thu muc .github)
      len repository: Add file > Upload files.
   3. Vao tab Actions > chon "Build Windows installer" > Run workflow. Doi 5-8 phut.
   4. Mo lan chay vua xong, keo xuong muc Artifacts, tai "Potato-Note-Windows".
      Ben trong co Potato-Note-Setup-1.0.0.exe (bo cai dat) va thu muc win-unpacked (co Potato Note.exe).
   Muon ra ban moi: sua file roi chay lai Run workflow.

LUU Y: run.bat va build-setup.bat chi la cong cu de BUILD/chay thu. Nguoi dung cuoi chi can
Potato-Note-Setup-1.0.0.exe, khong can .bat hay Node.js.
