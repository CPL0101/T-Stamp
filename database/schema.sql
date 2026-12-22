-- =====================================================================
-- T-Stamp Studio – Hệ thống quản lý studio chụp ảnh và thiết kế album
-- Lược đồ CSDL MySQL 8 (23 bảng) – theo Chương III, mục III.4 của báo cáo
-- Quy ước: PascalCase không dấu; PK INT tự tăng; tiền DECIMAL(15,0); trạng thái ENUM
-- =====================================================================
SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE DATABASE IF NOT EXISTS tstamp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tstamp;

-- ---------------------------------------------------------------- Tài khoản
CREATE TABLE NguoiDung (
  IDNguoiDung      INT AUTO_INCREMENT PRIMARY KEY,
  Email            VARCHAR(100) NOT NULL UNIQUE,
  SoDienThoai      VARCHAR(10)  NOT NULL UNIQUE,
  MatKhauHash      VARCHAR(255) NOT NULL,
  VaiTro           ENUM('KhachHang','QuanLy','Sale','NhiepAnh','HauKy') NOT NULL,
  TrangThai        ENUM('HoatDong','VoHieuHoa') NOT NULL DEFAULT 'HoatDong',
  SoLanSaiMatKhau  INT NOT NULL DEFAULT 0,
  KhoaDen          DATETIME NULL,
  NgayTao          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (SoDienThoai REGEXP '^[0-9]{10}$')
) ENGINE=InnoDB;

CREATE TABLE KhachHang (
  IDKhachHang  INT AUTO_INCREMENT PRIMARY KEY,
  IDNguoiDung  INT NULL UNIQUE,
  HoTen        VARCHAR(100) NOT NULL,
  SoDienThoai  VARCHAR(10)  NOT NULL UNIQUE,
  Email        VARCHAR(100) NULL,
  DiemTichLuy  INT NOT NULL DEFAULT 0,
  NguonKhach   ENUM('Website','Facebook','Zalo','DienThoai','TrucTiep') NULL,
  NgayDongY    DATETIME NULL,
  GhiChu       TEXT NULL,
  CONSTRAINT fk_kh_nd FOREIGN KEY (IDNguoiDung) REFERENCES NguoiDung(IDNguoiDung),
  CHECK (DiemTichLuy >= 0)
) ENGINE=InnoDB;

CREATE TABLE NhanVien (
  IDNhanVien   INT AUTO_INCREMENT PRIMARY KEY,
  IDNguoiDung  INT NOT NULL UNIQUE,
  HoTen        VARCHAR(100) NOT NULL,
  BoPhan       ENUM('QuanLy','Sale','NhiepAnh','HauKy') NOT NULL,
  TrangThai    ENUM('DangLam','NghiViec') NOT NULL DEFAULT 'DangLam',
  CONSTRAINT fk_nv_nd FOREIGN KEY (IDNguoiDung) REFERENCES NguoiDung(IDNguoiDung)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- Dịch vụ, đơn hàng
CREATE TABLE GoiDichVu (
  IDGoi          INT AUTO_INCREMENT PRIMARY KEY,
  TenGoi         VARCHAR(150) NOT NULL,
  LoaiGoi        ENUM('Cuoi','KyYeuCaNhan','KyYeuTapThe','Khac') NOT NULL,
  MoTa           TEXT NULL,
  GiaTien        DECIMAL(15,0) NOT NULL,
  ThoiLuongPhut  INT NOT NULL,
  SoBuoiChup     INT NOT NULL DEFAULT 1,
  SoAnhChinhSua  INT NOT NULL,
  SoTrangAlbum   INT NOT NULL,
  SoLanSuaToiDa  INT NOT NULL DEFAULT 2,
  SoNgayHauKy    INT NOT NULL,
  PhanTramCoc    INT NOT NULL,
  TrangThai      ENUM('HoatDong','An') NOT NULL DEFAULT 'HoatDong',
  CHECK (GiaTien >= 0), CHECK (ThoiLuongPhut > 0), CHECK (SoBuoiChup > 0),
  CHECK (PhanTramCoc BETWEEN 0 AND 100)
) ENGINE=InnoDB;

CREATE TABLE DichVuPhuTro (
  IDDichVuPT  INT AUTO_INCREMENT PRIMARY KEY,
  TenDichVu   VARCHAR(150) NOT NULL,
  LoaiPhuTro  ENUM('TrangPhuc','TrangDiem','AnhThem','TrangThem','LanSuaThem','InThem','Khac') NOT NULL,
  DonGia      DECIMAL(15,0) NOT NULL,
  DonViTinh   VARCHAR(30) NOT NULL,
  TrangThai   ENUM('HoatDong','An') NOT NULL DEFAULT 'HoatDong',
  CHECK (DonGia >= 0)
) ENGINE=InnoDB;

CREATE TABLE DonHang (
  IDDonHang         INT AUTO_INCREMENT PRIMARY KEY,
  MaDonHang         VARCHAR(20) NOT NULL UNIQUE,
  MaMoi             VARCHAR(12) NULL UNIQUE,
  IDKhachHang       INT NOT NULL,
  IDGoi             INT NOT NULL,
  IDNhanVienTao     INT NULL,
  GiaGoi            DECIMAL(15,0) NOT NULL,
  GiamGia           DECIMAL(15,0) NOT NULL DEFAULT 0,
  TrangThai         ENUM('ChoCoc','DaCoc','DaXepLich','DaChup','DangHauKy','ChoDuyetLayout',
                         'ChoTatToan','DangIn','HoanThanh','DaHuy') NOT NULL DEFAULT 'ChoCoc',
  HanGiuCho         DATETIME NULL,
  NgayTao           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgayHoanThanh     DATETIME NULL,
  HanLuuTru         DATE NULL,
  ChoPhepPortfolio  BOOLEAN NOT NULL DEFAULT FALSE,
  LyDoHuy           VARCHAR(255) NULL,
  YeuCauHuy         VARCHAR(255) NULL,      -- lý do khách gửi yêu cầu hủy, chờ Quản lý xác nhận (XL10 bước 2)
  NgayYeuCauHuy     DATETIME NULL,
  GhiChu            TEXT NULL,
  HinhThucNhan      ENUM('InAlbum','FileSo') NOT NULL DEFAULT 'InAlbum', -- FileSo: khách chỉ nhận file, không in album
  CONSTRAINT fk_dh_kh  FOREIGN KEY (IDKhachHang)   REFERENCES KhachHang(IDKhachHang),
  CONSTRAINT fk_dh_goi FOREIGN KEY (IDGoi)         REFERENCES GoiDichVu(IDGoi),
  CONSTRAINT fk_dh_nv  FOREIGN KEY (IDNhanVienTao) REFERENCES NhanVien(IDNhanVien)
) ENGINE=InnoDB;

CREATE TABLE ThanhVienDonHang (
  IDDonHang    INT NOT NULL,
  IDKhachHang  INT NOT NULL,
  LaDaiDien    BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (IDDonHang, IDKhachHang),
  CONSTRAINT fk_tv_dh FOREIGN KEY (IDDonHang)   REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_tv_kh FOREIGN KEY (IDKhachHang) REFERENCES KhachHang(IDKhachHang)
) ENGINE=InnoDB;

CREATE TABLE ChiTietPhuTro (
  IDDonHang   INT NOT NULL,
  IDDichVuPT  INT NOT NULL,
  SoLuong     INT NOT NULL DEFAULT 1,
  DonGia      DECIMAL(15,0) NOT NULL,
  PRIMARY KEY (IDDonHang, IDDichVuPT),
  CONSTRAINT fk_ctpt_dh FOREIGN KEY (IDDonHang)  REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_ctpt_dv FOREIGN KEY (IDDichVuPT) REFERENCES DichVuPhuTro(IDDichVuPT),
  CHECK (SoLuong > 0)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- Lịch chụp
CREATE TABLE PhongChup (
  IDPhong    INT AUTO_INCREMENT PRIMARY KEY,
  TenPhong   VARCHAR(100) NOT NULL,
  TrangThai  ENUM('HoatDong','BaoTri') NOT NULL DEFAULT 'HoatDong'
) ENGINE=InnoDB;

CREATE TABLE BuoiChup (
  IDBuoiChup        INT AUTO_INCREMENT PRIMARY KEY,
  IDDonHang         INT NOT NULL,
  IDPhong           INT NULL,
  DiaDiem           VARCHAR(255) NULL,
  BatDau            DATETIME NOT NULL,
  KetThuc           DATETIME NOT NULL,
  PhutDiChuyen      INT NOT NULL DEFAULT 0,
  TrangThai         ENUM('ChoXepLich','DaXepLich','DangChup','HoanThanh','Huy') NOT NULL DEFAULT 'ChoXepLich',
  IDQuanLyDieuPhoi  INT NULL,
  GhiChuPhatSinh    TEXT NULL,
  NgayGuiAnh        DATETIME NULL, -- thời điểm nhiếp ảnh viên xác nhận gửi bộ ảnh cho khách chọn
  CONSTRAINT fk_bc_dh   FOREIGN KEY (IDDonHang)        REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_bc_ph   FOREIGN KEY (IDPhong)          REFERENCES PhongChup(IDPhong),
  CONSTRAINT fk_bc_ql   FOREIGN KEY (IDQuanLyDieuPhoi) REFERENCES NhanVien(IDNhanVien),
  CHECK (KetThuc > BatDau)
) ENGINE=InnoDB;

CREATE TABLE PhanCongChup (
  IDBuoiChup     INT NOT NULL,
  IDNhanVien     INT NOT NULL,
  VaiTroTrongCa  ENUM('ThoChinh','ThoPhu','TroLy','TrangDiem') NOT NULL,
  PRIMARY KEY (IDBuoiChup, IDNhanVien),
  CONSTRAINT fk_pc_bc FOREIGN KEY (IDBuoiChup) REFERENCES BuoiChup(IDBuoiChup),
  CONSTRAINT fk_pc_nv FOREIGN KEY (IDNhanVien) REFERENCES NhanVien(IDNhanVien)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- Thanh toán
CREATE TABLE ThanhToan (
  IDThanhToan        INT AUTO_INCREMENT PRIMARY KEY,
  IDDonHang          INT NOT NULL,
  LoaiThanhToan      ENUM('Coc','ConLai','PhuThu','HoanTien') NOT NULL,
  SoTien             DECIMAL(15,0) NOT NULL,
  PhuongThuc         ENUM('CongThanhToan','ChuyenKhoan','TienMat') NOT NULL,
  MaGiaoDichCong     VARCHAR(100) NULL UNIQUE,
  TrangThai          ENUM('ChoXuLy','ThanhCong','ThatBai') NOT NULL,
  IDNhanVienGhiNhan  INT NULL,
  ThoiGian           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tt_dh FOREIGN KEY (IDDonHang)         REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_tt_nv FOREIGN KEY (IDNhanVienGhiNhan) REFERENCES NhanVien(IDNhanVien),
  CHECK (SoTien > 0)
) ENGINE=InnoDB;

CREATE TABLE PhuPhi (
  IDPhuPhi    INT AUTO_INCREMENT PRIMARY KEY,
  IDDonHang   INT NOT NULL,
  IDBuoiChup  INT NULL,
  LyDo        VARCHAR(255) NOT NULL,
  SoTien      DECIMAL(15,0) NOT NULL,
  TrangThai   ENUM('ChoDuyet','DaDuyet','TuChoi') NOT NULL DEFAULT 'ChoDuyet',
  LyDoTuChoi  VARCHAR(255) NULL,
  CONSTRAINT fk_pp_dh FOREIGN KEY (IDDonHang)  REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_pp_bc FOREIGN KEY (IDBuoiChup) REFERENCES BuoiChup(IDBuoiChup),
  CHECK (SoTien >= 0)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- Ảnh, album
CREATE TABLE Anh (
  IDAnh             INT AUTO_INCREMENT PRIMARY KEY,
  IDBuoiChup        INT NOT NULL,
  TenFile           VARCHAR(255) NOT NULL,
  FileGocKey        VARCHAR(500) NOT NULL,
  FilePreviewKey    VARCHAR(500) NULL,
  FileThanhPhamKey  VARCHAR(500) NULL,
  DaXoaFile         BOOLEAN NOT NULL DEFAULT FALSE,
  IDNguoiUpload     INT NOT NULL,
  NgayUpload        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_anh_bc FOREIGN KEY (IDBuoiChup)    REFERENCES BuoiChup(IDBuoiChup),
  CONSTRAINT fk_anh_nv FOREIGN KEY (IDNguoiUpload) REFERENCES NhanVien(IDNhanVien)
) ENGINE=InnoDB;

CREATE TABLE PhienChonAnh (
  IDPhienChon    INT AUTO_INCREMENT PRIMARY KEY,
  IDDonHang      INT NOT NULL,
  IDKhachHang    INT NOT NULL,
  SoAnhDuocChon  INT NOT NULL,
  TrangThai      ENUM('DangChon','DaChot','MoLai') NOT NULL DEFAULT 'DangChon',
  ThoiGianChot   DATETIME NULL,
  LyDoMoLai      VARCHAR(255) NULL,
  UNIQUE KEY uq_phien (IDDonHang, IDKhachHang),
  CONSTRAINT fk_pca_dh FOREIGN KEY (IDDonHang)   REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_pca_kh FOREIGN KEY (IDKhachHang) REFERENCES KhachHang(IDKhachHang)
) ENGINE=InnoDB;

CREATE TABLE ChiTietChonAnh (
  IDPhienChon  INT NOT NULL,
  IDAnh        INT NOT NULL,
  GhiChu       VARCHAR(255) NULL,
  PRIMARY KEY (IDPhienChon, IDAnh),
  CONSTRAINT fk_ctca_pc  FOREIGN KEY (IDPhienChon) REFERENCES PhienChonAnh(IDPhienChon) ON DELETE CASCADE,
  CONSTRAINT fk_ctca_anh FOREIGN KEY (IDAnh)       REFERENCES Anh(IDAnh)
) ENGINE=InnoDB;

CREATE TABLE Album (
  IDAlbum           INT AUTO_INCREMENT PRIMARY KEY,
  IDDonHang         INT NOT NULL,
  TenAlbum          VARCHAR(100) NOT NULL,
  SoTrangCamKet     INT NOT NULL,
  SoLanSuaToiDa     INT NOT NULL,
  SoLanSuaDaDung    INT NOT NULL DEFAULT 0,
  IDNhanVienHauKy   INT NULL,
  Deadline          DATE NULL,
  NgayHoanThanh     DATETIME NULL,
  TrangThai         ENUM('ChoPhanCong','DangThietKe','ChoDuyet','YeuCauSua','DaDuyet','DaXuatFile') NOT NULL DEFAULT 'ChoPhanCong',
  FileInAnKey       VARCHAR(500) NULL,
  IDNguoiXuatFile   INT NULL,
  ThoiGianXuatFile  DATETIME NULL,
  CONSTRAINT fk_al_dh  FOREIGN KEY (IDDonHang)       REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_al_hk  FOREIGN KEY (IDNhanVienHauKy) REFERENCES NhanVien(IDNhanVien),
  CONSTRAINT fk_al_xf  FOREIGN KEY (IDNguoiXuatFile) REFERENCES NhanVien(IDNhanVien)
) ENGINE=InnoDB;

CREATE TABLE PhienBanNhap (
  IDPhienBan     INT AUTO_INCREMENT PRIMARY KEY,
  IDAlbum        INT NOT NULL,
  SoPhienBan     INT NOT NULL,
  TrangThai      ENUM('ChoDuyet','YeuCauSua','DaDuyet') NOT NULL DEFAULT 'ChoDuyet',
  IDNguoiUpload  INT NOT NULL,
  NgayUpload     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pb (IDAlbum, SoPhienBan),
  CONSTRAINT fk_pb_al FOREIGN KEY (IDAlbum)       REFERENCES Album(IDAlbum),
  CONSTRAINT fk_pb_nv FOREIGN KEY (IDNguoiUpload) REFERENCES NhanVien(IDNhanVien)
) ENGINE=InnoDB;

CREATE TABLE TrangAlbum (
  IDTrang     INT AUTO_INCREMENT PRIMARY KEY,
  IDPhienBan  INT NOT NULL,
  SoTrang     INT NOT NULL,
  FileKey     VARCHAR(500) NOT NULL,
  UNIQUE KEY uq_trang (IDPhienBan, SoTrang),
  CONSTRAINT fk_tr_pb FOREIGN KEY (IDPhienBan) REFERENCES PhienBanNhap(IDPhienBan)
) ENGINE=InnoDB;

CREATE TABLE GhimNhanXet (
  IDGhim         INT AUTO_INCREMENT PRIMARY KEY,
  IDTrang        INT NOT NULL,
  IDNguoiTao     INT NOT NULL,
  ToaDoX         DECIMAL(5,4) NOT NULL,
  ToaDoY         DECIMAL(5,4) NOT NULL,
  NoiDung        TEXT NOT NULL,
  TrangThai      ENUM('Mo','DaXuLy','KhongTheXuLy') NOT NULL DEFAULT 'Mo',
  LyDoKhongXuLy  VARCHAR(255) NULL,
  IDNguoiXuLy    INT NULL,
  ThoiGianXuLy   DATETIME NULL,
  NgayTao        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gh_tr FOREIGN KEY (IDTrang)     REFERENCES TrangAlbum(IDTrang),
  CONSTRAINT fk_gh_nd FOREIGN KEY (IDNguoiTao)  REFERENCES NguoiDung(IDNguoiDung),
  CONSTRAINT fk_gh_nv FOREIGN KEY (IDNguoiXuLy) REFERENCES NhanVien(IDNhanVien),
  CHECK (ToaDoX BETWEEN 0 AND 1), CHECK (ToaDoY BETWEEN 0 AND 1)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- Chăm sóc khách hàng
CREATE TABLE DanhGia (
  IDDanhGia    INT AUTO_INCREMENT PRIMARY KEY,
  IDDonHang    INT NOT NULL UNIQUE,
  IDKhachHang  INT NOT NULL,
  SoSao        INT NOT NULL,
  NoiDung      TEXT NULL,
  NgayTao      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dg_dh FOREIGN KEY (IDDonHang)   REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_dg_kh FOREIGN KEY (IDKhachHang) REFERENCES KhachHang(IDKhachHang),
  CHECK (SoSao BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE ThongBao (
  IDThongBao    INT AUTO_INCREMENT PRIMARY KEY,
  IDKhachHang   INT NULL,
  IDNhanVien    INT NULL,
  MaNguoiNhan   VARCHAR(20) GENERATED ALWAYS AS
                (IF(IDKhachHang IS NOT NULL, CONCAT('KH', IDKhachHang), CONCAT('NV', IDNhanVien))) STORED,
  IDDonHang     INT NULL,
  LoaiThongBao  ENUM('NhacLichChup','NhacChonAnh','NhacDuyetLayout','DoiTrangThai','XacNhanThanhToan',
                     'NhacTatToan','NhacDanhGia','NhacHetHanLuuTru','GiaoViec') NOT NULL,
  Kenh          ENUM('Email','SMS','Zalo','App') NOT NULL,
  MocKichHoat   VARCHAR(50) NOT NULL,
  TieuDe        VARCHAR(255) NULL,
  NoiDung       TEXT NULL,
  DaDoc         BOOLEAN NOT NULL DEFAULT FALSE,
  TrangThai     ENUM('ChoGui','DaGui','Loi') NOT NULL DEFAULT 'ChoGui',
  ThoiGianGui   DATETIME NULL,
  UNIQUE KEY uq_tb (LoaiThongBao, MocKichHoat, Kenh, MaNguoiNhan),
  CONSTRAINT fk_tb_kh FOREIGN KEY (IDKhachHang) REFERENCES KhachHang(IDKhachHang),
  CONSTRAINT fk_tb_nv FOREIGN KEY (IDNhanVien)  REFERENCES NhanVien(IDNhanVien),
  CONSTRAINT fk_tb_dh FOREIGN KEY (IDDonHang)   REFERENCES DonHang(IDDonHang),
  CHECK ((IDKhachHang IS NULL) <> (IDNhanVien IS NULL))
) ENGINE=InnoDB;

CREATE TABLE LichSuTrangThai (
  IDLichSu         INT AUTO_INCREMENT PRIMARY KEY,
  IDDonHang        INT NOT NULL,
  TrangThaiCu      ENUM('ChoCoc','DaCoc','DaXepLich','DaChup','DangHauKy','ChoDuyetLayout',
                        'ChoTatToan','DangIn','HoanThanh','DaHuy') NULL,
  TrangThaiMoi     ENUM('ChoCoc','DaCoc','DaXepLich','DaChup','DangHauKy','ChoDuyetLayout',
                        'ChoTatToan','DangIn','HoanThanh','DaHuy') NOT NULL,
  IDNguoiThucHien  INT NULL,
  ThoiGian         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ls_dh FOREIGN KEY (IDDonHang)       REFERENCES DonHang(IDDonHang),
  CONSTRAINT fk_ls_nd FOREIGN KEY (IDNguoiThucHien) REFERENCES NguoiDung(IDNguoiDung)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- VIEW tính toán (mục 5.2)
-- Tổng giá trị đơn = GiaGoi + Σ phụ trợ + Σ phụ phí đã duyệt − GiamGia
-- Đã thanh toán    = Σ giao dịch thành công (Coc, ConLai, PhuThu) − Σ HoanTien
-- Tiền còn lại     = Tổng giá trị đơn − Đã thanh toán
CREATE OR REPLACE VIEW V_TaiChinhDonHang AS
SELECT d.IDDonHang,
       d.GiaGoi
       + COALESCE((SELECT SUM(c.SoLuong * c.DonGia) FROM ChiTietPhuTro c WHERE c.IDDonHang = d.IDDonHang), 0)
       + COALESCE((SELECT SUM(p.SoTien) FROM PhuPhi p WHERE p.IDDonHang = d.IDDonHang AND p.TrangThai = 'DaDuyet'), 0)
       - d.GiamGia AS TongGiaTri,
       COALESCE((SELECT SUM(IF(t.LoaiThanhToan = 'HoanTien', -t.SoTien, t.SoTien))
                 FROM ThanhToan t WHERE t.IDDonHang = d.IDDonHang AND t.TrangThai = 'ThanhCong'), 0) AS DaThanhToan
FROM DonHang d;

CREATE OR REPLACE VIEW V_CongNoDonHang AS
SELECT v.IDDonHang, v.TongGiaTri, v.DaThanhToan, v.TongGiaTri - v.DaThanhToan AS TienConLai
FROM V_TaiChinhDonHang v;

-- Chỉ mục phục vụ kiểm tra trùng lịch và tra cứu
CREATE INDEX idx_bc_thoigian ON BuoiChup (BatDau, KetThuc);
CREATE INDEX idx_dh_trangthai ON DonHang (TrangThai);
CREATE INDEX idx_tt_thoigian ON ThanhToan (ThoiGian);
