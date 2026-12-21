# Clip Arena | Bilgisayar Ağları

## Mimari ve eşzamanlılık

Node.js sunucusu iki giriş noktası açar. client.mjs doğrudan net.createConnection eşdeğeri net.connect ile TCP dinleyicisine bağlanır. Tarayıcı aynı kökenden WebSocket açar. Sunucudaki köprü her tarayıcı için ayrı bir TCP bağlantısı kurar. İki yol da aynı soru, süre ve puan kodunu kullanır. Medya HTTP ile gelir.

Node.js olay döngüsü her soketin data, error ve close olaylarını işler. Her bağlantıda oyuncu nesnesi ve ayrı bir metin tamponu bulunur. Sunucu oda kodundan oda nesnesine, oyuncudan bağlı olduğu sokete ulaşır. Kullanıcının cevap mesajında kimlik belirtmesi gerekmez. Kimliği soket belirler. Sunucu konsolundaki start SINIF komutu sınıf odasını başlatır.

## Protokol

UTF-8 JSON nesneleri LF ile ayrılır. TCP paketleri ile mesajların sınırları farklı olabilir. Bir satır tamamlanana kadar tampon saklanır. Tek okumadaki tüm tam satırlar döngüyle ayrılır. Geçersiz JSON hata döndürür. Aşırı uzun satırda bağlantı sonlandırılır.

| Mesaj | Yön ve amacı |
| --- | --- |
| join | İstemci adı, katılım türü, isteğe bağlı oda kodu, içerik ve beceri |
| lobby, players | Sunucudan katılımcılar, puanlar ve ayrılma bilgisi |
| start | Özel oda kurucusunun başlatma isteği |
| question | Ortak soru kimliği, sıra, seçenekler, medya numarası ve zaman sınırı |
| answer | İstemciden soru kimliği ve sıfır tabanlı seçenek |
| accepted, error | İlk geçerli seçimin onayı veya ret açıklaması |
| result | Doğru seçenek, kişisel seçim, açıklama ve puanlar |
| end | Paylaşılan sıralar dahil final tablosu |

Örnek bir satır `{"type":"answer","id":"4bcde99001ab","choice":1}` biçimindedir. Bu satır B seçeneğini temsil eder.

## Süre ve puan

Sunucu tur başında kimlik üretir, cevapları boşaltır ve son zamanı 20 saniye ileri ayarlar. Zamanlayıcı gecikse bile her gelen cevap için saat kontrol edilir. Geçersiz seçenek, eski kimlik ve mükerrer cevap reddedilir. Her aktif oyuncu yanıtlayınca veya süre dolunca doğru seçimler 10 puan alır. Diğerleri sıfır alır. Dört saniye sonra yeni soru gelir. Sıra, daha yüksek puanlı kişi sayısının bir fazlasıdır.

Bağlantı kesilince bekleme listesinden isim çıkarılır. Oyun sırasında ayrılan kişi sonuç tablosunda tutulur ve artık beklenmez. Son oyuncu ayrılırsa zamanlayıcı iptal edilir. Geçmiş cevapların yeni soruya karışması, her soruda değişen kimlik sayesinde önlenir.

## Denemeler

Tek bilgisayarda üç TCP istemcisiyle 10 tur çalıştırıldı. Aynı adla ve başladıktan sonra katılım, bozuk JSON, yanlış kimlik, geçersiz seçenek, ikinci ve geç cevap reddedildi. İlk turda biri doğru, biri yanlış cevapladı, üçüncüsü süreyi geçirdi. Sıfır puanlı iki oyuncu ikinci sırayı paylaştı. İkinci turda üçüncü bağlantı kapandı. Finalde Ada 100, Ece 90, Can 0 puan aldı. Ayrıca üç ayrı Chrome oturumunda davetli oda, iki oturumda hızlı eşleşme denendi. İki fiziksel bilgisayar testi ve video çekimi yapılmadı.

![Ana ekran](ana-sayfa.png)

![Üç oyunculu tur](oyun.png)

[Mobil ana ekran](mobil.png)

## Yeni sürüm

Katalog 41 başlık ve 410 sesli İngilizce alıştırma içerir. Profilde seçilen avatar numarası join mesajında taşınır. Oda kodları aynı ağda QR ile de paylaşılabilir. Her doğru yanıtta 5 jeton kazanılır. Seri uzadıkça ödül 10 jetona kadar artar. Yarışma bitince toplam jeton ve puan tarayıcıya kaydedilir. Lider tablosu sunucudaki gerçek sonuçları dönem ve oyun türüne göre toplar. Profil kimliği cihazlar arasında doğrulanmaz.

Arayüz testlerinde 320, 390, 768, 820, 1024 ve 1360 piksel genişlikleri kullanıldı. Profil seçimi, üç tarayıcılı oda ve iki tarayıcılı hızlı eşleşme denendi. Fiziksel mobil cihaz testi yapılmadı.

## Kaynaklar ve katkı

Bu başlangıç sürümünün kodu, tasarımı, soru havuzu ve testleri OpenAI Codex yardımıyla üretildi. Temsili kapaklar ve avatarlar OpenAI görsel üretim aracıyla hazırlandı. Sanatçı fotoğrafları ve atıfları public/credits.html içinde listelenmiştir. QR kodlar qrcode paketi ile yerelde oluşturulur. Seslerde macOS say ve FFmpeg kullanıldı. Bağımlılıklar [Node.js](https://nodejs.org/), [ws](https://github.com/websockets/ws), [Lucide](https://lucide.dev/) ve [Manrope](https://fontsource.org/fonts/manrope). Tasarım ve ağ gereksinimleri paylaşılan iki proje belgesine dayanır.

Teslim öncesi kendi geliştirmelerinizi, varsa grup görev dağılımını ve iki bilgisayarlı deneme sonuçlarını ekleyin. Dersin özgün çalışma ve dış kaynak kurallarına göre kullanın.
