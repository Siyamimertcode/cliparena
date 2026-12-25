# Railway web yayını hazırlığı

Railway yayını şimdilik ertelenmiştir. CLI kurulmuş, hesap girişi doğrulanmış ve ücretsiz Trial kapsamında cliparena projesi, tek boş servis ve /data Volume hazırlanmıştır. Henüz kaynak dosyaları yüklenmemiş, deployment veya herkese açık alan adı oluşturulmamıştır. Bu rehberin kendisi kaynak oluşturmaz. Yalnızca Free ya da ücretsiz Trial kullanılacak; ödeme bilgisi girilmeyecek. Railway servisine GitHub deposu bağlanmamıştır; ileride yerel dosyalardan CLI ile deploy yapılabilir. Medya hakları aşağıdaki gibi doğrulama beklemektedir.

## Tek servis ve bağlantılar

Tek Node.js süreci, tek servis ve tek sunucu örneği kullanılmalı. Builder Railpack, başlangıç komutu `npm start`, healthcheck yolu `/`, healthcheck süresi 60 saniye, hata sonrası yeniden başlatma sınırı 3 olarak boş servise kaydedilmiştir. Kaynak üst sınırları 0,5 GB RAM ve 1 vCPU'dur. Gelecekte deploy yapılmadan önce bu ayarlar tekrar doğrulanmalı. Birden fazla bölge/örnek veya Node cluster kullanmayın: odalar ve kullanıcı adları süreç belleğindedir.

`railway.env.example` gizli bilgi içermeyen, Variables bölümüne aktarılacak örnektir. Yerel çalıştırmada otomatik okunmaz. `PORT` Railway tarafından verilir; HTTP ve WebSocket aynı portu kullanır. `HOST=127.0.0.1` doğrudan TCP sunucusunu servis içinde tutar; `WEB_HOST=0.0.0.0` Railway'in web sunucusuna ulaşmasını sağlar. `TCP_PORT=7140`, `PORT` ile farklı olmalıdır. TCP Proxy açılmayacak. Mevcut terminal istemcisi ve yerel `start SINIF` komutu korunur; bulut terminal yönetimi veya yönetici API'si eklenmedi.

Tarayıcı HTTPS üzerinde WSS kullanır; `/audio/`, `/scores` ve `/qr` aynı alan adından alınır. Davetler `location.origin` kullanır. Loglarda görülebilen konteynerin özel IP adresi herkese açık site adresi değildir. Alan adının hedef portu, logdaki HTTP portu olmalı; TCP portu olmamalı.

Yerel varsayılanlar değişmedi: TCP `127.0.0.1:7140`, web `127.0.0.1:7141`. Fiziksel LAN için önceki HOST/WEB_HOST ayarları kullanılabilir. Bulut değişkenlerini yerel PowerShell ortamına topluca aktarmayın.

## Kalıcı puanlar

Servise 500 MB Volume `/data` yolu için bağlanmış ve `SCORES_FILE=/data/scores.json` kaydedilmiştir. Uygulama henüz deploy edilmediğinden gerçek Volume yazma testi yapılmadı. İlk tamamlanan oyun dosyayı oluşturur. Yerel `scores.json` yüklenmez; yeni sonuçlar aynı klasörde geçici dosyaya yazılıp atomik olarak değiştirilir. Yazma izni/boş alan ve yeniden başlatma sonrası puan korunması gerçek deploy sırasında ayrıca kontrol edilmeli.

Yalnızca tamamlanmış oyun sonuçları kalıcıdır. Devam eden odalar, soru süreleri ve bağlantılar yeniden başlatmada kaybolur. Deploy oyunlar bittikten sonra yapılmalı. Gelişimim/jetonlar tarayıcının alan adına ait localStorage verisidir; localhost kayıtları buluta taşınmaz.

## Kaynak sınırları

| Değişken | Varsayılan | Kapsam |
|---|---:|---|
| MAX_CONNECTIONS | 100 | Doğrudan TCP oyuncuları ve WebSocket köprülerinin açtığı TCP oyuncu bağlantılarının toplamı |
| MAX_WEB_CONNECTIONS | 200 | HTTP sunucusundaki HTTP ve WebSocket taşıma bağlantıları |
| MAX_ROOMS | 20 | Aynı anda açık oda sayısı; doluyken mevcut odaya katılım devam eder |
| MESSAGES_PER_SECOND | 10 | Her TCP ve WebSocket bağlantısında saniyede yenilenen JSON mesaj hakkı |
| MESSAGE_BURST | 20 | Her bağlantının başlangıçta/birikmiş en fazla mesaj hakkı |
| ROOMS_PER_MINUTE | 60 | Sunucunun oda oluşturma hakkı; dakikada yenilenir |
| ROOMS_PER_CONNECTION_MINUTE | 5 | Bir oyuncu bağlantısının oda oluşturma hakkı; dakikada yenilenir |
| WS_UPGRADES_PER_MINUTE | 120 | Sunucunun WebSocket bağlantısı açma hakkı; dakikada yenilenir |
| QR_PER_MINUTE | 120 | Sunucunun QR üretme hakkı; dakikada yenilenir |
| JOIN_TIMEOUT_MS | 15000 | Yeni/oyunu biten bağlantının odaya katılması için süre; bozuk mesajla uzatılamaz |
| WS_HEARTBEAT_MS | 30000 | Ping aralığı; sonraki denetime kadar pong gelmeyen köprü kapanır (yaklaşık 60 sn içinde) |

Hız sınırlamaları biriken haklarla uygulanır. Örneğin mesaj hakkı en fazla 20 olur ve saniyede 10 yenilenir. Sınırda iki hızlı paket göndererek denetim aşılamaz. Hız sınırını aşan oyuncu bağlantısı kapatılıp adı/odası temizlenir. Oda oluşturma sınırı ise anlaşılır hata döndürür; mevcut odaya katılımı engellemez.

Bir web oyuncusu bir WebSocket taşıma bağlantısı ve bir dahili TCP oyuncu bağlantısı kullanır. Yukarıdaki iki bağlantı sınırı bu yüzden farklıdır. Oda kapasitesi hâlâ 20, hızlı eşleşme iki kişidir. X-Forwarded-For/X-Real-IP başlıkları kimlik veya kota anahtarı olarak kullanılmaz; aynı okul ağı/IP üzerindeki oyuncular ortak IP kotasına takılmaz. IP başlıklarıyla denetim aşılamaz.

JSON mesaj sınırı 4096 bayt ve bekleyen çıkış sınırı 65536 bayt korunmuştur. HTTP başlık süresi 10 sn, istek süresi 15 sn, keep-alive 5 sn'dir. WebSocket'e yükseltmeden önce Origin ve kapasite denetlenir. Bu kontroller hesap doğrulaması veya tam DDoS koruması değildir; gerçek kapasite ücretsiz planda ölçülmelidir.

## Yüklenecek dosyalar

`.railwayignore` bir izin listesidir: yalnızca package dosyaları, server/quiz/network/scores-store/limits modülleri, questions.json ve public içerikleri gönderilebilir. Public altındaki gizli anahtar, ortam, puan ve geçici dosyalar da dışlanır. Testler, öğrenci/video belgeleri, raporlar, kaynak üretim betiği ve yerel puanlar yüklenmez. Özgün questions.txt yerelde/Git'te korunur; çalışan sunucu questions.json okur. 2460 soru ve 410 ses yayına dahil olacak şekilde korunur. `--no-gitignore` kullanmayın; arşiv listesi CLI aşamasında da kontrol edilmeli.

## Medya hakkı durumu: yayın öncesi doğrulama bekleniyor

`public/credits.html` fotoğraf kaynaklarını, yazarlarını ve CC BY/CC BY-SA/CC0/public domain kayıtlarını içerir. Kırpma bilgisi sayfada bulunur. `public/brand/LICENSE` Manrope için SIL OFL kaydını içerir. Gerçek MP4/film/şarkı kaydı yoktur; public/video yalnızca .gitkeep içerir.

410 ses dosyası ve temsili çizimler README'de özgün/sentetik olarak açıklanıyor. Ancak ses üretim aracının ve görsel üretiminin yayın koşullarını gösteren kaynak/izin kayıtları depoda yoktur. Bu dosyalar için yayın hakkı henüz bağımsız olarak doğrulanmadı. Fotoğrafların yerel kopyalarının kaynak dosyalarla birebir eşleşmesi ve CC BY-SA uyarlama şartları da yayın öncesinde tek tek doğrulanmalı. Paket içindeki ISC alanı tüm medyayı otomatik olarak lisanslamaz. Hiçbir içerik silinmedi veya lisansı değiştirilmedi.

## Sonraki aşama ve gerçek doğrulama

Railway yayını yeniden gündeme gelirse önce medya hakları netleştirilmeli ve deploy için ayrı onay alınmalı. CLI ve hesap girişi hazırdır; mevcut cliparena projesi ve tek servis kullanılmalı, ikinci proje oluşturulmamalı. Railpack Node 24 ve npm ci, tek örnek, /data Volume, web hedef portu ve ücretsiz plan yeniden doğrulanmalı. Güncel resmi belgelerde eski railway.json/toml yapılandırması kullanım dışı bırakıldığı için bu projeye eski formatta dosya eklenmedi; yeni IaC araçlarına da gerek yok. Basit servis ayarları yeterlidir.

Deploy sonrası HTTPS/WSS, 20 oyunculu oda, iki kişilik hızlı eşleşme, sesler, QR/davet, yeniden oynama, sıralama ve yeniden başlatma sonrası puanlar sınanmalı. Ücretsiz planın uyku/kredi sınırları nedeniyle sürekli erişim garantisi yoktur. Fiziksel iki bilgisayarlı LAN testi ve teslim videoları hâlâ ayrı işlerdir; bulut testi bunların yerine geçmez.

Resmi kaynaklar: [CLI yükleme kuralları](https://docs.railway.com/cli/up), [Free](https://docs.railway.com/pricing/free-plan), [Volume](https://docs.railway.com/volumes), [Railpack Node](https://railpack.com/languages/node/), [eski config durumu](https://docs.railway.com/config-as-code/reference).
