# KaDeDe Video Editor - Dokumentasi Alur Kerja dan Proses

## Deskripsi Umum
KaDeDe Video Editor adalah modul untuk memproses video dengan berbagai operasi seperti menambah audio, overlay, resize, split, dan lainnya. Modul ini mendukung pemrosesan single video maupun batch processing.

## Mode Operasi

### 1. Single Video Mode
- **Fungsi**: Memproses satu file video pada satu waktu
- **Input**: File video tunggal
- **Output**: File hasil pemrosesan di folder output yang dipilih
- **Kontrol**: Kontrol presisi untuk setiap operasi

### 2. Batch Video Mode
- **Fungsi**: Memproses multiple video dari folder secara berurutan
- **Input**: Folder berisi file-file video
- **Output**: File hasil pemrosesan di folder output yang dipilih
- **Fitur Tambahan**: 
  - Random selection untuk audio/overlay dari folder
  - Progress tracking untuk setiap file
  - Error handling per file

## Fitur dan Operasi Video

### 1. Check Meta Data
**Alur Kerja:**
1. User memilih video file/folder
2. Sistem menggunakan FFprobe untuk ekstraksi metadata
3. Menampilkan informasi:
   - Resolusi video (width x height)
   - Durasi video
   - Frame rate (FPS)
   - Codec video dan audio
   - Bitrate
   - Audio metadata (title, artist, album, dll)

**Output:** Informasi metadata dalam format JSON

### 2. Remove Meta Data
**Alur Kerja:**
1. User memilih video dan enable operasi
2. Sistem menggunakan FFmpeg dengan parameter `-map_metadata -1`
3. Menghapus semua metadata dari file video
4. Menyimpan video bersih tanpa metadata

**Manfaat:** Mengurangi ukuran file dan menghapus informasi pribadi

### 3. Remove Audio
**Alur Kerja:**
1. User memilih video dan enable operasi
2. Sistem menggunakan FFmpeg dengan parameter `-an`
3. Menghapus track audio dari video
4. Menghasilkan video silent

**Use Case:** Membuat video background atau menghapus audio yang tidak diinginkan

### 4. Add Audio
**Alur Kerja:**

#### Single Mode:
1. User memilih file audio (MP3, WAV, AAC)
2. Mengatur volume audio yang ditambahkan (0-200%)
3. Mengatur volume audio original (0-200%)

#### Batch Mode:
1. **Single File**: Menggunakan satu file audio untuk semua video
2. **Random from Folder**: Memilih audio secara acak dari folder

**Proses Internal:**
1. Ekstraksi durasi video dan audio
2. **Jika audio lebih pendek**: Loop audio menggunakan `aloop` dan `atrim`
3. **Jika audio lebih panjang**: Trim audio sesuai durasi video
4. Mixing audio menggunakan `amix` dengan `duration=longest`
5. Kontrol volume menggunakan filter `volume`

### 5. Resize Aspect Ratio
**Alur Kerja:**
1. User input width dan height target
2. Sistem menghitung aspect ratio target
3. Menggunakan filter `scale` dan `pad` untuk:
   - Scale video sesuai aspect ratio
   - Menambah padding (letterbox/pillarbox) jika perlu
   - Mempertahankan kualitas video

**Formula:** `scale=W:H:force_original_aspect_ratio=decrease,pad=W:H:(ow-iw)/2:(oh-ih)/2:black`

### 6. Overlay with Original Video
**Alur Kerja:**

#### Single Mode:
1. User memilih file video overlay
2. Mengatur opacity (0.0-1.0)

#### Batch Mode:
1. **Single File**: Menggunakan satu overlay untuk semua video
2. **Random from Folder**: Memilih overlay secara acak dari folder

**Proses Internal:**
1. Ekstraksi durasi video utama dan overlay
2. Menentukan target dimensions (dari resize atau video utama)
3. **Jika overlay lebih pendek**: 
   - Menggunakan `stream_loop -1` dengan duration limit
   - Filter: `scale + trim + setpts + format + colorchannelmixer`
4. **Jika overlay lebih panjang**: 
   - Trim overlay sesuai durasi video utama
5. **Jika durasi sama**: 
   - Scale dan apply opacity langsung
6. Overlay positioning di koordinat (0,0)

### 7. Split Video
**Alur Kerja:**
1. User input durasi segment (dalam detik)
2. Sistem menghitung jumlah segment berdasarkan durasi total
3. Menggunakan FFmpeg untuk split video:
   - Segment 1: `00:00:00` sampai `duration`
   - Segment 2: `duration` sampai `2*duration`
   - Dan seterusnya...
4. Menghasilkan multiple file output

**Output Format:** `filename_segment_001.mp4`, `filename_segment_002.mp4`, dll

### 8. Extract Video to Images
**Alur Kerja:**
1. User input frame rate (FPS untuk ekstraksi)
2. Sistem menggunakan filter `fps` untuk sampling frame
3. Ekstraksi frame ke format PNG
4. Penamaan file: `filename_001.png`, `filename_002.png`, dll

**Parameter:** `-vf fps=N` dimana N adalah frame rate yang diinginkan

### 9. Add Watermark
**Alur Kerja:**

#### Image Watermark:
1. User memilih file gambar watermark
2. Mengatur posisi (top-left, top-right, bottom-left, bottom-right, center)
3. Mengatur size (% dari lebar video)
4. Mengatur opacity (0.0-1.0)
5. Sistem menggunakan overlay filter dengan positioning dinamis

#### Text Watermark:
1. User input text watermark
2. Mengatur font size, color, position, opacity
3. Sistem menggunakan `drawtext` filter
4. Escape karakter khusus untuk FFmpeg

**Filter Examples:**
- Image: `[1:v]scale=iw*size/100:ih*size/100[scaled];[scaled]format=rgba,colorchannelmixer=aa=opacity[ovr];[0:v][ovr]overlay=x:y`
- Text: `drawtext=text='text':fontsize=size:fontcolor=color@opacity:x=pos:y=pos`

## Sistem Pemrosesan

### Sequential Processing
1. **Persiapan**: Membuat temporary directory
2. **Loop Operations**: Memproses setiap operasi secara berurutan
3. **Chaining**: Output operasi sebelumnya menjadi input operasi berikutnya
4. **Progress Tracking**: Real-time progress untuk setiap operasi
5. **Cleanup**: Menghapus file temporary setelah selesai

### Error Handling
1. **Per-file Error**: Dalam batch mode, error pada satu file tidak menghentikan proses lainnya
2. **Cleanup on Error**: Automatic cleanup temporary files saat error
3. **Detailed Logging**: Log error dengan informasi file dan operasi
4. **User Notification**: Notifikasi real-time untuk user

### Progress Monitoring
1. **FFmpeg Progress**: Real-time progress dari FFmpeg
2. **ETA Calculation**: Estimasi waktu selesai berdasarkan progress
3. **Operation Progress**: Progress per operasi dalam sequential processing
4. **Overall Progress**: Progress keseluruhan untuk batch processing

## File Support

### Video Formats
- Input: MP4, AVI, MOV, MKV, WMV, FLV
- Output: MP4 (default), format lain sesuai input

### Audio Formats
- Input: MP3, WAV, AAC, M4A
- Output: AAC (dalam container MP4)

### Image Formats
- Watermark: PNG, JPG, JPEG
- Extract Output: PNG

## Konfigurasi dan Settings

### FFmpeg Configuration
- **Video Codec**: Copy (jika tidak ada perubahan) atau H.264
- **Audio Codec**: AAC untuk kompatibilitas maksimal
- **Quality Settings**: Mempertahankan kualitas original

### Performance Optimization
- **Hardware Acceleration**: Otomatis detect dan gunakan jika tersedia
- **Multi-threading**: FFmpeg multi-threading untuk performa optimal
- **Memory Management**: Efficient memory usage untuk file besar

## Logging dan Monitoring

### Log Levels
- **INFO**: Operasi normal dan progress
- **WARN**: Warning yang tidak menghentikan proses
- **ERROR**: Error yang menghentikan operasi

### Log Content
- FFmpeg command yang dijalankan
- Progress dan timing information
- Error messages dengan detail
- File paths dan metadata

## Best Practices

### Untuk User
1. **Backup**: Selalu backup file original sebelum processing
2. **Output Folder**: Gunakan folder output terpisah
3. **File Names**: Hindari karakter khusus dalam nama file
4. **Disk Space**: Pastikan cukup space untuk output files

### Untuk Developer
1. **Error Handling**: Selalu handle error dengan graceful cleanup
2. **Progress Reporting**: Provide real-time feedback ke user
3. **Resource Management**: Proper cleanup temporary files
4. **Validation**: Validate input parameters sebelum processing

## Troubleshooting

### Common Issues
1. **Audio Sync Issues**: Solved dengan proper duration matching
2. **Overlay Duration**: Fixed dengan stream_loop dan duration limits
3. **Memory Issues**: Handled dengan streaming processing
4. **File Permissions**: Proper error handling untuk access issues

### Performance Tips
1. **Batch Size**: Proses dalam batch kecil untuk file besar
2. **Temporary Storage**: Gunakan SSD untuk temporary files
3. **CPU Usage**: Monitor CPU usage untuk optimal performance

Dokumentasi ini mencakup semua aspek dari KaDeDe Video Editor dan dapat digunakan sebagai referensi untuk pengembangan dan troubleshooting.