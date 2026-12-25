# Clip Arena

Railway web yayını hazırlığı, ortam değişkenleri, kaynak sınırları ve henüz doğrulanması gereken medya hakları için [RAILWAY.md](RAILWAY.md) dosyasına bakın. Railway yayını şimdilik ertelendi; henüz deploy yapılmadı.

Türkçe arayüzlü, İngilizce sesli 10 soruluk yarışma. Node.js 22 veya üstü ve npm kullanın. Tüm komutları bu klasörden çalıştırın. macOS için Baslat.command web sitesini yerel ağa da açar. Yalnızca güvendiğiniz bir ağda kullanın.

```sh
npm ci
npm start
```

[Web uygulaması](http://127.0.0.1:7141) · [Marka kiti](http://127.0.0.1:7141/brand/) · [Teknik rapor](rapor/Rapor.md)

Hemen Oyna La Casa de Papel konulu karma bir pratik başlatır. Profil simgesinden adınızı değiştirin. Keşfet bölümünde yapım veya sanatçı seçip beceriyi ve oyun modunu belirleyin. Şıklara dokunun veya 1–4 tuşlarını kullanın. Ses başlamazsa sahneye dokunun. Her sonuç ekranında ifadeyi kaydedebilirsiniz. Gelişimim ve kelime defteri bu tarayıcıya aittir. Ortak sıralama son 10.000 oyunu saklar ve seçilen dönemdeki puanları oyuncu adına göre toplar. Jetonlar, avatar ve oyun geçmişi yerel tarayıcıda tutulur. Jetonlar bir başarı göstergesidir. Her 200 XP bir seviye kazandırır. Cihazlar arasında doğrulanmış hesap yoktur.

## Telefonda oynama

Aynı Wi-Fi ağında bilgisayardan `WEB_HOST=0.0.0.0 node server.mjs` çalıştırın. Terminalin gösterdiği ağ adresini telefonda açın. Oda Kur düğmesiyle oda açın ve QR kodla katıl bölümünü genişletin. Telefon kamerasıyla okutun. Telefonun bilgisayara erişebilmesi gerekir. İnternet üzerinden bağlantı için ayrı sunucu kurulmalıdır.

## Yerel ağ gösterimi

Aynı bilgisayarda açık eski sunucuyu önce Ctrl+C ile durdurun. Güvendiğiniz özel ağda sunucu bilgisayarında çalıştırın.

```sh
HOST=0.0.0.0 TCP_PORT=7140 PORT=7141 node server.mjs
```

Windows PowerShell için önce `$env:HOST="0.0.0.0"` ayarlayıp `node server.mjs` çalıştırın. Güvenlik duvarı izinleri yalnızca özel ağda 7140 ve 7141 için gerekli olabilir. Örnekteki IP yerine sunucunun Wi-Fi ayarlarında görünen yerel IPv4 adresini yazın. Diğer bilgisayara da proje klasörünü kopyalayın. TCP istemcisi yalnızca Node.js kullanır.

```sh
node client.mjs 192.168.1.50 7140 Ada
node client.mjs 192.168.1.50 7140 Ece
node client.mjs 192.168.1.50 7140 Can
```

Her komutu ayrı terminalde açın. Sunucu terminalinde `list` ile bağlantıları görün. `start SINIF` ile başlatın. A, B, C veya D yazıp Enter'a basın. macOS'ta yerel MP3 otomatik oynar. Diğer sistemlerde terminalde verilen medya bağlantısını açın. Bir web odasına girmek için istemci komutunun sonuna oda kodunu ekleyin.

Web oyuncuları http://192.168.1.50:7141 adresini kendi sunucu IP'leriyle açmalı. Arkadaşlarla kartından oda oluşturun, kodu paylaşın. İki kişi katılınca kurucu başlatabilir. Hızlı Eşleşme aynı içerik ve beceriyi seçmiş iki gerçek oyuncuyu birleştirir. İki ayrı tarayıcı profili kullanın veya farklı ad seçin. Bekleyen oda 15 dakika sonra kapanır.

## İçerik yönetimi

Oyun soruları artık kök klasördeki `questions.json` dosyasından okunur. Dosyada 410 özgün sesli alıştırmanın altı beceriye ait 2.460 sorusu vardır. Her kayıtta `id`, `prompt`, dört farklı `options`, tek doğru seçeneğin 0–3 arasındaki indeksi `answer`, açıklama `note`, ses numarası `audio`, içerik numarası `source`, başlık `title`, kategori `category` ve beceri numarası `mode` açıkça kayıtlıdır. `audio: 0`, `public/audio/0.mp3` dosyasına karşılık gelir. Beceri numaraları 1–6: dinleme, boşluk doldurma, çeviri, kelime, gramer ve cümle kurma. Karma mod bu altı beceriyi sırayla kullanır. Her oyunda 10 farklı alıştırma seçilir.

`questions.txt` özgün kaynak olarak korunmuştur: İngilizce cümle | Türkçe anlam | hedef kelime | anlam. Katalogdaki 41 başlık ve ses numaraları `Katalog.md` içindedir. Kaynak veriden JSON dosyasını yeniden üretmek için `node scripts/build-question-bank.mjs` çalıştırılır. Bu komut `questions.json` dosyasını yeniden yazar; elle yapılan soru düzenlemelerini üzerine yazar. Gramer kalıpları bu dönüştürme betiğindeki `rules` dizisindedir. Cümle değişince ilgili ses ve gramer bilgisi de güncellenmelidir.

Sunucu, başlamadan önce soru dosyasını doğrular. Bozuk JSON, eksik/tekrarlanan seçenek, hatalı cevap veya kimlik, eksik ses ve eksilen içerik/beceri grubunda anlaşılır hata verip port açmadan durur. `QUESTIONS_FILE` ortam değişkeniyle başka dosya seçilebilir; aynı katalog ve beceri kapsamını sağlamalıdır. Çalışan sunucu bankayı bellekte tutar; dosya değişince yeniden başlatılır. JSON banka web üzerinden sunulmaz. Soru mesajında yalnızca gösterilecek alanlar gönderilir; `answer` ve `note` tur sonuçlanınca paylaşılır. Kalıcı `questionId` ile cevapları doğrulayan, her turda değişen ağ `id` değeri ayrıdır.

Yerleşik örnekler özgün çizim, sentetik konuşma ve müzik bölümünde kısa sentezlenmiş akorlar içerir. Gerçek bir kaydı eklemek için kullanım izniniz olan kısa, cümleyle eşleşen H.264/AAC MP4 dosyasını örneğin public/video/0.mp4 olarak kaydedin. Sunucu o soru için otomatik olarak videoyu seçer. Önerilen uzunluk 2–6 saniye. Gerçek film ve şarkı kayıtları pakete dahil değildir. Yayından önce ses, font ve medya kullanım koşullarını doğrulayın.

## Test ve sınırlar

`npm test` 17940 ve 17941 ile işletim sisteminin ayırdığı geçici portlarda yaklaşık iki dakika sürer. Kendi test sunucularını açar; 20 gerçek WebSocket istemcisiyle 10 turluk yarışmayı da sınar. Ana sıralamayı değiştirmez.

IP ayarları geçerli IPv4/IPv6 veya `localhost` olmalıdır. `TCP_PORT` ve `PORT` birbirinden farklı, 1–65535 arasında tam sayılardır. Port doluysa sunucu eski süreci durdurmayı veya başka port seçmeyi açıklayan mesajla kapanır. Terminal istemcisi de geçersiz ayar ve kapalı sunucu için anlaşılır hata verir. IPv6 bağlantılarında HTTP adresindeki IP köşeli parantezle gösterilir.

TCP mesajları UTF-8 JSON ve satır sonuyla (`\n`) ayrılır. Parçalı ve birleşik mesajlar tamponla işlenir; yarım gelen çok baytlı harfleri Node.js tamamlar. Bir mesajın sınırı 4096 bayttır; aşılırsa o bağlantı kapatılır. Hatalı mesaj diğer oyuncuların oyununu durdurmaz. Son oyuncu ayrılınca oda ve zamanlayıcı temizlenir.

`scores.json` yoksa ilk tamamlanan oyunda oluşturulur. Dosya bozuksa veya okunamıyorsa sunucu mevcut dosyayı değiştirmeden hata verip durur; dosyayı koruyarak düzeltmek gerekir. Kayıtlar önce aynı klasörde geçici dosyaya yazılır, diske aktarılır ve tek yeniden adlandırma işlemiyle asıl dosyanın yerini alır. Yazma/izin hatasında önceki dosya korunur, açık oturumdaki sonuçlar bellekte kalır ve konsolda açıklama gösterilir. Bu durumda sunucu kapatılmadan önce kayıt sorunu giderilmelidir; bellekteki yeni sonuçlar yeniden başlatmada kaybolabilir. `SCORES_FILE` farklı dosya yolu seçer; `SCORES=off` testlerde kalıcı kaydı kapatır. Ani kapanışta kalan `scores.json.tmp-*` dosyaları Git tarafından yok sayılır.

Testler; soru bankasına ve oyun kurallarına ek olarak UTF-8 parçalanmasını, bozuk/aşırı büyük mesajları, TCP/WebSocket kopmalarını, boş oda temizliğini, port çakışmasını ve puan dosyası hatalarını kapsar. Dosya hataları geçici klasörde taklit edilir; gerçek puan dosyası ve sistem izinleri değiştirilmez.

Bu sürüm takma adlarla ders gösterimi içindir. Railway web yayını için kaynak sınırları ve hazırlık rehberi eklendi; henüz deploy yapılmadı. Yayından önce RAILWAY.md içindeki medya hakları ve servis/Volume ayarları doğrulanmalı. Ham TCP portunu açık internete yönlendirmeyin. Doğrulanmış hesaplar, çoklu sunucu, ödeme, hesap senkronizasyonu ve CEFR seviye doğrulaması yoktur.
